import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { getLlmProvider, getLlmStatus } from "../llm/provider";
import { withTimeoutResult } from "../utils/withTimeout";

export type PlannerFeedbackRecord = {
  id: string;
  query: string;
  selectedPlanId?: string;
  planTitle?: string;
  planSummary?: string;
  stops?: Array<{
    poiId?: string;
    name?: string;
    type?: string;
    district?: string;
    suggestedTime?: string;
  }>;
  feedbackType: string;
  feedbackText?: string;
  context?: Record<string, unknown>;
  timestamp: string;
};

export type PlannerMemorySummary = {
  learnedRules: string[];
  riskyPatterns: string[];
  suggestedTestCases: string[];
  summarizerMode: "llm" | "rules_fallback";
};

export type PlannerMemory = PlannerMemorySummary & {
  recentFeedbackCount: number;
  memoryHints: string[];
  appliedMemoryHints: string[];
};

const FEEDBACK_PATH = join(process.cwd(), "data/generated/planner_feedback.json");

function ensureFeedbackFile() {
  mkdirSync(dirname(FEEDBACK_PATH), { recursive: true });
  try {
    readFileSync(FEEDBACK_PATH, "utf8");
  } catch {
    writeFileSync(FEEDBACK_PATH, "[]", "utf8");
  }
}

export function readPlannerFeedback(limit = 30): PlannerFeedbackRecord[] {
  ensureFeedbackFile();
  try {
    const parsed = JSON.parse(readFileSync(FEEDBACK_PATH, "utf8")) as PlannerFeedbackRecord[];
    return parsed.slice(-limit);
  } catch {
    return [];
  }
}

export function appendPlannerFeedback(record: Omit<PlannerFeedbackRecord, "id" | "timestamp"> & { timestamp?: string }) {
  ensureFeedbackFile();
  const existing = readPlannerFeedback(1000);
  const safeRecord: PlannerFeedbackRecord = {
    id: `feedback_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    query: String(record.query ?? "").slice(0, 300),
    selectedPlanId: record.selectedPlanId ? String(record.selectedPlanId).slice(0, 80) : undefined,
    planTitle: record.planTitle ? String(record.planTitle).slice(0, 120) : undefined,
    planSummary: record.planSummary ? String(record.planSummary).slice(0, 240) : undefined,
    stops: (record.stops ?? []).slice(0, 6).map((stop) => ({
      poiId: stop.poiId ? String(stop.poiId).slice(0, 80) : undefined,
      name: stop.name ? String(stop.name).slice(0, 80) : undefined,
      type: stop.type ? String(stop.type).slice(0, 60) : undefined,
      district: stop.district ? String(stop.district).slice(0, 60) : undefined,
      suggestedTime: stop.suggestedTime ? String(stop.suggestedTime).slice(0, 40) : undefined
    })),
    feedbackType: String(record.feedbackType ?? "其他").slice(0, 60),
    feedbackText: record.feedbackText ? String(record.feedbackText).slice(0, 500) : undefined,
    context: record.context ?? {},
    timestamp: record.timestamp ?? new Date().toISOString()
  };

  writeFileSync(FEEDBACK_PATH, JSON.stringify([...existing, safeRecord], null, 2), "utf8");
  return safeRecord;
}

function textOf(records: PlannerFeedbackRecord[]) {
  return records
    .map((record) => `${record.query} ${record.feedbackType} ${record.feedbackText ?? ""} ${(record.stops ?? []).map((stop) => `${stop.name ?? ""} ${stop.type ?? ""}`).join(" ")}`)
    .join("\n");
}

function unique(values: string[], limit = 10) {
  return Array.from(new Set(values.filter(Boolean))).slice(0, limit);
}

function rulesFallbackSummary(records: PlannerFeedbackRecord[]): PlannerMemorySummary {
  const text = textOf(records);
  const learnedRules = unique([
    /户外|运动|餐厅|替代/.test(text) ? "用户说户外运动时，必须优先 sports_active/outdoor_nature，不能用餐厅替代。" : "",
    /14:30|两点半|下午|正餐|不吃饭/.test(text) ? "下午 14:30-16:00 不应默认安排正餐，除非用户明确说吃饭。" : "",
    /宠物|带狗|带猫|公共交通|公交|地铁/.test(text) ? "带宠物时公共交通要降权，优先打车/步行/自驾，并确认场所是否允许宠物进入。" : "",
    /一个人|单人|烧烤|KTV|麻将|剧本杀|密室/.test(text) ? "单人场景不要强推烧烤、麻将、KTV、剧本杀等强多人活动。" : "",
    /牙医|口腔|洗牙|补牙/.test(text) ? "用户说看牙医时必须返回牙科诊所/口腔诊所，不要推荐玩乐地点。" : "",
    /麻将|棋牌|搓麻/.test(text) ? "用户说打麻将时必须返回麻将馆/棋牌室，不要用餐厅、电影或桌游替代。" : "",
    /太累|走路|交通太麻烦/.test(text) ? "用户反馈太累或交通麻烦时，下次同类需求要提高短步行、低转场和室内稳妥权重。" : "",
    /太贵|预算|价格/.test(text) ? "用户反馈太贵时，下次同类需求要降低高人均 POI 权重并提示价格不确定性。" : ""
  ], 12);

  const riskyPatterns = unique([
    /不符合我的意思|地点类型不喜欢/.test(text) ? "地点类型与用户原始活动词不一致。" : "",
    /时间安排不合理|倒序|太赶/.test(text) ? "时间轴、活动最小时长或饭点安排不合理。" : "",
    /交通太麻烦/.test(text) ? "转场、步行或公共交通约束没有充分体现。" : "",
    /太累了/.test(text) ? "体力强度和恢复点安排不足。" : ""
  ], 8);

  const suggestedTestCases = unique([
    /牙医|口腔/.test(text) ? "用户说看牙医时必须返回牙科诊所/口腔诊所。" : "",
    /麻将|棋牌/.test(text) ? "用户说打麻将时必须返回麻将馆/棋牌室。" : "",
    /一个人|单人/.test(text) ? "用户说一个人时不要推荐烧烤/KTV/麻将等强多人活动。" : "",
    /户外|运动/.test(text) ? "用户说户外运动时不能返回空方案，也不能用餐厅替代主活动。" : "",
    /宠物|带狗|带猫/.test(text) ? "带宠物出行时优先宠物友好地点，公共交通降权。" : ""
  ], 8);

  return {
    learnedRules,
    riskyPatterns,
    suggestedTestCases,
    summarizerMode: "rules_fallback"
  };
}

export async function summarizePlannerFeedback(records: PlannerFeedbackRecord[]): Promise<PlannerMemorySummary> {
  if (!records.length) {
    return {
      learnedRules: [],
      riskyPatterns: [],
      suggestedTestCases: [],
      summarizerMode: "rules_fallback"
    };
  }

  const status = getLlmStatus();
  if (!status.enabled) {
    return rulesFallbackSummary(records);
  }

  try {
    const llmResult = await withTimeoutResult(
      getLlmProvider().generateJson<Omit<PlannerMemorySummary, "summarizerMode">>({
        temperature: 0,
        messages: [
          {
            role: "system",
            content: "Summarize local planner feedback into deterministic product rules. Do not claim model training. Return JSON with learnedRules, riskyPatterns, suggestedTestCases arrays."
          },
          {
            role: "user",
            content: JSON.stringify(records.slice(-30))
          }
        ]
      }),
      1200,
      rulesFallbackSummary(records)
    );

    if (llmResult.timedOut) return rulesFallbackSummary(records);
    const result = llmResult.value;
    return {
      learnedRules: unique(result.learnedRules ?? [], 12),
      riskyPatterns: unique(result.riskyPatterns ?? [], 8),
      suggestedTestCases: unique(result.suggestedTestCases ?? [], 8),
      summarizerMode: "llm"
    };
  } catch {
    return rulesFallbackSummary(records);
  }
}

function hintApplies(query: string, hint: string) {
  if (/户外|运动/.test(query) && /户外|运动|sports_active|outdoor_nature/.test(hint)) return true;
  if (/宠物|带狗|带猫/.test(query) && /宠物|公共交通|打车|自驾/.test(hint)) return true;
  if (/一个人|独自|solo|自己/.test(query) && /单人|强多人|烧烤|麻将|KTV/.test(hint)) return true;
  if (/牙医|牙疼|洗牙|补牙|口腔/.test(query) && /牙科|口腔|牙医/.test(hint)) return true;
  if (/麻将|棋牌|搓麻|约牌/.test(query) && /麻将|棋牌/.test(hint)) return true;
  if (/下午|两点半|14:30|不吃饭/.test(query) && /正餐|14:30|饭/.test(hint)) return true;
  if (/太贵|预算|便宜/.test(query) && /太贵|预算|价格/.test(hint)) return true;
  if (/太累|少走路|交通/.test(query) && /太累|交通|步行|转场/.test(hint)) return true;
  return false;
}

export async function getPlannerMemory(query: string): Promise<PlannerMemory> {
  const records = readPlannerFeedback(30);
  // Planning requests use the deterministic summary path so /api/plan is never blocked by
  // feedback summarization. The exported summarizePlannerFeedback function can still use an LLM
  // from non-critical flows such as feedback maintenance.
  const summary = rulesFallbackSummary(records);
  const memoryHints = unique(summary.learnedRules, 12);
  const appliedMemoryHints = memoryHints.filter((hint) => hintApplies(query, hint));

  return {
    recentFeedbackCount: records.length,
    memoryHints,
    appliedMemoryHints,
    ...summary
  };
}
