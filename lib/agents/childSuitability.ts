import type { MockPOI } from "../types/sandbox";
import type { MoodIntent } from "./types";

const FAMILY_DISTRICTS = ["环屿商圈", "绿港区", "静北区", "北环区"];

const CHILD_POSITIVE_TERMS = [
  "parent_child",
  "kids_activity",
  "family_restaurant",
  "nature_education",
  "light_culture",
  "mall_safe_choice",
  "indoor_safe_choice",
  "亲子",
  "儿童",
  "孩子",
  "小孩",
  "小宝",
  "带娃",
  "遛娃",
  "家庭亲子",
  "家庭",
  "自然教育",
  "自然课堂",
  "动物观察",
  "童趣",
  "滑梯",
  "沙池",
  "低龄儿童",
  "亲子停留",
  "家庭餐厅",
  "游泳",
  "轻文化"
];

const ADULT_BLOCK_TERMS = [
  "bar",
  "livehouse",
  "ktv",
  "script_murder",
  "escape_room",
  "nightlife",
  "adult_social",
  "high_noise",
  "酒吧",
  "小酒馆",
  "Live",
  "KTV",
  "K 歌",
  "密室",
  "剧本",
  "棋牌",
  "夜生活",
  "足疗",
  "寄存",
  "短住",
  "转乘休息"
];

const ADULT_BREAK_TERMS = [
  "cafe",
  "咖啡",
  "慢坐",
  "客厅",
  "会所",
  "茶事",
  "茶铺",
  "lounge"
];

function includesAny(text: string, terms: string[]) {
  return terms.some((term) => text.includes(term));
}

function poiText(poi: MockPOI) {
  return [
    poi.id,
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

export function isParentChildIntent(intent: MoodIntent) {
  return (
    intent.scenarioType === "parent_child" ||
    intent.scenarioType === "family_kids" ||
    intent.groupType === "adult_with_child" ||
    Boolean(intent.childAgeRange)
  );
}

export function isAdultLeisurePoi(poi: MockPOI) {
  const text = poiText(poi);
  const hasChildName = includesAny(poi.name, ["亲子", "童趣", "儿童", "动物观察", "自然课堂", "探索营", "家庭餐厅"]);

  return includesAny(text, ADULT_BLOCK_TERMS) && !hasChildName;
}

export function isParentBreakOnlyPoi(poi: MockPOI) {
  const text = poiText(poi);
  const nameBreakOnly = ["客厅", "咖啡", "慢坐"].some((term) => poi.name.includes(term));
  const hasStrongChildValue = includesAny(text, [
    "儿童",
    "孩子爱看",
    "适合小宝",
    "滑梯",
    "沙池",
    "自然课堂",
    "动物观察",
    "童趣",
    "低龄儿童",
    "亲子停留",
    "家庭餐厅",
    "游泳中心"
  ]);

  if (nameBreakOnly) {
    return true;
  }

  return includesAny(text, ADULT_BREAK_TERMS) && !hasStrongChildValue;
}

export function hasChildActivityValue(poi: MockPOI) {
  const text = poiText(poi);

  return (
    poi.category === "家庭亲子" ||
    includesAny(text, [
      "kids_activity",
      "parent_child",
      "family_restaurant",
      "nature_education",
      "亲子馆",
      "童趣",
      "儿童",
      "孩子爱看",
      "适合小宝",
      "自然课堂",
      "动物观察",
      "探索营",
      "滑梯",
      "沙池",
      "低龄儿童",
      "家庭餐厅",
      "游泳中心",
      "自然教育"
    ])
  );
}

export function computeChildSuitabilityScore(poi: MockPOI, intent?: MoodIntent) {
  const text = poiText(poi);
  const limits = poi.environmentalLimits;
  const harshOutdoorFamilyFriction =
    poi.playGroups.includes("family_kids") &&
    (limits?.stationWalkMeters ?? 0) > 1000 &&
    limits?.weatherSensitive === "high" &&
    limits?.queueExposure === "outdoor";
  const lowEnergyFamilyIntent = Boolean(intent) && (intent?.energyLevel === "low" || intent?.constraints.includes("别太累") || intent?.constraints.includes("少走路"));
  const reasons: string[] = [];
  const issues: string[] = [];
  let score = 42;

  if (hasChildActivityValue(poi)) {
    score += 28;
    reasons.push("有明确儿童参与价值");
  }

  if (includesAny(text, CHILD_POSITIVE_TERMS)) {
    score += 12;
    reasons.push("亲子信号明确");
  }

  if (FAMILY_DISTRICTS.includes(poi.district)) {
    score += 8;
    reasons.push("片区更适合家庭出行");
  }

  if (limits?.seatingComfort === "high") score += 8;
  if (limits?.acousticProfile === "quiet" || limits?.acousticProfile === "medium") score += 8;
  if ((limits?.stationWalkMeters ?? 9999) < 400 || (poi.walkMinutesToStation ?? 99) <= 5) score += 8;
  if (limits?.indoorConnection) score += 8;
  if (limits?.queueExposure === "covered" || limits?.queueExposure === "none") score += 6;
  if (limits?.weatherSensitive === "low") score += 6;
  if (poi.agentOperationalRules?.reservationCriticality !== "high") score += 4;

  if (limits?.acousticProfile === "loud") {
    score -= 28;
    issues.push("声学环境偏吵");
  }

  if (limits?.parkingStress === "high" || limits?.parkingStress === "extreme") {
    score -= limits.parkingStress === "extreme" ? 14 : 8;
    issues.push("停车压力偏高");
  }

  if ((limits?.stationWalkMeters ?? 0) > 800 || (poi.walkMinutesToStation ?? 0) > 10) {
    score -= 14;
    issues.push("步行距离偏长");
  }

  if (limits?.queueExposure === "outdoor") {
    score -= intent?.mood.includes("rainy_day") ? 18 : 10;
    issues.push("排队暴露度高");
  }

  if (poi.crowdLevelBase === "high") {
    score -= 10;
    issues.push("基础拥挤度偏高");
  }

  if (harshOutdoorFamilyFriction) {
    score -= lowEnergyFamilyIntent ? 36 : 18;
    issues.push("长步行、户外排队和天气敏感叠加，只适合晴天自然教育备选");
  }

  if (isAdultLeisurePoi(poi)) {
    score -= 45;
    issues.push("成人休闲或高噪音属性过强");
  }

  if (isParentBreakOnlyPoi(poi)) {
    score -= 22;
    issues.push("更适合作为家长休息备用点，不适合作为亲子主活动");
  }

  const childSuitabilityScore = Math.max(0, Math.min(100, Math.round(score)));

  return {
    childSuitabilityScore,
    eligibleAsMainStop: childSuitabilityScore >= 60 && !isAdultLeisurePoi(poi) && !isParentBreakOnlyPoi(poi) && !(harshOutdoorFamilyFriction && lowEnergyFamilyIntent),
    parentBreakOnly: isParentBreakOnlyPoi(poi),
    adultLeisure: isAdultLeisurePoi(poi),
    hasChildActivityValue: hasChildActivityValue(poi),
    reasons,
    issues
  };
}
