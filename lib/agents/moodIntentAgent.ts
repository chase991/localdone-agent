import { getLlmProvider, getLlmStatus } from "../llm/provider";
import { withTimeoutResult } from "../utils/withTimeout";
import type {
  BudgetLevel,
  EnergyLevel,
  AgeGroup,
  MoodIntent,
  MoodType,
  PlanContext,
  ScenarioType,
  TimePreference
} from "./types";

type IntentRefinementResult = {
  intent: MoodIntent;
  llmUsed: boolean;
  fallbackReason?: string;
};

type LlmIntentPatch = Partial<{
  scenarioType: ScenarioType;
  mood: MoodType[];
  budgetLevel: BudgetLevel;
  energyLevel: EnergyLevel;
  timePreference: TimePreference;
  constraints: string[];
  preferredPlayGroups: string[];
}>;

const SCENARIO_TYPES: ScenarioType[] = [
  "friends",
  "couple",
  "parent_child",
  "family_kids",
  "elder_family",
  "solo",
  "group_party",
  "traveler",
  "low_energy"
];
const MOOD_TYPES: MoodType[] = [
  "want_fun",
  "avoid_awkward",
  "relax",
  "safe_choice",
  "culture",
  "sports",
  "rainy_day",
  "birthday"
];
const BUDGET_LEVELS: BudgetLevel[] = ["low", "medium", "high", "unknown"];
const ENERGY_LEVELS: EnergyLevel[] = ["low", "medium", "high"];
const TIME_PREFERENCES: TimePreference[] = [
  "morning",
  "afternoon",
  "late_afternoon",
  "evening",
  "night",
  "afternoon_to_evening",
  "morning_to_evening",
  "custom",
  "unknown"
];
const PLAY_GROUPS = [
  "social_entertainment",
  "culture_entertainment",
  "relax_healing",
  "mall_safe_choice",
  "family_kids",
  "parent_child",
  "kids_activity",
  "nature_education",
  "family_restaurant",
  "low_energy",
  "indoor_safe_choice",
  "light_culture",
  "elder_friendly",
  "city_landmark",
  "sports_active",
  "outdoor_nature",
  "birthday_party",
  "essential_life_service"
];

function hasAny(text: string, keywords: string[]) {
  return keywords.some((keyword) => text.includes(keyword));
}

function hasChildSignal(query: string) {
  const digitMatch = query.match(/(\d+)\s*岁/);
  const digitAge = digitMatch ? Number(digitMatch[1]) : undefined;

  return (
    hasAny(query, ["小朋友", "孩子", "小孩", "宝宝", "儿童", "亲子", "带娃", "幼儿园", "小学生"]) ||
    (typeof digitAge === "number" && digitAge <= 12) ||
    /[一二两三四五六七八九十]\s*岁/.test(query) ||
    /岁小朋友/.test(query)
  );
}

function inferAgeGroup(query: string, context?: PlanContext): AgeGroup {
  if (context?.ageGroup === "child" || context?.hasChild) return "child";
  if (context?.ageGroup === "elder" || context?.hasElder) return "elder";
  if (context?.ageGroup === "minor" || context?.hasMinor) return "minor";
  if (context?.ageGroup === "adult") return "adult";

  const age = Number(query.match(/(\d+)\s*岁/)?.[1] ?? 0);
  if (age && age < 18) return "minor";
  if (age && age >= 18) return "adult";
  if (hasAny(query, ["未成年", "未满18", "未满 18", "高中生", "初中生", "中学生"])) return "minor";
  if (hasAny(query, ["成人", "成年人", "大学生", "工作日下班", "下班"])) return "adult";

  return "unknown";
}

function hasRealFriendSignal(query: string) {
  return (
    hasAny(query, ["和朋友", "好朋友", "朋友局", "朋友一起", "跟朋友", "闺蜜", "同学", "搭子", "哥们"]) ||
    /几个人一起玩/.test(query)
  );
}

function inferChildAgeRange(query: string): MoodIntent["childAgeRange"] | undefined {
  const digitMatch = query.match(/(\d+)\s*岁/);
  const chineseAgeMap: Record<string, number> = {
    一: 1,
    二: 2,
    两: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9
  };
  const chineseMatch = query.match(/([一二两三四五六七八九])\s*岁/);
  const age = digitMatch ? Number(digitMatch[1]) : chineseMatch ? chineseAgeMap[chineseMatch[1]] : undefined;

  if (hasAny(query, ["幼儿园"]) || (age && age >= 3 && age <= 6)) return "preschool";
  if (hasAny(query, ["小学生"]) || (age && age >= 7)) return "school_age";
  if (age && age <= 2) return "toddler";
  if (hasChildSignal(query)) return "unknown";

  return undefined;
}

function inferDurationHours(query: string, context?: PlanContext) {
  if (typeof context?.durationHours === "number") return context.durationHours;
  const match = query.match(/(\d+(?:\.\d+)?)\s*(?:个)?小时/);
  if (match) return Number(match[1]);
  if (hasAny(query, ["半天", "半日"])) return 4;
  return undefined;
}

function inferAfterMealIntent(query: string): MoodIntent["afterMealIntent"] | undefined {
  if (inferMealThenLeisureIntent(query)?.shouldArrangeMeal) return undefined;
  const normalized = query.replace(/\s+/g, "");

  // “吃饭后” often means “plan dinner first, then relax”; keep that separate from already-eaten wording.
  if (
    normalized.includes("吃饭后") &&
    !hasAny(normalized, ["吃完饭", "吃了", "吃过了", "晚饭后", "午饭后"])
  ) {
    return undefined;
  }

  const alreadyEaten = hasAny(normalized, [
    "吃了晚饭",
    "吃了午饭",
    "晚饭后",
    "午饭后",
    "吃完饭",
    "饭后",
    "吃过了",
    "吃完想",
    "吃完准备"
  ]);

  if (!alreadyEaten) return undefined;

  const meal = hasAny(normalized, ["晚饭", "晚餐", "晚上", "傍晚"]) ? "dinner" : hasAny(normalized, ["午饭", "午餐", "中午"]) ? "lunch" : "unknown";
  const preferredActivityStyle = hasAny(normalized, ["商场", "逛街", "室内逛"])
    ? "mall"
    : hasAny(normalized, ["公园", "湖边", "步道", "散步", "走走", "出去走走"])
      ? "park"
      : hasAny(normalized, ["放松", "坐坐", "茶", "咖啡", "甜品", "休息"])
        ? "relax"
        : hasAny(normalized, ["朋友", "聊天", "小聚"])
          ? "light_social"
          : hasAny(normalized, ["逛逛", "随便逛"])
            ? "walk"
            : "unknown";

  return {
    meal,
    alreadyEaten: true,
    preferredActivityStyle
  };
}

function inferMealThenLeisureIntent(query: string): MoodIntent["mealThenLeisureIntent"] | undefined {
  const normalized = query.replace(/\s+/g, "");
  const shouldArrangeMeal = /准备吃了?饭.*(逛|走|回|玩)|打算吃了?饭.*(逛|走|回|玩)|想先吃饭再(逛|走|玩)|游完泳?吃饭(再|然后)?(逛|走|回|玩)|游泳后吃饭(再|然后)?(逛|走|回|玩)|玩完吃饭再(回|逛|走)|吃了饭(逛|走|回|玩)/.test(normalized);
  if (!shouldArrangeMeal) return undefined;
  const meal = hasAny(normalized, ["晚饭", "晚餐", "晚上", "傍晚"]) || hasAny(normalized, ["下午", "游泳", "回来"]) ? "dinner" : hasAny(normalized, ["午饭", "午餐", "中午"]) ? "lunch" : "unknown";
  const afterMealActivity = hasAny(normalized, ["商场", "逛街", "逛逛"]) ? "mall" :
    hasAny(normalized, ["公园", "散步", "走走", "步道"]) ? "park" :
    hasAny(normalized, ["茶", "坐坐", "甜品", "咖啡"]) ? "tea" :
    hasAny(normalized, ["朋友", "聊天"]) ? "light_social" :
    hasAny(normalized, ["逛", "走", "回"]) ? "walk" : "unknown";
  return { meal, shouldArrangeMeal: true, afterMealActivity };
}

function inferOutdoorActivityIntent(query: string): MoodIntent["outdoorActivityIntent"] | undefined {
  const normalized = query.replace(/\s+/g, "");
  const outdoorSignal = hasAny(normalized, [
    "户外活动",
    "户外运动",
    "想运动一下",
    "出去动一动",
    "动一动",
    "公园活动",
    "骑行",
    "飞盘",
    "球类",
    "露营",
    "烧烤",
    "野餐",
    "公园",
    "草坪",
    "采摘",
    "湖边",
    "散步",
    "轻徒步",
    "自然",
    "天气好出去玩"
  ]) || (hasAny(normalized, ["天气好", "晴天", "天气不错"]) && hasAny(normalized, ["出去玩", "户外", "带父母", "父母"]));

  if (!outdoorSignal) return undefined;

  const companions = uniq([
    hasAny(normalized, ["父母", "爸妈", "长辈", "老人"]) ? "elder" : "",
    hasAny(normalized, ["父母", "爸妈", "家庭", "一家人", "带娃", "孩子", "小朋友"]) ? "family" : "",
    hasRealFriendSignal(normalized) ? "friends" : ""
  ]);
  const needsLowIntensity = hasAny(normalized, ["父母", "爸妈", "长辈", "老人", "轻松", "别太累", "散步", "轻徒步"]);
  const shouldIncludeDinner = hasAny(normalized, ["晚上吃了饭回来", "晚上吃饭回来", "晚饭回来", "晚餐回来", "吃了饭回来"]);
  const timePreference = hasAny(normalized, ["早上出发", "上午出发", "玩一天", "一日"]) || shouldIncludeDinner
    ? "morning_to_evening"
    : hasAny(normalized, ["白天", "上午", "早上"])
      ? "daytime"
      : "unknown";
  const preferredSubCategories = uniq([
    hasAny(normalized, ["露营", "营地"]) ? "露营采摘" : "",
    hasAny(normalized, ["烧烤", "野餐"]) ? "烧烤野餐" : "",
    hasAny(normalized, ["公园", "草坪"]) ? "公园草坪" : "",
    hasAny(normalized, ["湖边"]) ? "湖边散步路线" : "",
    hasAny(normalized, ["采摘"]) ? "采摘园" : "",
    hasAny(normalized, ["自然", "生态"]) ? "生态活动" : "",
    hasAny(normalized, ["轻徒步", "散步", "走走"]) ? "轻徒步/散步路线" : "",
    hasAny(normalized, ["户外运动", "动一动", "骑行", "飞盘", "球类"]) ? "户外体育项目" : "",
    hasAny(normalized, ["户外运动", "动一动", "骑行", "飞盘", "球类"]) ? "户外体育项目" : "",
    "公园",
    "露营采摘",
    "生态活动",
    "自然观察",
    "轻徒步/散步路线"
  ]);

  return {
    isOutdoorLeisure: true,
    preferredSubCategories,
    companions,
    needsLowIntensity,
    shouldIncludeDinner,
    timePreference
  };
}

function inferExplicitActivityIntent(query: string): MoodIntent["explicitActivityIntent"] | undefined {
  const normalized = query.replace(/\s+/g, "");

  if (hasAny(normalized, ["看牙医", "牙疼", "洗牙", "补牙", "口腔"])) {
    return {
      activityType: "dental",
      requiredPlayGroups: ["essential_life_service"],
      requiredSubCategories: ["牙科诊所", "口腔诊所"],
      strength: "hard"
    };
  }

  if (hasAny(normalized, ["买药", "药店", "感冒药", "创可贴"])) {
    return {
      activityType: "pharmacy",
      requiredPlayGroups: ["essential_life_service", "service_support"],
      requiredSubCategories: ["药店"],
      strength: "hard"
    };
  }

  if (hasAny(normalized, ["体检", "看诊", "诊所"])) {
    return {
      activityType: "clinic",
      requiredPlayGroups: ["essential_life_service"],
      requiredSubCategories: ["体检中心", "普通诊所"],
      strength: "hard"
    };
  }

  if (hasAny(normalized, ["理发", "剪头发", "美甲"])) {
    return {
      activityType: "personal_care",
      requiredPlayGroups: ["essential_life_service"],
      requiredSubCategories: ["理发店", "美甲店"],
      strength: "hard"
    };
  }

  if (hasAny(normalized, ["宠物医院", "宠物看诊"])) {
    return {
      activityType: "pet_hospital",
      requiredPlayGroups: ["essential_life_service"],
      requiredSubCategories: ["宠物医院"],
      strength: "hard"
    };
  }

  if (hasAny(normalized, ["游泳", "想游泳", "去游泳"])) {
    return {
      activityType: "swimming",
      requiredPlayGroups: ["sports_active"],
      requiredSubCategories: ["体育场馆"],
      strength: "hard"
    };
  }

  if (hasAny(normalized, ["羽毛球", "打羽毛球"])) {
    return {
      activityType: "badminton",
      requiredPlayGroups: ["sports_active"],
      requiredSubCategories: ["羽毛球馆"],
      strength: "hard"
    };
  }

  if (hasAny(normalized, ["看电影", "电影"])) {
    return {
      activityType: "movie",
      requiredPlayGroups: ["culture_entertainment", "mall_safe_choice"],
      requiredSubCategories: ["电影院"],
      strength: "hard"
    };
  }

  if (hasAny(normalized, ["打麻将", "麻将", "棋牌室", "棋牌", "约牌", "搓麻"])) {
    return {
      activityType: "mahjong",
      requiredPlayGroups: ["social_entertainment"],
      requiredSubCategories: ["麻将馆", "棋牌室"],
      strength: "hard"
    };
  }

  if (hasAny(normalized, ["桌游", "玩桌游"])) {
    return {
      activityType: "board_game",
      requiredPlayGroups: ["social_entertainment"],
      requiredSubCategories: ["桌游"],
      strength: "hard"
    };
  }

  if (hasAny(normalized.toLowerCase(), ["ktv"]) || hasAny(normalized, ["唱歌", "K歌", "k歌"])) {
    return {
      activityType: "ktv",
      requiredPlayGroups: ["social_entertainment"],
      requiredSubCategories: ["KTV"],
      strength: "hard"
    };
  }

  if (hasAny(normalized, ["剧本杀"]) && hasAny(normalized, ["密室"])) {
    return {
      activityType: "script_murder_escape_room",
      requiredPlayGroups: ["social_entertainment"],
      requiredSubCategories: ["剧本杀", "密室沉浸"],
      strength: "hard"
    };
  }

  if (hasAny(normalized, ["剧本杀"])) {
    return {
      activityType: "script_murder",
      requiredPlayGroups: ["social_entertainment"],
      requiredSubCategories: ["剧本杀"],
      strength: "hard"
    };
  }

  if (hasAny(normalized, ["密室"])) {
    return {
      activityType: "escape_room",
      requiredPlayGroups: ["social_entertainment"],
      requiredSubCategories: ["密室沉浸"],
      strength: "hard"
    };
  }

  return undefined;
}

function uniq(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

function isOneOf<T extends string>(value: unknown, allowed: T[]): value is T {
  return typeof value === "string" && allowed.includes(value as T);
}

function filterAllowed<T extends string>(values: unknown, allowed: T[]) {
  if (!Array.isArray(values)) {
    return [];
  }

  return values.filter((value): value is T => isOneOf(value, allowed));
}

function filterStringArray(values: unknown, limit = 8) {
  if (!Array.isArray(values)) {
    return [];
  }

  return uniq(values.filter((value): value is string => typeof value === "string")).slice(0, limit);
}

function hasPetSignal(query: string) {
  return hasAny(query, ["带宠物", "带狗", "带猫", "宠物"]);
}

function inferScenario(query: string): ScenarioType {
  const outdoorActivityIntent = inferOutdoorActivityIntent(query);
  if (hasChildSignal(query)) return "parent_child";
  if (outdoorActivityIntent?.companions.includes("elder")) return "elder_family";
  if (inferAfterMealIntent(query)) return "low_energy";
  if (hasRealFriendSignal(query)) return "friends";
  if (hasAny(query, ["情侣", "约会", "对象", "女朋友", "男朋友"])) return "couple";
  if (hasAny(query, ["孩子", "小孩", "亲子", "遛娃", "家庭"])) return "parent_child";
  if (hasAny(query, ["爸妈", "父母", "长辈", "老人"])) return "elder_family";
  if (hasAny(query, ["一个人", "独自", "solo", "自己"])) return "solo";
  if (hasAny(query, ["团建", "多人", "聚会", "生日", "派对"])) return "group_party";
  if (hasAny(query, ["外地", "游客", "来成都", "第一次来"])) return "traveler";
  if (hasAny(query, ["放松", "不想累", "低能量", "躺", "安静"])) return "low_energy";

  return "friends";
}

function inferMood(query: string): MoodType[] {
  const moods: MoodType[] = [];
  const afterMealIntent = inferAfterMealIntent(query);

  if (hasAny(query, ["好玩", "玩玩", "热闹", "有趣", "不冷场", "别冷场"])) moods.push("want_fun");
  if (hasAny(query, ["不冷场", "别冷场", "尴尬", "有话题"])) moods.push("avoid_awkward");
  if (hasAny(query, ["放松", "休息", "轻松", "安静", "慢"])) moods.push("relax");
  if (hasAny(query, ["稳", "保险", "不踩雷", "安全", "省心"])) moods.push("safe_choice");
  if (hasAny(query, ["展", "文化", "艺术", "博物馆", "拍照"])) moods.push("culture");
  if (hasAny(query, ["运动", "户外运动", "动一动", "球", "骑行", "攀岩", "健身", "游泳", "飞盘"])) moods.push("sports");
  if (hasAny(query, ["下雨", "雨天", "室内"])) moods.push("rainy_day");
  if (hasAny(query, ["天气好", "晴天", "户外活动", "户外运动", "动一动", "露营", "公园", "湖边", "采摘", "轻徒步", "骑行", "飞盘"])) moods.push("relax", "safe_choice");
  if (hasAny(query, ["生日", "庆生", "仪式感"])) moods.push("birthday");
  if (afterMealIntent) moods.push("relax", "safe_choice");
  if (hasChildSignal(query)) moods.push("safe_choice");

  if (hasChildSignal(query) && hasAny(query, ["别太累", "不要太累", "不想累", "少走路", "不赶路", "不要太折腾", "别太折腾"])) {
    moods.push("relax");
  }

  return moods.length ? uniq(moods) as MoodType[] : ["want_fun", "safe_choice"];
}

function inferBudget(query: string, context?: PlanContext): BudgetLevel {
  if (
    context?.budgetPreference === "0-50" ||
    context?.budgetPreference === "50-100" ||
    context?.budgetPreference === "省钱" ||
    context?.budgetPreference === "saving"
  ) return "low";
  if (context?.budgetPreference === "100-200" || context?.budgetPreference === "中等" || context?.budgetPreference === "medium") return "medium";
  if (context?.budgetPreference === "200+" || context?.budgetPreference === "不设限" || context?.budgetPreference === "high") return "high";
  if (context?.budgetPreference === "custom" && typeof context.budgetMaxPerPerson === "number") {
    if (context.budgetMaxPerPerson <= 100) return "low";
    if (context.budgetMaxPerPerson <= 200) return "medium";
    return "high";
  }

  if (context?.budget === "low" || context?.budget === "medium" || context?.budget === "high") {
    return context.budget;
  }

  if (hasAny(query, ["别太贵", "便宜", "省钱", "低预算", "性价比"])) return "low";
  if (hasAny(query, ["贵一点", "预算高", "精致", "高级", "仪式感"])) return "high";
  if (hasAny(query, ["中等", "正常预算", "人均一百", "人均100"])) return "medium";

  return "unknown";
}

function inferEnergy(query: string): EnergyLevel {
  if (hasAny(query, ["不想累", "别太累", "不要太累", "轻松", "低能量", "坐着", "少走路", "不要太折腾", "别太折腾", "不赶路", "走路少一点"])) return "low";
  if (hasAny(query, ["嗨", "热闹", "玩一天", "运动", "户外运动", "动一动", "多逛"])) return "high";
  return "medium";
}

function inferTime(query: string, context?: PlanContext): TimePreference {
  const selectedTime = context?.timePreference ?? context?.timeWindow;
  const allowedTimes: TimePreference[] = ["morning", "afternoon", "late_afternoon", "evening", "night", "afternoon_to_evening", "morning_to_evening", "custom"];
  if (typeof selectedTime === "string" && allowedTimes.includes(selectedTime as TimePreference)) {
    return selectedTime as TimePreference;
  }

  const outdoorActivityIntent = inferOutdoorActivityIntent(query);
  if (outdoorActivityIntent?.timePreference === "morning_to_evening") return "morning_to_evening";
  const mealThenLeisureIntent = inferMealThenLeisureIntent(query);
  if (mealThenLeisureIntent?.meal === "dinner") return "afternoon_to_evening";
  if (mealThenLeisureIntent?.meal === "lunch") return "afternoon";
  const afterMealIntent = inferAfterMealIntent(query);
  if (afterMealIntent?.meal === "dinner") return "evening";
  if (afterMealIntent?.meal === "lunch") return "afternoon";
  if (hasAny(query, ["早上", "上午"])) return "morning";
  if (hasAny(query, ["中午", "午饭", "午餐"])) return "afternoon";
  if (hasAny(query, ["下午到晚上", "下午玩到晚上", "下午和晚上"])) return "afternoon_to_evening";
  if (hasAny(query, ["下午", "午后"])) return "afternoon";
  if (hasAny(query, ["傍晚"])) return "late_afternoon";
  if (hasAny(query, ["晚上", "晚饭", "晚餐"])) return "evening";
  if (hasAny(query, ["夜里", "夜生活", "宵夜"])) return "night";

  if (hasRealFriendSignal(query) && hasAny(query, ["周日", "周末", "休息日", "玩玩", "出去玩", "找个地方", "地方玩"])) return "afternoon_to_evening";
  if (hasChildSignal(query)) return "afternoon";
  if (inferScenario(query) === "low_energy") return "afternoon";

  return "unknown";
}

function normalizeFoodPreference(value?: PlanContext["foodPreference"]) {
  if (!value) return [];
  const values = Array.isArray(value) ? value : [value];
  return uniq(values.filter((item) => item && item !== "不限" && item !== "none"));
}

function inferFoodPreference(query: string, context?: PlanContext) {
  const contextPreferences = normalizeFoodPreference(context?.foodPreference);

  if (contextPreferences.length) {
    return contextPreferences;
  }

  if (inferAfterMealIntent(query)) return "不限";
  if (inferMealThenLeisureIntent(query)) return "正餐优先";
  if (hasAny(query, ["不吃饭", "不吃正餐"])) return "不限";
  const inferred = [
    hasAny(query, ["吃饭", "晚饭", "晚餐", "午饭", "午餐", "正餐", "餐厅"]) ? "正餐优先" : "",
    hasAny(query, ["小吃", "夜食", "边吃边逛"]) ? "小吃" : "",
    hasAny(query, ["清淡", "少油"]) ? "清淡" : "",
    hasAny(query, ["素食"]) ? "素食友好" : "",
    hasAny(query, ["辣", "火锅", "串串"]) ? "火锅/辣味" : "",
    hasAny(query, ["咖啡", "甜品", "下午茶"]) ? "咖啡甜品" : "",
    hasChildSignal(query) ? "适合小朋友" : ""
  ];

  return uniq(inferred);
}

function inferNoMeal(query: string) {
  return !inferMealThenLeisureIntent(query) && (Boolean(inferAfterMealIntent(query)) || hasAny(query, ["不吃饭", "不想吃饭", "不吃正餐", "不想吃正餐", "不用吃饭", "吃过了"]));
}

function inferMealWindow(query: string, timePreference: TimePreference, foodPreference?: PlanContext["foodPreference"]) {
  const preferences = normalizeFoodPreference(foodPreference);
  const outdoorActivityIntent = inferOutdoorActivityIntent(query);
  const mealThenLeisureIntent = inferMealThenLeisureIntent(query);
  if (inferAfterMealIntent(query) || inferNoMeal(query)) return "none";
  if (outdoorActivityIntent?.shouldIncludeDinner) return "dinner";
  if (mealThenLeisureIntent?.shouldArrangeMeal) return mealThenLeisureIntent.meal === "lunch" ? "lunch" : "dinner";
  if (hasAny(query, ["晚饭", "晚餐", "吃饭再", "晚上和朋友吃饭"]) || timePreference === "evening") return "dinner";
  if (hasAny(query, ["午饭", "午餐", "中午"]) || preferences.includes("正餐优先") || preferences.includes("meal_first")) return "lunch";
  if (
    (timePreference === "afternoon" || timePreference === "afternoon_to_evening") &&
    hasRealFriendSignal(query) &&
    hasAny(query, ["周日", "周末", "休息日", "玩玩", "出去玩", "找个地方", "地方玩"])
  ) {
    return "dinner";
  }
  return "none";
}

function inferConstraints(query: string) {
  const constraints = [
    hasAny(query, ["别太贵", "便宜", "省钱", "低预算"]) ? "别太贵" : "",
    hasAny(query, ["别太远", "近一点", "少折腾"]) ? "别太远" : "",
    hasAny(query, ["别排队", "不排队", "排队久"]) ? "别排队" : "",
    hasAny(query, ["别太累", "不要太累", "不想累"]) ? "别太累" : "",
    hasAny(query, ["少走路", "走路少一点", "不要太折腾", "别太折腾", "不赶路"]) ? "少走路" : "",
    hasAny(query, ["少走路", "别太累", "不要太折腾", "不赶路"]) ? "不赶路" : "",
    inferEnergy(query) === "low" ? "低体力" : "",
    hasChildSignal(query) ? "亲子友好" : "",
    hasAny(query, ["长辈", "老人", "父母"]) ? "适合长辈" : "",
    hasAny(query, ["别冷场", "不冷场"]) ? "别冷场" : "",
    hasAny(query, ["室内", "雨天", "下雨"]) ? "优先室内" : "",
    inferAfterMealIntent(query) ? "饭后轻逛" : "",
    inferAfterMealIntent(query) ? "不安排正餐" : "",
    inferMealThenLeisureIntent(query)?.shouldArrangeMeal ? "先吃饭再轻逛" : "",
    inferOutdoorActivityIntent(query)?.isOutdoorLeisure ? "狭义户外休闲" : "",
    inferOutdoorActivityIntent(query)?.needsLowIntensity ? "长辈低强度" : "",
    inferOutdoorActivityIntent(query)?.shouldIncludeDinner ? "晚饭后回程" : "",
    inferDurationHours(query) ? `${inferDurationHours(query)}小时内` : ""
  ];

  return uniq(constraints);
}

function normalizeFoodAvoidance(context: PlanContext) {
  return uniq([
    ...(context.foodAvoidance ?? []),
    context.customFoodAvoidance ? `其他：${context.customFoodAvoidance}` : ""
  ]);
}

function inferPlayGroups(scenarioType: ScenarioType, moods: MoodType[]) {
  if (scenarioType === "family_kids" || scenarioType === "parent_child") {
    return uniq([
      "parent_child",
      "kids_activity",
      "nature_education",
      "family_restaurant",
      "mall_safe_choice",
      "low_energy",
      "indoor_safe_choice",
      "light_culture"
    ]);
  }

  const groups = [
    scenarioType === "friends" || scenarioType === "group_party" ? "social_entertainment" : "",
    scenarioType === "elder_family" ? "elder_friendly" : "",
    scenarioType === "traveler" ? "city_landmark" : "",
    scenarioType === "low_energy" || moods.includes("relax") ? "relax_healing" : "",
    moods.includes("culture") ? "culture_entertainment" : "",
    moods.includes("sports") ? "sports_active" : "",
    moods.includes("rainy_day") || moods.includes("safe_choice") ? "mall_safe_choice" : "",
    moods.includes("birthday") ? "birthday_party" : ""
  ];

  return uniq(groups.length ? groups : ["social_entertainment", "mall_safe_choice"]);
}

export function moodIntentAgent(query: string, context: PlanContext = {}): MoodIntent {
  const normalizedQuery = query.trim();
  const afterMealIntent = inferAfterMealIntent(normalizedQuery);
  const mealThenLeisureIntent = inferMealThenLeisureIntent(normalizedQuery);
  const outdoorActivityIntent = inferOutdoorActivityIntent(normalizedQuery);
  const scenarioType = inferScenario(normalizedQuery);
  const mood = inferMood(normalizedQuery);
  const childAgeRange = inferChildAgeRange(normalizedQuery);
  const durationHours = inferDurationHours(normalizedQuery, context);
  const timePreference = inferTime(normalizedQuery, context);
  const foodPreference = inferFoodPreference(normalizedQuery, context);
  const explicitActivityIntent = inferExplicitActivityIntent(normalizedQuery);
  const ageGroup = inferAgeGroup(normalizedQuery, context);
  const hasChild = ageGroup === "child" || context.hasChild || Boolean(childAgeRange);
  const hasElder = ageGroup === "elder" || context.hasElder;

  return {
    rawQuery: normalizedQuery,
    scenarioType,
    groupType: scenarioType === "family_kids" || scenarioType === "parent_child" ? "adult_with_child" : scenarioType === "friends" ? "friends_group" : scenarioType === "couple" ? "couple" : scenarioType === "traveler" ? "visitor_group" : undefined,
    childAgeRange,
    durationHours,
    mood,
    budgetLevel: inferBudget(normalizedQuery, context),
    budgetPreference: context.budgetPreference,
    budgetMaxPerPerson: context.budgetMaxPerPerson,
    foodPreference,
    foodAvoidance: normalizeFoodAvoidance(context),
    customFoodAvoidance: context.customFoodAvoidance,
    ageGroup,
    hasMinor: ageGroup === "minor" || ageGroup === "child" || context.hasMinor || Boolean(childAgeRange),
    hasChild,
    hasElder,
    hasPet: Boolean(context.hasPet) || hasPetSignal(normalizedQuery),
    mobilityPreference: context.mobilityPreference,
    customStartTime: context.customStartTime,
    customEndTime: context.customEndTime,
    weather: context.weather,
    temperature: context.temperature,
    mealWindow: inferMealWindow(normalizedQuery, timePreference, foodPreference),
    noMeal: inferNoMeal(normalizedQuery),
    afterMealIntent,
    mealThenLeisureIntent,
    outdoorActivityIntent,
    energyLevel: afterMealIntent || outdoorActivityIntent?.needsLowIntensity ? "low" : inferEnergy(normalizedQuery),
    timePreference,
    constraints: inferConstraints(normalizedQuery),
    preferredPlayGroups: uniq([
      ...(explicitActivityIntent?.requiredPlayGroups ?? []),
      ...(Boolean(context.hasPet) || hasPetSignal(normalizedQuery) ? ["essential_life_service", "outdoor_nature", "relax_healing"] : []),
      ...(afterMealIntent
        ? ["mall_safe_choice", "outdoor_nature", "relax_healing", "culture_entertainment", "low_energy"]
        : []),
      ...(mealThenLeisureIntent?.shouldArrangeMeal
        ? ["sports_active", "mall_safe_choice", "relax_healing", "outdoor_nature", "culture_entertainment"]
        : []),
      ...(outdoorActivityIntent?.isOutdoorLeisure
        ? ["outdoor_nature", "sports_active", "relax_healing", "mall_safe_choice", "family_kids"]
        : []),
      ...inferPlayGroups(scenarioType, mood)
    ]),
    avoidPlayGroups:
      scenarioType === "family_kids" || scenarioType === "parent_child"
        ? ["high_noise", "nightlife", "bar", "livehouse", "long_walk", "adult_social"]
        : undefined,
    explicitActivityIntent,
    districtPreference: context.districtPreference || undefined,
    groupSize: context.groupSize ?? (scenarioType === "solo" ? 1 : 2),
    memoryHints: context.memoryHints ?? [],
    appliedMemoryHints: context.memoryHints ?? []
  };
}

function applyLlmPatch(baseIntent: MoodIntent, patch: LlmIntentPatch): MoodIntent {
  const moodPatch = filterAllowed(patch.mood, MOOD_TYPES);
  const playGroupPatch = filterAllowed(patch.preferredPlayGroups, PLAY_GROUPS);
  const constraintsPatch = filterStringArray(patch.constraints);

  return {
    ...baseIntent,
    scenarioType: isOneOf(patch.scenarioType, SCENARIO_TYPES)
      ? patch.scenarioType
      : baseIntent.scenarioType,
    mood: moodPatch.length ? uniq([...baseIntent.mood, ...moodPatch]) as MoodType[] : baseIntent.mood,
    budgetLevel: isOneOf(patch.budgetLevel, BUDGET_LEVELS)
      ? patch.budgetLevel
      : baseIntent.budgetLevel,
    energyLevel: isOneOf(patch.energyLevel, ENERGY_LEVELS)
      ? patch.energyLevel
      : baseIntent.energyLevel,
    timePreference: isOneOf(patch.timePreference, TIME_PREFERENCES)
      ? patch.timePreference
      : baseIntent.timePreference,
    constraints: constraintsPatch.length
      ? uniq([...baseIntent.constraints, ...constraintsPatch])
      : baseIntent.constraints,
    preferredPlayGroups: playGroupPatch.length
      ? uniq([
          ...(baseIntent.explicitActivityIntent?.requiredPlayGroups ?? []),
          ...baseIntent.preferredPlayGroups,
          ...playGroupPatch
        ])
      : baseIntent.preferredPlayGroups,
    explicitActivityIntent: baseIntent.explicitActivityIntent,
    afterMealIntent: baseIntent.afterMealIntent,
    mealThenLeisureIntent: baseIntent.mealThenLeisureIntent,
    outdoorActivityIntent: baseIntent.outdoorActivityIntent,
    noMeal: baseIntent.noMeal,
    memoryHints: baseIntent.memoryHints,
    appliedMemoryHints: baseIntent.appliedMemoryHints
  };
}

function shouldSkipIntentLlm(baseIntent: MoodIntent) {
  const query = baseIntent.rawQuery;
  return Boolean(
    baseIntent.explicitActivityIntent ||
      baseIntent.afterMealIntent ||
      baseIntent.mealThenLeisureIntent ||
      baseIntent.outdoorActivityIntent ||
      baseIntent.hasPet ||
      baseIntent.hasMinor ||
      baseIntent.hasChild ||
      baseIntent.noMeal ||
      /游泳|羽毛球|电影|看电影|麻将|棋牌|牙医|买药|药店|宠物|小朋友|孩子|亲子|雨天|下雨|不吃饭|吃了晚饭|饭后|朋友|好朋友|别冷场|周末|周日|出去玩/.test(query)
  );
}

export async function refineMoodIntentWithLlm(
  baseIntent: MoodIntent,
  context: PlanContext = {}
): Promise<IntentRefinementResult> {
  const status = getLlmStatus();

  if (!status.enabled) {
    return {
      intent: baseIntent,
      llmUsed: false,
      fallbackReason: "LLM provider is mock or not configured"
    };
  }

  if (shouldSkipIntentLlm(baseIntent)) {
    return {
      intent: baseIntent,
      llmUsed: false,
      fallbackReason: "Intent LLM skipped for deterministic fast path"
    };
  }

  try {
    const patchResult = await withTimeoutResult(
      getLlmProvider().generateJson<LlmIntentPatch>({
        temperature: 0,
        messages: [
        {
          role: "system",
          content:
            "You refine a local activity planning intent. Return JSON only. Do not invent POIs, places, reviews, prices, or facts. Only use these keys when helpful: scenarioType, mood, budgetLevel, energyLevel, timePreference, constraints, preferredPlayGroups. Keep values inside the allowed enums supplied by the user message."
        },
        {
          role: "user",
          content: JSON.stringify({
            query: baseIntent.rawQuery,
            context,
            baseIntent,
            allowedValues: {
              scenarioType: SCENARIO_TYPES,
              mood: MOOD_TYPES,
              budgetLevel: BUDGET_LEVELS,
              energyLevel: ENERGY_LEVELS,
              timePreference: TIME_PREFERENCES,
              preferredPlayGroups: PLAY_GROUPS
            }
          })
        }
        ]
      }),
      2500,
      {}
    );
    if (patchResult.timedOut) {
      return {
        intent: baseIntent,
        llmUsed: false,
        fallbackReason: "Intent LLM timeout after 2500ms"
      };
    }
    const patch = patchResult.value;

    return {
      intent: applyLlmPatch(baseIntent, patch),
      llmUsed: true
    };
  } catch (error) {
    return {
      intent: baseIntent,
      llmUsed: false,
      fallbackReason:
        error instanceof Error ? `Intent LLM refinement failed: ${error.message}` : "Intent LLM refinement failed"
    };
  }
}
