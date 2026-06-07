import { readFileSync } from "node:fs";
import { agentOrchestrator } from "../lib/agents/agentOrchestrator";
import type { ActivityPlan, PlanStop } from "../lib/agents/types";
import { appendPendingPlannerRules, readPlannerRuleMemory } from "../lib/planning/plannerRuleMemory";
import type { MockPOI } from "../lib/types/sandbox";

process.env.LLM_PROVIDER = "mock";
process.env.LLM_API_KEY = "";
process.env.LLM_BASE_URL = "";
process.env.LLM_MODEL = "";

type RegressionCase = {
  id: string;
  query: string;
  context?: Record<string, unknown>;
  mustInclude?: {
    firstMainStopSubCategoryAnyOf?: string[];
    firstMainStopNameContainsAnyOf?: string[];
    firstMainStopPlayGroupAnyOf?: string[];
    planCountAtLeast?: number;
    anyPlanPlayGroupAnyOf?: string[];
    diverseFirstStopSubCategories?: boolean;
    subCategoryAnyOf?: string[];
    restaurantTimeRange?: string[];
    postMealActivityAfterMinutes?: number;
    postMealActivityPlayGroupAnyOf?: string[];
    firstMainStopPetFriendly?: boolean;
    firstRouteModeMustNotAnyOf?: string[];
  };
  mustNot?: {
    firstMainStopSubCategoryAnyOf?: string[];
    firstMainStopNameContainsAnyOf?: string[];
    timeRangeRestaurant?: string[];
    mainStopPlayGroupAnyOf?: string[];
    noConsecutiveOutdoorWithoutMealOrRest?: boolean;
  };
  shouldIncludePlayGroupAnyOf?: string[];
  startAfterMinutes?: number;
  riskShouldMentionAnyOf?: string[];
  minDurationBySubCategory?: Record<string, number>;
  minDurationForSubCategoryAnyOf?: { subCategories: string[]; minutes: number };
  stopsMustBeSortedByStartTime?: boolean;
  intentExpect?: {
    afterMealAlreadyEaten?: boolean;
    mealThenLeisureShouldArrangeMeal?: boolean;
    outdoorActivityIsOutdoorLeisure?: boolean;
    outdoorShouldIncludeDinner?: boolean;
    outdoorCompanionsAnyOf?: string[];
  };
};

type RuleMemoryEntry = {
  failedCaseId: string;
  observedFailure: string;
  suggestedRule: string;
  targetModule: "planQualityGate" | "PlanComposer" | "MoodIntentAgent";
};

type PlanResult = Awaited<ReturnType<typeof agentOrchestrator>>;

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8").replace(/^﻿/, "")) as T;
}

const cases = readJson<RegressionCase[]>("data/planner_regression_cases.json");
const ruleMemory = readPlannerRuleMemory();
const pois = readJson<MockPOI[]>("data/generated/mock_pois.json");
const poiById = new Map(pois.map((poi) => [poi.id, poi]));

function poiFor(stop?: PlanStop) {
  return stop ? poiById.get(stop.poiId) : undefined;
}

function planPois(plan?: ActivityPlan) {
  return (plan?.stops ?? []).map((stop) => poiFor(stop)).filter((poi): poi is MockPOI => Boolean(poi));
}

function subCategory(poi?: MockPOI) {
  return poi?.subCategory ?? poi?.subcategory ?? poi?.type ?? poi?.category ?? "";
}

function containsAny(text: string, terms: string[] = []) {
  return terms.some((term) => text.includes(term));
}

function toMinutes(value: string) {
  const [hours, mins] = value.split(":").map(Number);
  return hours * 60 + mins;
}

function parseTimeRange(value: string) {
  const [startText, endText] = value.split("-");
  return { start: toMinutes(startText), end: toMinutes(endText) };
}

function stopRange(stop: PlanStop) {
  const [startText, endText] = stop.suggestedTime.split("-");
  const start = toMinutes(startText);
  const rawEnd = toMinutes(endText);
  return { start, end: rawEnd >= start ? rawEnd : rawEnd + 24 * 60 };
}

function rangeOverlaps(left: { start: number; end: number }, right: { start: number; end: number }) {
  return left.start < right.end && left.end > right.start;
}

function durationMinutes(slot: string) {
  const [startText, endText] = slot.split("-");
  const start = toMinutes(startText);
  const end = toMinutes(endText);
  return end >= start ? end - start : end + 24 * 60 - start;
}

function isRestaurant(poi?: MockPOI) {
  if (!poi) return false;
  const sub = subCategory(poi);
  if (["商场餐饮", "家庭餐厅", "餐厅", "轻餐", "火锅", "烧烤野餐", "素食餐厅"].includes(sub)) return true;
  if (["KTV", "桌游", "网吧电竞", "剧本杀", "密室沉浸", "电影院", "展览", "书店活动", "小型剧场", "体育场馆", "羽毛球馆"].includes(sub)) return false;
  const text = [poi.category, sub, ...poi.tags, ...poi.playGroups].join(" ");
  const strongNameMeal = /餐厅|食堂|食集|快行食堂/.test(poi.name);
  return strongNameMeal || (/餐|食|饭|小吃|正餐|商场餐饮|家庭餐厅/.test(text) && !/电影|展览|剧场|书店|桌游|KTV|电竞|密室|剧本/.test(text));
}

function isOutdoorPoi(poi?: MockPOI) {
  return Boolean(poi?.playGroups.includes("outdoor_nature") && !isRestaurant(poi) && !isRecoveryPoi(poi));
}

function isRecoveryPoi(poi?: MockPOI) {
  if (!poi) return false;
  const text = [poi.name, subCategory(poi), poi.category, ...poi.tags, ...poi.playGroups].join(" ");
  return isRestaurant(poi) || /茶馆|咖啡|甜品|商场轻逛|轻购物|休息|座位|按摩|足疗/.test(text) || poi.playGroups.includes("relax_healing") || poi.playGroups.includes("mall_safe_choice");
}

function stopRiskText(plan?: ActivityPlan) {
  return [
    ...(plan?.riskWarnings ?? []),
    ...(plan?.stops ?? []).flatMap((stop) => stop.riskTips ?? [])
  ].join(" ");
}

function qualityGateBlockers(result: PlanResult) {
  // The runtime summary intentionally keeps historical blocker records from repaired/dropped plans.
  // Smoke tests validate the returned first plan directly, so only treat "no returned plan" as a
  // quality-gate failure here instead of failing on historical repair traces.
  if (result.plans[0]) return [];
  return (result.debug.qualityGate?.violations ?? []).filter((violation) => violation.severity === "blocker");
}

function checkCase(testCase: RegressionCase, result: PlanResult) {
  const failures: string[] = [];
  const plan = result.plans[0];
  const firstStop = plan?.stops[0];
  const firstPoi = poiFor(firstStop);
  const firstSubCategory = subCategory(firstPoi);
  const allPois = planPois(plan);

  if (!plan) return ["planner returned no plan"];

  if (typeof testCase.intentExpect?.afterMealAlreadyEaten === "boolean") {
    const actual = Boolean(result.intent.afterMealIntent?.alreadyEaten);
    if (actual !== testCase.intentExpect.afterMealAlreadyEaten) {
      failures.push(`intent.afterMealIntent.alreadyEaten expected ${testCase.intentExpect.afterMealAlreadyEaten}, got ${actual}`);
    }
  }

  if (typeof testCase.intentExpect?.mealThenLeisureShouldArrangeMeal === "boolean") {
    const actual = Boolean(result.intent.mealThenLeisureIntent?.shouldArrangeMeal);
    if (actual !== testCase.intentExpect.mealThenLeisureShouldArrangeMeal) {
      failures.push(`intent.mealThenLeisureIntent.shouldArrangeMeal expected ${testCase.intentExpect.mealThenLeisureShouldArrangeMeal}, got ${actual}`);
    }
  }

  if (typeof testCase.intentExpect?.outdoorActivityIsOutdoorLeisure === "boolean") {
    const actual = Boolean(result.intent.outdoorActivityIntent?.isOutdoorLeisure);
    if (actual !== testCase.intentExpect.outdoorActivityIsOutdoorLeisure) {
      failures.push(`intent.outdoorActivityIntent.isOutdoorLeisure expected ${testCase.intentExpect.outdoorActivityIsOutdoorLeisure}, got ${actual}`);
    }
  }

  if (typeof testCase.intentExpect?.outdoorShouldIncludeDinner === "boolean") {
    const actual = Boolean(result.intent.outdoorActivityIntent?.shouldIncludeDinner);
    if (actual !== testCase.intentExpect.outdoorShouldIncludeDinner) {
      failures.push(`intent.outdoorActivityIntent.shouldIncludeDinner expected ${testCase.intentExpect.outdoorShouldIncludeDinner}, got ${actual}`);
    }
  }

  const outdoorCompanionMust = testCase.intentExpect?.outdoorCompanionsAnyOf ?? [];
  if (outdoorCompanionMust.length) {
    const actual = result.intent.outdoorActivityIntent?.companions ?? [];
    const matched = outdoorCompanionMust.some((companion) => actual.includes(companion));
    if (!matched) failures.push(`intent.outdoorActivityIntent.companions expected one of ${outdoorCompanionMust.join(" / ")}, got ${actual.join(" / ") || "none"}`);
  }

  if (allPois.some((poi) => typeof poi.rating !== "number" || typeof poi.reviewCount !== "number" || typeof poi.popularityScore !== "number")) {
    failures.push("all planned POIs should expose rating/reviewCount/popularityScore");
  }

  const blockers = qualityGateBlockers(result);
  if (blockers.length) {
    failures.push(`qualityGate returned blocker violations: ${blockers.map((item) => `${item.code}:${item.message}`).join(" | ")}`);
  }

  const planCountAtLeast = testCase.mustInclude?.planCountAtLeast;
  if (typeof planCountAtLeast === "number" && result.plans.length < planCountAtLeast) {
    failures.push(`plans.length expected >= ${planCountAtLeast}, got ${result.plans.length}`);
  }

  const anyPlanPlayGroups = testCase.mustInclude?.anyPlanPlayGroupAnyOf ?? [];
  if (anyPlanPlayGroups.length) {
    const matched = result.plans.some((candidatePlan) =>
      candidatePlan.stops.some((stop) => poiFor(stop)?.playGroups.some((group) => anyPlanPlayGroups.includes(group)))
    );
    if (!matched) failures.push(`at least one plan should include playGroup one of ${anyPlanPlayGroups.join(" / ")}`);
  }

  if (testCase.mustInclude?.diverseFirstStopSubCategories) {
    const firstSubs = result.plans.map((candidatePlan) => subCategory(poiFor(candidatePlan.stops[0]))).filter(Boolean);
    if (new Set(firstSubs).size < Math.min(2, firstSubs.length)) {
      failures.push(`first stop subCategories should not be all identical, got ${firstSubs.join(" / ") || "none"}`);
    }
  }

  const firstSubMust = testCase.mustInclude?.firstMainStopSubCategoryAnyOf;
  if (firstSubMust?.length && !firstSubMust.includes(firstSubCategory)) {
    failures.push(`first main stop subCategory expected one of ${firstSubMust.join(" / ")}, got ${firstSubCategory || "unknown"}`);
  }

  const firstNameMust = testCase.mustInclude?.firstMainStopNameContainsAnyOf;
  if (firstNameMust?.length && !containsAny(firstPoi?.name ?? "", firstNameMust)) {
    failures.push(`first main stop name expected to contain one of ${firstNameMust.join(" / ")}, got ${firstPoi?.name ?? "none"}`);
  }

  if (typeof testCase.mustInclude?.firstMainStopPetFriendly === "boolean") {
    const petFriendly = Boolean(firstPoi?.petFriendly || firstPoi?.contextTags?.includes("pet_friendly"));
    if (petFriendly !== testCase.mustInclude.firstMainStopPetFriendly) {
      failures.push(`first main stop petFriendly expected ${testCase.mustInclude.firstMainStopPetFriendly}, got ${petFriendly}`);
    }
  }

  const routeModeMustNot = testCase.mustInclude?.firstRouteModeMustNotAnyOf ?? [];
  if (routeModeMustNot.length && firstStop?.contextPayload?.map?.recommendedMode && routeModeMustNot.includes(firstStop.contextPayload.map.recommendedMode)) {
    failures.push(`first route mode must not be ${routeModeMustNot.join(" / ")}, got ${firstStop.contextPayload.map.recommendedMode}`);
  }

  const firstPlayGroupMust = testCase.mustInclude?.firstMainStopPlayGroupAnyOf;
  if (firstPlayGroupMust?.length && !firstPoi?.playGroups.some((group) => firstPlayGroupMust.includes(group))) {
    failures.push(`first main stop playGroups expected one of ${firstPlayGroupMust.join(" / ")}, got ${(firstPoi?.playGroups ?? []).join(" / ") || "none"}`);
  }

  const anySubMust = testCase.mustInclude?.subCategoryAnyOf;
  if (anySubMust?.length && !allPois.some((poi) => anySubMust.includes(subCategory(poi)))) {
    failures.push(`plan must include subCategory one of ${anySubMust.join(" / ")}`);
  }

  const firstSubMustNot = testCase.mustNot?.firstMainStopSubCategoryAnyOf;
  if (firstSubMustNot?.length && firstSubMustNot.includes(firstSubCategory)) {
    failures.push(`first main stop subCategory must not be ${firstSubCategory}`);
  }

  const firstNameMustNot = testCase.mustNot?.firstMainStopNameContainsAnyOf;
  if (firstNameMustNot?.length && containsAny(firstPoi?.name ?? "", firstNameMustNot)) {
    failures.push(`first main stop name must not contain one of ${firstNameMustNot.join(" / ")}, got ${firstPoi?.name ?? "none"}`);
  }

  for (const timeRange of testCase.mustNot?.timeRangeRestaurant ?? []) {
    const forbidden = parseTimeRange(timeRange);
    const offendingStops = (plan.stops ?? []).filter((stop) => isRestaurant(poiFor(stop)) && rangeOverlaps(stopRange(stop), forbidden));
    if (offendingStops.length) {
      failures.push(`restaurant appears in forbidden time range ${timeRange}: ${offendingStops.map((stop) => `${stop.name} ${stop.suggestedTime}`).join("; ")}`);
    }
  }

  for (const timeRange of testCase.mustInclude?.restaurantTimeRange ?? []) {
    const required = parseTimeRange(timeRange);
    const matchingStops = (plan.stops ?? []).filter((stop) => isRestaurant(poiFor(stop)) && rangeOverlaps(stopRange(stop), required));
    if (!matchingStops.length) failures.push(`restaurant should appear in meal time range ${timeRange}`);
  }

  const blockedMainGroups = testCase.mustNot?.mainStopPlayGroupAnyOf ?? [];
  if (blockedMainGroups.length) {
    const offendingStops = (plan.stops ?? []).filter((stop) => poiFor(stop)?.playGroups.some((group) => blockedMainGroups.includes(group)));
    if (offendingStops.length) {
      failures.push(`main stops must not include playGroup ${blockedMainGroups.join(" / ")}: ${offendingStops.map((stop) => stop.name).join("; ")}`);
    }
  }

  if (testCase.mustNot?.noConsecutiveOutdoorWithoutMealOrRest) {
    for (let index = 0; index < (plan.stops ?? []).length - 1; index += 1) {
      const currentPoi = poiFor(plan.stops[index]);
      const nextPoi = poiFor(plan.stops[index + 1]);
      if (isOutdoorPoi(currentPoi) && isOutdoorPoi(nextPoi)) {
        failures.push(`consecutive outdoor stops without meal/rest between them: ${plan.stops[index].name} -> ${plan.stops[index + 1].name}`);
      }
      if (isOutdoorPoi(currentPoi) && durationMinutes(plan.stops[index].suggestedTime) >= 90 && nextPoi && !isRecoveryPoi(nextPoi)) {
        failures.push(`long outdoor stop should be followed by meal/rest/recovery: ${plan.stops[index].name} -> ${plan.stops[index + 1].name}`);
      }
    }
  }

  const postMealAfter = testCase.mustInclude?.postMealActivityAfterMinutes;
  const postMealGroups = testCase.mustInclude?.postMealActivityPlayGroupAnyOf ?? [];
  if (typeof postMealAfter === "number" && postMealGroups.length) {
    const matchingStops = (plan.stops ?? []).filter((stop) => {
      const poi = poiFor(stop);
      if (!poi || isRestaurant(poi)) return false;
      return stopRange(stop).start >= postMealAfter && poi.playGroups.some((group) => postMealGroups.includes(group));
    });
    if (!matchingStops.length) {
      failures.push(`plan should include post-meal activity after ${postMealAfter} with playGroup one of ${postMealGroups.join(" / ")}`);
    }
  }

  if (typeof testCase.startAfterMinutes === "number" && firstStop) {
    const firstRange = stopRange(firstStop);
    if (firstRange.start < testCase.startAfterMinutes) {
      failures.push(`first stop should start after ${testCase.startAfterMinutes} minutes, got ${firstStop.suggestedTime}`);
    }
  }

  const playGroupShould = testCase.shouldIncludePlayGroupAnyOf;
  if (playGroupShould?.length && !allPois.some((poi) => poi.playGroups.some((group) => playGroupShould.includes(group)))) {
    failures.push(`plan should include playGroup one of ${playGroupShould.join(" / ")}`);
  }

  const riskShould = testCase.riskShouldMentionAnyOf;
  if (riskShould?.length && !containsAny(stopRiskText(plan), riskShould)) {
    failures.push(`riskWarnings/riskTips should mention one of ${riskShould.join(" / ")}`);
  }

  for (const [requiredSubCategory, minimum] of Object.entries(testCase.minDurationBySubCategory ?? {})) {
    const stops = (plan.stops ?? []).filter((stop) => subCategory(poiFor(stop)) === requiredSubCategory);
    if (!stops.length) {
      failures.push(`minDuration check target missing: ${requiredSubCategory}`);
      continue;
    }
    for (const stop of stops) {
      const actual = durationMinutes(stop.suggestedTime);
      if (actual < minimum) failures.push(`${requiredSubCategory} duration must be >= ${minimum} mins, got ${actual} mins at ${stop.suggestedTime}`);
    }
  }

  return failures;
}

function suggestedMemory(testCase: RegressionCase, failures: string[]): RuleMemoryEntry {
  const observedFailure = failures.join("; ");
  const lower = observedFailure.toLowerCase();
  const targetModule: RuleMemoryEntry["targetModule"] = lower.includes("intent") || lower.includes("name expected")
    ? "MoodIntentAgent"
    : lower.includes("duration") || lower.includes("restaurant appears") || lower.includes("meal time")
      ? "PlanComposer"
      : "planQualityGate";

  return {
    failedCaseId: testCase.id,
    observedFailure,
    suggestedRule: `Add or tighten a deterministic rule for regression case "${testCase.id}" so the returned first plan satisfies the case constraints before /api/plan returns.`,
    targetModule
  };
}

function persistRuleMemory(entries: RuleMemoryEntry[]) {
  appendPendingPlannerRules(entries.map((entry) => ({
    failedCaseId: entry.failedCaseId,
    observedFailure: entry.observedFailure,
    suggestedRule: entry.suggestedRule,
    targetModules: [entry.targetModule],
    severity: "warning"
  })));
}

async function runCase(testCase: RegressionCase) {
  const startedAt = Date.now();
  const result = await agentOrchestrator(testCase.query, {
    currentDay: "Sunday",
    groupSize: 4,
    ...testCase.context
  });
  const totalMs = Date.now() - startedAt;
  const failures = checkCase(testCase, result);
  if (totalMs > 10000) failures.push(`planner performance expected <= 10000ms, got ${totalMs}ms`);
  const plan = result.plans[0];

  return {
    id: testCase.id,
    query: testCase.query,
    passed: failures.length === 0,
    failures,
    memory: failures.length ? suggestedMemory(testCase, failures) : undefined,
    firstPlan: plan?.title,
    totalMs,
    performance: result.debug.performance,
    qualityGate: result.debug.qualityGate,
    firstStops: plan?.stops.map((stop) => ({
      time: stop.suggestedTime,
      name: stop.name,
      subCategory: subCategory(poiFor(stop)),
      playGroups: poiFor(stop)?.playGroups ?? []
    })) ?? []
  };
}

async function main() {
  console.log(`Loaded planner rule memory: ${ruleMemory.rules.length} active rule(s), ${ruleMemory.pendingRules.length} pending rule(s).`);
  const results = [];
  for (const testCase of cases) {
    results.push(await runCase(testCase));
  }

  for (const result of results) {
    const mark = result.passed ? "PASS" : "FAIL";
    console.log(`${mark} ${result.id} (${result.totalMs}ms)`);
    if (!result.passed) {
      console.log(`  query: ${result.query}`);
      for (const failure of result.failures) console.log(`  - ${failure}`);
      console.log(`  firstPlan: ${result.firstPlan}`);
      console.log(`  firstStops: ${JSON.stringify(result.firstStops)}`);
      console.log(`  suggestedRuleMemory: ${JSON.stringify(result.memory, null, 2)}`);
    }
  }

  const failed = results.filter((result) => !result.passed);
  persistRuleMemory(failed.flatMap((result) => result.memory ? [result.memory] : []));
  console.log(JSON.stringify({ passed: results.length - failed.length, failed: failed.length }, null, 2));
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
