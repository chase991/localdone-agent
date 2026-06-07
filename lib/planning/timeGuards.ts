import type { MockPOI } from "../types/sandbox";
import type { MoodIntent } from "../agents/types";

export type MealWindow = "lunch" | "dinner";

type TimeRange = {
  start: number;
  end: number;
};

const LUNCH: TimeRange = { start: 11 * 60 + 30, end: 13 * 60 + 30 };
const DINNER: TimeRange = { start: 17 * 60, end: 19 * 60 };
const TRANSFER_BUFFER_MINUTES = 10;

function hasAny(text: string, terms: string[]) {
  return terms.some((term) => text.includes(term));
}

function isSwimmingTimePoi(poi: MockPOI) {
  const text = poiTimeText(poi);
  const subCategory = subCategoryOfPoi(poi);

  return (
    poi.playGroups.includes("sports_active") &&
    subCategory === "体育场馆" &&
    hasAny(text, ["游泳", "泳池", "游泳中心", "泳道", "蓝池"])
  );
}

function twoDigits(value: number) {
  return String(value).padStart(2, "0");
}

export function formatMinutes(totalMinutes: number) {
  const minutesInDay = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours = Math.floor(minutesInDay / 60);
  const minutes = minutesInDay % 60;
  return `${twoDigits(hours)}:${twoDigits(minutes)}`;
}

export function parseClock(value: string) {
  const match = value.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return undefined;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function rangeOverlapsMeal(start: number, end: number, mealWindow: MealWindow) {
  const meal = mealWindow === "lunch" ? LUNCH : DINNER;
  return start < meal.end && end > meal.start;
}

export function subCategoryOfPoi(poi: MockPOI) {
  return poi.subCategory ?? poi.subcategory ?? poi.type ?? poi.category;
}

export function poiTimeText(poi: MockPOI) {
  return [
    poi.name,
    poi.category,
    subCategoryOfPoi(poi),
    ...poi.playGroups,
    ...poi.tags,
    ...(poi.scenarioTags ?? []),
    ...(poi.audienceTags ?? []),
    ...(poi.contextTags ?? []),
    ...poi.suitableFor,
    ...poi.notSuitableFor,
    ...(poi.agentOperationalRules?.preferWhen ?? []),
    ...(poi.agentOperationalRules?.avoidWhen ?? [])
  ].join(" ");
}

export function hasExplicitMealRequest(intent: MoodIntent) {
  if (intent.afterMealIntent?.alreadyEaten || intent.noMeal) return false;

  return (
    hasAny(intent.rawQuery, [
      "吃饭",
      "聚餐",
      "想吃",
      "饿了",
      "餐厅",
      "火锅",
      "正餐",
      "吃点",
      "晚饭",
      "晚餐",
      "午饭",
      "午餐",
      "饭后",
      "吃饭后"
    ]) ||
    (Array.isArray(intent.foodPreference)
      ? intent.foodPreference.includes("正餐优先")
      : intent.foodPreference === "正餐优先")
  );
}

export function hasNoMealRequest(intent: MoodIntent) {
  return Boolean(intent.noMeal) || Boolean(intent.afterMealIntent?.alreadyEaten) || hasAny(intent.rawQuery, ["不吃饭", "不想吃饭", "吃过了", "不用吃饭", "不吃正餐", "不想吃正餐"]);
}

export function isMealLikePoi(poi: MockPOI) {
  const text = poiTimeText(poi);
  const subCategory = subCategoryOfPoi(poi);
  const nameStrongMealSignal = hasAny(poi.name, ["餐", "食", "食堂", "饭", "小吃", "夜食"]);
  const subCategoryMealSignal = ["商场餐饮", "家庭餐厅", "餐饮", "轻食", "小吃"].includes(subCategory);
  const falsePositiveSubCategories = ["电影院", "展览", "室内展览/快闪", "小型剧场", "书店活动", "艺术快闪", "商场娱乐项目", "轻购物"];

  if (falsePositiveSubCategories.includes(subCategory) && !nameStrongMealSignal) return false;

  return (
    (nameStrongMealSignal || subCategoryMealSignal) &&
    hasAny(text, ["餐厅", "食集", "食堂", "素食馆", "家庭餐厅", "正餐", "轻食", "小吃", "饭", "商场餐饮", "夜食"])
  );
}

export function mealWindowActiveByIntent(intent: MoodIntent) {
  return !hasNoMealRequest(intent) && (intent.mealWindow === "lunch" || intent.mealWindow === "dinner");
}

export function shouldPrioritizeMealByIntent(intent: MoodIntent) {
  return !hasNoMealRequest(intent) && (mealWindowActiveByIntent(intent) || hasExplicitMealRequest(intent));
}

export function defaultStartMinutes(timePreference: MoodIntent["timePreference"]) {
  if (timePreference === "morning_to_evening") return 9 * 60;
  if (timePreference === "morning") return 10 * 60;
  if (timePreference === "late_afternoon") return 16 * 60;
  if (timePreference === "evening") return 18 * 60;
  if (timePreference === "night") return 20 * 60;
  return 14 * 60 + 30;
}

export function estimatedStartForStop(intent: MoodIntent, stopIndex: number) {
  const startsByTime: Record<string, number[]> = {
    morning_to_evening: [9 * 60 + 30, 12 * 60, 15 * 60, 17 * 60 + 30, 19 * 60],
    morning: [10 * 60, 11 * 60 + 30, 13 * 60 + 30, 15 * 60 + 10],
    afternoon: [14 * 60 + 30, 16 * 60 + 10, 18 * 60, 19 * 60 + 45],
    late_afternoon: [16 * 60, 17 * 60 + 30, 19 * 60, 20 * 60 + 30],
    evening: [18 * 60, 19 * 60 + 40, 21 * 60 + 10, 22 * 60 + 30],
    night: [20 * 60, 21 * 60 + 40, 23 * 60, 24 * 60],
    afternoon_to_evening: [14 * 60 + 30, 17 * 60, 19 * 60, 20 * 60 + 30],
    custom: [14 * 60 + 30, 16 * 60 + 10, 18 * 60, 19 * 60 + 45]
  };
  const starts = startsByTime[intent.timePreference] ?? startsByTime.afternoon;
  return starts[stopIndex] ?? defaultStartMinutes(intent.timePreference) + stopIndex * 90;
}

export function stopOverlapsMealWindow(intent: MoodIntent, stopIndex: number, durationMinutes = 75) {
  const start = estimatedStartForStop(intent, stopIndex);
  const end = start + durationMinutes;
  return rangeOverlapsMeal(start, end, "lunch") || rangeOverlapsMeal(start, end, "dinner");
}

export function mealTimingPenaltyForStop(poi: MockPOI, intent: MoodIntent, stopIndex = 0) {
  if (!isMealLikePoi(poi)) return 0;
  if (hasNoMealRequest(intent)) return 65;
  if (hasExplicitMealRequest(intent)) return 0;

  const minimum = getMinimumActivityDurationMinutes(poi);
  const overlapsMeal = stopOverlapsMealWindow(intent, stopIndex, minimum);
  if (overlapsMeal || mealWindowActiveByIntent(intent)) return 0;

  return stopIndex === 0 ? 70 : 38;
}

export function mealPriorityBonusForStop(poi: MockPOI, intent: MoodIntent, stopIndex = 0) {
  if (!isMealLikePoi(poi)) return 0;
  if (hasNoMealRequest(intent)) return 0;
  if (hasExplicitMealRequest(intent)) return stopIndex === 0 ? 38 : 18;
  if (stopOverlapsMealWindow(intent, stopIndex, getMinimumActivityDurationMinutes(poi))) return 26;
  return 0;
}

export function getMinimumActivityDurationMinutes(poi: MockPOI) {
  const text = poiTimeText(poi);
  const subCategory = subCategoryOfPoi(poi);

  if (subCategory === "剧本杀" || hasAny(text, ["剧本杀"])) return 210;
  if (subCategory === "密室沉浸" || hasAny(text, ["密室", "沉浸"])) return 180;
  if (subCategory === "麻将馆" || subCategory === "棋牌室" || hasAny(text, ["麻将", "棋牌", "搓麻", "约牌"])) return 180;
  if (isMealLikePoi(poi)) return 75;
  if (subCategory === "电影院" || hasAny(text, ["电影院", "影城", "影院", "电影"])) return 150;
  if (subCategory === "KTV" || hasAny(text, ["KTV", "K 歌", "K歌", "唱歌"])) return 120;
  if (subCategory === "羽毛球馆" || hasAny(text, ["羽毛球"])) return 90;
  if (isSwimmingTimePoi(poi)) return 120;
  if (subCategory === "体育场馆") return 90;
  if (subCategory === "桌游" || hasAny(text, ["桌游"])) return 105;
  if (subCategory === "展览" || hasAny(text, ["展览", "艺术空间", "美术", "快闪"])) return 75;
  if (subCategory === "茶馆" || hasAny(text, ["茶馆", "茶事", "茶铺"])) return 60;
  if (hasAny(text, ["咖啡", "甜品", "下午茶"])) return 60;

  return Math.max(45, Math.min(poi.durationMinutes ?? poi.durationMins ?? 90, 120));
}

export function planDurationBudgetMinutes(intent: MoodIntent) {
  if (typeof intent.durationHours === "number" && Number.isFinite(intent.durationHours)) {
    return Math.max(30, Math.round(intent.durationHours * 60));
  }
  return undefined;
}

export function activityDurationPenalty(poi: MockPOI, intent: MoodIntent) {
  const budget = planDurationBudgetMinutes(intent);
  if (!budget) return 0;
  const minimum = getMinimumActivityDurationMinutes(poi);
  if (minimum <= budget) return 0;

  if (intent.explicitActivityIntent?.strength === "hard") return 28;
  return minimum >= 180 ? 85 : 45;
}

export function activityDurationRiskNote(poi: MockPOI, intent: MoodIntent) {
  const budget = planDurationBudgetMinutes(intent);
  if (!budget) return "";
  const minimum = getMinimumActivityDurationMinutes(poi);
  if (minimum <= budget) return "";
  return `“${subCategoryOfPoi(poi)}”通常至少需要 ${minimum} 分钟，当前 ${budget} 分钟行程偏紧，建议改成更长时段或启用备选。`;
}

export function scheduleStopsByMinimumDuration(pois: MockPOI[], intent: MoodIntent) {
  let cursor = defaultStartMinutes(intent.timePreference);

  return pois.map((poi) => {
    const minimum = getMinimumActivityDurationMinutes(poi);
    const start = cursor;
    const end = start + minimum;
    cursor = end + TRANSFER_BUFFER_MINUTES;
    return `${formatMinutes(start)}-${formatMinutes(end)}`;
  });
}

export function timeBlockDurationMinutes(slot: string) {
  const [startText, endText] = slot.split("-");
  const start = parseClock(startText);
  const end = parseClock(endText);
  if (typeof start !== "number" || typeof end !== "number") return 0;
  return end >= start ? end - start : end + 24 * 60 - start;
}

export function suggestedTimeCoversMinimum(poi: MockPOI, slot: string) {
  return timeBlockDurationMinutes(slot) >= getMinimumActivityDurationMinutes(poi);
}
