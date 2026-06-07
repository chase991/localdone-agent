import type { MockPOI } from "../types/sandbox";
import type { MoodIntent } from "./types";

function hasAny(text: string, keywords: string[]) {
  return keywords.some((keyword) => text.includes(keyword));
}

export function poiSubCategory(poi: MockPOI) {
  return poi.subCategory ?? poi.subcategory ?? poi.type ?? poi.category;
}

export function explicitActivityLabel(intent: MoodIntent) {
  const explicit = intent.explicitActivityIntent;
  if (!explicit) return "明确活动";

  const labels: Record<string, string> = {
    swimming: "游泳",
    badminton: "羽毛球",
    movie: "看电影",
    board_game: "桌游",
    dental: "看牙医/口腔诊所",
    pharmacy: "药店/买药",
    clinic: "体检/诊所",
    personal_care: "理发/美甲",
    pet_hospital: "宠物医院",
    mahjong: "麻将/棋牌室",
    ktv: "KTV/唱歌",
    script_murder: "剧本杀",
    escape_room: "密室"
  };

  return labels[explicit.activityType] ?? explicit.activityType;
}

function poiSearchText(poi: MockPOI) {
  return [
    poi.name,
    poi.category,
    poiSubCategory(poi),
    ...poi.playGroups,
    ...poi.tags,
    ...(poi.scenarioTags ?? []),
    ...(poi.audienceTags ?? []),
    ...(poi.contextTags ?? []),
    ...poi.suitableFor,
    ...poi.notSuitableFor,
    ...(poi.agentOperationalRules?.preferWhen ?? []),
    ...(poi.factualReviewSignals?.pros ?? [])
  ].join(" ");
}

export function isSwimmingPoi(poi: MockPOI) {
  const text = poiSearchText(poi);
  const subCategory = poiSubCategory(poi);

  return (
    poi.playGroups.includes("sports_active") &&
    subCategory === "体育场馆" &&
    hasAny(text, ["游泳", "泳池", "游泳中心", "泳道", "蓝池"])
  );
}

export function hasHardExplicitActivity(intent: MoodIntent) {
  return intent.explicitActivityIntent?.strength === "hard";
}

export function poiMatchesExplicitActivity(poi: MockPOI, intent: MoodIntent) {
  const explicit = intent.explicitActivityIntent;
  if (!explicit) return false;

  const text = poiSearchText(poi);
  const subCategory = poiSubCategory(poi);
  const groupMatch =
    !explicit.requiredPlayGroups.length ||
    explicit.requiredPlayGroups.some((group) => poi.playGroups.includes(group));
  const subCategoryMatch = explicit.requiredSubCategories.some(
    (required) => subCategory === required || text.includes(required)
  );

  if (explicit.activityType === "swimming") {
    return groupMatch && isSwimmingPoi(poi);
  }

  if (
    ["badminton", "movie", "board_game", "mahjong", "ktv", "script_murder", "escape_room", "script_murder_escape_room"].includes(explicit.activityType) &&
    /餐厅|食堂|食集|串串|火锅|烧腊|石锅饭|小炒|家宴|轻食/.test(poi.name)
  ) {
    return false;
  }

  return groupMatch && subCategoryMatch;
}

export function explicitActivityMatchBoost(poi: MockPOI, intent: MoodIntent) {
  if (!hasHardExplicitActivity(intent)) return 0;
  return poiMatchesExplicitActivity(poi, intent) ? 120 : 0;
}

export function explicitActivityMismatchPenalty(poi: MockPOI, intent: MoodIntent) {
  if (!hasHardExplicitActivity(intent)) return 0;
  return poiMatchesExplicitActivity(poi, intent) ? 0 : 95;
}

export function explicitActivityMissingIssue(intent: MoodIntent) {
  const explicit = intent.explicitActivityIntent;
  if (!explicit) return "";
  const label = explicitActivityLabel(intent);
  const subCategories = explicit.requiredSubCategories.join(" / ");
  return `当前沙盒缺少对应地点：${label}${subCategories ? `（${subCategories}）` : ""}。`;
}
