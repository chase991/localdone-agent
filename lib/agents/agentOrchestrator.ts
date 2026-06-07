import { getLlmStatus } from "../llm/provider";
import { getPlannerMemory } from "../learning/plannerMemory";
import { applyPlanQualityGateBeforeReturn } from "../planning/planQualityGate";
import { SCORING_CONFIG_VERSION } from "../scoring/scoringConfig";
import { withTimeoutResult } from "../utils/withTimeout";
import { citySearchAgent } from "./citySearchAgent";
import { moodIntentAgent, refineMoodIntentWithLlm } from "./moodIntentAgent";
import { planComposerAgent } from "./planComposerAgent";
import { planCriticAgent } from "./planCriticAgent";
import { planEvaluatorAgent } from "./planEvaluatorAgent";
import { fallbackPlannerAgent } from "./fallbackPlannerAgent";
import { applySupervisorRerank, planSupervisorAgent } from "./planSupervisorAgent";
import { reviewSignalAgent } from "./reviewSignalAgent";
import type {
  ActivityPlan,
  AgentTraceStep,
  CandidatePoi,
  EvaluatedPoi,
  MoodIntent,
  PlanContext,
  PlanCritique,
  PlanOrchestrationResult,
  PlanSupervisorResult,
  PoiReviewSignal
} from "./types";

const USED_AGENTS = [
  "MoodIntentAgent",
  "CitySearchAgent",
  "ReviewSignalAgent",
  "PlanEvaluatorAgent",
  "PlanComposerAgent",
  "PlanSupervisorAgent",
  "PlanCriticAgent"
];

function now() {
  return Date.now();
}

function traceStep(input: Omit<AgentTraceStep, "durationMs"> & { startedAt: number }): AgentTraceStep {
  const { startedAt, ...step } = input;

  return {
    ...step,
    durationMs: Date.now() - startedAt
  };
}

function fallbackIntent(query: string, context: PlanContext): MoodIntent {
  return {
    rawQuery: query,
    scenarioType: "friends",
    mood: ["want_fun", "safe_choice"],
    budgetLevel: "unknown",
    energyLevel: "medium",
    timePreference:
      context.timeWindow === "morning" ||
      context.timeWindow === "afternoon" ||
      context.timeWindow === "evening" ||
      context.timeWindow === "night"
        ? context.timeWindow
        : "unknown",
    constraints: [],
    preferredPlayGroups: ["social_entertainment", "mall_safe_choice"],
    districtPreference: context.districtPreference || undefined,
    groupSize: context.groupSize
  };
}

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

const PLAN_SOFT_DEADLINE_MS = 8000;

function emptyPlannerMemory() {
  return {
    recentFeedbackCount: 0,
    memoryHints: [] as string[],
    appliedMemoryHints: [] as string[],
    learnedRules: [] as string[],
    riskyPatterns: [] as string[],
    suggestedTestCases: [] as string[],
    summarizerMode: "rules_fallback" as const
  };
}

function fallbackSupervisor(plans: ActivityPlan[]): PlanSupervisorResult {
  return {
    llmUsed: false,
    provider: "rules_fallback",
    supervisorSummary: "Supervisor 未运行，保留原始方案顺序。",
    planReviews: plans.map((plan) => ({
      planId: plan.planId,
      approved: true,
      supervisorScore: plan.scoreBreakdown.totalScore,
      strengths: ["方案保留原始规则评分。"],
      issues: ["Supervisor 暂时不可用。"],
      requiredAdjustments: ["出发前确认第一站状态。"],
      finalVerdict: "可作为备选。"
    })),
    globalIssues: [],
    rerankSuggestions: []
  };
}

function mergeSupervisorIntoCritiques(
  critiques: PlanCritique[],
  supervisor: PlanSupervisorResult
): PlanCritique[] {
  const supervisorByPlanId = new Map(supervisor.planReviews.map((review) => [review.planId, review]));

  return critiques.map((critique) => {
    const review = supervisorByPlanId.get(critique.planId);

    if (!review) {
      return critique;
    }

    return {
      ...critique,
      strengths: unique([...review.strengths, ...critique.strengths]).slice(0, 5),
      weaknesses: unique([...review.issues, ...critique.weaknesses]).slice(0, 5),
      adjustmentSuggestions: unique([
        ...review.requiredAdjustments,
        ...critique.adjustmentSuggestions
      ]).slice(0, 5),
      finalVerdict: review.finalVerdict || critique.finalVerdict
    };
  });
}

export async function agentOrchestrator(
  query: string,
  context: PlanContext = {}
): Promise<PlanOrchestrationResult> {
  const agentTrace: AgentTraceStep[] = [];
  const fallbackReasons: string[] = [];
  let intent: MoodIntent = fallbackIntent(query, context);
  let candidates: CandidatePoi[] = [];
  let reviewSignals: PoiReviewSignal[] = [];
  let evaluatedPois: EvaluatedPoi[] = [];
  let plans: ActivityPlan[] = [];
  let critiques: PlanCritique[] = [];
  let supervisor: PlanSupervisorResult = fallbackSupervisor([]);
  let qualityGate: ReturnType<typeof applyPlanQualityGateBeforeReturn>["summary"] = {
    checked: true,
    violations: [],
    repaired: false,
    droppedPlans: 0,
    droppedPlanIds: []
  };
  let intentLlmUsed = false;
  let criticLlmUsed = false;
  let supervisorLlmUsed = false;
  const totalStartedAt = now();
  const performance = {
    intentMs: 0,
    candidateMs: 0,
    scoringMs: 0,
    routeMs: 0,
    supervisorMs: 0,
    llmCalls: 0,
    usedTimeoutFallbacks: [] as string[]
  };
  const llmStatusAtStart = getLlmStatus();
  const memoryResult = await withTimeoutResult(getPlannerMemory(query), 300, emptyPlannerMemory());
  const plannerMemory = memoryResult.value;
  if (memoryResult.timedOut) performance.usedTimeoutFallbacks.push("plannerMemory:300ms");
  const contextWithMemory: PlanContext = {
    ...context,
    memoryHints: plannerMemory.appliedMemoryHints
  };

  let startedAt = now();
  try {
    const baseIntent = moodIntentAgent(query, contextWithMemory);
    const intentRun = await withTimeoutResult(
      refineMoodIntentWithLlm(baseIntent, contextWithMemory),
      2500,
      {
        intent: baseIntent,
        llmUsed: false,
        fallbackReason: "Intent LLM timeout after 2500ms"
      }
    );
    const intentResult = intentRun.value;
    if (intentRun.timedOut) performance.usedTimeoutFallbacks.push("intentLlm:2500ms");
    if (llmStatusAtStart.enabled && !intentResult.fallbackReason?.includes("skipped")) performance.llmCalls += 1;
    intent = intentResult.intent;
    intentLlmUsed = intentResult.llmUsed;

    if (intentResult.fallbackReason) {
      fallbackReasons.push(intentResult.fallbackReason);
    }

    agentTrace.push(
      traceStep({
        id: "trace_intent",
        agent: "MoodIntentAgent",
        title: "理解需求",
        status: intentResult.fallbackReason ? "fallback" : "completed",
        inputSummary: `用户输入：${query}`,
        outputSummary: `识别为 ${intent.scenarioType}，预算 ${intent.budgetLevel}，精力 ${intent.energyLevel}，偏好 ${intent.preferredPlayGroups.join(" / ")}。`,
        evidence: unique([...intent.constraints, ...intent.mood]),
        startedAt
      })
    );
    performance.intentMs = now() - startedAt;
  } catch (error) {
    performance.intentMs = now() - startedAt;
    const reason =
      error instanceof Error ? `MoodIntentAgent failed: ${error.message}` : "MoodIntentAgent failed";
    fallbackReasons.push(reason);
    agentTrace.push(
      traceStep({
        id: "trace_intent",
        agent: "MoodIntentAgent",
        title: "理解需求",
        status: "failed",
        inputSummary: `用户输入：${query}`,
        outputSummary: "规则兜底为朋友局、稳妥选择、中等精力。",
        evidence: [reason],
        startedAt
      })
    );
  }

  startedAt = now();
  try {
    candidates = citySearchAgent(intent);
    agentTrace.push(
      traceStep({
        id: "trace_city_search",
        agent: "CitySearchAgent",
        title: "检索城市候选",
        status: candidates.length ? "completed" : "fallback",
        inputSummary: `玩法偏好：${intent.preferredPlayGroups.join(" / ") || "默认城市生活"}`,
        outputSummary: `从本地城市沙盒中筛出 ${candidates.length} 个候选地点。`,
        evidence: candidates.slice(0, 5).map((candidate) => candidate.poi.name),
        startedAt
      })
    );
    performance.candidateMs = now() - startedAt;
  } catch (error) {
    performance.candidateMs = now() - startedAt;
    const reason =
      error instanceof Error ? `CitySearchAgent failed: ${error.message}` : "CitySearchAgent failed";
    fallbackReasons.push(reason);
    candidates = [];
    agentTrace.push(
      traceStep({
        id: "trace_city_search",
        agent: "CitySearchAgent",
        title: "检索城市候选",
        status: "failed",
        inputSummary: "根据意图检索本地候选地点。",
        outputSummary: "候选检索失败，后续方案将返回空结果。",
        evidence: [reason],
        startedAt
      })
    );
  }

  startedAt = now();
  try {
    reviewSignals = candidates.length ? reviewSignalAgent(candidates) : [];
    agentTrace.push(
      traceStep({
        id: "trace_reviews",
        agent: "ReviewSignalAgent",
        title: "读取评价信号",
        status: reviewSignals.length ? "completed" : "skipped",
        inputSummary: `候选地点：${candidates.length} 个`,
        outputSummary: `汇总评论亮点与风险，覆盖 ${reviewSignals.length} 个候选。`,
        evidence: unique(reviewSignals.flatMap((signal) => signal.highlightSignals).slice(0, 6)),
        startedAt
      })
    );
  } catch (error) {
    const reason =
      error instanceof Error ? `ReviewSignalAgent failed: ${error.message}` : "ReviewSignalAgent failed";
    fallbackReasons.push(reason);
    reviewSignals = [];
    agentTrace.push(
      traceStep({
        id: "trace_reviews",
        agent: "ReviewSignalAgent",
        title: "读取评价信号",
        status: "failed",
        inputSummary: `候选地点：${candidates.length} 个`,
        outputSummary: "评价信号读取失败，后续使用默认评分兜底。",
        evidence: [reason],
        startedAt
      })
    );
  }

  startedAt = now();
  try {
    evaluatedPois = candidates.length ? planEvaluatorAgent(candidates, reviewSignals, intent) : [];
    agentTrace.push(
      traceStep({
        id: "trace_evaluator",
        agent: "PlanEvaluatorAgent",
        title: "检查交通与预约风险",
        status: evaluatedPois.length ? "completed" : "skipped",
        inputSummary: `候选 ${candidates.length} 个，评论信号 ${reviewSignals.length} 组`,
        outputSummary: `完成 ${evaluatedPois.length} 个地点的意图、评价、风险和执行评分。`,
        evidence: evaluatedPois.slice(0, 5).map((item) => `${item.poi.name} ${item.scoreBreakdown.totalScore}`),
        startedAt
      })
    );
    performance.scoringMs = now() - startedAt;
    performance.routeMs = performance.scoringMs;
  } catch (error) {
    performance.scoringMs = now() - startedAt;
    performance.routeMs = performance.scoringMs;
    const reason =
      error instanceof Error ? `PlanEvaluatorAgent failed: ${error.message}` : "PlanEvaluatorAgent failed";
    fallbackReasons.push(reason);
    evaluatedPois = [];
    agentTrace.push(
      traceStep({
        id: "trace_evaluator",
        agent: "PlanEvaluatorAgent",
        title: "检查交通与预约风险",
        status: "failed",
        inputSummary: "结合评论、交通和预约状态给候选评分。",
        outputSummary: "评分失败，无法组合可靠方案。",
        evidence: [reason],
        startedAt
      })
    );
  }

  startedAt = now();
  try {
    plans = evaluatedPois.length ? planComposerAgent(evaluatedPois, intent).slice(0, 3) : [];
    agentTrace.push(
      traceStep({
        id: "trace_composer",
        agent: "PlanComposerAgent",
        title: "组合方案",
        status: plans.length ? "completed" : "skipped",
        inputSummary: `已评分地点：${evaluatedPois.length} 个`,
        outputSummary: `组合出 ${plans.length} 套可执行路线，每套包含 ${plans[0]?.stops.length ?? 0} 个左右停靠点。`,
        evidence: plans.map((plan) => plan.title),
        startedAt
      })
    );
  } catch (error) {
    const reason =
      error instanceof Error ? `PlanComposerAgent failed: ${error.message}` : "PlanComposerAgent failed";
    fallbackReasons.push(reason);
    plans = [];
    agentTrace.push(
      traceStep({
        id: "trace_composer",
        agent: "PlanComposerAgent",
        title: "组合方案",
        status: "failed",
        inputSummary: "把高分候选组合成半日路线。",
        outputSummary: "方案组合失败，返回空方案。",
        evidence: [reason],
        startedAt
      })
    );
  }

  startedAt = now();
  try {
    const supervisorFallback = {
      ...fallbackSupervisor(plans),
      fallbackReason: "PlanSupervisor timeout after 2500ms"
    };
    const supervisorRun = now() - totalStartedAt > PLAN_SOFT_DEADLINE_MS
      ? { value: supervisorFallback, timedOut: true }
      : await withTimeoutResult(planSupervisorAgent(query, intent, plans, evaluatedPois), 2500, supervisorFallback);
    const supervisorResult = supervisorRun.value;
    if (supervisorRun.timedOut) performance.usedTimeoutFallbacks.push("planSupervisor:2500ms");
    if (llmStatusAtStart.enabled) performance.llmCalls += 1;
    supervisor = {
      llmUsed: supervisorResult.llmUsed,
      provider: supervisorResult.provider,
      supervisorSummary: supervisorResult.supervisorSummary,
      planReviews: supervisorResult.planReviews,
      globalIssues: supervisorResult.globalIssues,
      rerankSuggestions: supervisorResult.rerankSuggestions
    };
    supervisorLlmUsed = supervisorResult.llmUsed;
    plans = applySupervisorRerank(plans, supervisor, intent);
    const qualityGateResult = applyPlanQualityGateBeforeReturn(plans, intent, context);
    plans = qualityGateResult.plans;
    qualityGate = qualityGateResult.summary;

    if (plans.length < 3 && evaluatedPois.length) {
      const fallbackResult = fallbackPlannerAgent(evaluatedPois, intent);
      if (fallbackResult.plans.length) {
        const fallbackGateResult = applyPlanQualityGateBeforeReturn(fallbackResult.plans, intent, context);
        const fallbackPlans = fallbackGateResult.plans.length ? fallbackGateResult.plans : fallbackResult.plans;
        const existingPlanIds = new Set(plans.map((plan) => plan.planId));
        const existingFirstPoiIds = new Set(plans.map((plan) => plan.stops[0]?.poiId).filter(Boolean));
        const additions = fallbackPlans.filter((plan) => {
          const firstPoiId = plan.stops[0]?.poiId;
          return !existingPlanIds.has(plan.planId) && (!firstPoiId || !existingFirstPoiIds.has(firstPoiId));
        });
        plans = [...plans, ...additions].slice(0, 3);
        qualityGate = {
          ...fallbackGateResult.summary,
          violations: [...qualityGate.violations, ...fallbackGateResult.summary.violations],
          repaired: qualityGate.repaired || fallbackGateResult.summary.repaired,
          droppedPlans: qualityGate.droppedPlans + fallbackGateResult.summary.droppedPlans,
          droppedPlanIds: [...qualityGate.droppedPlanIds, ...fallbackGateResult.summary.droppedPlanIds]
        };
        supervisor.globalIssues = unique([
          ...supervisor.globalIssues,
          plans.length < 3
            ? `Fallback diversification 已触发，但 hard safety guard 后仅保留 ${plans.length} 套。`
            : "已触发 fallback diversification，补齐 3 套可选择方案。",
          ...fallbackResult.globalIssues
        ]);
      } else {
        supervisor.globalIssues = unique([...supervisor.globalIssues, ...fallbackResult.globalIssues]);
      }
    }

    if (supervisorResult.fallbackReason) {
      fallbackReasons.push(supervisorResult.fallbackReason);
    }

    agentTrace.push(
      traceStep({
        id: "trace_supervisor",
        agent: "PlanSupervisorAgent",
        title: "监督方案质量",
        status: supervisorResult.fallbackReason ? "fallback" : "completed",
        inputSummary: `待监督方案：${plans.length} 套`,
        outputSummary: supervisor.supervisorSummary,
        evidence: unique([
          ...supervisor.globalIssues,
          ...supervisor.rerankSuggestions,
          ...supervisor.planReviews.map((review) => review.finalVerdict)
        ]),
        startedAt
      })
    );
    performance.supervisorMs = now() - startedAt;
  } catch (error) {
    performance.supervisorMs = now() - startedAt;
    const reason =
      error instanceof Error ? `PlanSupervisorAgent failed: ${error.message}` : "PlanSupervisorAgent failed";
    fallbackReasons.push(reason);
    supervisor = fallbackSupervisor(plans);
    const qualityGateResult = applyPlanQualityGateBeforeReturn(plans, intent, context);
    plans = qualityGateResult.plans;
    qualityGate = qualityGateResult.summary;
    if (plans.length < 3 && evaluatedPois.length) {
      const fallbackResult = fallbackPlannerAgent(evaluatedPois, intent);
      if (fallbackResult.plans.length) {
        const fallbackGateResult = applyPlanQualityGateBeforeReturn(fallbackResult.plans, intent, context);
        const fallbackPlans = fallbackGateResult.plans.length ? fallbackGateResult.plans : fallbackResult.plans;
        const existingFirstPoiIds = new Set(plans.map((plan) => plan.stops[0]?.poiId).filter(Boolean));
        const additions = fallbackPlans.filter((plan) => {
          const firstPoiId = plan.stops[0]?.poiId;
          return !firstPoiId || !existingFirstPoiIds.has(firstPoiId);
        });
        plans = [...plans, ...additions].slice(0, 3);
        qualityGate = {
          ...fallbackGateResult.summary,
          violations: [...qualityGate.violations, ...fallbackGateResult.summary.violations],
          repaired: qualityGate.repaired || fallbackGateResult.summary.repaired,
          droppedPlans: qualityGate.droppedPlans + fallbackGateResult.summary.droppedPlans,
          droppedPlanIds: [...qualityGate.droppedPlanIds, ...fallbackGateResult.summary.droppedPlanIds]
        };
      }
    }
    agentTrace.push(
      traceStep({
        id: "trace_supervisor",
        agent: "PlanSupervisorAgent",
        title: "监督方案质量",
        status: "failed",
        inputSummary: `待监督方案：${plans.length} 套`,
        outputSummary: "Supervisor 失败，保留原始规则方案。",
        evidence: [reason],
        startedAt
      })
    );
  }

  startedAt = now();
  try {
    const criticFallback = {
      critiques: plans.map((plan) => ({
        planId: plan.planId,
        strengths: ["方案已按本地沙盒数据组合完成。"],
        weaknesses: ["快速模式下跳过 LLM 文案审查。"],
        adjustmentSuggestions: ["出发前确认第一站预约和集合时间。"],
        finalVerdict: "可作为快速可执行版本。"
      })),
      llmUsed: false,
      fallbackReason: "Plan critic LLM timeout after 1200ms"
    };
    const criticRun = now() - totalStartedAt > PLAN_SOFT_DEADLINE_MS
      ? { value: criticFallback, timedOut: true }
      : await withTimeoutResult(planCriticAgent(plans, intent), 1200, criticFallback);
    const criticResult = criticRun.value;
    if (criticRun.timedOut) performance.usedTimeoutFallbacks.push("planCritic:1200ms");
    if (
      criticResult.llmUsed ||
      (llmStatusAtStart.enabled &&
        criticResult.fallbackReason &&
        !criticResult.fallbackReason.includes("disabled") &&
        !criticResult.fallbackReason.includes("mock"))
    ) {
      performance.llmCalls += 1;
    }
    critiques = criticResult.critiques;
    criticLlmUsed = criticResult.llmUsed;

    if (criticResult.fallbackReason) {
      fallbackReasons.push(criticResult.fallbackReason);
    }

    agentTrace.push(
      traceStep({
        id: "trace_critic",
        agent: "PlanCriticAgent",
        title: "审查方案质量",
        status: criticResult.fallbackReason ? "fallback" : "completed",
        inputSummary: `待审查方案：${plans.length} 套`,
        outputSummary: `完成 ${critiques.length} 套方案的优势、注意点和调整建议。`,
        evidence: critiques.map((critique) => critique.finalVerdict),
        startedAt
      })
    );
  } catch (error) {
    const reason =
      error instanceof Error ? `PlanCriticAgent failed: ${error.message}` : "PlanCriticAgent failed";
    fallbackReasons.push(reason);
    critiques = plans.map((plan) => ({
      planId: plan.planId,
      strengths: ["方案已按本地沙盒数据组合完成。"],
      weaknesses: ["审查 Agent 暂时不可用。"],
      adjustmentSuggestions: ["出发前确认第一站预约和集合时间。"],
      finalVerdict: "可作为备选，但建议人工再快速确认一次。"
    }));
    agentTrace.push(
      traceStep({
        id: "trace_critic",
        agent: "PlanCriticAgent",
        title: "审查方案质量",
        status: "failed",
        inputSummary: `待审查方案：${plans.length} 套`,
        outputSummary: "审查失败，使用固定兜底结论。",
        evidence: [reason],
        startedAt
      })
    );
  }

  critiques = mergeSupervisorIntoCritiques(critiques, supervisor);

  const llmStatus = getLlmStatus();
  const llmFallbackReason = unique(fallbackReasons).join("; ") || undefined;

  return {
    intent,
    plans,
    agentTrace,
    critiques,
    supervisor,
    debug: {
      candidatePoiCount: candidates.length,
      usedAgents: USED_AGENTS,
      llmUsed: intentLlmUsed || criticLlmUsed || supervisorLlmUsed,
      llmProvider: llmStatus.provider,
      llmModel: llmStatus.model,
      llmFallbackReason,
      orchestrationMode: "multi_agent_trace",
      scoringFormulaVersion: SCORING_CONFIG_VERSION,
      supervisorMode: supervisorLlmUsed ? "llm" : "rules_fallback",
      llmIntentUsed: intentLlmUsed,
      llmSupervisorUsed: supervisorLlmUsed,
      qualityGate,
      appliedMemoryHints: plannerMemory.appliedMemoryHints,
      plannerMemory: {
        recentFeedbackCount: plannerMemory.recentFeedbackCount,
        learnedRules: plannerMemory.learnedRules,
        riskyPatterns: plannerMemory.riskyPatterns,
        suggestedTestCases: plannerMemory.suggestedTestCases,
        summarizerMode: plannerMemory.summarizerMode
      },
      performance: {
        totalMs: now() - totalStartedAt,
        intentMs: performance.intentMs,
        candidateMs: performance.candidateMs,
        scoringMs: performance.scoringMs,
        routeMs: performance.routeMs,
        supervisorMs: performance.supervisorMs,
        llmCalls: performance.llmCalls,
        usedTimeoutFallbacks: unique([
          ...performance.usedTimeoutFallbacks,
          ...fallbackReasons
            .filter((reason) => /timeout|aborted/i.test(reason))
            .map((reason) => reason.includes("Supervisor") ? "planSupervisor:2500ms" : reason.includes("Intent") ? "intentLlm:2500ms" : "llmRequestTimeout")
        ])
      }
    }
  };
}
