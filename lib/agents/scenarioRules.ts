import type { MockPOI } from "../types/sandbox";
import {
  activityDurationPenalty,
  hasExplicitMealRequest,
  hasNoMealRequest,
  isMealLikePoi,
  mealPriorityBonusForStop,
  mealTimingPenaltyForStop,
  mealWindowActiveByIntent,
  shouldPrioritizeMealByIntent
} from "../planning/timeGuards";
import type { MoodIntent } from "./types";
import { hasChildActivityValue, isAdultLeisurePoi, isParentBreakOnlyPoi } from "./childSuitability";

function textOf(poi: MockPOI) {
  return [
    poi.name,
    poi.category,
    poi.district,
    ...poi.playGroups,
    ...(poi.scenarioTags ?? []),
    ...(poi.audienceTags ?? []),
    ...(poi.contextTags ?? []),
    ...poi.tags,
    ...poi.suitableFor,
    ...poi.notSuitableFor,
    ...(poi.agentOperationalRules?.preferWhen ?? []),
    ...(poi.agentOperationalRules?.avoidWhen ?? []),
    ...(poi.factualReviewSignals?.pros ?? []),
    ...(poi.factualReviewSignals?.cons ?? []),
    ...(poi.factualReviewSignals?.hiddenFriction ?? [])
  ].join(" ");
}

export function includesAny(text: string, terms: string[]) {
  return terms.some((term) => text.includes(term));
}

export function isChildrenOnlyPoi(poi: MockPOI) {
  const text = textOf(poi);
  const childName = includesAny(poi.name, ["亲子", "儿童", "童趣", "小朋友", "孩子"]);

  return (
    hasChildActivityValue(poi) &&
    (childName || poi.category === "家庭亲子" || includesAny(text, ["儿童活动", "children_center", "family_only"])) &&
    !includesAny(text, ["朋友局", "成人", "下班", "酒", "夜生活"])
  );
}

export function isAgeSensitivePoi(poi: MockPOI) {
  return isAdultLeisurePoi(poi) || includesAny(textOf(poi), ["酒", "夜生活", "足疗", "按摩", "Live", "KTV", "K 歌"]);
}

export function isRestaurantLikePoi(poi: MockPOI) {
  return includesAny(textOf(poi), [
    "餐",
    "饭",
    "食",
    "火锅",
    "串串",
    "正餐",
    "轻食",
    "小吃",
    "家庭餐厅",
    "餐饮与休息",
    "商场餐饮"
  ]);
}

export function isCafeDessertPoi(poi: MockPOI) {
  return includesAny(textOf(poi), ["咖啡", "甜品", "下午茶", "甜品咖啡", "咖啡/甜品低强度休息"]);
}

export function isCafeOnlyPoi(poi: MockPOI) {
  return isCafeDessertPoi(poi) && !includesAny(textOf(poi), ["家庭餐厅", "亲子馆", "儿童", "自然课堂", "正餐", "食堂", "食集"]);
}

export function isMealMainPoi(poi: MockPOI) {
  return isMealLikePoi(poi) && !isRestLoungePoi(poi) && !isCafeOnlyPoi(poi);
}

export function isRestLoungePoi(poi: MockPOI) {
  return (
    isParentBreakOnlyPoi(poi) ||
    includesAny(textOf(poi), [
      "足疗",
      "按摩",
      "spa",
      "lounge",
      "慢坐",
      "客厅",
      "短住",
      "寄存",
      "转乘休息",
      "休息站",
      "休息点",
      "等车"
    ])
  );
}

export function isLongImmersivePoi(poi: MockPOI) {
  const text = textOf(poi);
  return (
    includesAny(text, ["剧本杀", "密室", "沉浸"]) &&
    ((poi.durationMins ?? poi.durationMinutes) >= 180)
  );
}

export function hasExplicitImmersiveIntent(intent: MoodIntent) {
  return includesAny(intent.rawQuery, ["剧本杀", "密室", "沉浸"]);
}

export function longImmersivePenalty(poi: MockPOI, intent: MoodIntent) {
  const durationPenalty = activityDurationPenalty(poi, intent);
  if (durationPenalty) return durationPenalty;
  if (!isLongImmersivePoi(poi)) return 0;
  if (hasExplicitImmersiveIntent(intent)) return 0;
  if (typeof intent.durationHours === "number" && intent.durationHours >= 3) return 0;
  return 75;
}

export function isSportsEquipmentPoi(poi: MockPOI) {
  return Boolean(poi.equipmentRequired) || includesAny(textOf(poi), ["sports_active", "羽毛球", "篮球", "攀岩", "健身", "飞盘", "运动体验"]);
}

export function hasExplicitSportsIntent(intent: MoodIntent) {
  return includesAny(intent.rawQuery, ["运动", "羽毛球", "篮球", "球", "攀岩", "飞盘", "健身", "释放压力", "动一动"]) || intent.mood.includes("sports");
}

export function sportsEquipmentPenalty(poi: MockPOI, intent: MoodIntent) {
  if (!isSportsEquipmentPoi(poi)) return 0;
  if (hasExplicitSportsIntent(intent)) return -22;
  if (intent.energyLevel === "low" || intent.mood.includes("rainy_day") || includesAny(intent.rawQuery, ["拍照", "穿裙子", "不想出汗", "别太累"])) return 45;
  return 16;
}

export function hasExplicitMealIntent(intent: MoodIntent) {
  return hasExplicitMealRequest(intent);
}

export function mealWindowActive(intent: MoodIntent) {
  return mealWindowActiveByIntent(intent);
}

export function shouldPrioritizeMeal(intent: MoodIntent) {
  return shouldPrioritizeMealByIntent(intent);
}

export function nonMealRestaurantPenalty(poi: MockPOI, intent: MoodIntent, stopIndex = 0) {
  if (!isMealMainPoi(poi)) return 0;
  if (hasNoMealRequest(intent)) return 65;
  return mealTimingPenaltyForStop(poi, intent, stopIndex);
}

export function cafeDessertTimingPenalty(poi: MockPOI, intent: MoodIntent, stopIndex = 0) {
  if (!isCafeDessertPoi(poi)) return 0;
  const explicitCafe = includesAny(intent.rawQuery, ["咖啡", "甜品", "坐坐", "聊天", "下午茶", "喝点"]);
  if (intent.timePreference === "morning" || intent.timePreference === "afternoon" || intent.mood.includes("rainy_day") || intent.energyLevel === "low" || explicitCafe) return 0;
  if (intent.timePreference === "evening" || intent.timePreference === "night") return stopIndex === 0 ? 28 : 12;
  return 0;
}

export function familyKidsAdultMismatchPenalty(poi: MockPOI, intent: MoodIntent) {
  if (!poi.playGroups.includes("family_kids")) return 0;
  const hasFamilySignal = intent.scenarioType === "parent_child" || intent.scenarioType === "family_kids" || intent.groupType === "adult_with_child" || intent.hasChild || intent.hasMinor || Boolean(intent.childAgeRange);
  return hasFamilySignal ? 0 : 72;
}

export function isFriendsIntent(intent: MoodIntent) {
  return intent.scenarioType === "friends" || intent.groupType === "friends_group";
}

export function isMinorIntent(intent: MoodIntent) {
  return intent.ageGroup === "minor" || intent.hasMinor === true;
}

export function isLowEnergyIntent(intent: MoodIntent) {
  return intent.scenarioType === "low_energy" || intent.energyLevel === "low" || Boolean(intent.afterMealIntent?.alreadyEaten);
}

export function friendScenarioPenalty(poi: MockPOI) {
  if (isChildrenOnlyPoi(poi)) return 85;
  if (includesAny(textOf(poi), ["亲子会所", "儿童活动", "孩子爱看", "适合小宝"])) return 70;
  return 0;
}

export function minorSafetyPenalty(poi: MockPOI, intent: MoodIntent) {
  if (isMinorIntent(intent) && isAgeSensitivePoi(poi)) return 90;
  if (intent.ageGroup === "unknown" && isAgeSensitivePoi(poi)) return 30;
  return 0;
}

export function mealTimingPenalty(poi: MockPOI, intent: MoodIntent, stopIndex = 0) {
  const nonMealPenalty = nonMealRestaurantPenalty(poi, intent, stopIndex);
  if (nonMealPenalty) return nonMealPenalty;
  const mealBonus = mealPriorityBonusForStop(poi, intent, stopIndex);
  if (mealBonus) return -mealBonus;
  if (mealWindowActive(intent)) {
    if (isMealMainPoi(poi)) return -32;
    if (isRestLoungePoi(poi)) return 55;
    return 10;
  }
  return 0;
}

export function restLoungePlacementPenalty(poi: MockPOI, intent: MoodIntent, stopIndex = 0) {
  if (!isRestLoungePoi(poi)) return 0;
  if (isMinorIntent(intent)) return 90;
  if (intent.scenarioType === "parent_child" || intent.scenarioType === "family_kids") return 85;
  if (mealWindowActive(intent) && stopIndex === 0) return 70;
  if (!mealWindowActive(intent) && !isLowEnergyIntent(intent) && !intent.afterMealIntent?.alreadyEaten && !includesAny(intent.rawQuery, ["累", "放松", "歇", "不想走路", "饭后", "吃饭后"])) return 30;
  if (isFriendsIntent(intent) && stopIndex === 0) return 45;
  if (isLowEnergyIntent(intent) && stopIndex >= 1) return -10;
  if (stopIndex >= 1) return -6;
  return 20;
}

export function isMorningHeavyActivityPoi(poi: MockPOI) {
  const text = textOf(poi);
  return includesAny(text, ["剧本杀", "密室", "KTV", "K 歌", "小酒馆", "夜生活", "桌游"]) || isSportsEquipmentPoi(poi);
}

export function hasExplicitMorningHeavyIntent(intent: MoodIntent) {
  return includesAny(intent.rawQuery, ["上午剧本杀", "上午密室", "上午桌游", "上午KTV", "上午唱歌", "早上剧本杀", "早上密室", "早上桌游", "早上唱歌"]) || hasExplicitImmersiveIntent(intent) || hasExplicitSportsIntent(intent);
}

export function morningActivityPenalty(poi: MockPOI, intent: MoodIntent) {
  if (intent.timePreference !== "morning") return 0;
  if (!isMorningHeavyActivityPoi(poi)) return 0;
  if (hasExplicitMorningHeavyIntent(intent)) return 0;
  if (isSportsEquipmentPoi(poi)) return 55;
  if (isLongImmersivePoi(poi)) return 75;
  return 42;
}

const OUTDOOR_LEISURE_SUBCATEGORIES = [
  "公园",
  "公园草坪",
  "露营采摘",
  "烧烤野餐",
  "湖边散步路线",
  "采摘园",
  "生态农场",
  "生态活动",
  "自然观察",
  "轻徒步/散步路线",
  "户外萌宠",
  "长辈户外休息点"
];

export function isNarrowOutdoorLeisurePoi(poi: MockPOI) {
  const text = textOf(poi);
  const subCategory = poi.subCategory ?? poi.subcategory ?? poi.type ?? poi.category;
  return (
    poi.playGroups.includes("outdoor_nature") &&
    (OUTDOOR_LEISURE_SUBCATEGORIES.includes(subCategory) || includesAny(text, ["露营", "野餐", "烧烤", "公园", "草坪", "湖边", "采摘", "生态", "自然观察", "轻徒步", "散步路线", "户外休息"]))
  );
}

export function hasGoodWeatherOutdoorSignal(intent: MoodIntent) {
  return includesAny(intent.rawQuery, ["天气好", "晴天", "天气不错", "阳光好", "明天天气好"]) || intent.weather === "sunny" || intent.weather === "clear";
}

export function outdoorActivityPenalty(poi: MockPOI, intent: MoodIntent) {
  if (!intent.outdoorActivityIntent?.isOutdoorLeisure) return 0;
  if (isNarrowOutdoorLeisurePoi(poi)) return 0;
  if (isMealMainPoi(poi) && intent.outdoorActivityIntent.shouldIncludeDinner) return -8;
  if (poi.playGroups.includes("relax_healing") || poi.playGroups.includes("mall_safe_choice")) return 18;
  return 64;
}

export function outdoorActivityBonus(poi: MockPOI, intent: MoodIntent) {
  if (!intent.outdoorActivityIntent?.isOutdoorLeisure) return 0;
  let score = 0;
  const text = textOf(poi);
  const subCategory = poi.subCategory ?? poi.subcategory ?? poi.type ?? poi.category;
  if (isNarrowOutdoorLeisurePoi(poi)) score += 42;
  if (intent.outdoorActivityIntent.preferredSubCategories.includes(subCategory)) score += 16;
  if (hasGoodWeatherOutdoorSignal(intent) && isNarrowOutdoorLeisurePoi(poi)) score += 18;
  if (intent.outdoorActivityIntent.needsLowIntensity && includesAny(text, ["长辈", "家庭", "低强度", "散步", "遮阴", "休息", "厕所", "停车"])) score += 14;
  if (intent.outdoorActivityIntent.needsLowIntensity && (isSportsEquipmentPoi(poi) || isLongImmersivePoi(poi) || includesAny(text, ["KTV", "电竞", "剧本杀", "密室"]))) score -= 70;
  return score;
}

export function weatherOutdoorPenalty(poi: MockPOI, intent: MoodIntent) {
  const weather = intent.weather;
  const temperature = intent.temperature;
  const badWeather = weather === "rainy" || weather === "hot" || weather === "cold" || weather === "cool" || (typeof temperature === "number" && (temperature >= 32 || temperature <= 5));
  if (!badWeather) return 0;
  const text = textOf(poi);
  const outdoor = poi.playGroups.includes("outdoor_nature") || poi.indoorOutdoor === "outdoor" || includesAny(text, ["公园", "步道", "露营", "户外", "骑行", "湖边", "草坪", "轻徒步"]);
  if (!outdoor) return 0;
  const explicitOutdoor = includesAny(intent.rawQuery, ["户外", "公园", "自然", "露营", "骑行", "散步", "走走", "湖边"]);
  return explicitOutdoor ? 26 : 78;
}
