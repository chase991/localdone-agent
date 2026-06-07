import {
  defaultStartMinutes,
  formatMinutes,
  getMinimumActivityDurationMinutes
} from "../planning/timeGuards";
import {
  isMealMainPoi,
  isNarrowOutdoorLeisurePoi,
  isRestLoungePoi
} from "./scenarioRules";
import {
  hasHardExplicitActivity,
  poiMatchesExplicitActivity
} from "./explicitActivity";
import type {
  ActivityPlan,
  EvaluatedPoi,
  ExecutionAction,
  MoodIntent,
  PlanStop,
  ScoreBreakdown
} from "./types";

function unique(values: string[], limit = 8) {
  return Array.from(new Set(values.filter(Boolean))).slice(0, limit);
}

function average(values: number[]) {
  if (!values.length) return 0;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function subCategoryOf(item: EvaluatedPoi) {
  return item.poi.subCategory ?? item.poi.subcategory ?? item.poi.type ?? item.poi.category;
}

function poiText(item: EvaluatedPoi) {
  return [
    item.poi.name,
    item.poi.category,
    subCategoryOf(item),
    ...item.poi.playGroups,
    ...(item.poi.scenarioTags ?? []),
    ...(item.poi.audienceTags ?? []),
    ...(item.poi.contextTags ?? []),
    ...item.poi.tags,
    ...item.poi.suitableFor
  ].join(" ");
}

function isSupport(item: EvaluatedPoi) {
  return item.poi.isSupportService || item.poi.playGroups.includes("service_support") || item.poi.isMainActivity === false;
}

function isOutdoorSportIntent(intent: MoodIntent) {
  return Boolean(intent.outdoorActivityIntent?.isOutdoorLeisure) || /户外运动|户外活动|动一动|出去动|公园活动|公园|走走|散步|骑行|飞盘|球类|想运动|运动一下/.test(intent.rawQuery);
}

function fallbackScore(item: EvaluatedPoi, intent: MoodIntent) {
  const text = poiText(item);
  let score = item.scoreBreakdown.totalScore;

  if (hasHardExplicitActivity(intent)) {
    score += poiMatchesExplicitActivity(item.poi, intent) ? 220 : -180;
  }

  if (isOutdoorSportIntent(intent)) {
    if (item.poi.playGroups.includes("sports_active")) score += 90;
    if (item.poi.playGroups.includes("outdoor_nature")) score += 84;
    if (/户外运动|户外体育|球类运动|攀岩|飞盘|公园|轻徒步|散步|骑行|草坪/.test(text)) score += 44;
    if (/电竞|网吧|KTV|剧本杀|密室|酒吧/.test(text)) score -= 120;
  }

  if (intent.scenarioType === "parent_child" || intent.hasChild) {
    if (item.poi.playGroups.includes("family_kids") || item.poi.playGroups.includes("mall_safe_choice")) score += 80;
    if (/酒吧|夜生活|足疗|按摩|洗浴/.test(text)) score -= 160;
  }

  if (intent.energyLevel === "low") {
    if (item.poi.playGroups.includes("mall_safe_choice") || item.poi.playGroups.includes("relax_healing")) score += 60;
    if (/高体力|长步行|剧本杀|密室/.test(text)) score -= 80;
  }

  if (intent.mood.includes("rainy_day") || intent.weather === "rainy") {
    if (item.poi.playGroups.includes("mall_safe_choice") || item.poi.playGroups.includes("culture_entertainment")) score += 70;
    if (item.poi.playGroups.includes("outdoor_nature")) score -= 55;
  }

  if (isMealMainPoi(item.poi)) score -= 18;
  if (isRestLoungePoi(item.poi) && intent.energyLevel !== "low") score -= 30;

  return score;
}

function canUseMain(item: EvaluatedPoi, intent: MoodIntent) {
  if (isSupport(item)) return false;
  const text = poiText(item);
  if ((intent.hasMinor || intent.hasChild || intent.ageGroup === "minor" || intent.ageGroup === "child") && /酒吧|夜生活|足疗|按摩|洗浴|小酒馆/.test(text)) return false;
  if (hasHardExplicitActivity(intent)) return poiMatchesExplicitActivity(item.poi, intent);
  return true;
}

type FallbackStrategy = {
  id: string;
  title: string;
  description: string;
  predicate: (item: EvaluatedPoi) => boolean;
  riskNote: string;
};

function fallbackStrategies(intent: MoodIntent): FallbackStrategy[] {
  if (isOutdoorSportIntent(intent)) {
    return [
      {
        id: "outdoor-active",
        title: "户外运动方向",
        description: "优先保留户外运动、公园、骑行、飞盘或轻徒步方向。",
        predicate: (item) =>
          item.poi.playGroups.includes("outdoor_nature") ||
          isNarrowOutdoorLeisurePoi(item.poi) ||
          /户外体育|户外运动|公园|轻徒步|散步|骑行|飞盘|球类|草坪/.test(poiText(item)),
        riskNote: "户外运动如果遇到天气、体力或预约风险，优先切换到室内运动/商场稳妥备选。"
      },
      {
        id: "indoor-sport",
        title: "室内运动备选",
        description: "用室内运动馆、羽毛球馆或体育场馆兜底，降低天气影响。",
        predicate: (item) =>
          item.poi.playGroups.includes("sports_active") ||
          /羽毛球|体育场馆|运动馆|球类运动|健身|室内运动/.test(poiText(item)),
        riskNote: "室内运动仍建议提前确认场地、装备和换衣/补给需求。"
      },
      {
        id: "low-risk-social",
        title: "低强度朋友备选",
        description: "如果体力或天气不合适，改用低强度朋友活动或商场稳妥路线。",
        predicate: (item) =>
          item.poi.playGroups.includes("mall_safe_choice") ||
          item.poi.playGroups.includes("relax_healing") ||
          item.poi.playGroups.includes("culture_entertainment") ||
          /商场轻逛|茶馆|咖啡|展览|书店|公园/.test(poiText(item)),
        riskNote: "这套更保守，适合把运动强度降下来，但仍保留出门活动感。"
      }
    ];
  }

  if (intent.scenarioType === "parent_child" || intent.hasChild) {
    return [
      {
        id: "family-safe",
        title: "亲子稳妥备选",
        description: "优先保留亲子、家庭和室内稳妥地点。",
        predicate: (item) => item.poi.playGroups.includes("family_kids") || item.poi.playGroups.includes("mall_safe_choice"),
        riskNote: "亲子兜底会优先控制步行、噪音和现场等待。"
      },
      {
        id: "family-culture",
        title: "亲子轻文化备选",
        description: "用轻文化或自然教育降低踩雷概率。",
        predicate: (item) => item.poi.playGroups.includes("culture_entertainment") || item.poi.playGroups.includes("outdoor_nature"),
        riskNote: "如果孩子体力下降，及时缩短停留时间。"
      },
      {
        id: "family-rest",
        title: "家庭休息备选",
        description: "保留可坐下、可调整的低强度选择。",
        predicate: (item) => item.poi.playGroups.includes("relax_healing") || item.poi.playGroups.includes("mall_safe_choice"),
        riskNote: "这套更偏稳妥，不追求新鲜感。"
      }
    ];
  }

  return [
    {
      id: "closest-intent",
      title: "贴近意图备选",
      description: "保留最贴近原始意图的低风险方案。",
      predicate: (item) => intent.preferredPlayGroups.some((group) => item.poi.playGroups.includes(group)),
      riskNote: "主流程条件过严时，先保留一套最贴近意图的可出发路线。"
    },
    {
      id: "low-risk-indoor",
      title: "低风险稳妥备选",
      description: "用室内、商场或低风险地点兜底。",
      predicate: (item) => item.poi.playGroups.includes("mall_safe_choice") || item.poi.playGroups.includes("culture_entertainment"),
      riskNote: "这套更重视稳定性，适合天气或转场不确定时选择。"
    },
    {
      id: "different-style",
      title: "不同风格替代",
      description: "换一个玩法组，避免三套方案只是换店名。",
      predicate: (item) => item.poi.playGroups.includes("relax_healing") || item.poi.playGroups.includes("outdoor_nature") || item.poi.playGroups.includes("social_entertainment"),
      riskNote: "这套作为风格替代，方便你在现场状态变化时切换。"
    }
  ];
}

function shouldAddMealInFallback(intent: MoodIntent) {
  if (intent.afterMealIntent?.alreadyEaten) return false;
  if (/不吃饭|吃过了|吃了晚饭|晚饭后|饭后/.test(intent.rawQuery)) return false;
  return intent.mealWindow === "lunch" ||
    intent.mealWindow === "dinner" ||
    /中午.*(吃饭|找个地方吃|午餐|午饭)|午饭|午餐|晚饭|晚餐|吃点东西/.test(intent.rawQuery);
}

function pickFallbackItems(
  items: EvaluatedPoi[],
  intent: MoodIntent,
  strategy: FallbackStrategy,
  usedPlanPoiIds: Set<string>
) {
  const ranked = items
    .filter((item) => canUseMain(item, intent))
    .sort((left, right) => {
      const leftStrategyBonus = strategy.predicate(left) ? 120 : 0;
      const rightStrategyBonus = strategy.predicate(right) ? 120 : 0;
      const leftReusePenalty = usedPlanPoiIds.has(left.poi.id) ? 80 : 0;
      const rightReusePenalty = usedPlanPoiIds.has(right.poi.id) ? 80 : 0;
      return (fallbackScore(right, intent) + rightStrategyBonus - rightReusePenalty) -
        (fallbackScore(left, intent) + leftStrategyBonus - leftReusePenalty);
    });

  const selected: EvaluatedPoi[] = [];
  const usedSubs = new Set<string>();

  const push = (item?: EvaluatedPoi) => {
    if (!item) return;
    const sub = subCategoryOf(item);
    if (selected.some((selectedItem) => selectedItem.poi.id === item.poi.id)) return;
    if (usedSubs.has(sub) && selected.length > 0) return;
    selected.push(item);
    usedSubs.add(sub);
  };

  if (hasHardExplicitActivity(intent)) {
    push(ranked.find((item) => poiMatchesExplicitActivity(item.poi, intent)));
  } else {
    push(ranked.find(strategy.predicate));
    if (shouldAddMealInFallback(intent)) {
      push(ranked.find((item) => isMealMainPoi(item.poi)));
    }
  }

  const maxStops =
    isOutdoorSportIntent(intent) && !["lunch", "dinner"].includes(intent.mealWindow ?? "") && !intent.mealThenLeisureIntent?.shouldArrangeMeal
      ? 1
      : intent.energyLevel === "low"
        ? 2
        : 3;

  ranked.forEach((item) => {
    if (selected.length < maxStops && !isMealMainPoi(item.poi)) push(item);
  });

  ranked.forEach((item) => {
    if (selected.length < Math.min(2, maxStops)) push(item);
  });

  return selected.slice(0, maxStops);
}

function mergeBreakdown(items: EvaluatedPoi[]): ScoreBreakdown {
  const first = items[0]?.scoreBreakdown;
  const averageField = (field: keyof ScoreBreakdown) =>
    average(items.map((item) => Number(item.scoreBreakdown[field]) || 0));

  return {
    intentFitScore: averageField("intentFitScore"),
    scenarioFitScore: averageField("scenarioFitScore"),
    mobilityScore: averageField("mobilityScore"),
    reviewSignalScore: averageField("reviewSignalScore"),
    executionReadinessScore: averageField("executionReadinessScore"),
    comfortScore: averageField("comfortScore"),
    childSuitabilityScore: average(items.map((item) => item.scoreBreakdown.childSuitabilityScore ?? 0)),
    riskPenalty: averageField("riskPenalty"),
    noveltyScore: averageField("noveltyScore"),
    totalScore: Math.max(58, averageField("totalScore")),
    scoringConfigVersion: first?.scoringConfigVersion ?? "fallback",
    scoringProfile: first?.scoringProfile ?? "fallback_no_empty",
    appliedWeights: first?.appliedWeights ?? {},
    reviewScore: averageField("reviewScore"),
    executionScore: averageField("executionScore"),
    routeCoherenceScore: averageField("routeCoherenceScore")
  };
}

function buildStop(item: EvaluatedPoi, start: number, intent: MoodIntent): PlanStop {
  const duration = getMinimumActivityDurationMinutes(item.poi);
  const end = start + duration;
  const text = poiText(item);
  const riskTips = unique([
    item.poi.playGroups.includes("outdoor_nature") ? "户外活动受天气和体力影响，如果下雨或太热，直接切室内备选；带长辈时注意厕所、停车、遮阴和坐下休息。" : "",
    item.poi.playGroups.includes("sports_active") ? "运动类地点建议提前确认预约、装备和换衣/补给需求。" : "",
    item.poi.reservationRequired ? "建议出发前确认预约或场地余位。" : "",
    /(停车|自驾)/.test(text) ? "自驾时注意停车压力，必要时改用地铁或打车接驳。" : "",
    ...item.reviewSignal.riskSignals.slice(0, 2)
  ], 4);

  return {
    poiId: item.poi.id,
    name: item.poi.name,
    type: item.poi.category,
    district: item.poi.district,
    suggestedTime: `${formatMinutes(start)}-${formatMinutes(end)}`,
    rating: item.poi.rating,
    reviewCount: item.poi.reviewCount,
    whyHere: unique([
      isOutdoorSportIntent(intent) ? "按户外运动意图兜底保留" : "作为低风险可出发备选",
      ...item.matchedReasons,
      ...item.reviewSignal.highlightSignals
    ], 3).join("，"),
    reviewSignals: item.reviewSignal.highlightSignals.slice(0, 3),
    riskTips,
    contextSignals: item.contextSignals,
    contextPayload: {
      map: item.mapContext,
      weather: item.weatherContext,
      availability: item.availabilityContext
    },
    executionHint: item.poi.reservationRequired ? "建议先确认预约或场地状态" : "可直接前往，出发前确认现场状态"
  };
}

function startMinutes(intent: MoodIntent) {
  if (intent.timePreference === "custom" && intent.customStartTime) {
    const [hours, minutes] = intent.customStartTime.split(":").map(Number);
    if (Number.isFinite(hours) && Number.isFinite(minutes)) return hours * 60 + minutes;
  }
  return defaultStartMinutes(intent.timePreference === "unknown" ? "afternoon" : intent.timePreference);
}

function buildActions(items: EvaluatedPoi[]): ExecutionAction[] {
  const actions: ExecutionAction[] = [];
  const reservable = items.find((item) => item.poi.reservationRequired);
  if (reservable) actions.push({ type: "reserve", target: reservable.poi.name, status: "mock_ready" });
  actions.push({ type: "send_message", target: "group", status: "mock_ready" });
  actions.push({ type: "set_reminder", target: "departure_time", status: "mock_ready" });
  return actions;
}

function singleBbqRiskNote(intent: MoodIntent) {
  if (intent.scenarioType === "solo" && /烧烤/.test(intent.rawQuery)) {
    return "单人烧烤通常有多人、食材套餐和人数门槛风险，所以优先给单人友好的替代点。";
  }
  return "";
}

function buildFallbackPlan(
  selected: EvaluatedPoi[],
  intent: MoodIntent,
  strategy: FallbackStrategy,
  index: number
): ActivityPlan | undefined {
  if (!selected.length) return undefined;

  let cursor = startMinutes(intent);
  const stops = selected.map((item, stopIndex) => {
    if (stopIndex > 0) cursor += 18;
    const stop = buildStop(item, cursor, intent);
    cursor += getMinimumActivityDurationMinutes(item.poi);
    return stop;
  });

  const riskWarnings = unique([
    `Fallback diversification：${strategy.description}`,
    strategy.riskNote,
    singleBbqRiskNote(intent),
    ...stops.flatMap((stop) => stop.riskTips)
  ], 5);

  return {
    planId: `plan_fallback_${index + 1}`,
    title: strategy.title,
    summary: strategy.description,
    bestFor: unique([
      strategy.title,
      ...selected.flatMap((item) => item.poi.playGroups)
    ], 5),
    estimatedCostPerPerson: Math.round(average(selected.map((item) => item.poi.avgCost ?? 80))),
    estimatedDurationMinutes: Math.max(90, cursor - startMinutes(intent)),
    stops,
    whyThisPlan: [
      "主流程规则过滤后，用不同策略补齐可选择方案。",
      "软偏好只做降分，不直接让普通请求变成空结果。"
    ],
    riskWarnings,
    fallbacks: selected.slice(1).map((item) => item.poi.name),
    executionActions: buildActions(selected),
    scoreBreakdown: mergeBreakdown(selected)
  };
}

export function fallbackPlannerAgent(items: EvaluatedPoi[], intent: MoodIntent): { plans: ActivityPlan[]; globalIssues: string[] } {
  const globalIssues: string[] = [];
  const usedPlanPoiIds = new Set<string>();
  const plans: ActivityPlan[] = [];

  for (const strategy of fallbackStrategies(intent)) {
    const selected = pickFallbackItems(items, intent, strategy, usedPlanPoiIds);
    if (!selected.length) continue;

    if (hasHardExplicitActivity(intent) && !selected.some((item) => poiMatchesExplicitActivity(item.poi, intent))) {
      globalIssues.push("当前沙盒缺少对应地点，未用无关地点冒充明确活动。");
      continue;
    }

    const plan = buildFallbackPlan(selected, intent, strategy, plans.length);
    if (!plan) continue;
    plans.push(plan);
    selected.forEach((item) => usedPlanPoiIds.add(item.poi.id));
    if (plans.length >= 3) break;
  }

  if (!plans.length) {
    return {
      plans: [],
      globalIssues: ["当前沙盒没有可安全兜底的主活动地点。"]
    };
  }

  if (plans.length < 3) {
    globalIssues.push(`Fallback diversification 只补齐 ${plans.length} 套：候选受 hard safety guard 或数据覆盖限制。`);
  }

  return { plans, globalIssues };
}
