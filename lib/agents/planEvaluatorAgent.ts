import { getAvailabilityContext } from "../availability/availabilityService";
import { getMapRouteContext } from "../maps/mapService";
import type { MapRouteContext, RouteMode } from "../maps/types";
import { activityDurationPenalty } from "../planning/timeGuards";
import { getTrafficEvents } from "../server/sandboxRepository";
import {
  calculateWeightedScore,
  resolveScoringProfile,
  SCORING_CONFIG_VERSION
} from "../scoring/scoringConfig";
import type { MockPOI } from "../types/sandbox";
import { getWeatherForecast } from "../weather/weatherService";
import type { WeatherContext } from "../weather/types";
import { computeChildSuitabilityScore, isParentChildIntent } from "./childSuitability";
import {
  explicitActivityMatchBoost,
  explicitActivityMismatchPenalty,
  hasHardExplicitActivity,
  poiMatchesExplicitActivity
} from "./explicitActivity";
import {
  cafeDessertTimingPenalty,
  familyKidsAdultMismatchPenalty,
  friendScenarioPenalty,
  isFriendsIntent,
  isLowEnergyIntent,
  isMealMainPoi,
  isLongImmersivePoi,
  hasExplicitImmersiveIntent,
  hasExplicitSportsIntent,
  longImmersivePenalty,
  mealTimingPenalty,
  minorSafetyPenalty,
  nonMealRestaurantPenalty,
  shouldPrioritizeMeal,
  restLoungePlacementPenalty,
  sportsEquipmentPenalty,
  morningActivityPenalty,
  outdoorActivityBonus,
  outdoorActivityPenalty,
  weatherOutdoorPenalty
} from "./scenarioRules";
import type {
  CandidatePoi,
  EvaluatedPoi,
  MoodIntent,
  PoiReviewSignal,
  ScoreBreakdown
} from "./types";

function clamp(value: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function hasAny(values: string[], keywords: string[]) {
  const text = values.join(" ");
  return keywords.some((keyword) => text.includes(keyword));
}

function intentFoodPreferences(intent: MoodIntent) {
  if (!intent.foodPreference) return [];
  return Array.isArray(intent.foodPreference) ? intent.foodPreference : [intent.foodPreference];
}

function poiText(poi: MockPOI, reviewSignal?: PoiReviewSignal) {
  return [
    poi.name,
    poi.category,
    poi.subCategory ?? "",
    poi.subcategory ?? "",
    poi.type ?? "",
    poi.district,
    ...poi.tags,
    ...poi.playGroups,
    ...(poi.scenarioTags ?? []),
    ...(poi.audienceTags ?? []),
    ...(poi.contextTags ?? []),
    ...poi.suitableFor,
    ...poi.notSuitableFor,
    ...(poi.agentOperationalRules?.preferWhen ?? []),
    ...(poi.agentOperationalRules?.avoidWhen ?? []),
    ...(poi.factualReviewSignals?.pros ?? []),
    ...(poi.factualReviewSignals?.cons ?? []),
    ...(poi.factualReviewSignals?.hiddenFriction ?? []),
    ...(reviewSignal?.highlightSignals ?? []),
    ...(reviewSignal?.riskSignals ?? [])
  ].join(" ");
}

function groupSizeMinimum(poi: MockPOI) {
  const fit = poi.groupSizeFit;
  if (typeof fit === "object") return fit.min ?? 1;
  if (typeof fit === "string") {
    const match = fit.match(/(\d+)/);
    if (match) return Number(match[1]);
  }
  return 1;
}

function isStrongMultiPersonPoi(poi: MockPOI) {
  const text = poiText(poi);
  return /烧烤|KTV|剧本杀|密室|麻将|棋牌|桌游|多人球类|生日局套餐/.test(text) || groupSizeMinimum(poi) >= 3;
}

function subCategoryOf(poi: MockPOI) {
  return poi.subCategory ?? poi.subcategory ?? poi.type ?? poi.category;
}

function isAfterMealPreferredPoi(poi: MockPOI, intent: MoodIntent, reviewSignal?: PoiReviewSignal) {
  const afterMeal = intent.afterMealIntent;
  if (!afterMeal?.alreadyEaten) return false;

  const text = poiText(poi, reviewSignal);
  const subCategory = subCategoryOf(poi);
  if (isMealMainPoi(poi) || poi.isSupportService || poi.playGroups.includes("service_support")) return false;
  if (isLongImmersivePoi(poi) && !hasExplicitImmersiveIntent(intent)) return false;
  if (poi.playGroups.includes("sports_active") && !hasExplicitSportsIntent(intent)) return false;

  const mallMatch = poi.playGroups.includes("mall_safe_choice") || hasAny([text], ["轻购物", "商场", "室内", "逛街"]);
  const parkMatch = poi.playGroups.includes("outdoor_nature") && hasAny([text], ["公园", "步道", "散步", "湖", "草坪", "轻徒步"]);
  const relaxMatch = poi.playGroups.includes("relax_healing") && hasAny([text], ["茶", "咖啡", "甜品", "低强度", "坐坐", "休息", "安静"]);
  const cultureMatch = poi.playGroups.includes("culture_entertainment") && hasAny([text], ["展览", "书店", "快闪", "艺术", "文化"]);

  if (afterMeal.preferredActivityStyle === "mall") return mallMatch;
  if (afterMeal.preferredActivityStyle === "park" || afterMeal.preferredActivityStyle === "walk") return mallMatch || parkMatch;
  if (afterMeal.preferredActivityStyle === "relax") return relaxMatch || mallMatch;
  if (afterMeal.preferredActivityStyle === "light_social") return mallMatch || relaxMatch || cultureMatch;

  return mallMatch || parkMatch || relaxMatch || cultureMatch || ["轻购物", "茶馆", "展览", "书店活动", "艺术快闪"].includes(subCategory);
}

function afterMealRiskPenalty(poi: MockPOI, intent: MoodIntent) {
  if (!intent.afterMealIntent?.alreadyEaten) return 0;
  if (isMealMainPoi(poi)) return 55;
  if (poi.isSupportService || poi.playGroups.includes("service_support")) return 35;
  if (isLongImmersivePoi(poi) && !hasExplicitImmersiveIntent(intent)) return 34;
  if (poi.playGroups.includes("sports_active") && !hasExplicitSportsIntent(intent)) return 24;
  return 0;
}

function afterMealFitBonus(poi: MockPOI, intent: MoodIntent, reviewSignal?: PoiReviewSignal) {
  if (!intent.afterMealIntent?.alreadyEaten) return 0;
  return isAfterMealPreferredPoi(poi, intent, reviewSignal) ? 18 : 0;
}

function budgetMax(intent: MoodIntent) {
  if (typeof intent.budgetMaxPerPerson === "number" && Number.isFinite(intent.budgetMaxPerPerson)) {
    return intent.budgetMaxPerPerson;
  }
  if (intent.budgetPreference === "0-50") return 50;
  if (intent.budgetPreference === "50-100") return 100;
  if (intent.budgetPreference === "100-200") return 200;
  return undefined;
}

function memoryHintScoreAdjustment(poi: MockPOI, intent: MoodIntent) {
  const hints = intent.appliedMemoryHints ?? intent.memoryHints ?? [];
  if (!hints.length) return 0;
  const joinedHints = hints.join(" ");
  const text = poiText(poi);
  let score = 0;
  if (/户外|运动/.test(joinedHints)) {
    if (poi.playGroups.includes("sports_active") || poi.playGroups.includes("outdoor_nature")) score += 10;
    if (isMealMainPoi(poi)) score -= 12;
  }
  if (/宠物/.test(joinedHints)) {
    if (poi.petFriendly || poi.contextTags?.includes("pet_friendly")) score += 14;
    else score -= 16;
  }
  if (/单人|强多人/.test(joinedHints) && (intent.scenarioType === "solo" || (intent.groupSize ?? 2) <= 1) && /烧烤|KTV|麻将|棋牌|剧本杀|密室/.test(text)) {
    score -= 20;
  }
  return score;
}

function shopQualityAdjustment(poi: MockPOI) {
  const rating = typeof poi.rating === "number" ? poi.rating : 4.1;
  const reviewCount = typeof poi.reviewCount === "number" ? poi.reviewCount : 0;
  const popularityScore = typeof poi.popularityScore === "number" ? poi.popularityScore : 50;
  const qualityScore = typeof poi.qualityScore === "number" ? poi.qualityScore : Math.round((rating - 3.5) * 45);
  const confidence = reviewCount >= 500 ? 1 : reviewCount >= 120 ? 0.65 : 0.35;
  let adjustment = 0;
  if (rating >= 4.7) adjustment += 9 * confidence;
  else if (rating >= 4.4) adjustment += 5 * confidence;
  else if (rating < 4.0) adjustment -= 16;
  adjustment += (qualityScore - 60) * 0.12;
  adjustment += Math.min(8, Math.max(0, (popularityScore - 55) * 0.08));
  return Math.round(adjustment);
}

function shopQualityRiskPenalty(poi: MockPOI) {
  const rating = typeof poi.rating === "number" ? poi.rating : 4.1;
  const reviewCount = typeof poi.reviewCount === "number" ? poi.reviewCount : 0;
  if (rating < 4.0) return 12;
  if (rating >= 4.7 && reviewCount < 80) return 5;
  return 0;
}

function pricePenalty(poi: MockPOI, intent: MoodIntent) {
  const max = budgetMax(intent);
  if (!max) {
    if (intent.budgetPreference === "unlimited" || intent.budgetPreference === "200+") return 0;
    return 0;
  }

  if (poi.avgCost <= max) return 0;
  return poi.avgCost > max * 1.5 ? 22 : 12;
}

function foodPreferenceBonus(poi: MockPOI, intent: MoodIntent, reviewSignal?: PoiReviewSignal) {
  const preferences = intentFoodPreferences(intent);
  const text = poiText(poi, reviewSignal);
  let score = 0;

  if ((preferences.includes("正餐优先") || shouldPrioritizeMeal(intent)) && hasAny([text], ["餐厅", "食集", "食堂", "正餐", "家庭餐厅", "小吃", "商场餐饮"])) score += 14;
  if (preferences.includes("小吃") && hasAny([text], ["小吃", "夜食", "串串", "甜品"])) score += 10;
  if (preferences.includes("咖啡甜品") && hasAny([text], ["咖啡", "甜品", "下午茶"])) score += 10;
  if (preferences.includes("火锅/辣味") && hasAny([text], ["辣", "火锅", "串串"])) score += 8;
  if (preferences.includes("清淡") && hasAny([text], ["清淡", "轻食", "素食", "茶"])) score += 10;
  if (preferences.includes("西餐/简餐") && hasAny([text], ["西餐", "简餐", "轻食", "咖啡"])) score += 8;
  if (preferences.includes("适合小朋友") && hasAny([text], ["亲子", "家庭餐厅", "儿童", "孩子"])) score += 14;
  if (preferences.includes("素食友好") && hasAny([text], ["素食", "清淡", "轻食"])) score += 12;

  return score;
}

function foodAvoidancePenalty(poi: MockPOI, intent: MoodIntent, reviewSignal?: PoiReviewSignal) {
  const avoidances = intent.foodAvoidance ?? [];
  const text = poiText(poi, reviewSignal);
  let penalty = 0;

  if (avoidances.includes("不喝酒") && hasAny([text], ["酒", "小酒馆", "夜生活", "Live"])) penalty += 30;
  if (avoidances.includes("不吃辣") && hasAny([text], ["辣", "火锅", "串串"])) penalty += 24;
  if (avoidances.includes("不吃甜") && hasAny([text], ["甜品", "甜"])) penalty += 12;
  if (avoidances.includes("不吃生冷") && hasAny([text], ["生冷", "冰", "冷餐"])) penalty += 12;
  if (avoidances.includes("不吃油腻") && hasAny([text], ["火锅", "串串", "炸", "夜食"])) penalty += 14;
  if (avoidances.includes("不吃牛羊") && hasAny([text], ["牛", "羊"])) penalty += 16;
  if (avoidances.includes("不吃海鲜") && hasAny([text], ["海鲜", "鱼", "虾"])) penalty += 16;
  if (avoidances.includes("素食") && hasAny([text], ["牛", "羊", "肉", "串串", "火锅"])) penalty += 20;

  return penalty;
}

function petTransitPenalty(poi: MockPOI, intent: MoodIntent, mapContext?: MapRouteContext) {
  if (!intent.hasPet) return 0;
  let penalty = 0;
  if (!(poi.petFriendly || poi.contextTags?.includes("pet_friendly"))) penalty += 38;
  const mode = mapContext?.recommendedMode;
  if (mode === "metro" || mode === "bus" || mode === "mixed") penalty += 18;
  return penalty;
}

function groupSizePenalty(poi: MockPOI, intent: MoodIntent) {
  const size = intent.groupSize ?? 2;
  if (size < groupSizeMinimum(poi)) return intent.scenarioType === "solo" ? 42 : 24;
  if (intent.scenarioType === "solo" && isStrongMultiPersonPoi(poi)) return 50;
  return 0;
}

const MAX_EVALUATED_CANDIDATES = 36;

function routeModeForPreference(intent: MoodIntent): RouteMode | undefined {
  if (intent.hasPet && intent.mobilityPreference !== "drive" && intent.mobilityPreference !== "short_walk") return "taxi";
  if (intent.mobilityPreference === "metro") return "metro";
  if (intent.mobilityPreference === "taxi") return "taxi";
  if (intent.mobilityPreference === "short_walk") return "mixed";
  return undefined;
}

function computeRiskPenalty(poi: MockPOI, reviewSignal: PoiReviewSignal, intent: MoodIntent) {
  let penalty = 0;
  const isParentChild = isParentChildIntent(intent);

  if (hasHardExplicitActivity(intent) && !poiMatchesExplicitActivity(poi, intent)) {
    penalty += explicitActivityMismatchPenalty(poi, intent) * 0.45;
  }

  if (poi.crowdLevelBase === "high") penalty += 12;
  if (poi.reservationRequired) penalty += 5;
  if (reviewSignal.riskSignals.some((signal) => signal.includes("停车"))) penalty += 8;
  if (reviewSignal.riskSignals.some((signal) => signal.includes("排队") || signal.includes("人多"))) penalty += 10;
  if (reviewSignal.riskSignals.some((signal) => signal.includes("烟味"))) penalty += 7;
  if (intent.constraints.includes("别排队") && poi.crowdLevelBase === "high") penalty += 12;
  if (intent.constraints.includes("别太贵") && poi.avgCost > 120) penalty += 10;
  penalty += pricePenalty(poi, intent);
  penalty += shopQualityRiskPenalty(poi);
  penalty += afterMealRiskPenalty(poi, intent);
  penalty += foodAvoidancePenalty(poi, intent, reviewSignal);
  penalty += longImmersivePenalty(poi, intent) * 0.7;
  penalty += activityDurationPenalty(poi, intent) * 0.7;
  penalty += morningActivityPenalty(poi, intent) * 0.75;
  penalty += weatherOutdoorPenalty(poi, intent) * 0.8;
  penalty += Math.max(0, outdoorActivityPenalty(poi, intent)) * 0.65;
  penalty += Math.max(0, sportsEquipmentPenalty(poi, intent)) * 0.7;
  if ((intent.constraints.includes("别太累") || intent.constraints.includes("低体力")) && poi.durationMinutes > 180) penalty += 8;
  if (intent.constraints.includes("优先室内") && poi.indoorOutdoor === "outdoor") penalty += 10;
  if (poi.environmentalLimits?.queueExposure === "outdoor" && intent.mood.includes("rainy_day")) penalty += 10;
  if (poi.environmentalLimits?.weatherSensitive === "high" && intent.mood.includes("rainy_day")) penalty += 14;
  if (poi.environmentalLimits?.acousticProfile === "loud" && intent.energyLevel === "low") penalty += 9;
  if ((poi.environmentalLimits?.parkingStress === "extreme" || poi.environmentalLimits?.parkingStress === "high") && intent.constraints.includes("别太远")) penalty += 6;
  if ((poi.environmentalLimits?.stationWalkMeters ?? 0) > 800 && (intent.energyLevel === "low" || isParentChild)) penalty += 8;
  if (poi.agentOperationalRules?.reservationCriticality === "high") penalty += 7;
  if (intent.mood.includes("sports") && hasAny([poiText(poi, reviewSignal)], ["电竞", "网吧", "开黑", "KTV", "桌游", "剧本", "密室"])) penalty += 28;
  if (isFriendsIntent(intent)) {
    penalty += friendScenarioPenalty(poi) * 0.45;
    if (poi.playGroups.includes("outdoor_nature") && !hasAny([intent.rawQuery], ["户外", "公园", "自然", "走走", "散步", "露营", "骑行"])) penalty += 18;
  }
  penalty += familyKidsAdultMismatchPenalty(poi, intent) * 0.65;
  penalty += minorSafetyPenalty(poi, intent) * 0.5;
  penalty += Math.max(0, nonMealRestaurantPenalty(poi, intent, 0)) * 0.65;
  penalty += Math.max(0, cafeDessertTimingPenalty(poi, intent, 0)) * 0.55;
  penalty += Math.max(0, mealTimingPenalty(poi, intent)) * 0.45;
  penalty += Math.max(0, restLoungePlacementPenalty(poi, intent, 0)) * 0.4;
  if (isLowEnergyIntent(intent) && poi.environmentalLimits?.acousticProfile === "loud") penalty += 24;
  if (isParentChild) {
    const harshOutdoorFamilyFriction = poi.playGroups.includes("family_kids") && (poi.environmentalLimits?.stationWalkMeters ?? 0) > 1000 && poi.environmentalLimits?.weatherSensitive === "high" && poi.environmentalLimits?.queueExposure === "outdoor";
    if (harshOutdoorFamilyFriction && (intent.energyLevel === "low" || intent.constraints.includes("别太累") || intent.constraints.includes("少走路"))) penalty += 28;
    if ((poi.walkMinutesToStation ?? 0) > 10) penalty += 8;
    if (poi.environmentalLimits?.acousticProfile === "loud") penalty += 14;
    if (poi.environmentalLimits?.seatingComfort === "low") penalty += 8;
    if (poi.environmentalLimits?.parkingStress === "extreme") penalty += 8;
    if (poi.environmentalLimits?.queueExposure === "outdoor" || poi.environmentalLimits?.queueExposure === "semi_covered") penalty += 8;
    if (poi.district.includes("创研")) penalty += 10;
  }
  if (intent.hasElder || intent.ageGroup === "elder") {
    if ((poi.environmentalLimits?.stationWalkMeters ?? 0) > 700) penalty += 10;
    if (poi.environmentalLimits?.acousticProfile === "loud") penalty += 16;
    if (poi.environmentalLimits?.seatingComfort === "low") penalty += 10;
  }

  return clamp(penalty, 0, 55);
}

function contextRiskPenalty(
  mapContext: MapRouteContext,
  weatherContext: WeatherContext,
  availabilityContext: ReturnType<typeof getAvailabilityContext>,
  intent: MoodIntent
) {
  let penalty = 0;

  if (mapContext.congestionLevel === "high") penalty += 8;
  if (mapContext.parkingPressure === "high") penalty += 6;
  if (mapContext.parkingPressure === "extreme") penalty += 10;
  if (mapContext.walkingMeters > 800 && (intent.energyLevel === "low" || isParentChildIntent(intent))) penalty += 9;
  if (mapContext.weatherRisk === "high") penalty += 10;
  if (weatherContext.weatherType === "rainy") penalty += 5;
  if (weatherContext.outdoorComfortScore < 55) penalty += 8;
  if (availabilityContext.queueRisk === "high") penalty += 10;
  if (availabilityContext.ticketOrSeatRisk === "high") penalty += 8;

  return penalty;
}

function computeIntentFit(poi: MockPOI, candidate: CandidatePoi, intent: MoodIntent) {
  let score = 35 + candidate.searchScore * 0.45;
  const isParentChild = isParentChildIntent(intent);

  if (hasHardExplicitActivity(intent)) {
    if (poiMatchesExplicitActivity(poi, intent)) {
      score += explicitActivityMatchBoost(poi, intent) * 0.55;
    } else {
      score -= explicitActivityMismatchPenalty(poi, intent) * 0.6;
    }
  }

  if (intent.constraints.includes("别冷场") && hasAny([...poi.tags, ...poi.playGroups, ...(poi.scenarioTags ?? []), ...(poi.contextTags ?? [])], ["朋友", "生日", "活动", "演出", "KTV", "商场", "不想冷场"])) {
    score += 12;
  }

  if (intent.budgetLevel === "low" && poi.avgCost <= 100) score += 10;
  if (!pricePenalty(poi, intent) && budgetMax(intent)) score += 8;
  score += foodPreferenceBonus(poi, intent);
  if (intent.hasPet && (poi.petFriendly || poi.contextTags?.includes("pet_friendly"))) score += 28;
  if (intent.hasPet && !(poi.petFriendly || poi.contextTags?.includes("pet_friendly"))) score -= 28;
  score -= groupSizePenalty(poi, intent) * 0.8;
  score += shopQualityAdjustment(poi);
  score += memoryHintScoreAdjustment(poi, intent);
  score += outdoorActivityBonus(poi, intent);
  score += afterMealFitBonus(poi, intent);
  score -= foodAvoidancePenalty(poi, intent) * 0.5;
  if (intent.energyLevel === "low" && poi.durationMinutes <= 150) score += 8;
  if (intent.districtPreference && poi.district.includes(intent.districtPreference)) score += 12;
  if (intent.mood.includes("rainy_day")) score += (poi.agentOperationalRules?.rainyDayPriorityScore ?? 45) / 10;
  if (intent.energyLevel === "low" && poi.environmentalLimits?.seatingComfort === "high") score += 7;
  if (intent.constraints.includes("别冷场") && poi.environmentalLimits?.acousticProfile !== "quiet") score += 4;
  if (isFriendsIntent(intent) && !friendScenarioPenalty(poi)) score += 8;
  if (isFriendsIntent(intent) && poi.playGroups.includes("outdoor_nature") && !hasAny([intent.rawQuery], ["户外", "公园", "自然", "走走", "散步", "露营", "骑行"])) score -= 18;
  if (intent.ageGroup === "minor" && minorSafetyPenalty(poi, intent) === 0) score += 10;
  const adultFamilyPenalty = familyKidsAdultMismatchPenalty(poi, intent);
  if (adultFamilyPenalty) score -= adultFamilyPenalty * 0.65;
  score -= nonMealRestaurantPenalty(poi, intent, 0) * 0.55;
  score -= cafeDessertTimingPenalty(poi, intent, 0) * 0.5;
  const mealPenalty = mealTimingPenalty(poi, intent);
  if (shouldPrioritizeMeal(intent) && isMealMainPoi(poi)) score += 24;
  if (mealPenalty < 0) score += Math.abs(mealPenalty);
  if (isParentChild && (poi.environmentalLimits?.stationWalkMeters ?? 0) <= 650) score += 8;
  if (isParentChild && poi.environmentalLimits?.seatingComfort === "high") score += 8;
  if (isParentChild && (poi.environmentalLimits?.acousticProfile === "quiet" || poi.environmentalLimits?.acousticProfile === "medium")) score += 8;
  if (isParentChild && poi.environmentalLimits?.indoorConnection) score += 6;
  if (isParentChild && poi.playGroups.includes("family_kids") && (poi.environmentalLimits?.stationWalkMeters ?? 0) > 1000 && poi.environmentalLimits?.weatherSensitive === "high" && poi.environmentalLimits?.queueExposure === "outdoor" && (intent.energyLevel === "low" || intent.constraints.includes("别太累") || intent.constraints.includes("少走路"))) score -= 22;
  if (isParentChild && poi.district.includes("绿港") && !intent.mood.includes("rainy_day") && intent.energyLevel !== "low") score += 8;
  if (isParentChild && poi.district.includes("环屿")) score += 6;
  if (intent.hasElder || intent.ageGroup === "elder") {
    if (poi.environmentalLimits?.seatingComfort === "high") score += 10;
    if (poi.environmentalLimits?.acousticProfile === "quiet" || poi.environmentalLimits?.acousticProfile === "medium") score += 10;
    if ((poi.environmentalLimits?.stationWalkMeters ?? 999) <= 500) score += 8;
  }
  const sportsPenalty = sportsEquipmentPenalty(poi, intent);
  if (sportsPenalty < 0) score += Math.abs(sportsPenalty);
  if (sportsPenalty > 0) score -= sportsPenalty * 0.4;
  score -= longImmersivePenalty(poi, intent) * 0.4;
  score -= activityDurationPenalty(poi, intent) * 0.35;
  score -= morningActivityPenalty(poi, intent) * 0.45;
  score -= weatherOutdoorPenalty(poi, intent) * 0.45;
  score -= morningActivityPenalty(poi, intent) * 0.55;
  score -= weatherOutdoorPenalty(poi, intent) * 0.55;

  return clamp(score);
}

function computeExecutionScore(
  poi: MockPOI,
  availabilityCount: number,
  availabilityContext: ReturnType<typeof getAvailabilityContext>
) {
  let score = 78;

  if (!poi.reservationRequired) score += 10;
  if (poi.reservationRequired && availabilityCount > 0) score += 8;
  if (availabilityContext.bookingRequired && availabilityContext.availableSlots.length) score += 6;
  if (availabilityContext.queueRisk === "high") score -= 10;
  if (availabilityContext.ticketOrSeatRisk === "high") score -= 10;
  if (availabilityContext.adapterStatus === "mock_ready") score += 3;
  if (poi.crowdLevelBase === "high") score -= 8;
  if (poi.confidence === "高") score += 6;
  if (poi.environmentalLimits?.indoorConnection) score += 5;
  if ((poi.environmentalLimits?.stationWalkMeters ?? 0) > 900) score -= 6;
  if (poi.agentOperationalRules?.reservationCriticality === "high" && availabilityCount === 0) score -= 10;

  return clamp(score);
}

function computeNoveltyScore(poi: MockPOI) {
  let score = 58;

  if (hasAny(poi.tags, ["工业", "展览", "演出", "夜生活", "文创", "拍照", "熊猫", "市集"])) {
    score += 20;
  }

  if (poi.playGroups.length >= 3) score += 8;
  if (poi.rating >= 4.6) score += 6;

  return clamp(score);
}

function computeScenarioFit(poi: MockPOI, reviewSignal: PoiReviewSignal, intent: MoodIntent) {
  let score = 58;
  const signalText = [
    poi.category,
    ...poi.playGroups,
    ...(poi.scenarioTags ?? []),
    ...(poi.audienceTags ?? []),
    ...(poi.contextTags ?? []),
    ...poi.tags,
    ...poi.suitableFor,
    ...(poi.agentOperationalRules?.preferWhen ?? []),
    ...(poi.factualReviewSignals?.pros ?? []),
    ...reviewSignal.highlightSignals
  ].join(" ");
  const avoidText = [
    ...poi.notSuitableFor,
    ...(poi.agentOperationalRules?.avoidWhen ?? []),
    ...(poi.factualReviewSignals?.cons ?? []),
    ...(poi.factualReviewSignals?.hiddenFriction ?? []),
    ...reviewSignal.riskSignals
  ].join(" ");

  if (hasHardExplicitActivity(intent)) {
    if (poiMatchesExplicitActivity(poi, intent)) {
      score += 34;
    } else {
      score -= 44;
    }
  }

  intent.preferredPlayGroups.forEach((group) => {
    const mappedGroups: Record<string, string[]> = {
      parent_child: ["family_kids", "mall_safe_choice", "outdoor_nature"],
      kids_activity: ["family_kids"],
      nature_education: ["outdoor_nature", "family_kids"],
      family_restaurant: ["family_kids", "mall_safe_choice"],
      low_energy: ["relax_healing", "mall_safe_choice"],
      indoor_safe_choice: ["mall_safe_choice", "culture_entertainment"],
      light_culture: ["culture_entertainment"],
      elder_friendly: ["relax_healing", "culture_entertainment", "mall_safe_choice"],
      birthday_party: ["social_entertainment", "culture_entertainment"],
      city_landmark: ["culture_entertainment"]
    };
    const candidates = mappedGroups[group] ?? [group];
    if (candidates.some((candidate) => signalText.includes(candidate) || poi.playGroups.includes(candidate))) score += 5;
  });
  score += foodPreferenceBonus(poi, intent, reviewSignal) * 0.8;
  score += shopQualityAdjustment(poi) * 0.55;
  score += afterMealFitBonus(poi, intent, reviewSignal) * 1.2;
  score += outdoorActivityBonus(poi, intent) * 0.9;
  score -= Math.max(0, outdoorActivityPenalty(poi, intent)) * 0.55;
  score -= foodAvoidancePenalty(poi, intent, reviewSignal) * 0.7;

  if (isParentChildIntent(intent)) {
    if (hasAny([signalText], ["亲子", "儿童", "孩子", "家庭", "自然", "低能量", "室内"])) score += 16;
    if (hasAny([avoidText], ["夜生活", "酒", "KTV", "声学环境偏吵", "高峰拥挤"])) score -= 20;
  }

  if (intent.scenarioType === "friends") {
    if (poi.playGroups.includes("family_kids")) score -= 36;
    if (hasAny([signalText], ["朋友", "热闹", "不冷场", "电玩", "桌游", "演出", "小吃"])) score += 14;
    if (hasAny([avoidText], ["太安静", "长辈", "低娱乐密度"])) score -= 8;
  }

  if (intent.energyLevel === "low") {
    if (hasAny([signalText], ["低能量", "安静", "座位舒适", "室内连通"])) score += 10;
    if (hasAny([avoidText], ["长距离步行", "声学环境偏吵", "转场时间长"])) score -= 14;
  }
  if (intent.afterMealIntent?.alreadyEaten) {
    if (isAfterMealPreferredPoi(poi, intent, reviewSignal)) score += 18;
    if (isMealMainPoi(poi)) score -= 42;
    if (isLongImmersivePoi(poi) && !hasExplicitImmersiveIntent(intent)) score -= 24;
  }
  if (intent.hasElder || intent.ageGroup === "elder") {
    if (hasAny([signalText], ["长辈", "安静", "茶", "座位舒适", "步行舒适"])) score += 12;
    if (hasAny([avoidText], ["声学环境偏吵", "长距离步行", "夜生活"])) score -= 18;
  }

  if (intent.mood.includes("sports") && hasAny([signalText], ["电竞", "网吧", "开黑", "KTV", "桌游", "剧本", "密室"])) score -= 34;

  if (intent.mood.includes("rainy_day")) {
    if (poi.indoorOutdoor === "indoor" || poi.environmentalLimits?.indoorConnection) score += 12;
    if (poi.environmentalLimits?.weatherSensitive === "high") score -= 16;
  }

  score -= activityDurationPenalty(poi, intent) * 0.35;

  return clamp(score);
}

function computeMobilityScore(poi: MockPOI, intent: MoodIntent, mapContext: MapRouteContext) {
  let score = 50 + mapContext.reliability * 30;
  const walkMinutes = poi.walkMinutesToStation ?? Math.round((poi.environmentalLimits?.stationWalkMeters ?? 720) / 80);

  if (mapContext.recommendedMode === "metro" || mapContext.recommendedMode === "mixed") score += 8;
  if (intent.mobilityPreference === "metro" && (mapContext.recommendedMode === "metro" || mapContext.recommendedMode === "mixed")) score += 14;
  if (intent.mobilityPreference === "metro" && mapContext.recommendedMode === "taxi") score -= 12;
  if (intent.mobilityPreference === "taxi" && mapContext.recommendedMode === "taxi") score += 10;
  if (intent.mobilityPreference === "taxi" && mapContext.congestionLevel === "high") score -= 8;
  if (intent.mobilityPreference === "drive" && (mapContext.parkingPressure === "high" || mapContext.parkingPressure === "extreme")) score -= 22;
  if (intent.mobilityPreference === "drive" && mapContext.parkingPressure === "low") score += 10;
  if (intent.mobilityPreference === "short_walk" && mapContext.walkingMeters <= 500) score += 16;
  if (intent.mobilityPreference === "short_walk" && mapContext.walkingMeters > 700) score -= 18;
  if (mapContext.estimatedMinutes <= 18) score += 8;
  if (mapContext.transferCount > 1) score -= 8;
  if (poi.accessibilityLevel === "high") score += 10;
  if (poi.accessibilityLevel === "low") score -= 10;
  if (walkMinutes <= 6) score += 10;
  if (walkMinutes > 10) score -= 8;
  if (walkMinutes > 15) score -= 10;
  if (poi.nearestStationId?.includes("halo") || poi.nearestStationId?.includes("east-gate")) score += 4;
  if (intent.energyLevel === "low" && walkMinutes > 10) score -= 10;
  if (isParentChildIntent(intent) && walkMinutes > 8) score -= 10;
  if (intent.mood.includes("rainy_day") && poi.environmentalLimits?.indoorConnection) score += 8;
  if (mapContext.parkingPressure === "extreme") score -= 10;
  if (mapContext.congestionLevel === "high" && mapContext.recommendedMode === "taxi") score -= 8;

  return clamp(score);
}

function computeComfortScore(poi: MockPOI, intent: MoodIntent, weatherContext: WeatherContext) {
  let score = 62;
  const limits = poi.environmentalLimits;

  if (limits?.seatingComfort === "high") score += 16;
  if (limits?.seatingComfort === "low") score -= 14;
  if (limits?.acousticProfile === "quiet" || limits?.acousticProfile === "private_room") score += 10;
  if (limits?.acousticProfile === "loud") score -= 16;
  if (limits?.weatherSensitive === "low") score += 8;
  if (limits?.weatherSensitive === "high") score -= intent.mood.includes("rainy_day") ? 22 : 8;
  if (limits?.queueExposure === "covered" || limits?.queueExposure === "none") score += 6;
  if (limits?.queueExposure === "outdoor") score -= intent.mood.includes("rainy_day") ? 16 : 8;
  if (limits?.parkingStress === "high" || limits?.parkingStress === "extreme") score -= 8;
  if (isParentChildIntent(intent) && limits?.acousticProfile === "loud") score -= 18;
  if (isParentChildIntent(intent) && limits?.seatingComfort === "high") score += 10;
  if (intent.energyLevel === "low" && limits?.seatingComfort === "high") score += 8;
  if (intent.hasElder || intent.ageGroup === "elder") {
    if (limits?.seatingComfort === "high") score += 12;
    if (limits?.acousticProfile === "quiet" || limits?.acousticProfile === "medium") score += 10;
    if (limits?.acousticProfile === "loud") score -= 16;
  }
  if (weatherContext.weatherType === "rainy" && poi.indoorOutdoor === "indoor") score += 8;
  if (weatherContext.weatherType === "rainy" && limits?.weatherSensitive === "high") score -= 16;
  if (weatherContext.outdoorComfortScore < 55 && poi.indoorOutdoor === "outdoor") score -= 14;
  if (weatherContext.outdoorComfortScore >= 75 && poi.indoorOutdoor !== "indoor") score += 6;
  if (intent.outdoorActivityIntent?.isOutdoorLeisure && intent.outdoorActivityIntent.needsLowIntensity) {
    if (limits?.seatingComfort === "high") score += 8;
    if (limits?.acousticProfile === "quiet" || limits?.acousticProfile === "medium") score += 8;
    if ((limits?.stationWalkMeters ?? 999) <= 650) score += 6;
    if (limits?.parkingStress === "high" || limits?.parkingStress === "extreme") score -= 8;
  }

  return clamp(score);
}

function buildContextSignals(
  mapContext: MapRouteContext,
  weatherContext: WeatherContext,
  availabilityContext: ReturnType<typeof getAvailabilityContext>
) {
  return [
    mapContext.walkingMeters <= 500
      ? "这一路以短步行和稳定接驳为主，转场不太折腾。"
      : `从最近站点到目的地约 ${mapContext.walkingMeters} 米，低体力出行要预留缓冲。`,
    mapContext.parkingPressure === "high" || mapContext.parkingPressure === "extreme"
      ? "停车压力偏高，系统更倾向地铁或短接驳到达。"
      : "",
    weatherContext.weatherType === "rainy"
      ? "下午有降雨风险，系统会降低户外和半室外等待的权重。"
      : weatherContext.outdoorComfortScore >= 75
        ? "天气舒适度较好，可以保留短时户外内容。"
        : "",
    mapContext.recommendedMode === "bus" ? "公交成本低但等车和换乘不稳定，雨天体验会变差。" : "",
    mapContext.recommendedMode === "bus" && mapContext.waitTimeMins ? `公交预计等车约 ${mapContext.waitTimeMins} 分钟。` : "",
    mapContext.petAllowed === false ? "带宠物出行时，公共交通可能受限，建议优先打车/步行/自驾，并提前确认场所是否允许宠物进入。" : "",
    availabilityContext.bookingRequired
      ? "这一站建议提前确认预约，避免到场被动等待。"
      : availabilityContext.queueRisk === "high"
        ? "这站存在排队风险，适合准备备用点。"
        : "",
  ].filter(Boolean).slice(0, 5);
}

function inferCurrentDay(intent: MoodIntent) {
  if (intent.rawQuery.includes("周六") || intent.rawQuery.includes("星期六")) return "Saturday";
  if (intent.rawQuery.includes("周日") || intent.rawQuery.includes("周天") || intent.rawQuery.includes("星期日") || intent.rawQuery.includes("星期天")) return "Sunday";
  return undefined;
}

function buildScoreBreakdown(
  poi: MockPOI,
  candidate: CandidatePoi,
  reviewSignal: PoiReviewSignal,
  intent: MoodIntent,
  availabilityCount: number,
  mapContext: MapRouteContext,
  weatherContext: WeatherContext,
  availabilityContext: ReturnType<typeof getAvailabilityContext>
): ScoreBreakdown {
  const profile = resolveScoringProfile(intent);
  const childSuitability = computeChildSuitabilityScore(poi, intent);
  const intentFitScore = computeIntentFit(poi, candidate, intent);
  const scenarioFitScore = isParentChildIntent(intent)
    ? clamp(computeScenarioFit(poi, reviewSignal, intent) * 0.35 + childSuitability.childSuitabilityScore * 0.65)
    : computeScenarioFit(poi, reviewSignal, intent);
  const mobilityScore = computeMobilityScore(poi, intent, mapContext);
  const reviewSignalScore = clamp(reviewSignal.reviewScore);
  const executionReadinessScore = computeExecutionScore(poi, availabilityCount, availabilityContext);
  const comfortScore = computeComfortScore(poi, intent, weatherContext);
  const rawRiskPenalty =
    computeRiskPenalty(poi, reviewSignal, intent) +
    petTransitPenalty(poi, intent, mapContext) +
    groupSizePenalty(poi, intent) +
    contextRiskPenalty(mapContext, weatherContext, availabilityContext, intent) +
    (isParentChildIntent(intent) && !childSuitability.eligibleAsMainStop ? 45 : 0);
  const riskPenalty = clamp(rawRiskPenalty * 0.35 * profile.riskPenaltyScale, 0, 30);
  const noveltyScore = computeNoveltyScore(poi);
  const totalScore = clamp(
    calculateWeightedScore(
      {
        intentFitScore,
        scenarioFitScore,
        mobilityScore,
        reviewSignalScore,
        executionReadinessScore,
        comfortScore,
        noveltyScore,
        riskPenalty
      },
      profile
    )
  );

  return {
    intentFitScore: Math.round(intentFitScore),
    scenarioFitScore: Math.round(scenarioFitScore),
    mobilityScore: Math.round(mobilityScore),
    reviewSignalScore: Math.round(reviewSignalScore),
    executionReadinessScore: Math.round(executionReadinessScore),
    comfortScore: Math.round(comfortScore),
    childSuitabilityScore: Math.round(childSuitability.childSuitabilityScore),
    riskPenalty: Math.round(riskPenalty),
    noveltyScore: Math.round(noveltyScore),
    totalScore: Math.round(totalScore),
    scoringConfigVersion: SCORING_CONFIG_VERSION,
    scoringProfile: profile.name,
    appliedWeights: profile.weights,
    reviewScore: Math.round(reviewSignalScore),
    executionScore: Math.round(executionReadinessScore),
    routeCoherenceScore: Math.round(mobilityScore)
  };
}

function shortlistCandidatesForEvaluation(candidates: CandidatePoi[], intent: MoodIntent) {
  if (candidates.length <= MAX_EVALUATED_CANDIDATES) return candidates;
  const byPoiId = new Map<string, CandidatePoi>();
  const add = (candidate: CandidatePoi) => {
    if (!byPoiId.has(candidate.poi.id)) byPoiId.set(candidate.poi.id, candidate);
  };
  if (hasHardExplicitActivity(intent)) {
    candidates.filter((candidate) => poiMatchesExplicitActivity(candidate.poi, intent)).slice(0, 14).forEach(add);
  }
  candidates.slice(0, MAX_EVALUATED_CANDIDATES).forEach(add);
  return Array.from(byPoiId.values()).slice(0, MAX_EVALUATED_CANDIDATES);
}

export function planEvaluatorAgent(
  candidates: CandidatePoi[],
  reviewSignals: PoiReviewSignal[],
  intent: MoodIntent
): EvaluatedPoi[] {
  const reviewByPoiId = new Map(reviewSignals.map((signal) => [signal.poiId, signal]));
  const candidatesToEvaluate = shortlistCandidatesForEvaluation(candidates, intent);

  return candidatesToEvaluate
    .map((candidate) => {
      const weatherContext = getWeatherForecast({
        currentDay: inferCurrentDay(intent),
        timeWindow: intent.timePreference,
        district: candidate.poi.district,
        weather: intent.weather,
        temperature: intent.temperature
      });
      const mapContext = getMapRouteContext({
        toPoi: candidate.poi,
        timeWindow: intent.timePreference,
        mode: routeModeForPreference(intent),
        hasPet: intent.hasPet,
        weatherType: weatherContext.weatherType
      });
      const availabilityContext = getAvailabilityContext(candidate.poi, {
        currentDay: inferCurrentDay(intent),
        timeWindow: intent.timePreference
      });
      const availability = availabilityContext.bookingRequired
        ? ({
            id: `ctx-${candidate.poi.id}`,
            poiId: candidate.poi.id,
            weekday: { afternoon: [], evening: [] },
            weekend: { afternoon: [], evening: [] },
            availableSlots: availabilityContext.availableSlots,
            soldOutRisk: availabilityContext.soldOutRisk,
            bookingRequired: availabilityContext.bookingRequired,
            fallbackPoiIds: availabilityContext.fallbackPoiIds
          } satisfies import("../types/sandbox").MockAvailability)
        : undefined;
      const trafficEvents = getTrafficEvents({ district: candidate.poi.district }).filter(
        (event) => event.affectedPoiIds.includes(candidate.poi.id)
      );
      const reviewSignal =
        reviewByPoiId.get(candidate.poi.id) ??
        ({
          poiId: candidate.poi.id,
          reviewCount: 0,
          highlightSignals: [],
          riskSignals: [],
          positiveKeywords: [],
          negativeKeywords: [],
          representativeReviewTexts: [],
          reviewScore: 60
        } satisfies PoiReviewSignal);

      return {
        ...candidate,
        reviewSignal,
        availability,
        mapContext,
        weatherContext,
        availabilityContext,
        contextSignals: buildContextSignals(mapContext, weatherContext, availabilityContext),
        trafficEvents,
        scoreBreakdown: buildScoreBreakdown(
          candidate.poi,
          candidate,
          reviewSignal,
          intent,
          availability ? 1 : 0,
          mapContext,
          weatherContext,
          availabilityContext
        )
      };
    })
    .sort((a, b) => b.scoreBreakdown.totalScore - a.scoreBreakdown.totalScore);
}
