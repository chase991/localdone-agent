import { getLlmProvider, getLlmStatus } from "../llm/provider";
import { withTimeoutResult } from "../utils/withTimeout";
import type { ActivityPlan, MoodIntent, PlanCritique } from "./types";

type PlanCriticResult = {
  critiques: PlanCritique[];
  llmUsed: boolean;
  fallbackReason?: string;
};

type LlmCritiquePatch = Array<{
  planId: string;
  strengths?: string[];
  weaknesses?: string[];
  adjustmentSuggestions?: string[];
  finalVerdict?: string;
}>;

function unique(values: string[], limit = 5) {
  return Array.from(new Set(values.filter(Boolean))).slice(0, limit);
}

function safeString(value: unknown, fallback: string, limit = 160) {
  if (typeof value !== "string") {
    return fallback;
  }

  return value.trim().slice(0, limit) || fallback;
}

function safeStringArray(value: unknown, fallback: string[], limit = 4) {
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

function ruleCritique(plan: ActivityPlan, intent: MoodIntent): PlanCritique {
  const riskText = plan.riskWarnings.join(" ");
  const strengths = unique([
    plan.stops.length <= 3 ? "停靠点数量克制，半日执行压力较低。" : "",
    plan.whyThisPlan[0] ? plan.whyThisPlan[0] : "",
    plan.scoreBreakdown.routeCoherenceScore >= 80 ? "同区或近区串联，转场不折腾。" : "",
    plan.scoreBreakdown.reviewScore >= 75 ? "评价信号整体偏稳，有明确亮点。" : "",
    plan.executionActions.length ? "已准备预约、消息或提醒等 mock 动作。" : ""
  ]);
  const weaknesses = unique([
    plan.estimatedCostPerPerson > 160 || (intent.budgetLevel === "low" && plan.estimatedCostPerPerson > 100)
      ? "人均预算可能高于用户期待。"
      : "",
    plan.estimatedDurationMinutes > 300 ? "总时长偏长，容易压缩休息时间。" : "",
    plan.stops.length >= 4 ? "停靠点较多，需要控制每站停留。" : "",
    plan.scoreBreakdown.riskPenalty >= 25 ? "排队、拥挤或预约风险需要提前处理。" : "",
    plan.riskWarnings.length >= 4 ? "风险提醒较多，临时出发会更容易打折扣。" : "",
    riskText.includes("半室外") || riskText.includes("户外排队") ? "排队环境暴露度偏高，雨天会影响舒适度。" : "",
    riskText.includes("停车压力") ? "停车不是这套方案的强项，自驾用户需要降权。" : "",
    riskText.includes("声学环境偏吵") ? "声学环境偏吵，低能量聊天局可能会累。" : "",
    riskText.includes("步行约") ? "最近站点步行距离需要纳入体力判断。" : ""
  ]);
  const adjustmentSuggestions = unique([
    plan.estimatedDurationMinutes > 300 ? "把最后一站设为可选项，体力不足时直接跳过。" : "",
    plan.estimatedCostPerPerson > 160 ? "优先保留最有记忆点的一站，把餐饮换成同区轻量备选。" : "",
    plan.scoreBreakdown.riskPenalty >= 25 ? "先确认预约或错峰进入，再出发。" : "",
    riskText.includes("户外排队") || riskText.includes("半室外") ? "如果现场排队超过 5 桌，直接切换到备用点。" : "",
    riskText.includes("步行约") ? "如果带小孩或下雨，先确认大家能接受这段步行距离。" : "",
    riskText.includes("声学环境偏吵") ? "如果大家想认真聊天，把嘈杂点放短一点，后面接一个坐得住的停靠点。" : "",
    intent.constraints.includes("别冷场") ? "把互动性最强的 stop 放在前半段，先把气氛带起来。" : "",
    "出发前把方案发到群里确认集合时间。"
  ]);

  return {
    planId: plan.planId,
    strengths: strengths.length ? strengths : ["路线结构清楚，适合作为可执行备选。"],
    weaknesses: weaknesses.length ? weaknesses : ["没有明显硬伤，主要看当天拥挤程度。"],
    adjustmentSuggestions,
    finalVerdict:
      plan.scoreBreakdown.totalScore >= 78
        ? "推荐优先选择，整体匹配度和执行确定性都比较好。"
        : plan.scoreBreakdown.totalScore >= 68
          ? "可以选择，但建议保留一个同区备选来降低风险。"
          : "适合作为备选方案，出发前最好再压缩停靠点或确认预约。"
  };
}

function applyCritiquePatch(critiques: PlanCritique[], patches: LlmCritiquePatch) {
  const patchByPlanId = new Map(patches.map((patch) => [patch.planId, patch]));

  return critiques.map((critique) => {
    const patch = patchByPlanId.get(critique.planId);

    if (!patch) {
      return critique;
    }

    return {
      ...critique,
      strengths: safeStringArray(patch.strengths, critique.strengths),
      weaknesses: safeStringArray(patch.weaknesses, critique.weaknesses),
      adjustmentSuggestions: safeStringArray(
        patch.adjustmentSuggestions,
        critique.adjustmentSuggestions
      ),
      finalVerdict: safeString(patch.finalVerdict, critique.finalVerdict)
    };
  });
}

export async function planCriticAgent(
  plans: ActivityPlan[],
  intent: MoodIntent
): Promise<PlanCriticResult> {
  const ruleCritiques = plans.map((plan) => ruleCritique(plan, intent));
  const status = getLlmStatus();

  if (!status.enabled) {
    return {
      critiques: ruleCritiques,
      llmUsed: false,
      fallbackReason: "LLM provider is mock or not configured"
    };
  }

  if (process.env.LLM_ENABLE_CRITIC_POLISH !== "true") {
    return {
      critiques: ruleCritiques,
      llmUsed: false,
      fallbackReason: "Plan critic LLM polish disabled for fast path"
    };
  }

  try {
    const patchResult = await withTimeoutResult(
      getLlmProvider().generateJson<LlmCritiquePatch>({
        temperature: 0.2,
        messages: [
        {
          role: "system",
          content:
            "You are a local-life plan critic. Return JSON only as an array. Never invent POIs, prices, addresses, reviews, traffic, or availability. Keep every planId unchanged. You may only rewrite critique wording from supplied plan facts and rule critiques."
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
              estimatedCostPerPerson: plan.estimatedCostPerPerson,
              estimatedDurationMinutes: plan.estimatedDurationMinutes,
              stopCount: plan.stops.length,
              stops: plan.stops.map((stop) => ({
                name: stop.name,
                type: stop.type,
                district: stop.district,
                reviewSignals: stop.reviewSignals,
                riskTips: stop.riskTips,
                executionHint: stop.executionHint
              })),
              riskWarnings: plan.riskWarnings,
              scoreBreakdown: plan.scoreBreakdown
            })),
            ruleCritiques
          })
        }
        ]
      }),
      1200,
      []
    );
    if (patchResult.timedOut) {
      return {
        critiques: ruleCritiques,
        llmUsed: false,
        fallbackReason: "Plan critic LLM timeout after 1200ms"
      };
    }
    const patches = patchResult.value;

    if (!Array.isArray(patches)) {
      throw new Error("Plan critique response must be an array");
    }

    return {
      critiques: applyCritiquePatch(ruleCritiques, patches),
      llmUsed: true
    };
  } catch (error) {
    return {
      critiques: ruleCritiques,
      llmUsed: false,
      fallbackReason:
        error instanceof Error
          ? `Plan critic LLM enhancement failed: ${error.message}`
          : "Plan critic LLM enhancement failed"
    };
  }
}
