import { getPois } from "../server/sandboxRepository";
import type { MockPOI } from "../types/sandbox";
import { computeChildSuitabilityScore, isParentChildIntent } from "./childSuitability";
import {
  explicitActivityLabel,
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
  isMinorIntent,
  isLongImmersivePoi,
  hasExplicitImmersiveIntent,
  hasExplicitSportsIntent,
  nonMealRestaurantPenalty,
  mealWindowActive,
  mealTimingPenalty,
  longImmersivePenalty,
  minorSafetyPenalty,
  restLoungePlacementPenalty,
  sportsEquipmentPenalty
} from "./scenarioRules";
import type { CandidatePoi, MoodIntent } from "./types";

const PLAY_GROUP_ALIASES: Record<string, string[]> = {
  social_entertainment: ["social_entertainment"],
  culture_entertainment: ["culture_entertainment"],
  relax_healing: ["relax_healing"],
  sports_active: ["sports_active"],
  mall_safe_choice: ["mall_safe_choice"],
  family_kids: ["family_kids"],
  outdoor_nature: ["outdoor_nature"],
  service_support: ["service_support"],
  essential_life_service: ["essential_life_service"],
  parent_child: ["family_kids", "mall_safe_choice", "outdoor_nature"],
  kids_activity: ["family_kids"],
  nature_education: ["outdoor_nature", "family_kids"],
  family_restaurant: ["family_kids", "mall_safe_choice"],
  low_energy: ["relax_healing", "mall_safe_choice"],
  indoor_safe_choice: ["mall_safe_choice", "culture_entertainment"],
  light_culture: ["culture_entertainment"],
  elder_friendly: ["relax_healing", "culture_entertainment", "mall_safe_choice"],
  city_landmark: ["culture_entertainment"],
  birthday_party: ["social_entertainment", "culture_entertainment"]
};

const SCENARIO_ALIASES: Record<string, string[]> = {
  social_entertainment: ["朋友局", "不想冷场"],
  culture_entertainment: ["雨天局", "外地朋友局", "怕踩雷"],
  relax_healing: ["低能量放松局", "长辈局"],
  mall_safe_choice: ["雨天局", "临时安排", "怕踩雷"],
  family_kids: ["亲子局"],
  parent_child: ["亲子局"],
  kids_activity: ["亲子局"],
  nature_education: ["亲子局"],
  low_energy: ["低能量放松局"],
  elder_friendly: ["长辈局"],
  city_landmark: ["外地朋友局"],
  birthday_party: ["生日局"]
};

function includesAny(values: string[], keywords: string[]) {
  const joined = values.join(" ");
  return keywords.some((keyword) => joined.includes(keyword));
}

function budgetLimit(intent: MoodIntent) {
  if (typeof intent.budgetMaxPerPerson === "number") return intent.budgetMaxPerPerson;
  if (intent.budgetPreference === "0-50") return 50;
  if (intent.budgetPreference === "50-100") return 100;
  if (intent.budgetPreference === "100-200") return 200;
  if (intent.budgetPreference === "200+") return 360;
  if (intent.budgetPreference === "unlimited") return 999;
  if (intent.budgetLevel === "low") return 95;
  if (intent.budgetLevel === "medium" || intent.budgetLevel === "unknown") return 180;
  return 320;
}

function intentFoodPreferences(intent: MoodIntent) {
  if (!intent.foodPreference) return [];
  return Array.isArray(intent.foodPreference) ? intent.foodPreference : [intent.foodPreference];
}

function textOfPoi(poi: MockPOI) {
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
    ...(poi.factualReviewSignals?.hiddenFriction ?? [])
  ].join(" ");
}

function foodPreferenceAdjustment(poi: MockPOI, intent: MoodIntent) {
  const preferences = intentFoodPreferences(intent);
  const avoidances = intent.foodAvoidance ?? [];
  const text = textOfPoi(poi);
  let score = 0;

  if (preferences.includes("正餐优先") && isMealMainPoi(poi)) score += 18;
  if (preferences.includes("小吃") && includesAny([text], ["小吃", "夜食", "串串", "甜品"])) score += 12;
  if (preferences.includes("咖啡甜品") && includesAny([text], ["咖啡", "甜品", "下午茶"])) score += 12;
  if (preferences.includes("火锅/辣味") && includesAny([text], ["辣", "火锅", "串串"])) score += 10;
  if (preferences.includes("清淡") && includesAny([text], ["清淡", "素食", "茶", "轻食"])) score += 10;
  if (preferences.includes("西餐/简餐") && includesAny([text], ["西餐", "简餐", "轻食", "咖啡"])) score += 8;
  if (preferences.includes("适合小朋友") && includesAny([text], ["亲子", "家庭餐厅", "儿童", "孩子"])) score += 14;
  if (preferences.includes("素食友好") && includesAny([text], ["素食", "清淡", "轻食"])) score += 12;

  if (avoidances.includes("不喝酒") && includesAny([text], ["酒", "小酒馆", "夜生活", "Live"])) score -= 30;
  if (avoidances.includes("不吃辣") && includesAny([text], ["辣", "火锅", "串串"])) score -= 24;
  if (avoidances.includes("不吃甜") && includesAny([text], ["甜品", "甜"])) score -= 14;
  if (avoidances.includes("不吃油腻") && includesAny([text], ["火锅", "串串", "炸", "夜食"])) score -= 14;
  if (avoidances.includes("不吃生冷") && includesAny([text], ["生冷", "冰", "冷餐"])) score -= 12;
  if (avoidances.includes("不吃牛羊") && includesAny([text], ["牛", "羊"])) score -= 16;
  if (avoidances.includes("不吃海鲜") && includesAny([text], ["海鲜", "鱼", "虾"])) score -= 16;
  if (avoidances.includes("素食") && includesAny([text], ["牛", "羊", "肉", "串串", "火锅"])) score -= 20;

  return score;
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
  const text = textOfPoi(poi);
  return /烧烤|KTV|剧本杀|密室|麻将|棋牌|桌游|多人球类|生日局套餐/.test(text) || groupSizeMinimum(poi) >= 3;
}

function subCategoryOf(poi: MockPOI) {
  return poi.subCategory ?? poi.subcategory ?? poi.type ?? poi.category;
}

function isAfterMealPreferredPoi(poi: MockPOI, intent: MoodIntent) {
  const afterMeal = intent.afterMealIntent;
  if (!afterMeal?.alreadyEaten) return false;

  const text = textOfPoi(poi);
  const subCategory = subCategoryOf(poi);
  if (isMealMainPoi(poi) || poi.isSupportService || poi.playGroups.includes("service_support")) return false;
  if (isLongImmersivePoi(poi) && !hasExplicitImmersiveIntent(intent)) return false;
  if (poi.playGroups.includes("sports_active") && !hasExplicitSportsIntent(intent)) return false;

  const mallMatch = poi.playGroups.includes("mall_safe_choice") || includesAny([text], ["轻购物", "商场", "逛街", "生活中心"]);
  const parkMatch = poi.playGroups.includes("outdoor_nature") && includesAny([text], ["公园", "步道", "散步", "湖", "草坪", "绿港", "轻徒步"]);
  const relaxMatch = poi.playGroups.includes("relax_healing") && includesAny([text], ["茶", "咖啡", "甜品", "低强度", "坐坐", "休息", "安静"]);
  const cultureMatch = poi.playGroups.includes("culture_entertainment") && includesAny([text], ["展览", "书店", "快闪", "艺术", "文化"]);

  if (afterMeal.preferredActivityStyle === "mall") return mallMatch;
  if (afterMeal.preferredActivityStyle === "park" || afterMeal.preferredActivityStyle === "walk") return mallMatch || parkMatch;
  if (afterMeal.preferredActivityStyle === "relax") return relaxMatch || mallMatch;
  if (afterMeal.preferredActivityStyle === "light_social") return mallMatch || relaxMatch || cultureMatch;

  return mallMatch || parkMatch || relaxMatch || cultureMatch || ["轻购物", "茶馆", "展览", "书店活动", "艺术快闪"].includes(subCategory);
}

function afterMealAdjustment(poi: MockPOI, intent: MoodIntent) {
  if (!intent.afterMealIntent?.alreadyEaten) return 0;
  if (isMealMainPoi(poi)) return -120;
  if (poi.isSupportService || poi.playGroups.includes("service_support")) return -80;
  if (isLongImmersivePoi(poi) && !hasExplicitImmersiveIntent(intent)) return -70;
  if (poi.playGroups.includes("sports_active") && !hasExplicitSportsIntent(intent)) return -48;
  if (isAfterMealPreferredPoi(poi, intent)) return 46;
  if (poi.playGroups.includes("social_entertainment") && !includesAny([intent.rawQuery], ["朋友", "热闹", "KTV", "桌游", "唱歌"])) return -18;
  return 0;
}

function memoryHintAdjustment(poi: MockPOI, intent: MoodIntent) {
  const hints = intent.appliedMemoryHints ?? intent.memoryHints ?? [];
  if (!hints.length) return 0;
  const text = textOfPoi(poi);
  const joinedHints = hints.join(" ");
  let score = 0;
  if (/户外|运动/.test(joinedHints)) {
    if (poi.playGroups.includes("sports_active") || poi.playGroups.includes("outdoor_nature")) score += 18;
    if (isMealMainPoi(poi)) score -= 20;
  }
  if (/宠物/.test(joinedHints)) {
    if (poi.petFriendly || poi.contextTags?.includes("pet_friendly")) score += 26;
    else score -= 24;
  }
  if (/单人|强多人/.test(joinedHints) && (intent.scenarioType === "solo" || (intent.groupSize ?? 2) <= 1)) {
    if (/烧烤|KTV|麻将|棋牌|剧本杀|密室/.test(text)) score -= 40;
    if (poi.playGroups.includes("culture_entertainment") || poi.playGroups.includes("relax_healing") || poi.playGroups.includes("mall_safe_choice")) score += 12;
  }
  return score;
}

function mobilityPreferenceAdjustment(poi: MockPOI, intent: MoodIntent) {
  if (intent.mobilityPreference === "metro") {
    return poi.accessibilityLevel === "high" || (poi.walkMinutesToStation ?? 99) <= 8 ? 12 : -10;
  }
  if (intent.mobilityPreference === "taxi") {
    return poi.environmentalLimits?.parkingStress === "extreme" ? -8 : 4;
  }
  if (intent.mobilityPreference === "drive") {
    if (poi.environmentalLimits?.parkingStress === "extreme") return -26;
    if (poi.environmentalLimits?.parkingStress === "high") return -18;
    return 8;
  }
  if (intent.mobilityPreference === "short_walk") {
    return (poi.environmentalLimits?.stationWalkMeters ?? 800) <= 500 || (poi.walkMinutesToStation ?? 99) <= 6 ? 14 : -16;
  }
  return 0;
}

function scorePoi(poi: MockPOI, intent: MoodIntent) {
  let score = 0;
  const reasons: string[] = [];
  const desiredGroups = intent.preferredPlayGroups.flatMap(
    (group) => PLAY_GROUP_ALIASES[group] ?? [group]
  );
  const desiredScenarioTags = intent.preferredPlayGroups.flatMap(
    (group) => SCENARIO_ALIASES[group] ?? []
  );
  const textSignals = [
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
    ...poi.notSuitableFor
  ];

  if (hasHardExplicitActivity(intent)) {
    if (poiMatchesExplicitActivity(poi, intent)) {
      score += explicitActivityMatchBoost(poi, intent);
      reasons.push(`锁定明确活动：${explicitActivityLabel(intent)}`);
    } else {
      score -= explicitActivityMismatchPenalty(poi, intent);
      reasons.push("不符合明确活动");
    }
  }

  if (includesAny(poi.playGroups, desiredGroups)) {
    score += 30;
    reasons.push("匹配玩法组");
  }

  if (desiredScenarioTags.length && includesAny(poi.scenarioTags ?? [], desiredScenarioTags)) {
    score += 12;
    reasons.push("匹配出行情境");
  }

  if (intent.scenarioType === "friends" && includesAny(poi.suitableFor, ["朋友", "结伴"])) {
    score += 18;
    reasons.push("适合朋友结伴");
  }

  if (isFriendsIntent(intent)) {
    const explicitOutdoor = includesAny([intent.rawQuery], ["户外", "公园", "自然", "走走", "散步", "露营", "骑行"]);
    if (poi.playGroups.includes("outdoor_nature") && !explicitOutdoor) {
      score -= 30;
      reasons.push("朋友局不默认户外自然");
    }
    const penalty = friendScenarioPenalty(poi);
    if (penalty) {
      score -= penalty;
      reasons.push("朋友局排除儿童主场");
    } else if (includesAny(textSignals, ["朋友", "社交", "展览", "演出", "小吃", "商圈", "桌游", "轻娱乐"])) {
      score += 16;
      reasons.push("朋友局适配");
    }
  }

  if (isMinorIntent(intent)) {
    const penalty = minorSafetyPenalty(poi, intent);
    if (penalty) {
      score -= penalty;
      reasons.push("未成年人安全降权");
    }
  } else if (intent.ageGroup === "unknown") {
    const penalty = minorSafetyPenalty(poi, intent);
    if (penalty) {
      score -= penalty;
      reasons.push("年龄敏感场所谨慎排序");
    }
  }

  const adultFamilyPenalty = familyKidsAdultMismatchPenalty(poi, intent);
  if (adultFamilyPenalty) {
    score -= adultFamilyPenalty;
    reasons.push("成人场景排除亲子主玩法");
  }

  const nonMealPenalty = nonMealRestaurantPenalty(poi, intent, 0);
  if (nonMealPenalty) {
    score -= nonMealPenalty;
    reasons.push("非饭点不优先正餐");
  }

  const cafePenalty = cafeDessertTimingPenalty(poi, intent, 0);
  if (cafePenalty) {
    score -= cafePenalty;
    reasons.push("晚间咖啡甜品不作主活动");
  }

  const mealPenalty = mealTimingPenalty(poi, intent);
  if (mealPenalty < 0) {
    score += Math.abs(mealPenalty);
    reasons.push("饭点优先正餐");
  } else if (mealPenalty > 0) {
    score -= mealPenalty;
  }

  const restPenalty = restLoungePlacementPenalty(poi, intent, 0);
  if (restPenalty > 0) {
    score -= restPenalty;
    reasons.push("休息类不适合作为第一主活动");
  }

  const immersivePenalty = longImmersivePenalty(poi, intent);
  if (immersivePenalty) {
    score -= immersivePenalty;
    reasons.push("长时沉浸项目不适合短方案");
  }

  const sportsPenalty = sportsEquipmentPenalty(poi, intent);
  if (sportsPenalty < 0) {
    score += Math.abs(sportsPenalty);
    reasons.push("明确运动需求");
  } else if (sportsPenalty > 0) {
    score -= sportsPenalty;
    reasons.push("运动装备或体力门槛");
  }

  if (isLowEnergyIntent(intent) && poi.environmentalLimits?.acousticProfile === "loud") {
    score -= 35;
    reasons.push("低能量避开高噪音");
  }

  if (intent.foodPreference === "正餐优先" && isMealMainPoi(poi)) {
    score += 18;
    reasons.push("匹配正餐偏好");
  }

  const foodAdjustment = foodPreferenceAdjustment(poi, intent);
  if (foodAdjustment > 0) {
    score += foodAdjustment;
    reasons.push("匹配饮食偏好");
  } else if (foodAdjustment < 0) {
    score += foodAdjustment;
    reasons.push("避开忌口");
  }

  if (intent.hasPet) {
    if (poi.petFriendly || poi.contextTags?.includes("pet_friendly")) {
      score += 42;
      reasons.push("宠物友好优先");
    } else {
      score -= 46;
      reasons.push("带宠物需确认准入");
    }
  }

  if ((intent.groupSize ?? 2) < groupSizeMinimum(poi) || (intent.scenarioType === "solo" && isStrongMultiPersonPoi(poi))) {
    score -= intent.scenarioType === "solo" ? 90 : 42;
    reasons.push("人数不匹配");
  }

  const memoryAdjustment = memoryHintAdjustment(poi, intent);
  if (memoryAdjustment > 0) {
    score += memoryAdjustment;
    reasons.push("参考历史反馈");
  } else if (memoryAdjustment < 0) {
    score += memoryAdjustment;
    reasons.push("避开历史反馈风险");
  }

  const mobilityAdjustment = mobilityPreferenceAdjustment(poi, intent);
  if (mobilityAdjustment > 0) {
    score += mobilityAdjustment;
    reasons.push("匹配出行方式");
  } else if (mobilityAdjustment < 0) {
    score += mobilityAdjustment;
    reasons.push("出行方式不合适");
  }

  const afterMealScore = afterMealAdjustment(poi, intent);
  if (afterMealScore > 0) {
    score += afterMealScore;
    reasons.push("匹配饭后轻量安排");
  } else if (afterMealScore < 0) {
    score += afterMealScore;
    reasons.push("不适合作为饭后轻逛主点");
  }

  if (intent.hasElder || intent.ageGroup === "elder") {
    if (poi.environmentalLimits?.acousticProfile === "quiet" || poi.environmentalLimits?.acousticProfile === "medium") score += 12;
    if (poi.environmentalLimits?.seatingComfort === "high") score += 12;
    if ((poi.environmentalLimits?.stationWalkMeters ?? 999) > 700) score -= 16;
    if (poi.environmentalLimits?.acousticProfile === "loud") score -= 20;
  }

  if (isParentChildIntent(intent)) {
    const childSuitability = computeChildSuitabilityScore(poi, intent);

    if (includesAny([...(poi.audienceTags ?? []), ...(poi.scenarioTags ?? []), ...poi.suitableFor, ...poi.tags, ...poi.playGroups], ["亲子", "孩子", "家庭", "family", "kids", "自然", "文化", "商圈", "family_kids"])) {
      score += 28;
      reasons.push("亲子友好");
    }

    if (poi.environmentalLimits?.acousticProfile === "quiet" || poi.environmentalLimits?.acousticProfile === "medium") {
      score += 8;
      reasons.push("噪音可控");
    }

    if ((poi.walkMinutesToStation ?? 99) <= 8) {
      score += 8;
      reasons.push("步行距离短");
    }

    if (poi.environmentalLimits?.indoorConnection || (poi.agentOperationalRules?.rainyDayPriorityScore ?? 0) >= 70) {
      score += 8;
      reasons.push("天气风险低");
    }

    if (includesAny(textSignals, ["KTV", "酒", "Live", "密室", "桌游", "夜生活", "演出", "小酒馆"])) {
      score -= 24;
    }

    score += childSuitability.childSuitabilityScore * 0.8;

    if (!childSuitability.eligibleAsMainStop) {
      score -= 70;
      reasons.push("未通过亲子主站硬门槛");
    } else {
      reasons.push(`儿童适配 ${childSuitability.childSuitabilityScore}`);
    }

    if (poi.environmentalLimits?.acousticProfile === "loud") score -= 14;
    if (poi.environmentalLimits?.queueExposure === "outdoor" || poi.environmentalLimits?.queueExposure === "semi_covered") score -= 8;
    if (poi.environmentalLimits?.weatherSensitive === "high" && intent.mood.includes("rainy_day")) score -= 18;
    if (poi.district.includes("创研")) score -= 10;
  }

  if (intent.mood.includes("avoid_awkward") && includesAny(textSignals, ["热闹", "活动", "KTV", "桌游", "演出", "商场", "好出片"])) {
    score += 14;
    reasons.push("不容易冷场");
  }

  if (!isParentChildIntent(intent) && intent.mood.includes("relax") && includesAny(textSignals, ["咖啡", "茶", "公园", "书店", "放松"])) {
    score += 12;
    reasons.push("节奏轻松");
  }

  if (intent.mood.includes("sports") && includesAny(textSignals, ["电竞", "网吧", "开黑", "KTV", "桌游", "剧本", "密室"])) {
    score -= 42;
    reasons.push("运动需求排除非运动娱乐");
  }

  if (intent.mood.includes("culture") && includesAny(textSignals, ["展览", "文化", "艺术", "博物馆", "工业"])) {
    score += 12;
    reasons.push("文化内容强");
  }

  if (intent.districtPreference && poi.district.includes(intent.districtPreference)) {
    score += 18;
    reasons.push("匹配片区偏好");
  }

  const limit = budgetLimit(intent);
  if (poi.avgCost <= limit) {
    score += 12;
    reasons.push("预算友好");
  } else {
    score -= intent.budgetPreference === "unlimited" || intent.budgetPreference === "200+" ? 4 : poi.avgCost > limit * 1.5 ? 28 : 16;
  }

  if (intent.energyLevel === "low" && poi.durationMinutes <= 150) {
    score += 8;
    reasons.push("不太累");
  }

  if (poi.confidence === "高") {
    score += 8;
    reasons.push("样本可信度高");
  }

  if (intent.constraints.includes("别排队") && poi.crowdLevelBase === "high") {
    score -= 15;
  }

  if (intent.constraints.includes("优先室内") && poi.indoorOutdoor === "outdoor") {
    score -= 12;
  }

  if (poi.reservationRequired && intent.rawQuery.includes("临时")) {
    score -= 8;
  }

  score += poi.rating * 2;

  return {
    score,
    reasons: reasons.length ? reasons : ["基础匹配"]
  };
}

export function citySearchAgent(intent: MoodIntent): CandidatePoi[] {
  const basePois = intent.districtPreference
    ? getPois({ district: intent.districtPreference })
    : getPois();
  const scored = basePois
    .map((poi) => {
      const result = scorePoi(poi, intent);

      return {
        poi,
        searchScore: result.score,
        matchedReasons: result.reasons
      };
    })
    .sort((a, b) => b.searchScore - a.searchScore);

  if (scored.length >= 15) {
    const ordered = hasHardExplicitActivity(intent)
      ? [
          ...scored.filter((candidate) => poiMatchesExplicitActivity(candidate.poi, intent)),
          ...scored.filter((candidate) => !poiMatchesExplicitActivity(candidate.poi, intent))
        ]
      : scored;
    const base = ordered.slice(0, Math.max(24, Math.min(ordered.length, 36)));

    if (mealWindowActive(intent)) {
      const seen = new Set(base.map((candidate) => candidate.poi.id));
      const mealBackfill = ordered
        .filter((candidate) => !seen.has(candidate.poi.id))
        .filter((candidate) => isMealMainPoi(candidate.poi))
        .slice(0, 8);

      return [...base, ...mealBackfill].slice(0, 44);
    }

    return base;
  }

  const seen = new Set(scored.map((candidate) => candidate.poi.id));
  const backfill = getPois()
    .filter((poi) => !seen.has(poi.id))
    .map((poi) => {
      const result = scorePoi(poi, intent);

      return {
        poi,
        searchScore: result.score - 5,
        matchedReasons: [...result.reasons, "补足候选池"]
      };
    })
    .sort((a, b) => b.searchScore - a.searchScore);

  return [...scored, ...backfill].slice(0, 24);
}
