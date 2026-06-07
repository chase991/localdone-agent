import { getLlmProvider, getLlmStatus } from "../llm/provider";
import { getBestRoute } from "../maps/mapService";
import type { MapRouteContext } from "../maps/types";
import {
  activityDurationPenalty,
  activityDurationRiskNote,
  defaultStartMinutes,
  formatMinutes,
  getMinimumActivityDurationMinutes
} from "../planning/timeGuards";
import {
  computeChildSuitabilityScore,
  hasChildActivityValue,
  isParentBreakOnlyPoi,
  isParentChildIntent
} from "./childSuitability";
import {
  explicitActivityLabel,
  hasHardExplicitActivity,
  isSwimmingPoi,
  poiMatchesExplicitActivity
} from "./explicitActivity";
import {
  cafeDessertTimingPenalty,
  familyKidsAdultMismatchPenalty,
  friendScenarioPenalty,
  isCafeDessertPoi,
  isFriendsIntent,
  isMealMainPoi,
  isRestLoungePoi,
  isLongImmersivePoi,
  hasExplicitImmersiveIntent,
  hasExplicitSportsIntent,
  mealWindowActive,
  minorSafetyPenalty,
  nonMealRestaurantPenalty,
  restLoungePlacementPenalty,
  shouldPrioritizeMeal,
  isNarrowOutdoorLeisurePoi,
  outdoorActivityBonus,
  outdoorActivityPenalty
} from "./scenarioRules";
import type {
  ActivityPlan,
  EvaluatedPoi,
  ExecutionAction,
  MoodIntent,
  PlanStop,
  ScoreBreakdown
} from "./types";

type PlanPolishResult = {
  plans: ActivityPlan[];
  llmUsed: boolean;
  fallbackReason?: string;
};

type LlmPlanPatch = Array<{
  planId: string;
  title?: string;
  summary?: string;
  whyThisPlan?: string[];
  stops?: Array<{
    poiId: string;
    whyHere?: string;
    executionHint?: string;
  }>;
}>;

function unique(values: string[], limit = 8) {
  return Array.from(new Set(values.filter(Boolean))).slice(0, limit);
}

function average(values: number[]) {
  if (!values.length) return 0;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function hasAny(values: string[], keywords: string[]) {
  const text = values.join(" ");
  return keywords.some((keyword) => text.includes(keyword));
}

function bufferMinutesForIntent(intent: MoodIntent) {
  if (isParentChildIntent(intent) || intent.hasElder || intent.ageGroup === "elder" || intent.energyLevel === "low") {
    return 15;
  }
  return 12;
}

function startMinutesForIntent(intent: MoodIntent) {
  if (intent.timePreference === "custom" && intent.customStartTime) {
    const [hours, minutes] = intent.customStartTime.split(":").map(Number);
    if (Number.isFinite(hours) && Number.isFinite(minutes)) return hours * 60 + minutes;
  }

  if (intent.outdoorActivityIntent?.timePreference === "morning_to_evening" || intent.timePreference === "morning_to_evening") return 9 * 60;

  if (intent.afterMealIntent?.alreadyEaten) {
    if (intent.afterMealIntent.meal === "dinner") return 19 * 60 + 30;
    if (intent.afterMealIntent.meal === "lunch") return 13 * 60 + 30;
  }

  return defaultStartMinutes(intent.timePreference);
}

function isExtendedFriendsAfternoonRoute(intent: MoodIntent) {
  return (
    isFriendsIntent(intent) &&
    !intent.afterMealIntent?.alreadyEaten &&
    !intent.noMeal &&
    intent.mealWindow === "dinner" &&
    (intent.timePreference === "afternoon" || intent.timePreference === "afternoon_to_evening" || intent.timePreference === "unknown") &&
    typeof intent.durationHours !== "number" &&
    /周日|周末|休息日|朋友|玩玩|出去玩|找个地方|地方玩/.test(intent.rawQuery)
  );
}

function mealWindowStartMinutes(intent: MoodIntent) {
  if (intent.mealWindow === "lunch") return 11 * 60 + 30;
  if (intent.mealWindow === "dinner") return 17 * 60;
  return undefined;
}

function mealWindowEndMinutes(intent: MoodIntent) {
  if (intent.mealWindow === "lunch") return 13 * 60 + 30;
  if (intent.mealWindow === "dinner") return 19 * 60;
  return undefined;
}

function mealStartForScheduledItem(item: EvaluatedPoi, index: number, currentItems: EvaluatedPoi[], intent: MoodIntent) {
  if (!isMealMainPoi(item.poi) || intent.afterMealIntent?.alreadyEaten) return undefined;
  if (intent.outdoorActivityIntent?.timePreference === "morning_to_evening" || intent.timePreference === "morning_to_evening") {
    const previousMealCount = currentItems.slice(0, index).filter((candidate) => isMealMainPoi(candidate.poi)).length;
    return previousMealCount === 0 ? 11 * 60 + 30 : 17 * 60;
  }
  return mealWindowStartMinutes(intent);
}

function mealEndForScheduledItem(item: EvaluatedPoi, index: number, currentItems: EvaluatedPoi[], intent: MoodIntent) {
  if (!isMealMainPoi(item.poi) || intent.afterMealIntent?.alreadyEaten) return undefined;
  if (intent.outdoorActivityIntent?.timePreference === "morning_to_evening" || intent.timePreference === "morning_to_evening") {
    const previousMealCount = currentItems.slice(0, index).filter((candidate) => isMealMainPoi(candidate.poi)).length;
    return previousMealCount === 0 ? 13 * 60 + 30 : 19 * 60;
  }
  return mealWindowEndMinutes(intent);
}

function timeWindowBudgetMinutes(intent: MoodIntent) {
  if (typeof intent.durationHours === "number" && Number.isFinite(intent.durationHours)) {
    return Math.max(30, Math.round(intent.durationHours * 60));
  }

  if (intent.timePreference === "custom" && intent.customStartTime && intent.customEndTime) {
    const [startHours, startMinutes] = intent.customStartTime.split(":").map(Number);
    const [endHours, endMinutes] = intent.customEndTime.split(":").map(Number);
    if (Number.isFinite(startHours) && Number.isFinite(startMinutes) && Number.isFinite(endHours) && Number.isFinite(endMinutes)) {
      const start = startHours * 60 + startMinutes;
      const end = endHours * 60 + endMinutes;
      return Math.max(90, end >= start ? end - start : end + 24 * 60 - start);
    }
  }

  if (intent.outdoorActivityIntent?.timePreference === "morning_to_evening" || intent.timePreference === "morning_to_evening") return 720;
  if (intent.mealThenLeisureIntent?.shouldArrangeMeal) return 390;
  if (isExtendedFriendsAfternoonRoute(intent) || intent.timePreference === "afternoon_to_evening") return 450;
  if (intent.timePreference === "late_afternoon") return 300;
  if (intent.timePreference === "night") return 210;
  if (intent.timePreference === "evening") return 240;
  return 270;
}

function routeRiskNote(route: MapRouteContext, fromName: string, toName: string) {
  const notes = [
    `从${fromName}到${toName}预计约 ${route.durationMins} 分钟`,
    route.walkingMeters > 0 ? `步行约 ${route.walkingMeters} 米` : "",
    route.transfers > 0 ? `需 ${route.transfers} 次换乘` : "",
    route.congestionLevel === "high" ? "当前时段转场拥挤，建议预留缓冲" : "",
    route.weatherRisk === "high" ? "天气会放大转场不适，优先短接驳" : ""
  ].filter(Boolean);

  return `${notes.join("，")}。`;
}

type RouteAwareSchedule = {
  items: EvaluatedPoi[];
  slots: string[];
  routeContexts: Array<MapRouteContext | undefined>;
  routeNotes: string[];
  totalDurationMinutes: number;
  bufferMins: number;
};

function buildRouteAwareSchedule(items: EvaluatedPoi[], intent: MoodIntent): RouteAwareSchedule {
  const budget = timeWindowBudgetMinutes(intent);
  const bufferMins = bufferMinutesForIntent(intent);

  function schedule(currentItems: EvaluatedPoi[]): RouteAwareSchedule {
    let cursor = startMinutesForIntent(intent);
    const baseStart = cursor;
    const slots: string[] = [];
    const routeContexts: Array<MapRouteContext | undefined> = [];
    const routeNotes: string[] = [];

    currentItems.forEach((item, index) => {
      if (index > 0) {
        const previous = currentItems[index - 1];
        const route = getBestRoute(previous.poi, item.poi, {
          timeWindow: intent.timePreference,
          currentDay: intent.rawQuery.includes("周日") ? "Sunday" : undefined
        });
        routeContexts[index] = route;
        cursor += route.durationMins + bufferMins;
        routeNotes[index] = routeRiskNote(route, previous.poi.name, item.poi.name);
      }

      const mealStart = mealStartForScheduledItem(item, index, currentItems, intent);
      if (mealStart && isMealMainPoi(item.poi) && !intent.afterMealIntent?.alreadyEaten && cursor < mealStart) {
        cursor = mealStart;
      }

      const mealEnd = mealEndForScheduledItem(item, index, currentItems, intent);
      if (
        mealEnd &&
        (isExtendedFriendsAfternoonRoute(intent) || intent.outdoorActivityIntent?.timePreference === "morning_to_evening" || intent.timePreference === "morning_to_evening") &&
        index > 0 &&
        isMealMainPoi(currentItems[index - 1].poi) &&
        !isMealMainPoi(item.poi) &&
        cursor < mealEnd
      ) {
        cursor = mealEnd;
      }

      const start = cursor;
      const end = start + getMinimumActivityDurationMinutes(item.poi);
      slots[index] = `${formatMinutes(start)}-${formatMinutes(end)}`;
      cursor = end;
    });

    return {
      items: currentItems,
      slots,
      routeContexts,
      routeNotes,
      totalDurationMinutes: Math.max(0, cursor - baseStart),
      bufferMins
    };
  }

  let current = [...items];
  let result = schedule(current);

  while (result.totalDurationMinutes > budget && current.length > 1) {
    current = current.slice(0, -1);
    result = schedule(current);
  }

  return result;
}

function mergeBreakdown(items: EvaluatedPoi[]): ScoreBreakdown {
  const first = items[0]?.scoreBreakdown;
  const appliedWeights = first?.appliedWeights ?? {};

  return {
    intentFitScore: average(items.map((item) => item.scoreBreakdown.intentFitScore)),
    scenarioFitScore: average(items.map((item) => item.scoreBreakdown.scenarioFitScore)),
    mobilityScore: average(items.map((item) => item.scoreBreakdown.mobilityScore)),
    reviewSignalScore: average(items.map((item) => item.scoreBreakdown.reviewSignalScore)),
    executionReadinessScore: average(items.map((item) => item.scoreBreakdown.executionReadinessScore)),
    comfortScore: average(items.map((item) => item.scoreBreakdown.comfortScore)),
    childSuitabilityScore: average(items.map((item) => item.scoreBreakdown.childSuitabilityScore ?? 0)),
    riskPenalty: average(items.map((item) => item.scoreBreakdown.riskPenalty)),
    noveltyScore: average(items.map((item) => item.scoreBreakdown.noveltyScore)),
    totalScore: average(items.map((item) => item.scoreBreakdown.totalScore)),
    scoringConfigVersion: first?.scoringConfigVersion ?? "unknown",
    scoringProfile: first?.scoringProfile ?? "base",
    appliedWeights,
    reviewScore: average(items.map((item) => item.scoreBreakdown.reviewScore)),
    executionScore: average(items.map((item) => item.scoreBreakdown.executionScore)),
    routeCoherenceScore: average(items.map((item) => item.scoreBreakdown.routeCoherenceScore))
  };
}

function executionHint(item: EvaluatedPoi) {
  if (item.poi.reservationRequired && item.availability) {
    return "建议提前预约，当前 mock 可查余位";
  }

  if (item.poi.reservationRequired) {
    return "建议先确认预约或票务";
  }

  if (item.poi.crowdLevelBase === "high") {
    return "可直接前往，但建议错峰";
  }

  return "可直接前往";
}

function canMealPrecedeHardExplicitActivity(intent: MoodIntent) {
  if (!hasHardExplicitActivity(intent)) return true;
  if (mealWindowActive(intent)) return true;

  return /(先|先去).*(吃饭|用餐|聚餐|午饭|晚饭|晚餐|午餐)/.test(intent.rawQuery) ||
    /(吃饭|用餐|聚餐|午饭|晚饭|晚餐|午餐)后/.test(intent.rawQuery);
}

function swimmingPrepRecoveryRisk(item: EvaluatedPoi) {
  if (!isSwimmingPoi(item.poi)) return "";

  return "游泳前确认泳道开放和预约状态，带泳衣泳帽、拖鞋/毛巾；现场还要预留储物柜、冲澡换衣、吹头发和收拾时间。";
}

function startMinutesFromSuggestedTime(suggestedTime: string): number {
  const [start] = suggestedTime.split("-");
  const match = start?.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return Number.MAX_SAFE_INTEGER;
  return Number(match[1]) * 60 + Number(match[2]);
}

function sortStopsBySuggestedTime<T extends { suggestedTime: string }>(stops: T[]): T[] {
  return [...stops].sort((left, right) => startMinutesFromSuggestedTime(left.suggestedTime) - startMinutesFromSuggestedTime(right.suggestedTime));
}

function buildStop(
  item: EvaluatedPoi,
  suggestedTime: string,
  intent: MoodIntent,
  routeNote = "",
  routeContext?: MapRouteContext
): PlanStop {
  const durationRisk = activityDurationRiskNote(item.poi, intent);

  return {
    poiId: item.poi.id,
    name: item.poi.name,
    type: item.poi.category,
    district: item.poi.district,
    suggestedTime,
    rating: item.poi.rating,
    reviewCount: item.poi.reviewCount,
    whyHere: unique([...item.matchedReasons, ...item.reviewSignal.highlightSignals], 3).join("，"),
    reviewSignals: item.reviewSignal.highlightSignals.slice(0, 4),
    riskTips: unique([
      durationRisk,
      swimmingPrepRecoveryRisk(item),
      ...item.reviewSignal.riskSignals,
      ...item.trafficEvents.map((event) => event.message),
      ...(item.mapContext?.routeNotes ?? []),
      ...(item.weatherContext?.weatherRiskNotes ?? []),
      ...(item.availabilityContext?.notes ?? []),
      routeNote
    ], 5),
    contextSignals: item.contextSignals,
    contextPayload: {
      map: routeContext ?? item.mapContext,
      weather: item.weatherContext,
      availability: item.availabilityContext
    },
    executionHint: executionHint(item)
  };
}

function titleFor(district: string, intent: MoodIntent, index: number) {
  if (isParentChildIntent(intent)) {
    return ["稳妥室内亲子版", "自然教育半日版", "低体力家庭轻松版"][index] ?? `${district}亲子半日线`;
  }

  if (intent.constraints.includes("别冷场")) return `${district}不冷场朋友局`;
  if (intent.mood.includes("relax")) return `${district}轻松放松线`;
  if (intent.mood.includes("culture")) return `${district}文化逛展线`;
  if (index === 1) return `${district}稳妥热闹线`;
  return `${district}周末探索线`;
}

function summaryFor(intent: MoodIntent) {
  if (isParentChildIntent(intent)) {
    return "适合带小朋友半日出门，优先减少走路、排队和噪音，把休息点也放进路线里。";
  }

  if (intent.constraints.includes("别冷场")) {
    return "适合想热闹、有话题、边走边玩的朋友局。";
  }

  if (intent.energyLevel === "low") {
    return "适合不想太累、需要轻松转场的放松行程。";
  }

  return "适合用半天时间体验片区代表性玩法。";
}

function buildActions(items: EvaluatedPoi[]): ExecutionAction[] {
  const actions: ExecutionAction[] = [];
  const reservable = items.find((item) => item.poi.reservationRequired);

  if (reservable) {
    actions.push({
      type: reservable.poi.category.includes("演出") ? "buy_ticket" : "reserve",
      target: reservable.poi.name,
      status: "mock_ready"
    });
  }

  actions.push({
    type: "send_message",
    target: "group",
    status: "mock_ready"
  });

  actions.push({
    type: "set_reminder",
    target: "departure_time",
    status: "mock_ready"
  });

  return actions;
}

function groupByDistrict(items: EvaluatedPoi[]) {
  const groups = new Map<string, EvaluatedPoi[]>();

  items.forEach((item) => {
    groups.set(item.poi.district, [...(groups.get(item.poi.district) ?? []), item]);
  });

  return Array.from(groups.entries())
    .map(([district, pois]) => ({
      district,
      pois: pois.sort((a, b) => b.scoreBreakdown.totalScore - a.scoreBreakdown.totalScore),
      score: average(pois.slice(0, 4).map((item) => item.scoreBreakdown.totalScore))
    }))
    .sort((a, b) => b.score - a.score);
}

type PlanArchetype = {
  id: string;
  title: string;
  districts: string[];
  categories: string[];
  include: string[];
  avoid: string[];
};

function planArchetypes(intent: MoodIntent): PlanArchetype[] {
  if (intent.outdoorActivityIntent?.isOutdoorLeisure) {
    return [
      {
        id: "elder-outdoor-day",
        title: "低强度户外一日",
        districts: ["绿港区", "静北区"],
        categories: ["户外放松", "餐饮与休息", "放松疗愈"],
        include: ["公园", "露营", "草坪", "湖边", "采摘", "生态", "自然", "轻徒步", "长辈", "遮阴", "厕所", "停车"],
        avoid: ["KTV", "电竞", "剧本杀", "密室", "高体力", "夜生活"]
      },
      {
        id: "outdoor-picnic-rest",
        title: "户外活动加休息补给",
        districts: ["绿港区", "静北区", "环屿商圈"],
        categories: ["户外放松", "餐饮与休息", "放松疗愈", "商场稳妥"],
        include: ["烧烤", "野餐", "营地", "家庭", "休息", "茶", "轻餐", "晚餐"],
        avoid: ["强互动", "长时沉浸", "吵", "运动装备"]
      },
      {
        id: "outdoor-light-return",
        title: "自然轻走后回程",
        districts: ["绿港区", "静北区"],
        categories: ["户外放松", "文化体验", "餐饮与休息"],
        include: ["散步", "湖边", "自然观察", "低强度", "长辈友好", "晚饭"],
        avoid: ["密室", "桌游", "KTV", "小酒馆", "电竞"]
      }
    ];
  }

  if (intent.afterMealIntent?.alreadyEaten) {
    return [
      {
        id: "after-meal-mall-walk",
        title: "饭后轻逛",
        districts: ["环屿商圈", "霓巷区", "静北区"],
        categories: ["商场稳妥", "文化体验", "放松疗愈"],
        include: ["商场", "轻购物", "室内", "逛街", "低强度", "安静"],
        avoid: ["正餐", "食集", "食堂", "剧本杀", "密室", "高体力", "运动"]
      },
      {
        id: "after-meal-park-walk",
        title: "饭后走走",
        districts: ["绿港区", "静北区", "环屿商圈"],
        categories: ["户外放松", "放松疗愈", "文化体验"],
        include: ["公园", "步道", "湖", "散步", "茶", "低强度"],
        avoid: ["正餐", "长时沉浸", "高体力", "停车压力"]
      },
      {
        id: "after-meal-relax-culture",
        title: "饭后坐坐看看",
        districts: ["静北区", "环屿商圈", "铸光区"],
        categories: ["放松疗愈", "文化体验", "商场稳妥"],
        include: ["茶", "甜品", "书店", "快闪", "展览", "安静"],
        avoid: ["正餐", "剧本杀", "密室", "运动"]
      }
    ];
  }

  if (hasHardExplicitActivity(intent)) {
    const label = explicitActivityLabel(intent);
    const requiredSubCategories = intent.explicitActivityIntent?.requiredSubCategories ?? [];

    return [
      {
        id: "explicit-activity-primary",
        title: `${label}优先安排`,
        districts: [],
        categories: [],
        include: [label, ...requiredSubCategories],
        avoid: ["泛化替代", "餐厅冒充", "电竞冒充运动"]
      },
      {
        id: "explicit-activity-with-buffer",
        title: `${label}后留一点缓冲`,
        districts: [],
        categories: [],
        include: [label, ...requiredSubCategories, "预约", "短步行", "室内"],
        avoid: ["不符合明确活动", "长距离步行"]
      },
      {
        id: "explicit-activity-stable",
        title: `${label}稳妥备选线`,
        districts: [],
        categories: [],
        include: [label, ...requiredSubCategories, "可预约", "稳定"],
        avoid: ["泛娱乐", "成人休闲替代"]
      }
    ];
  }

  if (isParentChildIntent(intent)) {
    return [
      {
        id: "indoor-family",
        title: "稳妥室内亲子版",
        districts: ["环屿商圈", "北环区", "静北区"],
        categories: ["家庭亲子", "餐饮与休息", "文化体验"],
        include: ["亲子", "孩子", "家庭", "室内", "商圈", "雨天", "低龄儿童", "滑梯", "沙池"],
        avoid: ["Live", "KTV", "酒", "密室", "夜生活", "声学环境偏吵", "咖啡", "慢坐", "足疗", "寄存"]
      },
      {
        id: "nature-education",
        title: "自然教育半日版",
        districts: ["绿港区", "静北区"],
        categories: ["户外放松", "家庭亲子", "餐饮与休息"],
        include: ["自然", "湖畔", "亲子", "动物", "低能量"],
        avoid: intent.mood.includes("rainy_day") || intent.energyLevel === "low" ? ["户外排队", "天气敏感", "转场时间长", "咖啡", "慢坐"] : ["KTV", "酒", "夜生活"]
      },
      {
        id: "low-energy-family",
        title: "低体力家庭轻松版",
        districts: ["静北区", "环屿商圈", "北环区"],
        categories: ["餐饮与休息", "文化体验", "家庭亲子"],
        include: ["座位舒适", "安静", "茶", "亲子", "低能量", "室内连通"],
        avoid: ["长距离步行", "停车压力极高", "声学环境偏吵", "高峰拥挤", "咖啡", "慢坐", "足疗"]
      }
    ];
  }

  if (intent.scenarioType === "low_energy") {
    return [
      { id: "quiet-sit", title: "安静坐坐", districts: ["静北区", "环屿商圈"], categories: ["餐饮与休息", "文化体验"], include: ["安静", "茶", "座位舒适"], avoid: ["声学环境偏吵", "夜生活"] },
      { id: "few-transfer", title: "少转场", districts: ["环屿商圈", "静北区"], categories: ["餐饮与休息", "家庭亲子"], include: ["室内连通", "低能量"], avoid: ["长距离步行"] },
      { id: "low-noise", title: "低噪声", districts: ["静北区", "环屿商圈"], categories: ["文化体验", "餐饮与休息"], include: ["安静", "文化"], avoid: ["KTV", "Live", "酒"] }
    ];
  }

  if (intent.mood.includes("sports")) {
    return [
      { id: "sports-main", title: "运动释放", districts: ["北环区", "创研区", "环屿商圈"], categories: ["运动恢复"], include: ["羽毛球", "运动", "健身", "球馆", "篮球", "攀岩", "飞盘"], avoid: ["电竞", "网吧", "KTV", "桌游", "剧本", "密室"] },
      { id: "sports-light", title: "轻运动后缓冲", districts: ["北环区", "创研区", "环屿商圈"], categories: ["运动恢复", "放松疗愈"], include: ["运动", "预约", "装备", "茶", "放松"], avoid: ["电竞", "网吧", "夜生活"] },
      { id: "sports-indoor", title: "室内运动备选", districts: ["北环区", "环屿商圈"], categories: ["运动恢复", "商场稳妥"], include: ["室内", "运动", "场馆"], avoid: ["电竞", "KTV", "桌游"] }
    ];
  }

  if (intent.scenarioType === "traveler") {
    return [
      { id: "city-first", title: "半日城市初体验", districts: ["铸光区", "环屿商圈"], categories: ["文化体验", "餐饮与休息"], include: ["文化", "文创", "城市"], avoid: ["长距离步行"] },
      { id: "transit-friendly", title: "交通友好", districts: ["东门枢纽", "环屿商圈"], categories: ["出行衔接", "餐饮与休息"], include: ["交通", "行李", "室内"], avoid: ["停车压力"] },
      { id: "special-not-rush", title: "特色但不赶", districts: ["铸光区", "静北区"], categories: ["文化体验", "餐饮与休息"], include: ["展览", "茶", "文化"], avoid: ["排队久"] }
    ];
  }

  return [
    { id: "lively-friends", title: "热闹朋友局", districts: ["霓巷区", "铸光区"], categories: ["社交娱乐", "餐饮与休息"], include: ["朋友", "热闹", "不冷场"], avoid: ["长辈", "安静"] },
    { id: "low-budget", title: "低预算不冷场", districts: ["霓巷区", "北环区"], categories: ["餐饮与休息", "社交娱乐"], include: ["低预算", "朋友", "小吃"], avoid: ["高预算"] },
    { id: "rainy-indoor", title: "雨天室内", districts: ["环屿商圈", "北环区"], categories: ["餐饮与休息", "社交娱乐", "文化体验"], include: ["室内", "雨天", "商圈"], avoid: ["户外", "天气敏感"] }
  ];
}

function archetypeScore(item: EvaluatedPoi, archetype: PlanArchetype, usedPoiIds: Set<string>, usedDistricts: Set<string>, usedCategories: Set<string>) {
  const signals = [
    item.poi.name,
    item.poi.district,
    item.poi.category,
    item.poi.subCategory ?? "",
    item.poi.subcategory ?? "",
    item.poi.type ?? "",
    ...item.poi.tags,
    ...item.poi.playGroups,
    ...(item.poi.scenarioTags ?? []),
    ...(item.poi.audienceTags ?? []),
    ...(item.poi.contextTags ?? []),
    ...item.poi.suitableFor,
    ...(item.poi.factualReviewSignals?.pros ?? []),
    ...(item.poi.factualReviewSignals?.hiddenFriction ?? [])
  ];
  let score = item.scoreBreakdown.totalScore;
  const childSuitability = computeChildSuitabilityScore(item.poi);

  if (archetype.districts.includes(item.poi.district)) score += 18;
  if (archetype.categories.includes(item.poi.category)) score += 14;
  if (hasAny(signals, archetype.include)) score += 12;
  if (hasAny(signals, archetype.avoid)) score -= 24;
  if (usedPoiIds.has(item.poi.id)) score -= 100;
  if (usedDistricts.has(item.poi.district)) score -= 14;
  if (usedCategories.has(item.poi.category)) score -= 8;
  if (childSuitability.childSuitabilityScore) score += childSuitability.childSuitabilityScore * 0.25;

  return score;
}

function primaryPlayGroup(item: EvaluatedPoi) {
  return item.poi.playGroups.find((group) => group.includes("_")) ?? item.poi.playGroups[0] ?? item.poi.category;
}

function subCategoryOf(item: EvaluatedPoi) {
  return item.poi.subCategory ?? item.poi.subcategory ?? item.poi.type ?? item.poi.category;
}

function isLightRestPoi(item: EvaluatedPoi) {
  const subCategory = subCategoryOf(item);
  return isCafeDessertPoi(item.poi) || isRestLoungePoi(item.poi) || ["茶馆", "咖啡/甜品低强度休息", "甜品咖啡", "商场轻逛"].includes(subCategory);
}

function isMealOrRestSupplement(item: EvaluatedPoi) {
  return isMealMainPoi(item.poi) || isLightRestPoi(item);
}

function itemText(item: EvaluatedPoi) {
  return [
    item.poi.name,
    item.poi.category,
    item.poi.subCategory ?? "",
    item.poi.subcategory ?? "",
    item.poi.type ?? "",
    ...item.poi.playGroups,
    ...item.poi.tags,
    ...(item.poi.scenarioTags ?? []),
    ...(item.poi.contextTags ?? []),
    ...item.poi.suitableFor,
    ...(item.poi.factualReviewSignals?.pros ?? [])
  ].join(" ");
}

function isOutdoorLeisurePreferredItem(item: EvaluatedPoi, intent: MoodIntent) {
  if (!intent.outdoorActivityIntent?.isOutdoorLeisure) return false;
  const text = itemText(item);
  const hasOutdoorSportSignal = /户外运动|动一动|想运动|骑行|飞盘|球类|公园活动/.test(intent.rawQuery);
  if (hasOutdoorSportSignal) {
    return (
      isNarrowOutdoorLeisurePoi(item.poi) ||
      item.poi.playGroups.includes("outdoor_nature") ||
      item.poi.playGroups.includes("sports_active") ||
      hasAny([text], ["户外体育", "轻运动", "骑行", "飞盘", "球类", "公园", "散步"])
    );
  }
  return isNarrowOutdoorLeisurePoi(item.poi);
}

function isOutdoorSupportItem(item: EvaluatedPoi, intent: MoodIntent) {
  if (!intent.outdoorActivityIntent?.isOutdoorLeisure) return false;
  if (isMealMainPoi(item.poi) && intent.outdoorActivityIntent.shouldIncludeDinner) return true;
  const text = itemText(item);
  return item.poi.playGroups.includes("relax_healing") || item.poi.playGroups.includes("mall_safe_choice") || hasAny([text], ["茶", "休息", "轻餐", "补给", "座位", "遮阴"]);
}

function isPetFriendlyItem(item: EvaluatedPoi) {
  return Boolean(item.poi.petFriendly || item.poi.contextTags?.includes("pet_friendly"));
}

function isAfterMealPreferredItem(item: EvaluatedPoi, intent: MoodIntent) {
  const afterMeal = intent.afterMealIntent;
  if (!afterMeal?.alreadyEaten) return false;
  if (isMealMainPoi(item.poi) || item.poi.isSupportService || item.poi.playGroups.includes("service_support")) return false;
  if (isLongImmersivePoi(item.poi) && !hasExplicitImmersiveIntent(intent)) return false;
  if (item.poi.playGroups.includes("sports_active") && !hasExplicitSportsIntent(intent)) return false;

  const text = itemText(item);
  const mallMatch = item.poi.playGroups.includes("mall_safe_choice") || hasAny([text], ["轻购物", "商场", "逛街", "生活中心"]);
  const parkMatch = item.poi.playGroups.includes("outdoor_nature") && hasAny([text], ["公园", "步道", "散步", "湖", "草坪", "轻徒步"]);
  const relaxMatch = item.poi.playGroups.includes("relax_healing") && hasAny([text], ["茶", "咖啡", "甜品", "低强度", "坐坐", "休息", "安静"]);
  const cultureMatch = item.poi.playGroups.includes("culture_entertainment") && hasAny([text], ["展览", "书店", "快闪", "艺术", "文化"]);

  if (afterMeal.preferredActivityStyle === "mall") return mallMatch;
  if (afterMeal.preferredActivityStyle === "park" || afterMeal.preferredActivityStyle === "walk") return mallMatch || parkMatch;
  if (afterMeal.preferredActivityStyle === "relax") return relaxMatch || mallMatch;
  if (afterMeal.preferredActivityStyle === "light_social") return mallMatch || relaxMatch || cultureMatch;
  return mallMatch || parkMatch || relaxMatch || cultureMatch;
}

function isFamilyKidsItem(item: EvaluatedPoi) {
  return item.poi.playGroups.includes("family_kids") || item.poi.audienceTags?.includes("kids") || item.poi.audienceTags?.includes("family");
}

function isPostDinnerFriendlyItem(item: EvaluatedPoi, intent: MoodIntent) {
  if (isMealMainPoi(item.poi) || item.poi.isSupportService || item.poi.playGroups.includes("service_support")) return false;
  if (isFamilyKidsItem(item)) return false;
  if (isLongImmersivePoi(item.poi) && !hasExplicitImmersiveIntent(intent)) return false;
  if (item.poi.playGroups.includes("sports_active") && !hasExplicitSportsIntent(intent)) return false;
  if ((intent.hasMinor || intent.ageGroup === "minor") && minorSafetyPenalty(item.poi, intent) > 0) return false;

  const text = itemText(item);
  return (
    item.poi.playGroups.includes("mall_safe_choice") ||
    item.poi.playGroups.includes("relax_healing") ||
    item.poi.playGroups.includes("outdoor_nature") ||
    item.poi.playGroups.includes("culture_entertainment") ||
    item.poi.playGroups.includes("social_entertainment") ||
    hasAny([text], ["轻购物", "商场", "茶", "甜品", "咖啡", "公园", "步道", "散步", "书店", "快闪", "桌游", "KTV", "小酒馆"])
  );
}

function isRecoveryFriendlyItem(item: EvaluatedPoi, intent: MoodIntent) {
  if (isMealMainPoi(item.poi)) return true;
  const text = itemText(item);
  return (
    item.poi.playGroups.includes("relax_healing") ||
    item.poi.playGroups.includes("mall_safe_choice") ||
    isLightRestPoi(item) ||
    hasAny([text], ["茶", "咖啡", "甜品", "休息", "商场", "轻逛", "座位", "低强度"])
  ) && !isLongImmersivePoi(item.poi) && !item.poi.playGroups.includes("sports_active");
}

function isOutdoorMainItem(item: EvaluatedPoi) {
  return item.poi.playGroups.includes("outdoor_nature") && !isMealMainPoi(item.poi) && !isRecoveryFriendlyItem(item, {} as MoodIntent);
}

function removeConsecutiveOutdoorForElder(items: EvaluatedPoi[], intent: MoodIntent) {
  if (!intent.hasElder && intent.ageGroup !== "elder" && !intent.outdoorActivityIntent?.companions.includes("elder")) return items;
  const output: EvaluatedPoi[] = [];
  items.forEach((item) => {
    const previous = output[output.length - 1];
    if (previous && isOutdoorMainItem(previous) && isOutdoorMainItem(item)) return;
    output.push(item);
  });
  return output;
}

function ensureMealThenLeisureStops(
  selected: EvaluatedPoi[],
  items: EvaluatedPoi[],
  intent: MoodIntent,
  usedPoiIds: Set<string>,
  stopCount: number
) {
  if (!intent.mealThenLeisureIntent?.shouldArrangeMeal) return selected;
  const selectedIds = new Set<string>();
  const selectedSubCategories = new Set<string>();
  const next: EvaluatedPoi[] = [];
  const pick = (predicate: (item: EvaluatedPoi) => boolean, stopIndex: number) => items
    .filter((item) => !usedPoiIds.has(item.poi.id) && !selectedIds.has(item.poi.id) && !selectedSubCategories.has(subCategoryOf(item)))
    .filter((item) => !item.poi.isSupportService && !item.poi.playGroups.includes("service_support"))
    .filter(predicate)
    .sort((left, right) => scenarioAdjustedScore(right, intent, stopIndex) - scenarioAdjustedScore(left, intent, stopIndex))[0];
  const push = (item?: EvaluatedPoi) => {
    if (!item) return;
    selectedIds.add(item.poi.id);
    selectedSubCategories.add(subCategoryOf(item));
    next.push(item);
  };

  push(hasHardExplicitActivity(intent) ? pick((item) => poiMatchesExplicitActivity(item.poi, intent), 0) : selected.find((item) => !isMealMainPoi(item.poi)));
  push(pick((item) => isMealMainPoi(item.poi), 1));
  push(pick((item) => !isMealMainPoi(item.poi) && isPostDinnerFriendlyItem(item, intent), 2));

  selected
    .filter((item) => next.length < stopCount && !selectedIds.has(item.poi.id))
    .filter((item) => !item.poi.isSupportService && !item.poi.playGroups.includes("service_support"))
    .forEach(push);

  return next.slice(0, stopCount);
}

function ensureOutdoorLeisureStops(
  selected: EvaluatedPoi[],
  items: EvaluatedPoi[],
  intent: MoodIntent,
  usedPoiIds: Set<string>,
  stopCount: number
) {
  if (!intent.outdoorActivityIntent?.isOutdoorLeisure) return selected;
  const selectedIds = new Set<string>();
  const selectedSubCategories = new Set<string>();
  const pick = (predicate: (item: EvaluatedPoi) => boolean, stopIndex: number) => items
    .filter((item) => !usedPoiIds.has(item.poi.id) && !selectedIds.has(item.poi.id) && !selectedSubCategories.has(subCategoryOf(item)))
    .filter((item) => !item.poi.isSupportService && !item.poi.playGroups.includes("service_support"))
    .filter(predicate)
    .sort((left, right) => scenarioAdjustedScore(right, intent, stopIndex) - scenarioAdjustedScore(left, intent, stopIndex))[0];
  const push = (item?: EvaluatedPoi) => {
    if (!item) return;
    selectedIds.add(item.poi.id);
    selectedSubCategories.add(subCategoryOf(item));
    next.push(item);
  };
  const next: EvaluatedPoi[] = [];

  push(pick((item) => isOutdoorLeisurePreferredItem(item, intent), 0));

  if (intent.outdoorActivityIntent.timePreference === "morning_to_evening" || intent.timePreference === "morning_to_evening") {
    push(pick((item) => isMealMainPoi(item.poi), 1));
    push(pick((item) => !isMealMainPoi(item.poi) && isRecoveryFriendlyItem(item, intent), 2));
    if (intent.outdoorActivityIntent.shouldIncludeDinner) {
      push(pick((item) => isMealMainPoi(item.poi), 3));
    }
  } else {
    push(pick((item) => !isMealMainPoi(item.poi) && isRecoveryFriendlyItem(item, intent), 1));
    if (intent.outdoorActivityIntent.shouldIncludeDinner) {
      push(pick((item) => isMealMainPoi(item.poi), 2));
    }
  }

  selected
    .filter((item) => next.length < stopCount && !selectedIds.has(item.poi.id))
    .filter((item) => !item.poi.isSupportService && !item.poi.playGroups.includes("service_support"))
    .filter((item) => outdoorActivityPenalty(item.poi, intent) < 60 || isMealMainPoi(item.poi) || isRecoveryFriendlyItem(item, intent))
    .forEach(push);

  return removeConsecutiveOutdoorForElder(next.slice(0, stopCount), intent);
}

function ensureExtendedFriendsStops(
  selected: EvaluatedPoi[],
  items: EvaluatedPoi[],
  intent: MoodIntent,
  usedPoiIds: Set<string>,
  stopCount: number
) {
  if (!isExtendedFriendsAfternoonRoute(intent)) return selected;

  const next = selected.filter((item) => !item.poi.isSupportService && !item.poi.playGroups.includes("service_support") && !isFamilyKidsItem(item));
  const selectedIds = new Set(next.map((item) => item.poi.id));
  const selectedSubCategories = new Set(next.map(subCategoryOf));

  if (!next.some((item) => isMealMainPoi(item.poi))) {
    const restaurant = items
      .filter((item) => !usedPoiIds.has(item.poi.id) && !selectedIds.has(item.poi.id))
      .filter((item) => isMealMainPoi(item.poi))
      .sort((left, right) => scenarioAdjustedScore(right, intent, 1) - scenarioAdjustedScore(left, intent, 1))[0];
    if (restaurant) {
      next.push(restaurant);
      selectedIds.add(restaurant.poi.id);
      selectedSubCategories.add(subCategoryOf(restaurant));
    }
  }

  const nonMealCount = next.filter((item) => !isMealMainPoi(item.poi)).length;
  if (nonMealCount < 2) {
    const postDinnerCandidates = items
      .filter((item) => !usedPoiIds.has(item.poi.id) && !selectedIds.has(item.poi.id) && !selectedSubCategories.has(subCategoryOf(item)))
      .filter((item) => isPostDinnerFriendlyItem(item, intent));
    const fallbackCandidates = items
      .filter((item) => !usedPoiIds.has(item.poi.id) && !selectedIds.has(item.poi.id) && !selectedSubCategories.has(subCategoryOf(item)))
      .filter((item) => !isMealMainPoi(item.poi) && !item.poi.isSupportService && !item.poi.playGroups.includes("service_support") && !isFamilyKidsItem(item))
      .filter((item) => !isLongImmersivePoi(item.poi) || hasExplicitImmersiveIntent(intent))
      .filter((item) => !item.poi.playGroups.includes("sports_active") || hasExplicitSportsIntent(intent));
    const postDinnerScore = (item: EvaluatedPoi) =>
      scenarioAdjustedScore(item, intent, 2) -
      Math.max(0, getMinimumActivityDurationMinutes(item.poi) - 95) * 1.4 +
      (getMinimumActivityDurationMinutes(item.poi) <= 100 ? 36 : 0);
    const postDinner = [...postDinnerCandidates, ...fallbackCandidates]
      .sort((left, right) => postDinnerScore(right) - postDinnerScore(left))[0];
    if (postDinner) next.push(postDinner);
  }

  return next.slice(0, stopCount);
}

function canAddAsMainStop(selected: EvaluatedPoi[], item: EvaluatedPoi) {
  if (item.poi.isSupportService || item.poi.isMainActivity === false) return false;
  const subCategory = subCategoryOf(item);
  if (selected.some((selectedItem) => subCategoryOf(selectedItem) === subCategory)) return false;
  if (isMealMainPoi(item.poi) && selected.some((selectedItem) => isMealMainPoi(selectedItem.poi))) return false;
  if (isLightRestPoi(item) && selected.some(isLightRestPoi)) return false;
  const last = selected[selected.length - 1];
  if (!last) return true;
  if (last.poi.category === item.poi.category && !isMealOrRestSupplement(item)) return false;
  if (primaryPlayGroup(last) === primaryPlayGroup(item) && !isMealOrRestSupplement(item)) return false;
  return true;
}

function takeDiverseStops(ranked: EvaluatedPoi[], stopCount: number) {
  const selected: EvaluatedPoi[] = [];

  ranked.forEach((item) => {
    if (selected.length < stopCount && canAddAsMainStop(selected, item)) {
      selected.push(item);
    }
  });

  ranked.forEach((item) => {
    if (
      selected.length < stopCount &&
      !selected.some((selectedItem) => selectedItem.poi.id === item.poi.id) &&
      canAddAsMainStop(selected, item)
    ) {
      selected.push(item);
    }
  });

  return selected.slice(0, stopCount);
}

function scenarioAdjustedScore(item: EvaluatedPoi, intent: MoodIntent, stopIndex: number) {
  let score = item.scoreBreakdown.totalScore;
  if (intent.hasPet && isPetFriendlyItem(item)) score += 95;
  if (intent.hasPet && !isPetFriendlyItem(item)) score -= 65;
  if (hasHardExplicitActivity(intent)) {
    score += poiMatchesExplicitActivity(item.poi, intent) ? 170 : -110;
  }
  score += outdoorActivityBonus(item.poi, intent);
  score -= Math.max(0, outdoorActivityPenalty(item.poi, intent));
  if (intent.mood.includes("sports") && hasAny([item.poi.name, item.poi.subCategory ?? "", ...item.poi.tags], ["电竞", "网吧", "开黑", "KTV", "桌游", "剧本", "密室"])) score -= 80;
  if (isFriendsIntent(intent)) score -= friendScenarioPenalty(item.poi);
  score -= familyKidsAdultMismatchPenalty(item.poi, intent);
  score -= minorSafetyPenalty(item.poi, intent);
  score -= nonMealRestaurantPenalty(item.poi, intent, stopIndex);
  score -= cafeDessertTimingPenalty(item.poi, intent, stopIndex);
  score -= Math.max(0, restLoungePlacementPenalty(item.poi, intent, stopIndex));
  score -= activityDurationPenalty(item.poi, intent);
  if (intent.afterMealIntent?.alreadyEaten) {
    if (isMealMainPoi(item.poi)) score -= 130;
    if (isAfterMealPreferredItem(item, intent)) score += 70;
    if (isLongImmersivePoi(item.poi) && !hasExplicitImmersiveIntent(intent)) score -= 70;
    if (item.poi.playGroups.includes("sports_active") && !hasExplicitSportsIntent(intent)) score -= 45;
  }
  if (shouldPrioritizeMeal(intent) && isMealMainPoi(item.poi)) {
    score += intent.outdoorActivityIntent?.isOutdoorLeisure ? (stopIndex === 0 ? -35 : 22) : (stopIndex === 0 ? 42 : 24);
  }
  return score;
}

function reorderForIntent(selected: EvaluatedPoi[], intent: MoodIntent) {
  if (intent.outdoorActivityIntent?.isOutdoorLeisure && intent.outdoorActivityIntent.timePreference === "morning_to_evening") {
    return selected;
  }

  const ordered = [...selected].sort(
    (left, right) => scenarioAdjustedScore(right, intent, 0) - scenarioAdjustedScore(left, intent, 0)
  );

  if (intent.outdoorActivityIntent?.isOutdoorLeisure) {
    const outdoorIndex = ordered.findIndex((item) => isOutdoorLeisurePreferredItem(item, intent));
    if (outdoorIndex > 0) {
      const [outdoorItem] = ordered.splice(outdoorIndex, 1);
      ordered.unshift(outdoorItem);
    }

    if (intent.outdoorActivityIntent.shouldIncludeDinner) {
      const first = ordered[0];
      const dinner = ordered.find((item) => isMealMainPoi(item.poi));
      const middle = ordered.find((item) => item.poi.id !== first?.poi.id && item.poi.id !== dinner?.poi.id && isOutdoorSupportItem(item, intent) && !isMealMainPoi(item.poi));
      const preferred = [first, middle, dinner].filter((item): item is EvaluatedPoi => Boolean(item));
      const preferredIds = new Set(preferred.map((item) => item.poi.id));
      return [...preferred, ...ordered.filter((item) => !preferredIds.has(item.poi.id))];
    }
  }

  if (intent.hasPet) {
    const petFriendlyIndex = ordered.findIndex(isPetFriendlyItem);
    if (petFriendlyIndex > 0) {
      const [petFriendly] = ordered.splice(petFriendlyIndex, 1);
      ordered.unshift(petFriendly);
    }
  }

  if (hasHardExplicitActivity(intent)) {
    const explicitIndex = ordered.findIndex((item) => poiMatchesExplicitActivity(item.poi, intent));
    if (explicitIndex > 0) {
      const [explicitItem] = ordered.splice(explicitIndex, 1);
      ordered.unshift(explicitItem);
    }
  }

  if (isParentChildIntent(intent) && !mealWindowActive(intent)) {
    const childMainIndex = ordered.findIndex(
      (item) =>
        item.poi.category !== "餐饮与休息" &&
        hasChildActivityValue(item.poi) &&
        !isRestLoungePoi(item.poi)
    );

    if (childMainIndex > 0) {
      const [childMain] = ordered.splice(childMainIndex, 1);
      ordered.unshift(childMain);
    }
  }

  if (isExtendedFriendsAfternoonRoute(intent)) {
    const explicitFirst = hasHardExplicitActivity(intent)
      ? ordered.find((item) => poiMatchesExplicitActivity(item.poi, intent))
      : undefined;
    const firstActivity = explicitFirst ?? ordered.find((item) => !isMealMainPoi(item.poi) && !isPostDinnerFriendlyItem(item, intent));
    const fallbackFirst = ordered.find((item) => !isMealMainPoi(item.poi));
    const restaurant = ordered.find((item) => isMealMainPoi(item.poi));
    const usedFirstId = firstActivity?.poi.id ?? fallbackFirst?.poi.id;
    const postDinner = ordered.find((item) => item.poi.id !== usedFirstId && !isMealMainPoi(item.poi) && isPostDinnerFriendlyItem(item, intent));
    const preferred = [firstActivity ?? fallbackFirst, restaurant, postDinner].filter((item): item is EvaluatedPoi => Boolean(item));
    const preferredIds = new Set(preferred.map((item) => item.poi.id));
    return [...preferred, ...ordered.filter((item) => !preferredIds.has(item.poi.id))];
  }

  if (shouldPrioritizeMeal(intent) && canMealPrecedeHardExplicitActivity(intent) && !hasHardExplicitActivity(intent) && !isExtendedFriendsAfternoonRoute(intent) && !intent.outdoorActivityIntent?.isOutdoorLeisure) {
    const restaurantIndex = ordered.findIndex((item) => isMealMainPoi(item.poi));
    if (restaurantIndex > 0) {
      const [restaurant] = ordered.splice(restaurantIndex, 1);
      ordered.unshift(restaurant);
    }
  }

  if (ordered[0] && isRestLoungePoi(ordered[0].poi)) {
    const rest = ordered.shift();
    if (rest) ordered.push(rest);
  }

  return ordered;
}

function isChildMainEligible(item: EvaluatedPoi) {
  return computeChildSuitabilityScore(item.poi).eligibleAsMainStop && (item.scoreBreakdown.childSuitabilityScore ?? 0) >= 60;
}

function selectChildStops(
  items: EvaluatedPoi[],
  archetype: PlanArchetype,
  usedPoiIds: Set<string>,
  stopCount: number,
  intent: MoodIntent
) {
  const ranked = items
    .map((item) => ({ item, score: archetypeScore(item, archetype, usedPoiIds, new Set(), new Set()) }))
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item)
    .filter((item, itemIndex, list) => list.findIndex((candidate) => candidate.poi.id === item.poi.id) === itemIndex);
  const mainStops = ranked.filter(isChildMainEligible);
  const breakStops = ranked.filter((item) => {
    const suitability = computeChildSuitabilityScore(item.poi);
    return !usedPoiIds.has(item.poi.id) && suitability.childSuitabilityScore >= 55 && !suitability.adultLeisure;
  });
  const selected: EvaluatedPoi[] = [];

  if (!mealWindowActive(intent)) {
    const childMain = mainStops.find(
      (item) =>
        !usedPoiIds.has(item.poi.id) &&
        item.poi.category !== "餐饮与休息" &&
        hasChildActivityValue(item.poi) &&
        !isRestLoungePoi(item.poi)
    );

    if (childMain) {
      selected.push(childMain);
    }
  }

  mainStops.forEach((item) => {
    if (
      selected.length < Math.max(1, stopCount - 1) &&
      !usedPoiIds.has(item.poi.id) &&
      !selected.some((selectedItem) => selectedItem.poi.id === item.poi.id)
    ) {
      selected.push(item);
    }
  });

  breakStops.forEach((item) => {
    if (
      selected.length < stopCount &&
      !selected.some((selectedItem) => selectedItem.poi.id === item.poi.id) &&
      !isParentBreakOnlyPoi(selected[selected.length - 1]?.poi ?? item.poi)
    ) {
      selected.push(item);
    }
  });

  return selected.slice(0, stopCount);
}

export function planComposerAgent(items: EvaluatedPoi[], intent: MoodIntent): ActivityPlan[] {
  const plans: ActivityPlan[] = [];
  const usedPoiIds = new Set<string>();
  const usedDistricts = new Set<string>();
  const usedCategories = new Set<string>();
  const archetypes = planArchetypes(intent);

  archetypes.slice(0, 3).forEach((archetype, index) => {
    const stopCount = isExtendedFriendsAfternoonRoute(intent)
      ? 4
      : Math.min(4, Math.max(2, intent.energyLevel === "low" ? 2 : 3));
    let selected = isParentChildIntent(intent)
      ? selectChildStops(items, archetype, usedPoiIds, stopCount, intent)
      : takeDiverseStops(items
          .map((item) => ({
            item,
            score:
              archetypeScore(item, archetype, usedPoiIds, usedDistricts, usedCategories) +
              scenarioAdjustedScore(item, intent, 0) -
              item.scoreBreakdown.totalScore
          }))
          .sort((a, b) => b.score - a.score)
          .map(({ item }) => item)
          .filter((item, itemIndex, list) => list.findIndex((candidate) => candidate.poi.id === item.poi.id) === itemIndex), stopCount);

    if (hasHardExplicitActivity(intent) && index === 0) {
      const explicitItem = items
        .filter((item) => poiMatchesExplicitActivity(item.poi, intent))
        .sort((left, right) => scenarioAdjustedScore(right, intent, 0) - scenarioAdjustedScore(left, intent, 0))[0];

      if (explicitItem && !selected.some((item) => item.poi.id === explicitItem.poi.id)) {
        const explicitSubCategory = subCategoryOf(explicitItem);
        selected = [
          explicitItem,
          ...selected.filter(
            (item) => item.poi.id !== explicitItem.poi.id && subCategoryOf(item) !== explicitSubCategory
          )
        ].slice(0, stopCount);
      }
    }

    if (intent.afterMealIntent?.alreadyEaten && index === 0) {
      const afterMealAnchor = items
        .filter((item) => isAfterMealPreferredItem(item, intent))
        .sort((left, right) => scenarioAdjustedScore(right, intent, 0) - scenarioAdjustedScore(left, intent, 0))[0];

      if (afterMealAnchor && selected[0]?.poi.id !== afterMealAnchor.poi.id) {
        selected = [
          afterMealAnchor,
          ...selected.filter(
            (item) => item.poi.id !== afterMealAnchor.poi.id && subCategoryOf(item) !== subCategoryOf(afterMealAnchor)
          )
        ].slice(0, stopCount);
      }
    }

    selected = ensureOutdoorLeisureStops(selected, items, intent, usedPoiIds, intent.outdoorActivityIntent?.isOutdoorLeisure ? 5 : stopCount);
    if (intent.mealThenLeisureIntent?.shouldArrangeMeal && !intent.outdoorActivityIntent?.isOutdoorLeisure) {
      selected = ensureMealThenLeisureStops(selected, items, intent, usedPoiIds, Math.max(3, stopCount));
    }
    selected = ensureExtendedFriendsStops(selected, items, intent, usedPoiIds, stopCount);

    if (shouldPrioritizeMeal(intent) && canMealPrecedeHardExplicitActivity(intent) && !hasHardExplicitActivity(intent) && !isExtendedFriendsAfternoonRoute(intent) && !selected.some((item) => isMealMainPoi(item.poi))) {
      const restaurant = items
        .filter((item) => !usedPoiIds.has(item.poi.id))
        .filter((item) => isMealMainPoi(item.poi))
        .sort((left, right) => scenarioAdjustedScore(right, intent, 0) - scenarioAdjustedScore(left, intent, 0))[0];

      if (restaurant) {
        selected = [
          restaurant,
          ...selected.filter((item) => item.poi.id !== restaurant.poi.id && !isMealMainPoi(item.poi))
        ].slice(0, stopCount);
      }
    }

    if (!mealWindowActive(intent) && selected[0] && nonMealRestaurantPenalty(selected[0].poi, intent, 0) > 0) {
      selected = selected.filter((item, itemIndex) => itemIndex !== 0 || nonMealRestaurantPenalty(item.poi, intent, 0) === 0);
    }

    const orderedSelected = reorderForIntent(selected, intent);
    const scheduled = buildRouteAwareSchedule(orderedSelected, intent);
    const scheduledItems = scheduled.items;

    scheduledItems.forEach((item) => {
      usedPoiIds.add(item.poi.id);
      usedDistricts.add(item.poi.district);
      usedCategories.add(item.poi.category);
    });
    const primaryDistrict = scheduledItems[0]?.poi.district ?? "星港城";
    const stops = sortStopsBySuggestedTime(scheduledItems.map((item, stopIndex) => buildStop(
      item,
      scheduled.slots[stopIndex] ?? "灵活安排",
      intent,
      scheduled.routeNotes[stopIndex] ?? "",
      scheduled.routeContexts[stopIndex]
    )));
    const fallbackNames = items
      .filter((item) => item.poi.district === primaryDistrict && !usedPoiIds.has(item.poi.id))
      .slice(stopCount, stopCount + 3)
      .map((item) => item.poi.name);
    const riskWarnings = unique(
      [
        ...scheduled.routeNotes,
        ...scheduledItems.flatMap((item) => [
          intent.outdoorActivityIntent?.needsLowIntensity && isNarrowOutdoorLeisurePoi(item.poi) ? "带长辈户外活动要优先确认遮阴、厕所、停车和可休息座位，避免长距离连续步行。" : "",
          activityDurationRiskNote(item.poi, intent),
          swimmingPrepRecoveryRisk(item),
          ...item.reviewSignal.riskSignals,
          ...item.trafficEvents.map((event) => event.mitigation)
        ])
      ],
      5
    );

    plans.push({
      planId: `plan_${index + 1}`,
      title: archetype.title || titleFor(primaryDistrict, intent, index),
      summary: summaryFor(intent),
      bestFor: unique([
        ...scheduledItems.flatMap((item) => item.poi.scenarioTags ?? []),
        ...scheduledItems.flatMap((item) => item.poi.audienceTags ?? []),
        intent.constraints.includes("别冷场") ? "不冷场" : "",
        intent.budgetLevel === "low" ? "低预算" : intent.budgetLevel === "high" ? "高预算" : "中预算"
      ], 6),
      estimatedCostPerPerson: average(scheduledItems.map((item) => item.poi.avgCost)),
      estimatedDurationMinutes: scheduled.totalDurationMinutes,
      stops,
      whyThisPlan: unique([
        archetype.id ? `按“${archetype.title}”定位筛选，避免三套方案长得太像` : "",
        `以${primaryDistrict}为主要活动面，转场更省心`,
        ...scheduledItems.flatMap((item) => item.reviewSignal.highlightSignals),
        ...scheduledItems.flatMap((item) => item.matchedReasons)
      ], 5),
      riskWarnings,
      fallbacks: fallbackNames,
      executionActions: buildActions(scheduledItems),
      scoreBreakdown: mergeBreakdown(scheduledItems)
    });
  });

  if (plans.length < 3) {
    const districtGroups = groupByDistrict(items);
    districtGroups.slice(0, 3 - plans.length).forEach((group, index) => {
      const selected = reorderForIntent(group.pois.filter((item) => !usedPoiIds.has(item.poi.id)).slice(0, 2), intent);
      if (!selected.length) return;
      const scheduled = buildRouteAwareSchedule(selected, intent);
      const scheduledItems = scheduled.items;
      plans.push({
        planId: `plan_${plans.length + 1}`,
        title: titleFor(group.district, intent, index),
        summary: summaryFor(intent),
        bestFor: unique([...scheduledItems.flatMap((item) => item.poi.scenarioTags ?? []), ...scheduledItems.flatMap((item) => item.poi.audienceTags ?? [])], 6),
        estimatedCostPerPerson: average(scheduledItems.map((item) => item.poi.avgCost)),
        estimatedDurationMinutes: scheduled.totalDurationMinutes,
        stops: sortStopsBySuggestedTime(scheduledItems.map((item, stopIndex) => buildStop(
          item,
          scheduled.slots[stopIndex] ?? "灵活安排",
          intent,
          scheduled.routeNotes[stopIndex] ?? "",
          scheduled.routeContexts[stopIndex]
        ))),
        whyThisPlan: unique([`集中在${group.district}，作为补充备选。`], 5),
        riskWarnings: unique([
          ...scheduled.routeNotes,
          ...scheduledItems.flatMap((item) => [
            activityDurationRiskNote(item.poi, intent),
            ...item.reviewSignal.riskSignals
          ])
        ], 5),
        fallbacks: group.pois.slice(2, 5).map((item) => item.poi.name),
        executionActions: buildActions(scheduledItems),
        scoreBreakdown: mergeBreakdown(scheduledItems)
      });
    });
  }

  return plans.slice(0, 3);
}

function safeString(value: unknown, fallback: string, limit = 120) {
  if (typeof value !== "string") {
    return fallback;
  }

  return value.trim().slice(0, limit) || fallback;
}

function safeStringArray(value: unknown, fallback: string[], limit = 5) {
  if (!Array.isArray(value)) {
    return fallback;
  }

  const items = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, limit);

  return items.length ? items : fallback;
}

function applyPlanPatch(plans: ActivityPlan[], patches: LlmPlanPatch): ActivityPlan[] {
  const patchByPlanId = new Map(patches.map((patch) => [patch.planId, patch]));

  return plans.map((plan) => {
    const patch = patchByPlanId.get(plan.planId);

    if (!patch) {
      return plan;
    }

    const stopPatchByPoiId = new Map((patch.stops ?? []).map((stop) => [stop.poiId, stop]));

    return {
      ...plan,
      title: safeString(patch.title, plan.title, 36),
      summary: safeString(patch.summary, plan.summary, 120),
      whyThisPlan: safeStringArray(patch.whyThisPlan, plan.whyThisPlan, 5),
      stops: plan.stops.map((stop) => {
        const stopPatch = stopPatchByPoiId.get(stop.poiId);

        if (!stopPatch) {
          return stop;
        }

        return {
          ...stop,
          whyHere: safeString(stopPatch.whyHere, stop.whyHere, 100),
          executionHint: safeString(stopPatch.executionHint, stop.executionHint, 80)
        };
      })
    };
  });
}

export async function polishPlansWithLlm(
  plans: ActivityPlan[],
  intent: MoodIntent
): Promise<PlanPolishResult> {
  const status = getLlmStatus();

  if (!status.enabled) {
    return {
      plans,
      llmUsed: false,
      fallbackReason: "LLM provider is mock or not configured"
    };
  }

  try {
    const patches = await getLlmProvider().generateJson<LlmPlanPatch>({
      temperature: 0.3,
      messages: [
        {
          role: "system",
          content:
            "You polish local activity plan copy. Return JSON only as an array. Never invent POIs, prices, addresses, reviews, traffic, or availability. Keep every planId and poiId unchanged. You may only rewrite title, summary, whyThisPlan, stops.whyHere, and stops.executionHint from the supplied facts."
        },
        {
          role: "user",
          content: JSON.stringify({
            intent,
            plans: plans.map((plan) => ({
              planId: plan.planId,
              title: plan.title,
              summary: plan.summary,
              bestFor: plan.bestFor,
              whyThisPlan: plan.whyThisPlan,
              riskWarnings: plan.riskWarnings,
              stops: plan.stops.map((stop) => ({
                poiId: stop.poiId,
                name: stop.name,
                type: stop.type,
                district: stop.district,
                whyHere: stop.whyHere,
                reviewSignals: stop.reviewSignals,
                riskTips: stop.riskTips,
                executionHint: stop.executionHint
              }))
            }))
          })
        }
      ]
    });

    if (!Array.isArray(patches)) {
      throw new Error("Plan polish response must be an array");
    }

    return {
      plans: applyPlanPatch(plans, patches),
      llmUsed: true
    };
  } catch (error) {
    return {
      plans,
      llmUsed: false,
      fallbackReason:
        error instanceof Error ? `Plan LLM polish failed: ${error.message}` : "Plan LLM polish failed"
    };
  }
}
