"use client";

import type { CSSProperties, FormEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { LightParticles } from "../components/LightParticles";

const examples = [
  "今天周日，想和好朋友找个地方玩玩。",
  "下雨了但下午想出去转转，帮我安排一下。",
  "下午带 5 岁小朋友出去 4 个小时。"
];

const generationMessages = [
  "正在理解你的出发意图...",
  "正在筛掉不顺路、容易踩雷的组合...",
  "正在压缩成可出发方案...",
  "先给你一版稳妥方案，细节还在补全。"
];

const feedbackOptions = [
  "这套不错",
  "不符合我的意思",
  "太累了",
  "太贵了",
  "时间安排不合理",
  "地点类型不喜欢",
  "交通太麻烦",
  "其他"
];

const budgetOptions = [
  { label: "不限", value: "unlimited" },
  { label: "人均 0–50", value: "0-50" },
  { label: "人均 50–100", value: "50-100" },
  { label: "人均 100–200", value: "100-200" },
  { label: "人均 200+", value: "200+" },
  { label: "自定义", value: "custom" }
];

const foodPreferenceOptions = [
  "正餐优先",
  "小吃",
  "咖啡甜品",
  "火锅/辣味",
  "清淡",
  "西餐/简餐",
  "适合小朋友",
  "素食友好"
];

const foodAvoidanceOptions = [
  "不吃辣",
  "不吃甜",
  "不吃生冷",
  "不吃油腻",
  "不喝酒",
  "不吃牛羊",
  "不吃海鲜",
  "素食",
  "其他"
];

const companionOptions = [
  { label: "自己", value: "solo" },
  { label: "朋友", value: "friends" },
  { label: "情侣", value: "couple" },
  { label: "有小朋友", value: "child" },
  { label: "有未成年人", value: "minor" },
  { label: "有长辈", value: "elder" }
];

const mobilityOptions = [
  { label: "不限", value: "any" },
  { label: "地铁优先", value: "metro" },
  { label: "打车优先", value: "taxi" },
  { label: "自驾", value: "drive" },
  { label: "少走路", value: "short_walk" }
];

const timePreferenceOptions = [
  { label: "上午", value: "morning" },
  { label: "下午", value: "afternoon" },
  { label: "傍晚", value: "late_afternoon" },
  { label: "晚上", value: "evening" },
  { label: "下午到晚上", value: "afternoon_to_evening" },
  { label: "自定义时间", value: "custom" }
];

type Intent = {
  rawQuery?: string;
  scenarioType: string;
  groupType?: string;
  childAgeRange?: string;
  durationHours?: number;
  mood: string[];
  budgetLevel: string;
  budgetPreference?: string;
  budgetMaxPerPerson?: number;
  foodPreference?: string | string[];
  foodAvoidance?: string[];
  customFoodAvoidance?: string;
  ageGroup?: string;
  hasMinor?: boolean;
  hasChild?: boolean;
  hasElder?: boolean;
  mobilityPreference?: string;
  mealWindow?: string;
  energyLevel: string;
  timePreference: string;
  constraints: string[];
  preferredPlayGroups: string[];
};

type PlanStop = {
  poiId: string;
  name: string;
  type: string;
  district: string;
  suggestedTime: string;
  rating?: number;
  reviewCount?: number;
  whyHere: string;
  reviewSignals: string[];
  riskTips: string[];
  contextSignals?: string[];
  contextPayload?: {
    map?: unknown;
    weather?: unknown;
    availability?: unknown;
  };
  executionHint: string;
};

type ActivityPlan = {
  planId: string;
  title: string;
  summary: string;
  bestFor: string[];
  estimatedCostPerPerson: number;
  estimatedDurationMinutes: number;
  stops: PlanStop[];
  whyThisPlan: string[];
  riskWarnings: string[];
  fallbacks: string[];
  executionActions: Array<{
    type: string;
    target: string;
    status: string;
  }>;
  scoreBreakdown: {
    totalScore: number;
    intentFitScore: number;
    scenarioFitScore?: number;
    mobilityScore?: number;
    reviewSignalScore?: number;
    executionReadinessScore?: number;
    comfortScore?: number;
    childSuitabilityScore?: number;
    reviewScore: number;
    riskPenalty: number;
    executionScore: number;
    routeCoherenceScore: number;
    noveltyScore: number;
    scoringConfigVersion?: string;
    scoringProfile?: string;
    appliedWeights?: Record<string, number>;
  };
};

type ExecutionActionStatus =
  | "ready"
  | "needs_user_confirmation"
  | "adapter_unavailable";

type ExecutionPlanAction = {
  id: string;
  type: string;
  title: string;
  target: string;
  status: ExecutionActionStatus;
  userFacingStatus: string;
  adapter: string;
  requiresUserConfirmation: boolean;
  reason: string;
  draft?: string;
  riskNotes: string[];
};

type ExecutionPlan = {
  id: string;
  planId: string;
  planTitle: string;
  generatedAt: string;
  status: "ready_for_confirmation";
  summary: string;
  actions: ExecutionPlanAction[];
  requiredConfirmations: ExecutionPlanAction[];
  readyActions: ExecutionPlanAction[];
  adapterUnavailableActions: ExecutionPlanAction[];
  goReadyPack: {
    messageDraft: string;
    reminderDraft: string;
    navigationBrief: string;
    calendarHoldDraft: string;
    confirmationChecklist: string[];
    fallbackPolicy: string;
  };
};

type FlowStep = "input" | "preference" | "loading" | "select_plan" | "confirm_plan" | "prepare_departure" | "ready";

type PlanDebug = {
  candidatePoiCount: number;
  usedAgents: string[];
  llmUsed: boolean;
  llmProvider: string;
  llmModel?: string;
  llmFallbackReason?: string;
  orchestrationMode: "multi_agent_trace";
  scoringFormulaVersion?: string;
  supervisorMode?: "llm" | "rules_fallback";
  llmIntentUsed?: boolean;
  llmSupervisorUsed?: boolean;
  appliedMemoryHints?: string[];
  plannerMemory?: {
    recentFeedbackCount: number;
    learnedRules: string[];
    riskyPatterns: string[];
    suggestedTestCases: string[];
    summarizerMode: "llm" | "rules_fallback";
  };
  performance?: {
    totalMs: number;
    intentMs: number;
    candidateMs: number;
    scoringMs: number;
    routeMs: number;
    supervisorMs: number;
    llmCalls: number;
    usedTimeoutFallbacks: string[];
  };
};

type AgentTraceStep = {
  id: string;
  agent: string;
  title: string;
  status: "completed" | "fallback" | "skipped" | "failed";
  inputSummary: string;
  outputSummary: string;
  evidence?: string[];
  durationMs?: number;
};

type PlanCritique = {
  planId: string;
  strengths: string[];
  weaknesses: string[];
  adjustmentSuggestions: string[];
  finalVerdict: string;
};

type PlanSupervisorReview = {
  planId: string;
  approved: boolean;
  supervisorScore: number;
  strengths: string[];
  issues: string[];
  requiredAdjustments: string[];
  finalVerdict: string;
};

type PlanSupervisor = {
  llmUsed: boolean;
  provider: string;
  supervisorSummary: string;
  planReviews: PlanSupervisorReview[];
  globalIssues: string[];
  rerankSuggestions: string[];
};

type PlanResponse = {
  intent: Intent;
  plans: ActivityPlan[];
  agentTrace: AgentTraceStep[];
  critiques: PlanCritique[];
  supervisor?: PlanSupervisor;
  debug: PlanDebug;
};

type CityMapData = {
  svgText: string;
  districts: Array<{
    id: string;
    name: string;
    englishName: string;
    role: string;
    vibe: string;
  }>;
  transitLines: Array<{
    id: string;
    name: string;
    chineseName: string;
    color: string;
    role: string;
  }>;
};

function unique(values: string[], limit = 4) {
  return Array.from(new Set(values.filter(Boolean))).slice(0, limit);
}

const scenarioLabels: Record<string, string> = {
  friends: "朋友局",
  family_kids: "亲子出行",
  parent_child: "亲子出行",
  couple: "约会出行",
  elder_family: "长辈同行",
  solo: "一个人出门",
  group_party: "多人聚会",
  traveler: "外地朋友/初访",
  low_energy: "低能量放松"
};

const budgetLabels: Record<string, string> = {
  low: "人均预算敏感",
  medium: "人均中等预算",
  high: "人均预算充足",
  unknown: "人均预算未指定"
};

const energyLabels: Record<string, string> = {
  low: "低体力",
  medium: "中等体力",
  high: "精力充足"
};

const timeLabels: Record<string, string> = {
  morning: "上午",
  afternoon: "下午",
  evening: "傍晚/晚上",
  night: "夜间",
  unknown: "时间未指定"
};

const playGroupLabels: Record<string, string> = {
  social_entertainment: "社交娱乐",
  culture_entertainment: "文化体验",
  relax_healing: "放松疗愈",
  mall_safe_choice: "室内稳妥",
  family_kids: "亲子活动",
  parent_child: "亲子活动",
  kids_activity: "儿童活动",
  nature_education: "自然教育",
  family_restaurant: "家庭餐厅",
  low_energy: "低体力友好",
  indoor_safe_choice: "室内稳妥",
  light_culture: "轻文化",
  elder_friendly: "长辈友好",
  city_landmark: "城市初体验",
  sports_active: "运动释放",
  birthday_party: "生日聚会"
};

const moodLabels: Record<string, string> = {
  want_fun: "想玩得有趣",
  avoid_awkward: "避免冷场",
  relax: "轻松一点",
  safe_choice: "稳妥不踩雷",
  culture: "文化体验",
  sports: "运动释放",
  rainy_day: "雨天友好",
  birthday: "生日氛围"
};

const ageGroupLabels: Record<string, string> = {
  minor: "有未成年人",
  adult: "成年人",
  unknown: "年龄未说明",
  child: "有小朋友",
  elder: "有长辈"
};

const mobilityLabels: Record<string, string> = {
  any: "出行方式不限",
  metro: "地铁优先",
  taxi: "打车优先",
  drive: "自驾",
  short_walk: "少走路"
};

function labelize(value: string, labels: Record<string, string>) {
  return labels[value] ?? value;
}

function normalizeDisplayArray(value?: string | string[]) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function isParentChildIntent(intent: Intent) {
  return (
    intent.scenarioType === "parent_child" ||
    intent.scenarioType === "family_kids" ||
    intent.groupType === "adult_with_child" ||
    Boolean(intent.childAgeRange)
  );
}

function childAgeLabel(intent: Intent) {
  const age = intent.rawQuery?.match(/(\d+)\s*岁/)?.[1];

  if (age && intent.childAgeRange === "preschool") return `年龄：学龄前 / ${age} 岁`;
  if (age) return `年龄：${age} 岁`;
  if (intent.childAgeRange === "preschool") return "年龄：学龄前";
  if (intent.childAgeRange === "school_age") return "年龄：小学生";
  if (intent.childAgeRange === "toddler") return "年龄：幼儿";
  return "";
}

function displayPlanTitle(_plan: ActivityPlan, _intent: Intent, index: number) {
  return ["Plan A", "Plan B", "Plan C"][index] ?? `Plan ${index + 1}`;
}

function formatReviewCount(count?: number) {
  if (!count || count <= 0) return "";
  return count >= 1000 ? `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k` : String(count);
}

function stopRatingPill(stop: PlanStop) {
  if (typeof stop.rating !== "number") return "";
  const reviewText = formatReviewCount(stop.reviewCount);
  return reviewText ? `${stop.rating.toFixed(1)} · ${reviewText}评价` : `${stop.rating.toFixed(1)} 分`;
}

function displayRiskWarnings(plan: ActivityPlan, intent: Intent) {
  const raw = plan.riskWarnings.join(" ");
  if (isParentChildIntent(intent)) {
    return unique([
      raw.includes("排队") || raw.includes("等位")
        ? "带小朋友不建议硬等。如果现场排队超过 5 桌，直接切换备用点。"
        : "",
      raw.includes("步行") || raw.includes("距离")
        ? "步行距离会直接影响体力，出发前先确认大人和孩子都能接受。"
        : "",
      raw.includes("吵") || raw.includes("声学")
        ? "偏吵的点只适合短暂停留，不适合当作亲子主活动。"
        : "",
      raw.includes("雨") || intent.mood.includes("rainy_day")
        ? "雨天优先选室内连通或有遮挡的点，户外内容随时降级。"
        : "",
      plan.riskWarnings.length ? "" : "主要关注孩子体力和现场客流，别把行程排满。"
    ], 4);
  }

  const warnings = [
    raw.includes("排队") || raw.includes("等位")
      ? "主要风险是排队和等位。如果你们都不想等，出发前先确认预约，或直接启用备用点。"
      : "",
    raw.includes("停车")
      ? "停车不适合当作默认方案，优先用轨道或把上车点放到主入口外侧。"
      : "",
    raw.includes("拥挤") || raw.includes("人流")
      ? "热门时段会有拥挤感，适合能接受一点现场不确定性的组合。"
      : "",
    raw.includes("雨") || intent.mood.includes("rainy_day")
      ? "如果雨变大，减少户外停留，把第二站或备用点切到室内。"
      : "",
    plan.riskWarnings.length
      ? ""
      : "这套没有特别尖锐的风险，主要还是看现场客流和大家到达时间。"
  ];

  return unique(warnings, 4);
}

function slotOverlapsDinner(slot: string) {
  const [startText, endText] = slot.split("-");
  const toMinutes = (value: string) => {
    const [hours, minutes] = value.split(":").map(Number);
    return hours * 60 + minutes;
  };
  const start = toMinutes(startText);
  const end = toMinutes(endText);
  return start < 19 * 60 && end > 17 * 60;
}

function naturalStopDescription(stop: PlanStop, intent?: Intent) {
  const text = `${stop.name} ${stop.type} ${stop.whyHere} ${stop.reviewSignals.join(" ")} ${stop.riskTips.join(" ")}`;

  if (/游泳|泳池|体育场馆/.test(text)) {
    return "这一站就是这次出门的核心活动，时间块留得比较完整，适合认真游一会儿再慢慢收拾。";
  }

  if (/电影|影城|影院/.test(text)) {
    return "电影需要完整时间块，系统预留了入场和散场缓冲，不会把它硬塞进短空档。";
  }

  if (/剧本杀/.test(text)) {
    return "剧本杀需要连续投入，时间不够时系统会把它标成高风险，而不是压缩成一个短项目。";
  }

  if (/密室/.test(text)) {
    return "密室需要完整体验时间，系统会优先保留整块时段，再考虑后面的转场。";
  }

  if (/羽毛球|篮球|攀岩|飞盘|运动|健身/.test(text)) {
    return "这一站需要一点体力和准备时间，系统会把装备、出汗和预约风险一起算进去。";
  }

  if (/KTV|K 歌|K歌|唱歌/.test(text)) {
    return "唱歌需要留出完整包间时间，比较适合多人一起去，不建议塞进太短的空档。";
  }

  if (/桌游/.test(text)) {
    return "桌游需要坐下来进入节奏，系统会预留足够时间，不把它当成路过式停靠。";
  }

  if (/餐|食|饭|小吃|正餐/.test(text)) {
    if (slotOverlapsDinner(stop.suggestedTime)) {
      return "这段刚好卡在晚饭时间，适合作为正式用餐点。";
    }
    return "这一站更偏补给和休息，只适合放在饭点或活动后的短暂停靠。";
  }

  if (intent && isParentChildIntent(intent)) {
    return "这一站会先看孩子能不能参与、走路多不多、大人能不能休息，而不是只看地点本身好不好玩。";
  }

  if (/茶|咖啡|甜品|书店|慢坐/.test(text)) {
    return "这一站节奏比较慢，适合把前面的活动收住，也方便根据大家状态临时调整。";
  }

  if (/展|艺术|剧场|文化|书店/.test(text)) {
    return "这一站有明确内容，不只是换个地方坐着，适合给这段出门留一点记忆点。";
  }

  return "这一站被放进来，是因为时间、转场和现场风险都还能接住，不是随手拼上的地点。";
}
function displayStopRisk(stop: PlanStop, intent?: Intent) {
  const riskText = stop.riskTips.join(" ");

  if (intent && isParentChildIntent(intent)) {
    if (!riskText) {
      return "这站没有特别突出的风险，但还是建议把停留时间留得松一点。";
    }
    if (riskText.includes("排队") || riskText.includes("等位")) {
      return "带小朋友不适合硬等，排队明显就切备用点。";
    }
    if (riskText.includes("步行约")) {
      const match = riskText.match(/步行约\s?(\d+)\s?米/);
      return `这站从最近站点步行${match?.[1] ? `约 ${match[1]} 米` : "有一段距离"}，如果孩子已经累了，建议缩短停留或换成更近的备用点。`;
    }
    if (riskText.includes("声学环境偏吵")) {
      return "这里偏吵，不适合作为亲子主活动，最多短暂停留。";
    }
    if (riskText.includes("预约")) {
      return "亲子出行最好别临场赌运气，出发前先确认预约或余位。";
    }
  }

  if (!riskText) {
    return "这站没有特别突出的风险，按正常节奏到达就好。";
  }

  if (riskText.includes("排队") || riskText.includes("等位")) {
    return "这里最容易扫兴的是等待时间。如果现场排队明显，别硬等，直接切备用点。";
  }

  if (riskText.includes("停车")) {
    return "这里不建议把停车当成确定条件，尽量用轨道或打车到外围再步行。";
  }

  if (riskText.includes("步行约")) {
    const match = riskText.match(/步行约\s?(\d+)\s?米/);
    return `这站从最近站点步行${match?.[1] ? `约 ${match[1]} 米` : "有一段距离"}，带小孩、长辈或下雨时要提前确认大家能接受。`;
  }

  if (riskText.includes("声学环境偏吵")) {
    return "这里会比较吵，适合短时间提气氛，不适合需要安静聊天或低能量放松。";
  }

  if (riskText.includes("预约")) {
    return "这里最好出发前确认预约状态，否则临时过去可能会被动。";
  }

  if (riskText.includes("人流") || riskText.includes("拥堵") || riskText.includes("拥挤")) {
    return "这里在热门时段会有拥挤感，适合提前一点进场或错峰离开。";
  }

  return `需要注意：${stop.riskTips.slice(0, 2).join("、")}。`;
}

function Chip({ children }: { children: string }) {
  return (
    <span className="inline-flex rounded-md bg-slate-100 px-2.5 py-1 text-sm text-slate-700">
      {children}
    </span>
  );
}

function ListBlock({ title, items }: { title: string; items: string[] }) {
  const uniqueItems = Array.from(new Set(items.filter(Boolean)));

  if (!uniqueItems.length) {
    return null;
  }

  return (
    <div className="space-y-2">
      <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
      <div className="flex flex-wrap gap-2">
        {uniqueItems.map((item, index) => (
          <Chip key={`${title}-${item}-${index}`}>{item}</Chip>
        ))}
      </div>
    </div>
  );
}

function IntentPanel({ intent }: { intent: Intent }) {
  const intentItems = useMemo(
    () => [
      `场景：${labelize(intent.scenarioType, scenarioLabels)}`,
      `人均预算：${labelize(intent.budgetLevel, budgetLabels)}`,
      `精力：${labelize(intent.energyLevel, energyLabels)}`,
      `时间：${labelize(intent.timePreference, timeLabels)}`,
      intent.durationHours ? `时长：约 ${intent.durationHours} 小时` : "",
      intent.ageGroup && intent.ageGroup !== "unknown" ? `同行年龄：${labelize(intent.ageGroup, ageGroupLabels)}` : "",
      normalizeDisplayArray(intent.foodPreference).length ? `饮食：${normalizeDisplayArray(intent.foodPreference).join(" / ")}` : "",
      intent.foodAvoidance?.length ? `忌口：${intent.foodAvoidance.join(" / ")}` : "",
      intent.mobilityPreference && intent.mobilityPreference !== "any" ? `出行：${labelize(intent.mobilityPreference, mobilityLabels)}` : "",
      intent.mealWindow === "dinner" ? "覆盖晚饭时段" : intent.mealWindow === "lunch" ? "覆盖午饭时段" : "",
      childAgeLabel(intent)
    ].filter(Boolean),
    [intent]
  );
  const uniqueIntentItems = useMemo(
    () => Array.from(new Set(intentItems.filter(Boolean))),
    [intentItems]
  );

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-xl font-semibold">识别到的意图</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {uniqueIntentItems.map((item, index) => (
          <Chip key={`intent-${item}-${index}`}>{item}</Chip>
        ))}
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <ListBlock title="情绪/目标" items={intent.mood.map((mood) => labelize(mood, moodLabels))} />
        <ListBlock title="约束" items={intent.constraints} />
        <ListBlock
          title="玩法组"
          items={intent.preferredPlayGroups.map((group) => labelize(group, playGroupLabels))}
        />
      </div>
    </section>
  );
}

void IntentPanel;

function SelectionPlanCard({
  plan,
  intent,
  index,
  onSelect
}: {
  plan: ActivityPlan;
  intent: Intent;
  index: number;
  onSelect: () => void;
}) {
  const title = displayPlanTitle(plan, intent, index);
  const risks = displayRiskWarnings(plan, intent).slice(0, 2);

  return (
    <article className="flex h-full flex-col rounded-[1.75rem] border border-white/70 bg-white/72 p-5 shadow-[0_20px_70px_rgba(37,99,235,0.12)] backdrop-blur-2xl transition hover:-translate-y-1 hover:bg-white/82 hover:shadow-[0_26px_86px_rgba(37,99,235,0.16)] motion-reduce:transform-none">
      <div className="flex-1">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-signal">Option {index + 1}</p>
        <h3 className="mt-3 text-2xl font-bold leading-snug text-slate-950">{title}</h3>
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm text-slate-700">
          <div className="rounded-2xl bg-white/64 px-3 py-2"><span className="block text-xs text-slate-500">总时长</span>{plan.estimatedDurationMinutes} 分钟</div>
          <div className="rounded-2xl bg-white/64 px-3 py-2"><span className="block text-xs text-slate-500">人均预算</span>{plan.estimatedCostPerPerson} 元</div>
        </div>
        <div className="mt-5 space-y-2">
          {plan.stops.slice(0, 3).map((stop, stopIndex) => (
            <div className="rounded-2xl bg-white/58 px-3 py-2 text-sm text-slate-700" key={`${plan.planId}-preview-${stop.poiId}-${stopIndex}`}>
              <span className="font-semibold text-slate-950">{stop.suggestedTime}</span><span className="mx-2 text-slate-300">/</span>{stop.name}{stopRatingPill(stop) ? <span className="ml-2 rounded-full bg-white/70 px-2 py-0.5 text-xs text-slate-500">{stopRatingPill(stop)}</span> : null}
            </div>
          ))}
        </div>
        {risks.length ? <p className="mt-4 text-sm leading-6 text-amber-700">{risks[0]}</p> : null}
      </div>
      <button className="mt-6 rounded-full bg-gradient-to-r from-signal via-sky-500 to-emerald-500 px-5 py-3 text-sm font-semibold text-white shadow-[0_14px_34px_rgba(37,99,235,0.22)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_44px_rgba(37,99,235,0.28)] motion-reduce:transform-none" onClick={onSelect} type="button">选这套</button>
    </article>
  );
}

function PlanSelectionStep({ data, onSelect }: { data: PlanResponse; onSelect: (plan: ActivityPlan) => void; }) {
  return (
    <section className="space-y-6">
      <div className="rounded-[2rem] border border-white/70 bg-white/62 p-6 text-center shadow-[0_24px_90px_rgba(37,99,235,0.12)] backdrop-blur-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signal">Choose your route</p>
        <h2 className="mt-3 text-3xl font-bold text-slate-950">选一套你想出发的方案</h2>
        <p className="mx-auto mt-3 max-w-2xl leading-7 text-slate-600">LocalDone 已经替你筛掉不顺路、风险高和时间不合适的组合。</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        {data.plans.map((plan, index) => <SelectionPlanCard key={plan.planId} plan={plan} intent={data.intent} index={index} onSelect={() => onSelect(plan)} />)}
      </div>
    </section>
  );
}

function EmptyPlansState({
  onAdjustPreferences,
  onRetry
}: {
  onAdjustPreferences: () => void;
  onRetry: () => void;
}) {
  return (
    <section className="rounded-[2rem] border border-white/70 bg-white/72 p-8 text-center shadow-[0_24px_90px_rgba(37,99,235,0.12)] backdrop-blur-2xl">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signal">No route yet</p>
      <h2 className="mt-3 text-3xl font-bold text-slate-950">这次没有生成可出发方案</h2>
      <p className="mx-auto mt-3 max-w-2xl leading-7 text-slate-600">
        这次没有生成可出发方案，请放宽时间/预算/偏好再试一次。
      </p>
      <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
        <button
          className="rounded-full border border-white/70 bg-white/62 px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-white"
          onClick={onAdjustPreferences}
          type="button"
        >
          调整偏好
        </button>
        <button
          className="rounded-full bg-gradient-to-r from-signal via-sky-500 to-emerald-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_14px_34px_rgba(37,99,235,0.22)] transition hover:-translate-y-0.5 motion-reduce:transform-none"
          onClick={onRetry}
          type="button"
        >
          再试一次
        </button>
      </div>
    </section>
  );
}

function ConfirmPlanStep({ plan, planLabel, intent, preparing, error, onBack, onPrepare }: { plan: ActivityPlan; planLabel: string; intent: Intent; preparing: boolean; error: string; onBack: () => void; onPrepare: () => void; }) {
  const riskWarnings = displayRiskWarnings(plan, intent);
  return (
    <section className="rounded-[2rem] border border-white/70 bg-white/70 p-6 shadow-[0_24px_90px_rgba(37,99,235,0.12)] backdrop-blur-2xl">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signal">Confirm route</p>
      <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div><h2 className="text-3xl font-bold text-slate-950">确认 {planLabel}</h2><p className="mt-3 max-w-2xl leading-7 text-slate-600">下面是这套方案的时间线、预算、地点和关键提醒。</p></div>
        <div className="grid min-w-56 grid-cols-2 gap-3 rounded-3xl bg-white/58 p-3 text-sm text-slate-700"><div><span className="block text-xs text-slate-500">人均预算</span>{plan.estimatedCostPerPerson} 元</div><div><span className="block text-xs text-slate-500">预计时长</span>{plan.estimatedDurationMinutes} 分钟</div></div>
      </div>
      <div className="mt-6 space-y-3">
        {plan.stops.map((stop, stopIndex) => (
          <div className="rounded-3xl border border-white/70 bg-white/62 p-4" key={`${plan.planId}-confirm-${stop.poiId}-${stopIndex}`}>
            <p className="text-sm font-semibold text-signal">{stop.suggestedTime}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-semibold text-slate-950">{stop.name}</h3>
              {stopRatingPill(stop) ? <span className="rounded-full bg-white/70 px-2.5 py-1 text-xs font-medium text-slate-500">{stopRatingPill(stop)}</span> : null}
            </div>
            <p className="mt-1 text-sm text-slate-500">{stop.district} / {stop.type}</p>
            <p className="mt-3 leading-7 text-slate-600">{naturalStopDescription(stop, intent)}</p>
            <p className="mt-3 rounded-2xl bg-amber-50/80 px-3 py-2 text-sm leading-6 text-amber-800">{displayStopRisk(stop, intent)}</p>
          </div>
        ))}
      </div>
      {riskWarnings.length ? <div className="mt-6 rounded-3xl border border-amber-100 bg-amber-50/70 p-4"><h3 className="font-semibold text-slate-950">需要你知道的风险</h3><div className="mt-2 space-y-2">{riskWarnings.map((warning, warningIndex) => <p className="text-sm leading-6 text-slate-700" key={`${plan.planId}-confirm-risk-${warningIndex}`}>{warning}</p>)}</div></div> : null}
      {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}
      <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-end"><button className="rounded-full border border-white/70 bg-white/62 px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-white" onClick={onBack} type="button">换一套</button><button className="rounded-full bg-gradient-to-r from-signal via-sky-500 to-emerald-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_14px_34px_rgba(37,99,235,0.22)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:from-slate-400 disabled:to-slate-400 motion-reduce:transform-none" disabled={preparing} onClick={onPrepare} type="button">{preparing ? "正在整理出发前准备…" : "准备出发"}</button></div>
    </section>
  );
}

function PreparingDepartureStep() {
  return <section className="rounded-[2rem] border border-white/70 bg-white/70 p-8 text-center shadow-[0_24px_90px_rgba(37,99,235,0.12)] backdrop-blur-2xl"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-signal">Getting ready</p><h2 className="mt-3 text-3xl font-bold text-slate-950">LocalDone 正在整理出发前准备</h2><p className="mx-auto mt-3 max-w-xl leading-7 text-slate-600">路线、提醒、预约信息和同行消息会被收拢到一张清单里。这里不会真实下单或发送消息。</p><div className="mx-auto mt-7 h-3 max-w-md overflow-hidden rounded-full bg-white/70"><div className="h-full w-2/3 rounded-full bg-gradient-to-r from-sky-400 via-violet-300 to-emerald-400" /></div></section>;
}

type ReadyPackVisualStatus = "pending" | "checking" | "ready" | "needs_confirm" | "adapter_ready";

type ReadyPackItem = {
  label: string;
  checkingText: string;
  detail: string;
  finalStatus: Exclude<ReadyPackVisualStatus, "pending" | "checking">;
};

function readyPackStatusLabel(status: ReadyPackVisualStatus) {
  if (status === "checking") return "Checking...";
  if (status === "needs_confirm") return "需确认";
  if (status === "adapter_ready") return "待接入真实服务";
  if (status === "ready") return "已准备";
  return "等待中";
}

function readyPackStatusClass(status: ReadyPackVisualStatus) {
  if (status === "checking") {
    return "border-sky-200 bg-sky-50/80 text-sky-700";
  }
  if (status === "needs_confirm") {
    return "border-amber-200 bg-amber-50/85 text-amber-700";
  }
  if (status === "adapter_ready") {
    return "border-violet-200 bg-violet-50/85 text-violet-700";
  }
  if (status === "ready") {
    return "border-emerald-200 bg-emerald-50/85 text-emerald-700";
  }
  return "border-slate-200 bg-slate-50/80 text-slate-500";
}

function readyPackDotClass(status: ReadyPackVisualStatus) {
  if (status === "checking") return "bg-sky-400 shadow-[0_0_22px_rgba(56,189,248,0.55)]";
  if (status === "needs_confirm") return "bg-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.42)]";
  if (status === "adapter_ready") return "bg-violet-400 shadow-[0_0_20px_rgba(139,92,246,0.42)]";
  if (status === "ready") return "bg-emerald-400 shadow-[0_0_22px_rgba(16,185,129,0.48)]";
  return "bg-slate-300";
}

function ReadyPackTaskCard({
  item,
  index,
  status
}: {
  item: ReadyPackItem;
  index: number;
  status: ReadyPackVisualStatus;
}) {
  const visible = status !== "pending";
  const isChecking = status === "checking";
  const isReady = status === "ready";

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border p-4 shadow-[0_14px_44px_rgba(37,99,235,0.08)] backdrop-blur-xl transition-all duration-500 ${
        visible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
      } ${
        isReady
          ? "border-emerald-100 bg-white/74 shadow-[0_16px_54px_rgba(16,185,129,0.13)]"
          : status === "needs_confirm"
            ? "border-amber-100 bg-white/74"
            : status === "adapter_ready"
              ? "border-violet-100 bg-white/74"
              : "border-white/70 bg-white/58"
      } motion-reduce:transform-none`}
    >
      <div className="absolute inset-x-0 top-0 h-0.5 bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-700 ${
            status === "pending"
              ? "w-0 bg-slate-200"
              : isChecking
                ? "w-1/2 bg-gradient-to-r from-sky-300 to-cyan-300"
                : "w-full bg-gradient-to-r from-sky-400 via-violet-300 to-emerald-400"
          }`}
        />
      </div>
      <div className="flex items-start gap-3">
        <div className="relative mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/80">
          <span className={`h-2.5 w-2.5 rounded-full ${readyPackDotClass(status)}`} />
          {isChecking ? <span className="absolute h-7 w-7 rounded-full border border-sky-300/70 animate-ping motion-reduce:hidden" /> : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Step {index + 1}</p>
              <h3 className="mt-1 font-semibold text-slate-950">{item.label}</h3>
            </div>
            <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${readyPackStatusClass(status)}`}>
              {readyPackStatusLabel(status)}
            </span>
          </div>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            {isChecking ? item.checkingText : item.detail}
          </p>
        </div>
      </div>
    </div>
  );
}


function FeedbackPanel({
  status,
  error,
  onSubmit
}: {
  status: string;
  error: string;
  onSubmit: (feedbackType: string, feedbackText?: string) => Promise<void> | void;
}) {
  const [selectedType, setSelectedType] = useState("");
  const [feedbackText, setFeedbackText] = useState("");
  const isOther = selectedType === "其他";

  return (
    <div className="mt-6 rounded-3xl border border-white/70 bg-white/58 p-5 shadow-sm">
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold text-slate-950">这套安排感觉怎么样？</h3>
        <p className="text-sm leading-6 text-slate-600">
          这条反馈会进入 Planner Memory，下一次同类规划会作为软参考。
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {feedbackOptions.map((option, index) => (
          <button
            className={`rounded-full border px-3.5 py-2 text-sm font-medium transition ${
              selectedType === option
                ? "border-sky-300 bg-sky-50 text-signal shadow-[0_0_0_4px_rgba(125,211,252,0.16)]"
                : "border-white/70 bg-white/62 text-slate-650 hover:border-sky-200 hover:bg-white"
            }`}
            key={`feedback-${option}-${index}`}
            onClick={() => setSelectedType(option)}
            type="button"
          >
            {option}
          </button>
        ))}
      </div>
      {isOther ? (
        <textarea
          className="mt-4 min-h-24 w-full rounded-2xl border border-white/70 bg-white/75 px-4 py-3 text-sm outline-none transition focus:border-sky-300 focus:ring-4 focus:ring-emerald-100"
          onChange={(event) => setFeedbackText(event.target.value)}
          placeholder="可以补一句：哪里不符合、太累、太贵，或你更想要什么。"
          value={feedbackText}
        />
      ) : null}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-h-5 text-sm">
          {status ? <p className="text-emerald-700">{status}</p> : null}
          {error ? <p className="text-red-600">{error}</p> : null}
        </div>
        <button
          className="rounded-full bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(15,23,42,0.18)] transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:bg-slate-300 motion-reduce:transform-none"
          disabled={!selectedType || (isOther && !feedbackText.trim())}
          onClick={() => onSubmit(selectedType, isOther ? feedbackText.trim() : undefined)}
          type="button"
        >
          提交反馈
        </button>
      </div>
    </div>
  );
}

function DepartureReadyStep({
  plan,
  executionPlan,
  onBackToPlans,
  reducedMotion,
  feedbackStatus,
  feedbackError,
  onSubmitFeedback
}: {
  plan: ActivityPlan;
  executionPlan: ExecutionPlan;
  onBackToPlans: () => void;
  reducedMotion: boolean;
  feedbackStatus: string;
  feedbackError: string;
  onSubmitFeedback: (feedbackType: string, feedbackText?: string) => Promise<void> | void;
}) {
  const hasConfirmations = executionPlan.requiredConfirmations.length > 0;
  const hasAdapters = executionPlan.adapterUnavailableActions.length > 0;
  const [itemStatuses, setItemStatuses] = useState<ReadyPackVisualStatus[]>([]);
  const [summaryVisible, setSummaryVisible] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const checklist = useMemo<ReadyPackItem[]>(() => [
    {
      label: "路线已整理",
      checkingText: "正在确认停靠顺序和转场时间…",
      detail: executionPlan.goReadyPack.navigationBrief || "已按当前路线顺序整理好停靠点和转场时间。",
      finalStatus: "ready"
    },
    {
      label: "天气已检查",
      checkingText: "正在检查天气对路线的影响…",
      detail: "已避开明显受天气影响的点，并保留可调整空间。",
      finalStatus: "ready"
    },
    {
      label: "风险已提醒",
      checkingText: "正在标出排队、步行和预约风险…",
      detail: plan.riskWarnings.slice(0, 2).join("；") || "已标出排队、步行、预约和拥挤风险。",
      finalStatus: "ready"
    },
    {
      label: "预约准备",
      checkingText: "正在整理可能需要你确认的预约信息…",
      detail: hasConfirmations
        ? "预约信息已整理，确认后可进入真实服务提交。"
        : "暂未发现必须预约的动作；如接入真实服务，可继续确认余位。",
      finalStatus: hasConfirmations ? "needs_confirm" : "ready"
    },
    {
      label: "群消息草稿",
      checkingText: "正在压缩成同行人看得懂的简短版本…",
      detail: executionPlan.goReadyPack.messageDraft || "已生成可以发给同行人的简短版本。",
      finalStatus: "ready"
    },
    {
      label: "提醒事项",
      checkingText: "正在整理出发前需要检查的事项…",
      detail: executionPlan.goReadyPack.reminderDraft || "已整理出发前提醒，不代表已经真实发送。",
      finalStatus: "ready"
    },
    {
      label: "真实服务接入",
      checkingText: "正在确认后续可接入的服务接口…",
      detail: hasAdapters
        ? "当前动作已进入确认态，接入真实服务后可完成订座、购票、提醒和消息发送。"
        : "当前动作已进入确认态，后续可接入真实服务完成订座、购票、提醒和消息发送。",
      finalStatus: hasAdapters ? "adapter_ready" : "adapter_ready"
    }
  ], [executionPlan, hasAdapters, hasConfirmations, plan.riskWarnings]);

  useEffect(() => {
    setConfirmed(false);

    if (reducedMotion) {
      setItemStatuses(checklist.map((item) => item.finalStatus));
      setSummaryVisible(true);
      return;
    }

    const timers: number[] = [];
    setSummaryVisible(false);
    setItemStatuses(checklist.map(() => "pending"));

    checklist.forEach((item, index) => {
      const showDelay = index * 340;
      const finishDelay = showDelay + 620;

      timers.push(window.setTimeout(() => {
        setItemStatuses((current) => current.map((status, itemIndex) => itemIndex === index ? "checking" : status));
      }, showDelay));

      timers.push(window.setTimeout(() => {
        setItemStatuses((current) => current.map((status, itemIndex) => itemIndex === index ? item.finalStatus : status));
      }, finishDelay));
    });

    timers.push(window.setTimeout(() => {
      setSummaryVisible(true);
    }, checklist.length * 340 + 760));

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [checklist, executionPlan.id, plan.planId, reducedMotion]);

  const visibleCount = itemStatuses.filter((status) => status !== "pending").length;
  const progress = checklist.length ? (visibleCount / checklist.length) * 100 : 0;

  return (
    <section className="min-h-[34rem] overflow-hidden rounded-[2rem] border border-white/70 bg-white/72 p-6 shadow-[0_24px_90px_rgba(37,99,235,0.12)] backdrop-blur-2xl">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signal">Ready pack</p>
          <h2 className="mt-3 text-3xl font-bold text-slate-950">出发前，LocalDone 正在逐项整理</h2>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">
            下面是出发前准备清单。这不代表已经真实预约、购票、下单或发送消息。
          </p>
        </div>
        <div className="rounded-3xl border border-white/70 bg-white/58 p-4 text-sm text-slate-600">
          <span className="block text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Progress</span>
          <span className="mt-1 block text-2xl font-bold text-slate-950">{visibleCount}/{checklist.length}</span>
        </div>
      </div>

      <div className="mt-6 h-2 overflow-hidden rounded-full bg-white/70 shadow-inner">
        <div
          className="h-full rounded-full bg-gradient-to-r from-sky-400 via-violet-300 to-emerald-400 transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-2">
        {checklist.map((item, index) => (
          <ReadyPackTaskCard
            index={index}
            item={item}
            key={`${executionPlan.id}-${item.label}`}
            status={itemStatuses[index] ?? "pending"}
          />
        ))}
      </div>

      <div className={`mt-6 rounded-3xl border border-blue-100 bg-blue-50/70 p-4 transition-all duration-500 ${
        summaryVisible ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
      } motion-reduce:transform-none`}>
        <h3 className="font-semibold text-slate-950">备用策略</h3>
        <p className="mt-2 text-sm leading-6 text-slate-700">{executionPlan.goReadyPack.fallbackPolicy}</p>
      </div>

      <div className={`mt-6 rounded-3xl border border-emerald-100 bg-white/66 p-5 transition-all duration-500 ${
        summaryVisible ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
      } motion-reduce:transform-none`}>
        <p className="font-semibold text-slate-950">
          {confirmed
            ? "已进入确认态。接入真实服务后即可继续提交。"
            : "Ready Pack 已整理完成。确认后，LocalDone 可以进入真实服务托管流程。"}
        </p>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          当前只是执行适配器演示，不会真实订座、购票、下单或发送消息。
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button
            className="rounded-full border border-white/70 bg-white/62 px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-white"
            onClick={onBackToPlans}
            type="button"
          >
            返回修改方案
          </button>
          <button
            className="rounded-full bg-gradient-to-r from-signal via-sky-500 to-emerald-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_14px_34px_rgba(37,99,235,0.22)] transition hover:-translate-y-0.5 motion-reduce:transform-none"
            onClick={() => setConfirmed(true)}
            type="button"
          >
            确认托管
          </button>
        </div>
      </div>

      {summaryVisible ? (
        <FeedbackPanel
          error={feedbackError}
          onSubmit={onSubmitFeedback}
          status={feedbackStatus}
        />
      ) : null}
    </section>
  );
}

function GuideChip({
  selected,
  children,
  onClick
}: {
  selected: boolean;
  children: string;
  onClick: () => void;
}) {
  return (
    <button
      className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
        selected
          ? "border-sky-300 bg-white text-signal shadow-[0_0_0_4px_rgba(125,211,252,0.16)]"
          : "border-white/70 bg-white/50 text-slate-650 shadow-sm hover:border-sky-200 hover:bg-white/75"
      }`}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function preferenceSummaryItems({
  companionPreference,
  budgetPreference,
  budgetMaxInput,
  foodPreference,
  foodAvoidance,
  customFoodAvoidance,
  mobilityPreference,
  timePreference,
  customStartTime,
  customEndTime
}: {
  companionPreference: string;
  budgetPreference: string;
  budgetMaxInput: string;
  foodPreference: string[];
  foodAvoidance: string[];
  customFoodAvoidance: string;
  mobilityPreference: string;
  timePreference: string;
  customStartTime: string;
  customEndTime: string;
}) {
  const budgetLabel = budgetPreference === "custom"
    ? `人均不超过 ${budgetMaxInput || "未填写"} 元`
    : budgetOptions.find((option) => option.value === budgetPreference)?.label ?? "不限";
  const companionLabel = companionOptions.find((option) => option.value === companionPreference)?.label ?? "未选择";
  const mobilityLabel = mobilityOptions.find((option) => option.value === mobilityPreference)?.label ?? "不限";
  const timeLabel = timePreference === "custom"
    ? `${customStartTime || "未定"}-${customEndTime || "未定"}`
    : timePreferenceOptions.find((option) => option.value === timePreference)?.label ?? "系统判断";
  const foodText = foodPreference.length ? foodPreference.join(" / ") : "饮食不限";
  const avoidText = foodAvoidance.length
    ? [...foodAvoidance.filter((item) => item !== "其他"), customFoodAvoidance ? `其他：${customFoodAvoidance}` : ""].filter(Boolean).join(" / ")
    : "无忌口";

  return [companionLabel, timeLabel, budgetLabel, mobilityLabel, foodText, avoidText];
}

function PreferenceGuide({
  open,
  step,
  query,
  budgetPreference,
  budgetMaxInput,
  companionPreference,
  foodPreference,
  foodAvoidance,
  customFoodAvoidance,
  mobilityPreference,
  timePreference,
  customStartTime,
  customEndTime,
  onClose,
  onStepChange,
  onBudgetPreferenceChange,
  onBudgetMaxInputChange,
  onCompanionSelect,
  onFoodPreferenceToggle,
  onFoodPreferenceClear,
  onFoodAvoidanceToggle,
  onFoodAvoidanceClear,
  onCustomFoodAvoidanceChange,
  onMobilityPreferenceChange,
  onTimePreferenceChange,
  onCustomStartTimeChange,
  onCustomEndTimeChange,
  onConfirm
}: {
  open: boolean;
  step: number;
  query: string;
  budgetPreference: string;
  budgetMaxInput: string;
  companionPreference: string;
  foodPreference: string[];
  foodAvoidance: string[];
  customFoodAvoidance: string;
  mobilityPreference: string;
  timePreference: string;
  customStartTime: string;
  customEndTime: string;
  onClose: () => void;
  onStepChange: (step: number) => void;
  onBudgetPreferenceChange: (value: string) => void;
  onBudgetMaxInputChange: (value: string) => void;
  onCompanionSelect: (value: string) => void;
  onFoodPreferenceToggle: (value: string) => void;
  onFoodPreferenceClear: () => void;
  onFoodAvoidanceToggle: (value: string) => void;
  onFoodAvoidanceClear: () => void;
  onCustomFoodAvoidanceChange: (value: string) => void;
  onMobilityPreferenceChange: (value: string) => void;
  onTimePreferenceChange: (value: string) => void;
  onCustomStartTimeChange: (value: string) => void;
  onCustomEndTimeChange: (value: string) => void;
  onConfirm: () => void;
}) {
  if (!open) return null;

  const progress = ((step + 1) / 6) * 100;
  const canContinue = step !== 1 || Boolean(companionPreference);
  const summaryItems = preferenceSummaryItems({
    companionPreference,
    budgetPreference,
    budgetMaxInput,
    foodPreference,
    foodAvoidance,
    customFoodAvoidance,
    mobilityPreference,
    timePreference,
    customStartTime,
    customEndTime
  });

  return (
    <section className="fixed inset-0 z-40 flex min-h-screen items-center justify-center overflow-y-auto px-5 py-8 text-ink">
      <div className="fluid-aurora absolute inset-0" />
      <button
        aria-label="关闭偏好确认"
        className="absolute inset-0 bg-white/20 backdrop-blur-[2px]"
        onClick={onClose}
        type="button"
      />
      <div className="relative w-full max-w-2xl rounded-[2rem] border border-white/70 bg-white/68 p-5 shadow-[0_30px_100px_rgba(37,99,235,0.18)] backdrop-blur-2xl sm:p-7">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signal">Preference Guide</p>
            <h2 className="mt-2 text-2xl font-bold">生成前，先确认几个偏好</h2>
          </div>
          <button className="rounded-full border border-white/70 bg-white/50 px-3 py-1.5 text-sm text-slate-600 hover:bg-white" onClick={onClose} type="button">
            关闭
          </button>
        </div>
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{step + 1} / 6</span>
            <span>{query.slice(0, 26)}{query.length > 26 ? "…" : ""}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/60">
            <div className="h-full rounded-full bg-gradient-to-r from-sky-400 via-violet-300 to-emerald-400 transition-all duration-300" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="mt-7 min-h-[18rem]">
          {step === 0 ? (
            <div>
              <h3 className="text-2xl font-semibold">这次大概想花多少钱？</h3>
              <div className="mt-5 flex flex-wrap gap-3">
                {budgetOptions.map((option) => (
                  <GuideChip key={option.value} selected={budgetPreference === option.value} onClick={() => onBudgetPreferenceChange(option.value)}>
                    {option.label}
                  </GuideChip>
                ))}
              </div>
              {budgetPreference === "custom" ? (
                <input
                  className="mt-5 w-full max-w-xs rounded-2xl border border-white/70 bg-white/72 px-4 py-3 outline-none focus:border-sky-300 focus:ring-4 focus:ring-emerald-100"
                  inputMode="numeric"
                  onChange={(event) => onBudgetMaxInputChange(event.target.value.replace(/[^\d]/g, ""))}
                  placeholder="人均不超过 ___ 元"
                  type="text"
                  value={budgetMaxInput}
                />
              ) : null}
            </div>
          ) : null}

          {step === 1 ? (
            <div>
              <h3 className="text-2xl font-semibold">这次和谁一起去？</h3>
              <p className="mt-2 text-sm text-slate-600">这一步会影响未成年人、亲子、长辈和低体力规则。</p>
              <div className="mt-5 flex flex-wrap gap-3">
                {companionOptions.map((option) => (
                  <GuideChip key={option.value} selected={companionPreference === option.value} onClick={() => onCompanionSelect(option.value)}>
                    {option.label}
                  </GuideChip>
                ))}
              </div>
              {!companionPreference ? <p className="mt-4 text-sm text-coral">请选择同行情况后继续。</p> : null}
            </div>
          ) : null}

          {step === 2 ? (
            <div>
              <h3 className="text-2xl font-semibold">这次大概什么时候出门？</h3>
              <p className="mt-2 text-sm text-slate-600">你选择的时间会优先于系统猜测，影响饭点、活动强度和天气判断。</p>
              <div className="mt-5 flex flex-wrap gap-3">
                {timePreferenceOptions.map((option) => (
                  <GuideChip key={option.value} selected={timePreference === option.value} onClick={() => onTimePreferenceChange(option.value)}>
                    {option.label}
                  </GuideChip>
                ))}
              </div>
              {timePreference === "custom" ? (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <input className="rounded-2xl border border-white/70 bg-white/72 px-4 py-3 outline-none focus:border-sky-300 focus:ring-4 focus:ring-emerald-100" onChange={(event) => onCustomStartTimeChange(event.target.value)} placeholder="开始时间 14:30" type="time" value={customStartTime} />
                  <input className="rounded-2xl border border-white/70 bg-white/72 px-4 py-3 outline-none focus:border-sky-300 focus:ring-4 focus:ring-emerald-100" onChange={(event) => onCustomEndTimeChange(event.target.value)} placeholder="结束时间 20:30" type="time" value={customEndTime} />
                </div>
              ) : null}
            </div>
          ) : null}

          {step === 3 ? (
            <div>
              <h3 className="text-2xl font-semibold">吃喝上有什么要避开的？</h3>
              <div className="mt-5 space-y-5">
                <div>
                  <p className="text-sm font-semibold text-slate-700">想吃什么 / 饮食倾向</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <GuideChip selected={!foodPreference.length} onClick={onFoodPreferenceClear}>不限</GuideChip>
                    {foodPreferenceOptions.map((option) => (
                      <GuideChip key={option} selected={foodPreference.includes(option)} onClick={() => onFoodPreferenceToggle(option)}>
                        {option}
                      </GuideChip>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-700">不吃什么 / 忌口</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <GuideChip selected={!foodAvoidance.length} onClick={onFoodAvoidanceClear}>无忌口</GuideChip>
                    {foodAvoidanceOptions.map((option) => (
                      <GuideChip key={option} selected={foodAvoidance.includes(option)} onClick={() => onFoodAvoidanceToggle(option)}>
                        {option}
                      </GuideChip>
                    ))}
                  </div>
                  {foodAvoidance.includes("其他") ? (
                    <input
                      className="mt-4 w-full rounded-2xl border border-white/70 bg-white/72 px-4 py-3 outline-none focus:border-sky-300 focus:ring-4 focus:ring-emerald-100"
                      onChange={(event) => onCustomFoodAvoidanceChange(event.target.value)}
                      placeholder="还有什么不吃/不想吃？"
                      type="text"
                      value={customFoodAvoidance}
                    />
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div>
              <h3 className="text-2xl font-semibold">路上你希望怎么舒服一点？</h3>
              <div className="mt-5 flex flex-wrap gap-3">
                {mobilityOptions.map((option) => (
                  <GuideChip key={option.value} selected={mobilityPreference === option.value} onClick={() => onMobilityPreferenceChange(option.value)}>
                    {option.label}
                  </GuideChip>
                ))}
              </div>
            </div>
          ) : null}

          {step === 5 ? (
            <div>
              <h3 className="text-2xl font-semibold">确认一下，马上开始规划</h3>
              <p className="mt-3 text-slate-600">这次会按下面这些偏好来规划：</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {summaryItems.map((item, index) => (
                  <span className="rounded-full border border-white/70 bg-white/68 px-4 py-2 text-sm font-medium text-slate-700 shadow-sm" key={`${item}-${index}`}>
                    {item}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            className="rounded-full border border-white/70 bg-white/50 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
            disabled={step === 0}
            onClick={() => onStepChange(Math.max(0, step - 1))}
            type="button"
          >
            返回上一步
          </button>
          <div className="flex flex-col gap-2 sm:flex-row">
            {step === 3 ? (
              <button className="rounded-full border border-white/70 bg-white/50 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-white" onClick={() => onStepChange(3)} type="button">
                无忌口，继续
              </button>
            ) : null}
            {step < 4 ? (
              <button
                className="rounded-full bg-gradient-to-r from-signal to-emerald-500 px-6 py-2.5 text-sm font-semibold text-white shadow-[0_14px_34px_rgba(37,99,235,0.22)] disabled:cursor-not-allowed disabled:opacity-45"
                disabled={!canContinue}
                onClick={() => onStepChange(Math.min(4, step + 1))}
                type="button"
              >
                继续
              </button>
            ) : (
              <button
                className="rounded-full bg-gradient-to-r from-signal via-sky-500 to-emerald-500 px-6 py-2.5 text-sm font-semibold text-white shadow-[0_14px_34px_rgba(37,99,235,0.26)]"
                onClick={onConfirm}
                type="button"
              >
                开始生成方案
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function GenerationPanel({
  status,
  progress,
  message,
  planCount,
  onRetry
}: {
  status: "idle" | "loading" | "success" | "error";
  progress: number;
  message: string;
  planCount?: number;
  onRetry: () => void;
}) {
  if (status === "idle") {
    return null;
  }

  const isError = status === "error";
  const isSuccess = status === "success";

  return (
    <section className="fixed inset-0 z-50 flex min-h-screen items-center justify-center overflow-hidden bg-[#fbfbf6] px-6 py-10 text-ink">
      <div className="fluid-aurora absolute inset-0" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(255,255,255,0.40),transparent_38%),radial-gradient(circle_at_18%_72%,rgba(125,211,252,0.12),transparent_28%)]" />
      <div className="pointer-events-none absolute inset-x-8 top-1/2 h-56 -translate-y-1/2">
        <svg className="h-full w-full overflow-visible" viewBox="0 0 980 220" fill="none" aria-hidden="true">
          <path className="route-glow" d="M28 128 C176 38 280 58 400 112 S632 196 806 82 S930 74 956 110" stroke="rgba(37,99,235,0.38)" strokeWidth="10" strokeLinecap="round" />
          <path d="M90 166 C230 126 302 92 442 94 S650 122 850 142" stroke="rgba(22,163,74,0.28)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="14 14" />
        </svg>
      </div>
      <div className="relative w-full max-w-2xl rounded-[2rem] border border-white/70 bg-white/64 p-7 shadow-[0_30px_100px_rgba(37,99,235,0.16)] backdrop-blur-2xl">
        <div className="mx-auto flex max-w-xl flex-col items-center text-center">
          <div className="relative h-24 w-24 rounded-full bg-gradient-to-br from-white via-sky-100 to-emerald-100 shadow-[0_18px_60px_rgba(37,99,235,0.18)]">
            <span className="absolute inset-3 rounded-full border border-white/70 bg-white/45 blur-sm" />
            <svg className="absolute inset-4 h-16 w-16 overflow-visible" viewBox="0 0 80 80" fill="none" aria-hidden="true">
              <path className="route-glow" d="M8 48 C22 18 38 24 48 38 S62 58 74 26" stroke="rgba(37,99,235,0.46)" strokeWidth="5" strokeLinecap="round" />
              <circle cx="9" cy="48" r="4" fill="#60A5FA" />
              <circle cx="48" cy="38" r="4" fill="#A78BFA" />
              <circle cx="74" cy="26" r="4" fill="#34D399" />
            </svg>
          </div>
          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.24em] text-signal">
            LocalDone is planning
          </p>
          <h3 className="mt-3 text-2xl font-semibold sm:text-3xl">
            {isError
              ? "生成失败了，但不是你的问题"
              : isSuccess
                ? "已生成可出发方案"
                : "正在把城市信号串成路线"}
          </h3>
          <p className="mt-4 min-h-7 text-base leading-7 text-slate-600">
            {isError
              ? "生成失败了，但不是你的问题。可以换一句需求再试一次。"
              : isSuccess
                ? `已为你生成 ${planCount ?? 0} 套可出发方案，正在切回结果区。`
                : message}
          </p>
          <div className="mt-8 h-4 w-full overflow-hidden rounded-full border border-white/70 bg-white/60 shadow-inner">
            <div
              className={`h-full rounded-full transition-all duration-500 ${isError ? "bg-coral" : isSuccess ? "bg-leaf" : "bg-gradient-to-r from-sky-400 via-violet-300 to-emerald-400"}`}
              style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
            />
          </div>
          <div className="mt-3 flex w-full items-center justify-between text-xs text-slate-500">
            <span>{isError ? "等待重试" : isSuccess ? "准备出发" : "正在规划"}</span>
            <span>{Math.round(progress)}%</span>
          </div>
          {isError ? (
            <button
              className="mt-7 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
              onClick={onRetry}
              type="button"
            >
              重新生成
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}


function PlannerMemoryInspectPanel({ debug }: { debug?: PlanDebug }) {
  const memory = debug?.plannerMemory;
  const appliedHints = debug?.appliedMemoryHints ?? [];
  if (!memory && !appliedHints.length) return null;

  return (
    <section className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-8 sm:px-8">
      <details className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <summary className="cursor-pointer text-xl font-semibold">
          [Inspect] Planner Memory & Feedback Learning
        </summary>
        {debug?.performance ? (
          <div className="mt-4 rounded-md bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-950">Performance Timing</p>
            <div className="mt-2 grid gap-2 text-sm leading-6 text-slate-700 sm:grid-cols-2 lg:grid-cols-4">
              <span>Total: {debug.performance.totalMs}ms</span>
              <span>Intent: {debug.performance.intentMs}ms</span>
              <span>Candidates: {debug.performance.candidateMs}ms</span>
              <span>Scoring/Routes: {debug.performance.scoringMs}ms</span>
              <span>Supervisor: {debug.performance.supervisorMs}ms</span>
              <span>LLM calls: {debug.performance.llmCalls}</span>
              <span className="sm:col-span-2">Timeout fallback: {debug.performance.usedTimeoutFallbacks.join(" / ") || "none"}</span>
            </div>
          </div>
        ) : null}
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-md bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-950">最近反馈数量</p>
            <p className="mt-2 text-2xl font-bold text-signal">{memory?.recentFeedbackCount ?? 0}</p>
            <p className="mt-2 text-sm text-slate-600">
              总结方式：{memory?.summarizerMode === "llm" ? "LLM 摘要" : "规则兜底摘要"}。这不是模型训练，只是规划规则记忆。
            </p>
          </div>
          <div className="rounded-md bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-950">本次应用的记忆提示</p>
            <ul className="mt-2 space-y-2 text-sm leading-6 text-slate-700">
              {appliedHints.length ? appliedHints.map((hint, index) => (
                <li key={`applied-memory-${index}`}>• {hint}</li>
              )) : <li>• 本次没有命中相关历史反馈。</li>}
            </ul>
          </div>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <div className="rounded-md bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-950">Learned Rules</p>
            <ul className="mt-2 space-y-2 text-sm leading-6 text-slate-700">
              {(memory?.learnedRules?.length ? memory.learnedRules : ["暂无沉淀规则。"]).map((item, index) => (
                <li key={`learned-rule-${index}`}>• {item}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-md bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-950">Risky Patterns</p>
            <ul className="mt-2 space-y-2 text-sm leading-6 text-slate-700">
              {(memory?.riskyPatterns?.length ? memory.riskyPatterns : ["暂无高频风险模式。"]).map((item, index) => (
                <li key={`risky-pattern-${index}`}>• {item}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-md bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-950">Suggested Tests</p>
            <ul className="mt-2 space-y-2 text-sm leading-6 text-slate-700">
              {(memory?.suggestedTestCases?.length ? memory.suggestedTestCases : ["暂无新增回归测试建议。"]).map((item, index) => (
                <li key={`suggested-test-${index}`}>• {item}</li>
              ))}
            </ul>
          </div>
        </div>
      </details>
    </section>
  );
}

function CityMapPanel({ cityMap }: { cityMap: CityMapData | null }) {
  if (!cityMap) {
    return null;
  }

  return (
    <section className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-16 sm:px-8">
      <details className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <summary className="cursor-pointer text-xl font-semibold">
          [Inspect] 查看 Agent 决策底座：Asteria City Sandbox Map
        </summary>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          这是一张用于本地规划推理的合成城市示意图，展示生活区、轨道线路和交通骨架。
        </p>
        <div className="mt-5 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
            <div
              className="w-full [&_svg]:h-auto [&_svg]:w-full"
              dangerouslySetInnerHTML={{ __html: cityMap.svgText }}
            />
          </div>
          <div className="space-y-5">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-signal">
                Districts
              </h3>
              <div className="mt-3 grid gap-3">
                {cityMap.districts.map((district) => (
                  <div className="rounded-md bg-slate-50 p-3" key={district.id}>
                    <p className="font-semibold">
                      {district.englishName} / {district.name}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-slate-600">
                      {district.role}。{district.vibe}
                    </p>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-signal">
                Metro
              </h3>
              <div className="mt-3 space-y-3">
                {cityMap.transitLines.map((line) => (
                  <div className="rounded-md bg-slate-50 p-3" key={line.id}>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-8 rounded-full"
                        style={{ backgroundColor: line.color }}
                      />
                      <p className="font-semibold">
                        {line.name} / {line.chineseName}
                      </p>
                    </div>
                    <p className="mt-1 text-sm leading-6 text-slate-600">
                      {line.role}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </details>
    </section>
  );
}

const ambientParticles = [
  { left: 7, top: 16, size: 7, color: "bg-sky-300/34", delay: "0s", speed: "13s" },
  { left: 15, top: 72, size: 5, color: "bg-emerald-300/30", delay: "-2s", speed: "15s" },
  { left: 25, top: 28, size: 9, color: "bg-violet-300/24", delay: "-4s", speed: "17s" },
  { left: 38, top: 82, size: 6, color: "bg-cyan-300/30", delay: "-1s", speed: "14s" },
  { left: 50, top: 14, size: 5, color: "bg-emerald-200/36", delay: "-6s", speed: "16s" },
  { left: 62, top: 68, size: 8, color: "bg-sky-300/26", delay: "-3s", speed: "18s" },
  { left: 76, top: 24, size: 6, color: "bg-violet-300/26", delay: "-7s", speed: "15s" },
  { left: 88, top: 58, size: 10, color: "bg-emerald-300/22", delay: "-5s", speed: "19s" },
  { left: 11, top: 46, size: 4, color: "bg-cyan-300/32", delay: "-8s", speed: "14s" },
  { left: 33, top: 10, size: 6, color: "bg-sky-200/38", delay: "-9s", speed: "20s" },
  { left: 57, top: 88, size: 5, color: "bg-violet-200/32", delay: "-10s", speed: "16s" },
  { left: 94, top: 19, size: 4, color: "bg-cyan-200/36", delay: "-11s", speed: "17s" },
  { left: 21, top: 56, size: 8, color: "bg-emerald-200/24", delay: "-12s", speed: "21s" },
  { left: 46, top: 42, size: 4, color: "bg-sky-300/28", delay: "-13s", speed: "15s" },
  { left: 70, top: 48, size: 7, color: "bg-violet-200/26", delay: "-14s", speed: "22s" },
  { left: 83, top: 80, size: 5, color: "bg-cyan-200/30", delay: "-15s", speed: "18s" },
  { left: 4, top: 86, size: 6, color: "bg-sky-200/28", delay: "-16s", speed: "19s" },
  { left: 96, top: 42, size: 6, color: "bg-emerald-200/28", delay: "-17s", speed: "20s" }
]

export default function Home() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<PlanResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [flowStep, setFlowStep] = useState<FlowStep>("input");
  const [selectedPlan, setSelectedPlan] = useState<ActivityPlan | null>(null);
  const [executeResult, setExecuteResult] = useState<ExecutionPlan | null>(null);
  const [executeLoading, setExecuteLoading] = useState(false);
  const [executeError, setExecuteError] = useState("");
  const [feedbackStatus, setFeedbackStatus] = useState("");
  const [feedbackError, setFeedbackError] = useState("");
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationMessageIndex, setGenerationMessageIndex] = useState(0);
  const [generationStatus, setGenerationStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [generatedPlanCount, setGeneratedPlanCount] = useState<number | undefined>(undefined);
  const [cityMap, setCityMap] = useState<CityMapData | null>(null);
  const [mousePosition, setMousePosition] = useState({ x: 50, y: 42 });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [preferenceGuideOpen, setPreferenceGuideOpen] = useState(false);
  const [preferenceStep, setPreferenceStep] = useState(0);
  const [preferencesConfirmed, setPreferencesConfirmed] = useState(false);
  const [companionPreference, setCompanionPreference] = useState("");
  const [budgetPreference, setBudgetPreference] = useState("unlimited");
  const [budgetMaxInput, setBudgetMaxInput] = useState("");
  const [foodPreference, setFoodPreference] = useState<string[]>([]);
  const [foodAvoidance, setFoodAvoidance] = useState<string[]>([]);
  const [customFoodAvoidance, setCustomFoodAvoidance] = useState("");
  const [agePreference, setAgePreference] = useState("unknown");
  const [mobilityPreference, setMobilityPreference] = useState("any");
  const [timePreference, setTimePreference] = useState("system");
  const [customStartTime, setCustomStartTime] = useState("");
  const [customEndTime, setCustomEndTime] = useState("");
  const resultRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!loading) {
      return;
    }

    setGenerationProgress((current) => Math.max(current, 8));
    const interval = window.setInterval(() => {
      setGenerationProgress((current) => {
        if (current >= 92) {
          setGenerationMessageIndex(3);
          return 92;
        }
        const increment = current < 45 ? 9 : current < 75 ? 6 : 3;
        const next = Math.min(92, current + increment);
        setGenerationMessageIndex(next >= 88 ? 3 : next >= 58 ? 2 : next >= 24 ? 1 : 0);
        return next;
      });
    }, 600);

    return () => window.clearInterval(interval);
  }, [loading]);

  useEffect(() => {
    async function loadCityMap() {
      try {
        const response = await fetch("/api/city/map");
        const payload = await response.json();
        if (payload.ok) {
          setCityMap(payload.data);
        }
      } catch {
        setCityMap(null);
      }
    }

    loadCityMap();
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mediaQuery.matches);
    update();
    mediaQuery.addEventListener("change", update);

    return () => mediaQuery.removeEventListener("change", update);
  }, []);

  function selectCompanionPreference(value: string) {
    setCompanionPreference(value);
    if (value === "child") setAgePreference("child");
    else if (value === "minor") setAgePreference("minor");
    else if (value === "elder") setAgePreference("elder");
    else setAgePreference("adult");
  }

  function applyQueryPreferencePresets(rawQuery: string) {
    const text = rawQuery.trim();
    const hasChildSignal = /小朋友|孩子|小孩|宝宝|儿童|带娃|\d+\s*岁|五岁|三岁|四岁|六岁/.test(text);
    const hasElderSignal = /长辈|爸妈|父母|老人|老年/.test(text);
    const hasFriendSignal = /朋友|好朋友|同学|闺蜜|搭子/.test(text) && !hasChildSignal;
    const lowWalkSignal = /别太累|不累|不想走路|少走路|轻松|不折腾/.test(text);

    if (hasChildSignal) {
      setCompanionPreference("child");
      setAgePreference("child");
      setMobilityPreference("short_walk");
      setTimePreference((current) => current === "system" ? "afternoon" : current);
      setTimePreference((current) => current === "system" ? "afternoon" : current);
      if (!foodPreference.includes("适合小朋友")) setFoodPreference((current) => Array.from(new Set([...current, "适合小朋友"])));
    } else if (hasElderSignal) {
      setCompanionPreference("elder");
      setAgePreference("elder");
      setMobilityPreference("short_walk");
    } else if (hasFriendSignal) {
      setCompanionPreference("friends");
      setAgePreference("adult");
      setTimePreference((current) => current === "system" ? "afternoon_to_evening" : current);
    }

    if (lowWalkSignal) setMobilityPreference("short_walk");
    if (/晚饭后|吃了晚饭|饭后|吃完饭/.test(text)) setTimePreference((current) => current === "system" ? "evening" : current);

    const avoidTerms = [
      ["不吃辣", /不吃辣|不要辣|不能吃辣/],
      ["不喝酒", /不喝酒|不要酒|不能喝酒/],
      ["素食", /素食|吃素/],
      ["不吃海鲜", /不吃海鲜|不要海鲜/]
    ] as const;
    const nextAvoidance = avoidTerms
      .filter(([, pattern]) => pattern.test(text))
      .map(([label]) => label);
    if (nextAvoidance.length) {
      setFoodAvoidance((current) => Array.from(new Set([...current, ...nextAvoidance])));
    }
  }

  function handleStartPlanning() {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setError("请先输入你的出行需求。");
      setResult(null);
      return;
    }

    setError("");
    if (!preferencesConfirmed) {
      applyQueryPreferencePresets(trimmedQuery);
      setPreferenceStep(0);
      setFlowStep("preference");
      setPreferenceGuideOpen(true);
      return;
    }

    void handleGeneratePlan();
  }

  function handleConfirmPreferences() {
    setPreferencesConfirmed(true);
    setPreferenceGuideOpen(false);
    void handleGeneratePlan();
  }

  async function handleGeneratePlan() {
    console.log("generate clicked", query);
    const trimmedQuery = query.trim();

    if (!trimmedQuery) {
      setError("请先输入你的出行需求。");
      setResult(null);
      return;
    }

    setLoading(true);
    setFlowStep("loading");
    setError("");
    setResult(null);
    setSelectedPlan(null);
    setExecuteResult(null);
    setExecuteError("");
    setFeedbackStatus("");
    setFeedbackError("");
    setGenerationProgress(8);
    setGenerationMessageIndex(0);
    setGenerationStatus("loading");
    setGeneratedPlanCount(undefined);
    const budgetMaxPerPerson =
      budgetPreference === "custom" && budgetMaxInput.trim()
        ? Number(budgetMaxInput)
        : undefined;

    try {
      const response = await fetch("/api/plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          query: trimmedQuery,
          context: {
            currentDay: "Sunday",
            timeWindow: timePreference === "system" ? "afternoon" : timePreference,
            timePreference: timePreference === "system" ? undefined : timePreference,
            customStartTime: timePreference === "custom" ? customStartTime : undefined,
            customEndTime: timePreference === "custom" ? customEndTime : undefined,
            groupSize: 4,
            budgetPreference,
            budgetMaxPerPerson: Number.isFinite(budgetMaxPerPerson) ? budgetMaxPerPerson : undefined,
            foodPreference,
            foodAvoidance,
            customFoodAvoidance: foodAvoidance.includes("其他") ? customFoodAvoidance.trim() : undefined,
            ageGroup:
              agePreference === "adult"
                ? "adult"
                : agePreference === "minor"
                  ? "minor"
                  : agePreference === "child"
                    ? "child"
                    : agePreference === "elder"
                      ? "elder"
                      : "unknown",
            hasMinor: agePreference === "minor" || agePreference === "child",
            hasChild: agePreference === "child",
            hasElder: agePreference === "elder",
            mobilityPreference
          }
        })
      });
      const payload = await response.json();
      console.log("plan response", payload);

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error ?? "生成方案失败");
      }

      setGeneratedPlanCount(payload.data.plans?.length ?? 0);
      setGenerationProgress(100);
      setGenerationStatus("success");
      await new Promise((resolve) => window.setTimeout(resolve, 650));
      setResult(payload.data);
      setFlowStep("select_plan");
      setLoading(false);
      setGenerationStatus("idle");
      window.setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    } catch (requestError) {
      setResult(null);
      setLoading(false);
      setGenerationProgress(100);
      setGenerationStatus("error");
      setGeneratedPlanCount(undefined);
      setError(requestError instanceof Error ? requestError.message : "生成方案失败");
      setFlowStep("input");
    }
  }

  function handleSelectPlan(plan: ActivityPlan) {
    setSelectedPlan(plan);
    setExecuteResult(null);
    setExecuteError("");
    setFeedbackStatus("");
    setFeedbackError("");
    setFlowStep("confirm_plan");
    window.setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  function handleBackToPlanSelection() {
    setFlowStep("select_plan");
    setExecuteResult(null);
    setExecuteError("");
    setFeedbackStatus("");
    setFeedbackError("");
    window.setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  async function handlePrepareDeparture() {
    if (!selectedPlan || !planData) return;

    setExecuteLoading(true);
    setExecuteError("");
    setFlowStep("prepare_departure");

    try {
      const response = await fetch("/api/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          plan: selectedPlan,
          intent: planData.intent,
          supervisorReview: supervisorReviewByPlanId.get(selectedPlan.planId),
          userConfirm: true
        })
      });
      const payload = await response.json();

      if (!response.ok || !payload.ok) {
        throw new Error(payload.error ?? "出发前准备失败");
      }

      setExecuteResult(payload.data.executionPlan);
      setFlowStep("ready");
    } catch (requestError) {
      setExecuteResult(null);
      setExecuteError(requestError instanceof Error ? requestError.message : "出发前准备失败");
      setFlowStep("confirm_plan");
    } finally {
      setExecuteLoading(false);
      window.setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    }
  }


  async function handleSubmitFeedback(feedbackType: string, feedbackText?: string) {
    if (!selectedPlan) return;

    setFeedbackStatus("");
    setFeedbackError("");
    try {
      const budgetMaxPerPerson =
        budgetPreference === "custom" && budgetMaxInput.trim()
          ? Number(budgetMaxInput)
          : undefined;
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          query,
          selectedPlanId: selectedPlan.planId,
          planTitle: selectedPlan.title,
          planSummary: selectedPlan.summary,
          stops: selectedPlan.stops,
          feedbackType,
          feedbackText,
          context: {
            currentDay: "Sunday",
            timeWindow: timePreference === "system" ? "afternoon" : timePreference,
            timePreference: timePreference === "system" ? undefined : timePreference,
            customStartTime: timePreference === "custom" ? customStartTime : undefined,
            customEndTime: timePreference === "custom" ? customEndTime : undefined,
            budgetPreference,
            budgetMaxPerPerson: Number.isFinite(budgetMaxPerPerson) ? budgetMaxPerPerson : undefined,
            foodPreference,
            foodAvoidance,
            customFoodAvoidance: foodAvoidance.includes("其他") ? customFoodAvoidance.trim() : undefined,
            ageGroup: agePreference,
            hasMinor: agePreference === "minor" || agePreference === "child",
            hasChild: agePreference === "child",
            hasElder: agePreference === "elder",
            mobilityPreference
          },
          timestamp: new Date().toISOString()
        })
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error ?? "反馈提交失败");
      }
      setFeedbackStatus("收到，这条反馈会进入下一次规划参考。");
    } catch (requestError) {
      setFeedbackError(requestError instanceof Error ? requestError.message : "反馈提交失败");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  function toggleValue(values: string[], value: string) {
    return values.includes(value)
      ? values.filter((item) => item !== value)
      : [...values, value];
  }

  const planData = result;
  const supervisorReviewByPlanId = useMemo(() => {
    return new Map(
      (planData?.supervisor?.planReviews ?? []).map((review) => [review.planId, review])
    );
  }, [planData]);

  function handlePointerMove(event: React.MouseEvent<HTMLElement>) {
    if (reducedMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setMousePosition({
      x: ((event.clientX - rect.left) / rect.width) * 100,
      y: ((event.clientY - rect.top) / rect.height) * 100
    });
  }

  const backgroundGlowStyle: CSSProperties = {
    background: `radial-gradient(circle at ${mousePosition.x}% ${mousePosition.y}%, rgba(59,130,246,0.18), transparent 32%), radial-gradient(circle at ${Math.max(12, mousePosition.x - 24)}% ${Math.min(90, mousePosition.y + 20)}%, rgba(22,163,74,0.12), transparent 28%)`
  };

  const cityParallaxStyle: CSSProperties | undefined = reducedMotion
    ? undefined
    : {
        transform: `translate3d(${(mousePosition.x - 50) * 0.08}px, ${(mousePosition.y - 50) * 0.08}px, 0)`
      };

  return (
    <main
      className="relative min-h-screen overflow-x-hidden bg-[#fbfbf6] text-ink"
      onMouseMove={handlePointerMove}
    >
      <div className="fluid-aurora pointer-events-none fixed inset-0 z-0" />
      <div className="fluid-blob pointer-events-none fixed -left-24 top-16 z-0 h-80 w-80 bg-sky-200/65" />
      <div className="fluid-blob pointer-events-none fixed right-[-8rem] top-32 z-0 h-96 w-96 bg-violet-200/48 [animation-delay:3s]" />
      <div className="fluid-blob pointer-events-none fixed bottom-[-10rem] left-1/3 z-0 h-[28rem] w-[28rem] bg-emerald-200/52 [animation-delay:6s]" />
      <div className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-300 motion-reduce:hidden" style={backgroundGlowStyle} />
      <div className="pointer-events-none fixed inset-0 z-0 motion-reduce:hidden" aria-hidden="true">
        {ambientParticles.map((particle, index) => (
          <span
            className={`soft-particle absolute rounded-full ${particle.color}`}
            key={`ambient-particle-${index}`}
            style={{
              left: `${particle.left}%`,
              top: `${particle.top}%`,
              width: `${particle.size}px`,
              height: `${particle.size}px`,
              animationDelay: particle.delay,
              animationDuration: particle.speed,
              transform: `translate3d(${(mousePosition.x - 50) * (0.01 + index * 0.002)}px, ${(mousePosition.y - 50) * (0.012 + index * 0.0015)}px, 0)`
            }}
          />
        ))}
      </div>
      <GenerationPanel
        message={generationMessages[generationMessageIndex]}
        onRetry={handleGeneratePlan}
        planCount={generatedPlanCount ?? planData?.plans.length}
        progress={generationProgress}
        status={generationStatus}
      />
      <PreferenceGuide
        budgetMaxInput={budgetMaxInput}
        budgetPreference={budgetPreference}
        companionPreference={companionPreference}
        customFoodAvoidance={customFoodAvoidance}
        foodAvoidance={foodAvoidance}
        foodPreference={foodPreference}
        mobilityPreference={mobilityPreference}
        timePreference={timePreference}
        customStartTime={customStartTime}
        customEndTime={customEndTime}
        onBudgetMaxInputChange={setBudgetMaxInput}
        onBudgetPreferenceChange={setBudgetPreference}
        onClose={() => setPreferenceGuideOpen(false)}
        onCompanionSelect={selectCompanionPreference}
        onConfirm={handleConfirmPreferences}
        onCustomFoodAvoidanceChange={setCustomFoodAvoidance}
        onFoodAvoidanceClear={() => setFoodAvoidance([])}
        onFoodAvoidanceToggle={(value) => setFoodAvoidance((current) => toggleValue(current, value))}
        onFoodPreferenceClear={() => setFoodPreference([])}
        onFoodPreferenceToggle={(value) => setFoodPreference((current) => toggleValue(current, value))}
        onMobilityPreferenceChange={setMobilityPreference}
        onTimePreferenceChange={setTimePreference}
        onCustomStartTimeChange={setCustomStartTime}
        onCustomEndTimeChange={setCustomEndTime}
        onStepChange={setPreferenceStep}
        open={preferenceGuideOpen}
        query={query}
        step={preferenceStep}
      />
      <section className="relative z-10 mx-auto flex min-h-screen w-full max-w-7xl flex-col overflow-hidden px-5 py-8 sm:px-8 lg:py-10">
        <LightParticles />
        <div className="relative z-10 flex min-h-screen flex-col">
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold tracking-tight text-ink">LocalDone Agent</p>
            <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500">Local life, ready to depart</p>
          </div>
          <span className="hidden rounded-full border border-white/70 bg-white/55 px-4 py-2 text-xs font-semibold text-signal shadow-sm backdrop-blur sm:inline-flex">
            Asteria City
          </span>
        </header>

        <div className="flex flex-1 flex-col items-center justify-center py-10 lg:py-12">
          <div className="mx-auto w-full max-w-4xl text-center">
            <p className="mx-auto inline-flex rounded-full border border-white/70 bg-white/55 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-signal shadow-sm backdrop-blur">
              Fluid Service Planner
            </p>
            <h1 className="mx-auto mt-6 max-w-4xl bg-gradient-to-r from-slate-950 via-blue-700 to-emerald-600 bg-clip-text text-4xl font-bold leading-tight tracking-[-0.02em] text-transparent sm:text-6xl">
              说一句想法，把今天的出门交给 LocalDone。
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-8 text-slate-600 sm:text-lg">
              它会结合天气、路线、预算、排队和预约风险，为你生成几套可以直接出发的本地生活方案。
            </p>
          </div>

          <form
            className="group mx-auto mt-9 w-full max-w-[860px] rounded-[2rem] border border-white/70 bg-white/66 p-4 shadow-[0_30px_100px_rgba(37,99,235,0.14)] backdrop-blur-2xl transition duration-300 hover:-translate-y-1 hover:border-sky-100 hover:bg-white/76 hover:shadow-[0_36px_120px_rgba(37,99,235,0.18)] motion-reduce:transform-none sm:p-5"
            onSubmit={handleSubmit}
            style={cityParallaxStyle}
          >
            <label
              className="mb-3 block text-center text-sm font-semibold text-slate-700"
              htmlFor="intent"
            >
              输入一句话，LocalDone 会把它整理成可出发路线
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                className="min-h-16 flex-1 rounded-[1.4rem] border border-white/70 bg-white/82 px-5 text-base shadow-inner outline-none transition focus:border-sky-300 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                id="intent"
                name="intent"
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPreferencesConfirmed(false);
                }}
                placeholder=""
                type="text"
                value={query}
              />
              <button
                className="min-h-16 rounded-[1.4rem] bg-gradient-to-r from-signal via-sky-500 to-emerald-500 px-8 font-semibold text-white shadow-[0_16px_38px_rgba(37,99,235,0.26)] transition hover:-translate-y-0.5 hover:shadow-[0_20px_50px_rgba(37,99,235,0.32)] focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:from-slate-400 disabled:to-slate-400 motion-reduce:transform-none"
                disabled={loading}
                onClick={handleStartPlanning}
                type="button"
              >
                {loading ? "规划中..." : preferencesConfirmed ? "生成方案" : "继续规划"}
              </button>
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {examples.map((example, index) => (
                <button
                  className="rounded-full border border-white/70 bg-white/58 px-3.5 py-2 text-left text-sm text-slate-700 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:border-sky-200 hover:bg-white hover:text-signal motion-reduce:transform-none"
                  key={`example-${example}-${index}`}
                  onClick={() => {
                    setQuery(example);
                    setError("");
                  }}
                  type="button"
                >
                  {example}
                </button>
              ))}
            </div>
            <div className="mt-4 min-h-6 text-center text-sm">
              {!loading && error && !query.trim() ? <p className="text-red-600">{error}</p> : null}
              {!loading && !error && !planData ? (
                <p className="text-slate-500">输入需求后点击生成方案。</p>
              ) : null}
            </div>
          </form>

        </div>
        </div>
      </section>
      {planData && flowStep !== "loading" ? (
        <section
          className="relative z-10 mx-auto w-full max-w-6xl space-y-6 px-6 pb-16 pt-4 sm:px-8"
          ref={resultRef}
        >
          {(planData.plans?.length ?? 0) === 0 ? (
            <EmptyPlansState
              onAdjustPreferences={() => {
                setPreferenceStep(0);
                setPreferenceGuideOpen(true);
                setFlowStep("preference");
              }}
              onRetry={handleGeneratePlan}
            />
          ) : (
            <>
              {flowStep === "select_plan" ? (
                <PlanSelectionStep data={planData} onSelect={handleSelectPlan} />
              ) : null}

              {flowStep === "confirm_plan" && selectedPlan ? (
                <ConfirmPlanStep
                  error={executeError}
                  intent={planData.intent}
                  planLabel={displayPlanTitle(selectedPlan, planData.intent, Math.max(0, planData.plans.findIndex((plan) => plan.planId === selectedPlan.planId)))}
                  onBack={handleBackToPlanSelection}
                  onPrepare={handlePrepareDeparture}
                  plan={selectedPlan}
                  preparing={executeLoading}
                />
              ) : null}

              {flowStep === "prepare_departure" ? <PreparingDepartureStep /> : null}

              {flowStep === "ready" && selectedPlan && executeResult ? (
                <DepartureReadyStep
                  executionPlan={executeResult}
                  feedbackError={feedbackError}
                  feedbackStatus={feedbackStatus}
                  onBackToPlans={handleBackToPlanSelection}
                  onSubmitFeedback={handleSubmitFeedback}
                  plan={selectedPlan}
                  reducedMotion={reducedMotion}
                />
              ) : null}
            </>
          )}
        </section>
      ) : null}

      <PlannerMemoryInspectPanel debug={planData?.debug} />
      <CityMapPanel cityMap={cityMap} />
    </main>
  );
}
