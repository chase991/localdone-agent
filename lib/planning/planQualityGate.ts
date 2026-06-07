import type { ActivityPlan, MoodIntent, PlanContext, PlanStop } from "../agents/types";
import {
  explicitActivityLabel,
  hasHardExplicitActivity,
  poiMatchesExplicitActivity
} from "../agents/explicitActivity";
import {
  isAgeSensitivePoi,
  isMealMainPoi,
  isNarrowOutdoorLeisurePoi,
  isRestLoungePoi
} from "../agents/scenarioRules";
import { appendPendingPlannerRules, readPlannerRuleMemory } from "./plannerRuleMemory";
import { getPois } from "../server/sandboxRepository";
import type { MockPOI } from "../types/sandbox";
import {
  getMinimumActivityDurationMinutes,
  hasExplicitMealRequest,
  rangeOverlapsMeal,
  timeBlockDurationMinutes
} from "./timeGuards";

export type PlanQualityGateViolation = {
  code: string;
  severity: "blocker" | "warning";
  message: string;
  stopId?: string;
  planId?: string;
};

export type PlanQualityGateResult = {
  ok: boolean;
  violations: PlanQualityGateViolation[];
  repairedPlan?: ActivityPlan;
};

export type PlanQualityGateSummary = {
  checked: true;
  violations: PlanQualityGateViolation[];
  repaired: boolean;
  droppedPlans: number;
  droppedPlanIds: string[];
};

const NON_MEAL_AFTERNOON_GUARD = { start: 14 * 60 + 30, end: 16 * 60 };
const LUNCH_WINDOW = { start: 11 * 60 + 30, end: 13 * 60 + 30 };
const DINNER_WINDOW = { start: 17 * 60, end: 19 * 60 };
const MEAL_SUBCATEGORY_SIGNALS = new Set([
  "商场餐饮",
  "家庭餐厅",
  "餐厅",
  "餐饮",
  "mall_dining",
  "family_restaurant",
  "restaurant",
  "food_court"
]);
const MEAL_TEXT_SIGNALS = ["快行食堂", "食堂", "食集", "餐厅", "正餐", "家庭餐厅", "商场餐饮"];

const poiById = new Map<string, MockPOI>();

function getPoi(stop?: PlanStop) {
  if (!stop) return undefined;
  if (!poiById.size) {
    getPois().forEach((poi) => poiById.set(poi.id, poi));
  }
  return poiById.get(stop.poiId);
}

function subCategoryOf(poi?: MockPOI) {
  return poi?.subCategory ?? poi?.subcategory ?? poi?.type ?? poi?.category ?? "";
}

function poiText(poi?: MockPOI) {
  if (!poi) return "";
  return [
    poi.name,
    poi.category,
    subCategoryOf(poi),
    poi.type,
    ...poi.playGroups,
    ...poi.tags,
    ...(poi.scenarioTags ?? []),
    ...(poi.audienceTags ?? []),
    ...(poi.contextTags ?? [])
  ].filter(Boolean).join(" ");
}

function isStrictMealMainPoi(poi?: MockPOI) {
  if (!poi || isRestLoungePoi(poi)) return false;
  const subCategory = subCategoryOf(poi);
  const text = poiText(poi);

  return (
    isMealMainPoi(poi) ||
    MEAL_SUBCATEGORY_SIGNALS.has(subCategory) ||
    MEAL_TEXT_SIGNALS.some((term) => text.includes(term))
  );
}

function parseSlot(slot: string) {
  const [startText, endText] = slot.split("-");
  const toMinutes = (value: string) => {
    const [hours, minutes] = value.split(":").map(Number);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return undefined;
    return hours * 60 + minutes;
  };
  const start = toMinutes(startText);
  const end = toMinutes(endText);
  if (typeof start !== "number" || typeof end !== "number") return undefined;
  return { start, end: end >= start ? end : end + 24 * 60 };
}

function overlapsMealWindow(stop: PlanStop) {
  const slot = parseSlot(stop.suggestedTime);
  if (!slot) return false;
  return rangeOverlapsMeal(slot.start, slot.end, "lunch") || rangeOverlapsMeal(slot.start, slot.end, "dinner");
}

function overlapsDinnerWindow(stop: PlanStop) {
  const slot = parseSlot(stop.suggestedTime);
  if (!slot) return false;
  return rangeOverlapsMeal(slot.start, slot.end, "dinner");
}

function hasLunchStop(plan: ActivityPlan) {
  return plan.stops.some((stop) => {
    const poi = getPoi(stop);
    const slot = parseSlot(stop.suggestedTime);
    return Boolean(poi && slot && isStrictMealMainPoi(poi) && slot.start < LUNCH_WINDOW.end && slot.end > LUNCH_WINDOW.start);
  });
}

function planCoversWindow(plan: ActivityPlan, window: { start: number; end: number }) {
  return plan.stops.some((stop) => {
    const slot = parseSlot(stop.suggestedTime);
    return Boolean(slot && slot.start < window.end && slot.end > window.start);
  });
}

function isOutdoorMainPoi(poi?: MockPOI) {
  return Boolean(poi && !isStrictMealMainPoi(poi) && !isRecoveryPoi(poi) && (isNarrowOutdoorLeisurePoi(poi) || poi.playGroups.includes("outdoor_nature")));
}

function isRecoveryPoi(poi?: MockPOI) {
  if (!poi) return false;
  const text = poiText(poi);
  return isStrictMealMainPoi(poi) || /茶馆|咖啡|甜品|商场轻逛|轻购物|休息点|按摩|足疗|座位|休息/.test(text) || poi.playGroups.includes("relax_healing") || poi.playGroups.includes("mall_safe_choice");
}

function isElderOrParentsIntent(intent: MoodIntent) {
  return Boolean(
    intent.hasElder ||
    intent.ageGroup === "elder" ||
    intent.outdoorActivityIntent?.companions.includes("elder") ||
    intent.outdoorActivityIntent?.companions.includes("family")
  );
}

function shouldExpectLunch(plan: ActivityPlan, intent: MoodIntent) {
  if (intent.noMeal || intent.afterMealIntent?.alreadyEaten) return false;
  if (hasHardExplicitActivity(intent) && !intent.mealThenLeisureIntent?.shouldArrangeMeal && !hasExplicitMealRequest(intent)) return false;
  return intent.outdoorActivityIntent?.timePreference === "morning_to_evening" ||
    intent.timePreference === "morning_to_evening" ||
    planCoversWindow(plan, LUNCH_WINDOW);
}

function shouldExpectDinner(plan: ActivityPlan, intent: MoodIntent) {
  if (intent.noMeal || intent.afterMealIntent?.alreadyEaten) return false;
  if (hasHardExplicitActivity(intent) && !intent.mealThenLeisureIntent?.shouldArrangeMeal && !hasExplicitMealRequest(intent)) return false;
  return intent.outdoorActivityIntent?.shouldIncludeDinner ||
    intent.mealThenLeisureIntent?.shouldArrangeMeal ||
    intent.mealWindow === "dinner" ||
    planCoversWindow(plan, DINNER_WINDOW);
}

function isLongOutdoorStop(stop: PlanStop) {
  const poi = getPoi(stop);
  return Boolean(poi && isOutdoorMainPoi(poi) && timeBlockDurationMinutes(stop.suggestedTime) >= 90);
}

function hasRecoveryAfter(plan: ActivityPlan, index: number) {
  const next = plan.stops[index + 1];
  return Boolean(next && isRecoveryPoi(getPoi(next)));
}

function hasDinnerStop(plan: ActivityPlan) {
  return plan.stops.some((stop) => {
    const poi = getPoi(stop);
    return Boolean(poi && isStrictMealMainPoi(poi) && overlapsDinnerWindow(stop));
  });
}

function claimsDinnerArranged(plan: ActivityPlan) {
  const text = [
    plan.title,
    plan.summary,
    ...plan.bestFor,
    ...plan.whyThisPlan,
    ...plan.riskWarnings
  ].join(" ");
  return /晚饭已安排|已安排晚餐|dinner arranged/i.test(text);
}

function isAfterMealAlreadyEaten(intent: MoodIntent) {
  return Boolean(intent.afterMealIntent?.alreadyEaten);
}

function overlapsNonMealAfternoonGuard(stop: PlanStop) {
  const slot = parseSlot(stop.suggestedTime);
  if (!slot) return false;
  return slot.start < NON_MEAL_AFTERNOON_GUARD.end && slot.end > NON_MEAL_AFTERNOON_GUARD.start;
}

function explicitStopMatches(stop: PlanStop | undefined, intent: MoodIntent) {
  const poi = getPoi(stop);
  if (!stop || !poi) return false;
  return poiMatchesExplicitActivity(poi, intent);
}

function isSupportPoi(poi?: MockPOI) {
  return Boolean(poi?.isSupportService || poi?.playGroups.includes("service_support"));
}

function isMinorIntent(intent: MoodIntent) {
  return intent.hasMinor || intent.hasChild || intent.ageGroup === "minor" || intent.ageGroup === "child";
}

function isHighIntensityOrIndoorSocialPoi(poi?: MockPOI) {
  const text = poiText(poi);
  return /KTV|电竞|网吧|剧本杀|密室|高体力|攀岩|篮球|羽毛球|夜生活/.test(text);
}

function outdoorElderReminderPresent(plan: ActivityPlan) {
  const text = [
    ...plan.riskWarnings,
    ...plan.stops.flatMap((stop) => stop.riskTips ?? [])
  ].join(" ");
  return /厕所|停车|遮阴|休息|座位|天气|高温|雨|步行|长辈/.test(text);
}

function isLightRestSubCategory(subCategory: string) {
  return ["茶馆", "咖啡/甜品低强度休息", "甜品咖啡", "商场轻逛"].includes(subCategory);
}

function durationSeverity(intent: MoodIntent) {
  return hasHardExplicitActivity(intent) ? "blocker" : "warning";
}

function validatePlan(plan: ActivityPlan, intent: MoodIntent): PlanQualityGateViolation[] {
  const violations: PlanQualityGateViolation[] = [];
  const firstStop = plan.stops[0];
  const firstPoi = getPoi(firstStop);

  if (
    intent.outdoorActivityIntent?.isOutdoorLeisure &&
    firstStop &&
    firstPoi &&
    !isNarrowOutdoorLeisurePoi(firstPoi) &&
    !firstPoi.playGroups.includes("outdoor_nature") &&
    !firstPoi.playGroups.includes("sports_active")
  ) {
    violations.push({
      planId: plan.planId,
      code: "OUTDOOR_LEISURE_NOT_FIRST",
      severity: "warning",
      stopId: firstStop.poiId,
      message: "用户表达户外/运动倾向，第一站最好是公园、轻徒步、户外运动或运动场馆；如果不是，只能作为低风险替代并说明原因。"
    });
  }

  if (intent.outdoorActivityIntent?.companions.includes("elder") && firstPoi && isHighIntensityOrIndoorSocialPoi(firstPoi)) {
    violations.push({
      planId: plan.planId,
      code: "ELDER_OUTDOOR_HIGH_INTENSITY_FIRST",
      severity: "blocker",
      stopId: firstStop?.poiId,
      message: "带父母或长辈的户外活动不能以 KTV、电竞、剧本杀、密室或高强度运动作为第一主活动。"
    });
  }

  if (intent.outdoorActivityIntent?.companions.includes("elder") && !outdoorElderReminderPresent(plan)) {
    violations.push({
      planId: plan.planId,
      code: "ELDER_OUTDOOR_MISSING_COMFORT_REMINDER",
      severity: "warning",
      message: "带父母的户外路线需要提醒遮阴、厕所、停车、休息或天气风险。"
    });
  }

  if (shouldExpectLunch(plan, intent) && !hasLunchStop(plan)) {
    violations.push({
      planId: plan.planId,
      code: "MEAL_WINDOW_WITHOUT_MEAL",
      severity: "blocker",
      message: "行程覆盖午餐饭点 11:30-13:30，但 timeline 中没有午餐、轻餐或家庭餐饮 stop。"
    });
  }

  if (shouldExpectDinner(plan, intent) && !hasDinnerStop(plan)) {
    violations.push({
      planId: plan.planId,
      code: "MEAL_WINDOW_WITHOUT_MEAL",
      severity: "blocker",
      message: "行程覆盖晚餐饭点 17:00-19:00，但 timeline 中没有晚餐、轻餐或家庭餐饮 stop。"
    });
  }

  if (isElderOrParentsIntent(intent)) {
    plan.stops.forEach((stop, index) => {
      const currentPoi = getPoi(stop);
      const nextPoi = getPoi(plan.stops[index + 1]);
      if (currentPoi && nextPoi && isOutdoorMainPoi(currentPoi) && isOutdoorMainPoi(nextPoi)) {
        violations.push({
          planId: plan.planId,
          code: "ELDER_CONSECUTIVE_OUTDOOR",
          severity: "blocker",
          stopId: plan.stops[index + 1]?.poiId,
          message: "带父母或长辈时，不能连续安排两个户外/长步行活动，中间需要插入午餐、茶馆、咖啡、商场轻逛或休息点。"
        });
      }

      if (isLongOutdoorStop(stop) && !hasRecoveryAfter(plan, index) && index < plan.stops.length - 1) {
        violations.push({
          planId: plan.planId,
          code: "RECOVERY_MISSING_AFTER_HIGH_ACTIVITY",
          severity: "warning",
          stopId: stop.poiId,
          message: "长时间户外或高消耗活动后，下一站建议安排餐饮、茶馆、咖啡、商场轻逛或室内休息点。"
        });
      }
    });
  }

  if (intent.mealThenLeisureIntent?.shouldArrangeMeal && intent.mealWindow === "dinner" && !hasDinnerStop(plan)) {
    violations.push({
      planId: plan.planId,
      code: "MEAL_THEN_LEISURE_MISSING_DINNER",
      severity: "blocker",
      message: "用户表达了先吃饭再轻逛/回程，且覆盖晚饭时段，但 timeline 中没有 17:00-19:00 的餐饮 stop。"
    });
  }

  if ((claimsDinnerArranged(plan) || intent.mealWindow === "dinner") && !intent.afterMealIntent?.alreadyEaten && !intent.noMeal && !hasDinnerStop(plan)) {
    violations.push({
      planId: plan.planId,
      code: "DINNER_TAG_WITHOUT_DINNER_STOP",
      severity: "blocker",
      message: "方案声称或意图覆盖晚饭时段，但 timeline 中没有 17:00-19:00 的真实餐饮 stop。"
    });
  }

  if (firstStop && isSupportPoi(firstPoi)) {
    violations.push({
      planId: plan.planId,
      code: "SERVICE_SUPPORT_AS_MAIN_STOP",
      severity: "blocker",
      stopId: firstStop.poiId,
      message: "service_support 不能作为主路线第一停靠点，只能进入 Go-Ready Pack、Execution Adapter 或备用点。"
    });
  }

  if (hasHardExplicitActivity(intent) && firstStop && !explicitStopMatches(firstStop, intent)) {
    violations.push({
      planId: plan.planId,
      code: "EXPLICIT_ACTIVITY_NOT_FIRST",
      severity: "blocker",
      stopId: firstStop.poiId,
      message: `用户明确要求${explicitActivityLabel(intent)}，第一主活动必须命中对应玩法和小类，不能先安排餐饮、影院、电竞或泛化停靠。`
    });
  }

  if (
    firstStop &&
    firstPoi &&
    isStrictMealMainPoi(firstPoi) &&
    isAfterMealAlreadyEaten(intent)
  ) {
    violations.push({
      planId: plan.planId,
      code: "AFTER_MEAL_RESTAURANT_FIRST",
      severity: "blocker",
      stopId: firstStop.poiId,
      message: "用户已经表达吃过饭或饭后轻逛，餐饮类不能作为第一主停靠点。"
    });
  }

  if (
    firstStop &&
    firstPoi &&
    isStrictMealMainPoi(firstPoi) &&
    !hasExplicitMealRequest(intent) &&
    !overlapsMealWindow(firstStop)
  ) {
    violations.push({
      planId: plan.planId,
      code: "NON_MEAL_RESTAURANT_FIRST",
      severity: "blocker",
      stopId: firstStop.poiId,
      message: "用户没有明确要求吃饭，且第一站不在饭点，正餐/商场餐饮/家庭餐厅不能作为第一主停靠点。"
    });
  }

  if (
    firstStop &&
    firstPoi &&
    isStrictMealMainPoi(firstPoi) &&
    !hasExplicitMealRequest(intent) &&
    !overlapsMealWindow(firstStop) &&
    (firstStop.whyHere.includes("非饭点") && firstStop.whyHere.includes("第一位"))
  ) {
    violations.push({
      planId: plan.planId,
      code: "COPY_BEHAVIOR_MISMATCH",
      severity: "blocker",
      stopId: firstStop.poiId,
      message: "文案声称非饭点不会把餐饮放第一位，但实际第一站就是非饭点餐饮。"
    });
  }

  plan.stops.forEach((stop) => {
    const poi = getPoi(stop);
    if (!poi) return;

    if (isStrictMealMainPoi(poi) && isAfterMealAlreadyEaten(intent)) {
      violations.push({
        planId: plan.planId,
        code: "AFTER_MEAL_RESTAURANT_MAIN_STOP",
        severity: "blocker",
        stopId: stop.poiId,
        message: "饭后/已吃过语义下，正餐、食堂、食集、家庭餐厅不应进入主路线 stop。"
      });
    }

    if (
      isStrictMealMainPoi(poi) &&
      !hasExplicitMealRequest(intent) &&
      overlapsNonMealAfternoonGuard(stop)
    ) {
      violations.push({
        planId: plan.planId,
        code: "NON_MEAL_RESTAURANT_FORBIDDEN_SLOT",
        severity: "blocker",
        stopId: stop.poiId,
        message: "14:30-16:00 属于非饭点；用户没有明确要求吃饭时，正餐/商场餐饮/家庭餐厅不能作为主停靠点。"
      });
    }

    if (isSupportPoi(poi)) {
      violations.push({
        planId: plan.planId,
        code: "SERVICE_SUPPORT_IN_MAIN_STOPS",
        severity: "blocker",
        stopId: stop.poiId,
        message: "service_support 不应进入主路线 stop。"
      });
    }

    if (isMinorIntent(intent) && isAgeSensitivePoi(poi)) {
      violations.push({
        planId: plan.planId,
        code: "MINOR_UNSAFE_MAIN_STOP",
        severity: "blocker",
        stopId: stop.poiId,
        message: "未成年人或小朋友同行时，不允许酒吧、夜生活、足疗按摩、洗浴汗蒸作为主停靠点。"
      });
    }

    const minimum = getMinimumActivityDurationMinutes(poi);
    const actual = timeBlockDurationMinutes(stop.suggestedTime);
    if (actual > 0 && actual < minimum) {
      violations.push({
        planId: plan.planId,
        code: "ACTIVITY_MINIMUM_DURATION_UNDERFLOW",
        severity: durationSeverity(intent),
        stopId: stop.poiId,
        message: `${subCategoryOf(poi)} 至少需要 ${minimum} 分钟，当前时间块只有 ${actual} 分钟。`
      });
    }
  });

  const subCounts = new Map<string, string[]>();
  const lightRestStops: string[] = [];
  plan.stops.forEach((stop) => {
    const poi = getPoi(stop);
    if (!poi || isSupportPoi(poi)) return;
    const subCategory = subCategoryOf(poi);
    if (!subCategory) return;
    subCounts.set(subCategory, [...(subCounts.get(subCategory) ?? []), stop.poiId]);
    if (isLightRestSubCategory(subCategory) || isRestLoungePoi(poi)) lightRestStops.push(stop.poiId);
  });

  subCounts.forEach((stopIds, subCategory) => {
    if (stopIds.length > 1) {
      violations.push({
        planId: plan.planId,
        code: "DUPLICATE_SUBCATEGORY",
        severity: stopIds.length >= 3 ? "blocker" : "warning",
        stopId: stopIds[1],
        message: `同一方案内重复出现 ${subCategory}，会让路线显得像机械拼接。`
      });
    }
  });

  if (lightRestStops.length > 1) {
    violations.push({
      planId: plan.planId,
      code: "DUPLICATE_LIGHT_REST",
      severity: lightRestStops.length >= 3 ? "blocker" : "warning",
      stopId: lightRestStops[1],
      message: "咖啡、甜品、茶馆、轻休息类在同一方案内最多出现一次。"
    });
  }

  return violations;
}

function removeStop(plan: ActivityPlan, stopId: string) {
  return {
    ...plan,
    stops: plan.stops.filter((stop) => stop.poiId !== stopId)
  };
}

function moveStopToFront(plan: ActivityPlan, stopId: string) {
  const target = plan.stops.find((stop) => stop.poiId === stopId);
  if (!target) return plan;
  return {
    ...plan,
    stops: [target, ...plan.stops.filter((stop) => stop.poiId !== stopId)]
  };
}

function repairPlan(plan: ActivityPlan, intent: MoodIntent) {
  let repaired = plan;
  let changed = false;

  if (hasHardExplicitActivity(intent) && !explicitStopMatches(repaired.stops[0], intent)) {
    const explicitStop = repaired.stops.find((stop) => explicitStopMatches(stop, intent));
    if (explicitStop) {
      repaired = moveStopToFront(repaired, explicitStop.poiId);
      changed = true;
    }
  }

  if (intent.outdoorActivityIntent?.isOutdoorLeisure) {
    const outdoorStop = repaired.stops.find((stop) => {
      const poi = getPoi(stop);
      return Boolean(poi && isNarrowOutdoorLeisurePoi(poi));
    });
    if (outdoorStop && repaired.stops[0]?.poiId !== outdoorStop.poiId) {
      repaired = moveStopToFront(repaired, outdoorStop.poiId);
      changed = true;
    }
  }

  const firstStop = repaired.stops[0];
  const firstPoi = getPoi(firstStop);
  if (
    firstStop &&
    firstPoi &&
    isStrictMealMainPoi(firstPoi) &&
    isAfterMealAlreadyEaten(intent)
  ) {
    const replacement = repaired.stops.find((stop) => {
      const poi = getPoi(stop);
      return Boolean(poi && stop.poiId !== firstStop.poiId && !isStrictMealMainPoi(poi) && !isSupportPoi(poi));
    });
    repaired = replacement ? moveStopToFront(repaired, replacement.poiId) : removeStop(repaired, firstStop.poiId);
    changed = true;
  }

  if (
    firstStop &&
    firstPoi &&
    isStrictMealMainPoi(firstPoi) &&
    !hasExplicitMealRequest(intent) &&
    !overlapsMealWindow(firstStop)
  ) {
    const replacement = repaired.stops.find((stop) => {
      const poi = getPoi(stop);
      return Boolean(poi && stop.poiId !== firstStop.poiId && !isStrictMealMainPoi(poi) && !isSupportPoi(poi));
    });
    repaired = replacement ? moveStopToFront(repaired, replacement.poiId) : removeStop(repaired, firstStop.poiId);
    changed = true;
  }

  repaired.stops.forEach((stop) => {
    const poi = getPoi(stop);
    if (poi && isStrictMealMainPoi(poi) && isAfterMealAlreadyEaten(intent)) {
      repaired = removeStop(repaired, stop.poiId);
      changed = true;
    }
  });

  repaired.stops.forEach((stop) => {
    const poi = getPoi(stop);
    if (
      poi &&
      isStrictMealMainPoi(poi) &&
      !hasExplicitMealRequest(intent) &&
      overlapsNonMealAfternoonGuard(stop)
    ) {
      repaired = removeStop(repaired, stop.poiId);
      changed = true;
    }
  });

  repaired.stops.forEach((stop) => {
    const poi = getPoi(stop);
    if (!poi) return;
    if (isSupportPoi(poi) || (isMinorIntent(intent) && isAgeSensitivePoi(poi))) {
      repaired = removeStop(repaired, stop.poiId);
      changed = true;
    }
  });

  return changed && repaired.stops.length ? repaired : undefined;
}

export function validatePlanBeforeReturn(
  plan: ActivityPlan,
  intent: MoodIntent,
  context: PlanContext = {}
): PlanQualityGateResult {
  void context;
  const initialViolations = validatePlan(plan, intent);
  const hasInitialBlocker = initialViolations.some((violation) => violation.severity === "blocker");

  if (!hasInitialBlocker) {
    return {
      ok: true,
      violations: initialViolations
    };
  }

  const repairedPlan = repairPlan(plan, intent);
  if (!repairedPlan) {
    return {
      ok: false,
      violations: initialViolations
    };
  }

  const repairedViolations = validatePlan(repairedPlan, intent);
  const ok = !repairedViolations.some((violation) => violation.severity === "blocker");

  return {
    ok,
    violations: [...initialViolations, ...repairedViolations],
    repairedPlan: ok ? repairedPlan : undefined
  };
}

export function applyPlanQualityGateBeforeReturn(
  plans: ActivityPlan[],
  intent: MoodIntent,
  context: PlanContext = {}
): { plans: ActivityPlan[]; summary: PlanQualityGateSummary } {
  const outputPlans: ActivityPlan[] = [];
  const violations: PlanQualityGateViolation[] = [];
  const droppedPlanIds: string[] = [];
  const pendingRuleEntries: Parameters<typeof appendPendingPlannerRules>[0] = [];
  const activeRuleIds = new Set(readPlannerRuleMemory().rules.map((rule) => rule.id));
  let repaired = false;

  plans.forEach((plan) => {
    const result = validatePlanBeforeReturn(plan, intent, context);
    violations.push(...result.violations);

    if (result.ok) {
      if (result.repairedPlan) repaired = true;
      outputPlans.push(result.repairedPlan ?? plan);
    } else {
      droppedPlanIds.push(plan.planId);
      const blockers = result.violations.filter((violation) => violation.severity === "blocker");
      if (blockers.length) {
        pendingRuleEntries.push({
          failedCaseId: `runtime-${plan.planId}`,
          observedFailure: blockers.map((violation) => `${violation.code}: ${violation.message}`).join(" | "),
          suggestedRule: activeRuleIds.has("after-dinner-no-restaurant-first") && blockers.some((violation) => violation.code.startsWith("AFTER_MEAL"))
            ? "Keep afterMealIntent.alreadyEaten=true plans free of dining main stops before returning /api/plan."
            : "Tighten planQualityGate or PlanComposer so blocker violations are repaired before /api/plan returns.",
          targetModules: ["planQualityGate", "PlanComposerAgent"],
          severity: "blocker"
        });
      }
    }
  });

  appendPendingPlannerRules(pendingRuleEntries);

  return {
    plans: outputPlans.slice(0, 3),
    summary: {
      checked: true,
      violations,
      repaired,
      droppedPlans: droppedPlanIds.length,
      droppedPlanIds
    }
  };
}
