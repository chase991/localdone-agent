import { getLlmProvider, getLlmStatus } from "../llm/provider";
import { withTimeoutResult } from "../utils/withTimeout";
import { getWeightedTopology } from "../server/sandboxRepository";
import {
  computeChildSuitabilityScore,
  isParentChildIntent
} from "./childSuitability";
import {
  explicitActivityLabel,
  explicitActivityMissingIssue,
  hasHardExplicitActivity,
  poiMatchesExplicitActivity
} from "./explicitActivity";
import {
  isFriendsIntent,
  isMinorIntent,
  mealWindowActive
} from "./scenarioRules";
import type {
  ActivityPlan,
  EvaluatedPoi,
  MoodIntent,
  PlanSupervisorResult,
  PlanSupervisorReview
} from "./types";

type PlanSupervisorRunResult = PlanSupervisorResult & {
  fallbackReason?: string;
};

type LlmSupervisorOutput = {
  supervisorSummary?: string;
  planReviews?: Array<{
    planId?: string;
    approved?: boolean;
    supervisorScore?: number;
    strengths?: string[];
    issues?: string[];
    requiredAdjustments?: string[];
    finalVerdict?: string;
  }>;
  globalIssues?: string[];
  rerankSuggestions?: string[];
};

function clamp(value: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function unique(values: string[], limit = 6) {
  return Array.from(new Set(values.filter(Boolean))).slice(0, limit);
}

function stopTextForExplicit(stop: ActivityPlan["stops"][number]) {
  return [
    stop.name,
    stop.type,
    stop.district,
    stop.whyHere,
    ...stop.reviewSignals,
    ...stop.riskTips,
    stop.executionHint
  ].join(" ");
}

function stopMatchesExplicitActivity(stop: ActivityPlan["stops"][number] | undefined, intent: MoodIntent) {
  const explicit = intent.explicitActivityIntent;
  if (!stop || !explicit) return false;

  const text = stopTextForExplicit(stop);
  if (explicit.activityType === "swimming") {
    return /游泳|泳池|游泳中心|泳道|蓝池/.test(text);
  }

  const label = explicitActivityLabel(intent);
  return explicit.requiredSubCategories.some((subCategory) => text.includes(subCategory)) || text.includes(label);
}

function hardExplicitPlanPriority(plan: ActivityPlan, intent: MoodIntent) {
  if (!hasHardExplicitActivity(intent)) return 0;
  if (stopMatchesExplicitActivity(plan.stops[0], intent)) return 2;
  if (plan.stops.some((stop) => stopMatchesExplicitActivity(stop, intent))) return 1;
  return 0;
}

function safeString(value: unknown, fallback: string, limit = 220) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, limit) : fallback;
}

function safeStringArray(value: unknown, fallback: string[], limit = 5) {
  if (!Array.isArray(value)) return fallback;

  const values = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, limit);

  return values.length ? values : fallback;
}

function planFacts(plan: ActivityPlan, evaluatedPois: EvaluatedPoi[]) {
  const byPoiId = new Map(evaluatedPois.map((item) => [item.poi.id, item]));
  const topology = getWeightedTopology();

  return {
    planId: plan.planId,
    title: plan.title,
    summary: plan.summary,
    bestFor: plan.bestFor,
    estimatedCostPerPerson: plan.estimatedCostPerPerson,
    estimatedDurationMinutes: plan.estimatedDurationMinutes,
    scoreBreakdown: plan.scoreBreakdown,
    riskWarnings: plan.riskWarnings,
    stops: plan.stops.map((stop) => {
      const evaluated = byPoiId.get(stop.poiId);
      const poi = evaluated?.poi;
      const stationId = poi?.nearestStationId
        ? `st_${poi.nearestStationId.replaceAll("-", "_")}`
        : "";
      const routeEdges = topology.edges
        .filter((edge) => edge.from === stationId || edge.to === stationId)
        .slice(0, 3);

      return {
        poiId: stop.poiId,
        name: stop.name,
        type: stop.type,
        district: stop.district,
        suggestedTime: stop.suggestedTime,
        reviewSignals: stop.reviewSignals,
        riskTips: stop.riskTips,
        executionHint: stop.executionHint,
        avgCost: poi?.avgCost,
        durationMinutes: poi?.durationMinutes,
        reservationRequired: poi?.reservationRequired,
        subCategory: poi?.subCategory ?? poi?.subcategory ?? poi?.type,
        playGroups: poi?.playGroups,
        scenarioTags: poi?.scenarioTags,
        audienceTags: poi?.audienceTags,
        walkMinutesToStation: poi?.walkMinutesToStation,
        accessibilityLevel: poi?.accessibilityLevel,
        environmentalLimits: poi?.environmentalLimits,
        agentOperationalRules: poi?.agentOperationalRules,
        factualReviewSignals: poi?.factualReviewSignals,
        childSuitability: poi ? computeChildSuitabilityScore(poi) : undefined,
        mobility: routeEdges.map((edge) => ({
          edgeId: edge.id,
          mode: edge.transitType,
          baseDurationMins: edge.baseDurationMins,
          reliability: edge.reliability,
          riskNotes: edge.riskNotes
        }))
      };
    })
  };
}

function ruleReview(plan: ActivityPlan, intent: MoodIntent, evaluatedPois: EvaluatedPoi[]): PlanSupervisorReview {
  const allRiskText = plan.stops.flatMap((stop) => stop.riskTips).concat(plan.riskWarnings).join(" ");
  const score = plan.scoreBreakdown.totalScore;
  const evaluatedByPoiId = new Map(evaluatedPois.map((item) => [item.poi.id, item]));
  const planPois = plan.stops
    .map((stop) => evaluatedByPoiId.get(stop.poiId)?.poi)
    .filter((poi): poi is EvaluatedPoi["poi"] => Boolean(poi));
  const explicitMissingFromPlan = hasHardExplicitActivity(intent) && !planPois.some((poi) => poiMatchesExplicitActivity(poi, intent));
  const explicitFirstStopMismatch =
    hasHardExplicitActivity(intent) &&
    planPois.length > 0 &&
    !poiMatchesExplicitActivity(planPois[0], intent);
  const isParentChild = isParentChildIntent(intent);
  const stopText = plan.stops.map((stop) => `${stop.name} ${stop.type} ${stop.district} ${stop.whyHere}`).join(" ");
  const lowChildStopCount = isParentChild
    ? plan.stops.filter((stop) => {
        const text = `${stop.name} ${stop.type} ${stop.district}`;
        return (
          text.includes("咖啡") ||
          text.includes("慢坐") ||
          text.includes("客厅") ||
          text.includes("足疗") ||
          text.includes("寄存") ||
          text.includes("K 歌") ||
          text.includes("酒")
        );
      }).length
    : 0;
  const childValueTerms = ["儿童", "亲子", "家庭", "自然教育", "自然课堂", "动物观察", "童趣", "滑梯", "沙池", "游泳", "低龄"];
  const hasChildValue = childValueTerms.some((term) => stopText.includes(term));
  const hasFamilyOrIndoorChildAnchor = planPois.some((poi) => {
    const poiText = `${poi.name} ${poi.category} ${poi.subCategory ?? poi.subcategory ?? poi.type ?? ""} ${poi.tags.join(" ")} ${(poi.audienceTags ?? []).join(" ")} ${(poi.scenarioTags ?? []).join(" ")}`;
    return (
      poi.playGroups.includes("family_kids") ||
      (poi.playGroups.includes("mall_safe_choice") && ["亲子", "儿童", "家庭", "孩子", "低龄"].some((term) => poiText.includes(term)))
    );
  });
  const parentChildMissingStableAnchor = isParentChild && !hasFamilyOrIndoorChildAnchor;
  const forbiddenCopy = ["朋友局", "热场", "续摊", "夜生活"].some((term) =>
    [plan.title, plan.summary, ...plan.whyThisPlan].join(" ").includes(term)
  );
  const friendsHasChildrenPoi =
    isFriendsIntent(intent) &&
    plan.stops.some((stop) =>
      ["亲子", "儿童", "童趣", "小朋友", "孩子"].some((term) =>
        `${stop.name} ${stop.type} ${stop.whyHere}`.includes(term)
      )
    );
  const minorHasSensitivePoi =
    isMinorIntent(intent) &&
    plan.stops.some((stop) =>
      ["酒", "夜生活", "足疗", "按摩", "Live", "KTV", "K 歌"].some((term) =>
        `${stop.name} ${stop.type} ${stop.whyHere}`.includes(term)
      )
    );
  const mealStartsWithRest =
    mealWindowActive(intent) &&
    Boolean(plan.stops[0]) &&
    ["足疗", "按摩", "慢坐", "客厅", "休息"].some((term) =>
      `${plan.stops[0].name} ${plan.stops[0].type}`.includes(term)
    );
  const firstStopText = plan.stops[0]
    ? `${plan.stops[0].name} ${plan.stops[0].type} ${plan.stops[0].whyHere}`
    : "";
  const firstStopAdult =
    ["咖啡", "慢坐", "客厅", "会所", "足疗", "寄存", "K 歌", "酒"].some((term) =>
      firstStopText.includes(term)
    ) && !childValueTerms.some((term) => firstStopText.includes(term));
  const shouldVeto =
    (isParentChild &&
      (firstStopAdult ||
        !hasChildValue ||
        parentChildMissingStableAnchor ||
        forbiddenCopy ||
        lowChildStopCount >= 2 ||
        allRiskText.includes("声学环境偏吵") ||
        (allRiskText.includes("户外排队") && !plan.fallbacks.length))) ||
    explicitMissingFromPlan ||
    explicitFirstStopMismatch ||
    friendsHasChildrenPoi ||
    minorHasSensitivePoi ||
    mealStartsWithRest;
  const issues = unique([
    explicitMissingFromPlan ? `该方案没有包含用户明确要求的${explicitActivityLabel(intent)}，不能用餐饮、影院、电竞或泛娱乐替代。` : "",
    explicitFirstStopMismatch ? `用户明确要求${explicitActivityLabel(intent)}，第一主活动必须先安排对应地点，不能先安排餐饮、商场补给或泛化停靠。` : "",
    shouldVeto && isParentChild ? "该方案不适合作为亲子主推荐，因为儿童参与价值不足。" : "",
    friendsHasChildrenPoi ? "朋友局里混入儿童/亲子主场，应该替换成餐饮、轻娱乐、展览或社交活动。" : "",
    minorHasSensitivePoi ? "未成年人同行时不应推荐酒吧、足疗按摩或成人夜生活场景。" : "",
    mealStartsWithRest ? "饭点不应把足疗、按摩或纯休息点作为第一主活动。" : "",
    firstStopAdult ? "第一站更像成人休闲或家长休息点，不适合做亲子主活动。" : "",
    !hasChildValue && isParentChild ? "路线里缺少儿童活动、自然教育、家庭餐厅或轻文化主点。" : "",
    parentChildMissingStableAnchor ? "低体力亲子场景需要家庭/室内友好主点，不能只靠户外自然或运动点支撑。" : "",
    forbiddenCopy ? "方案文案仍带有朋友局、热场或续摊语气，不适合亲子场景。" : "",
    intent.budgetLevel === "low" && plan.estimatedCostPerPerson > 120
      ? "人均预算偏高，可能不符合“别太贵”。"
      : "",
    intent.energyLevel === "low" && plan.stops.length > 2 ? "低体力场景下停靠点略多。" : "",
    intent.energyLevel === "low" && plan.estimatedDurationMinutes > 260 ? "总时长偏长，容易累。" : "",
    isParentChild && allRiskText.includes("声学环境偏吵") ? "有停靠点偏吵，不适合小朋友长时间停留。" : "",
    isParentChild && allRiskText.includes("步行约") ? "带小朋友时，步行距离需要更谨慎。" : "",
    allRiskText.includes("户外排队") || allRiskText.includes("半室外")
      ? "排队暴露度偏高，天气变化会放大不适感。"
      : "",
    allRiskText.includes("停车压力") ? "自驾停车压力会影响执行确定性。" : "",
    plan.scoreBreakdown.riskPenalty >= 20 ? "综合风险扣分偏高，需要备用点。" : "",
    isParentChild && (plan.scoreBreakdown.childSuitabilityScore ?? 100) < 60
      ? "儿童适配分低于主推荐门槛。"
      : ""
  ]);
  const strengths = unique([
    plan.scoreBreakdown.intentFitScore >= 75 ? "意图匹配度较高，方向没有跑偏。" : "",
    plan.scoreBreakdown.scenarioFitScore >= 75 ? "场景匹配度较稳，不是单纯按评分推荐。" : "",
    plan.scoreBreakdown.mobilityScore >= 75 ? "交通可达性较好，转场阻尼可控。" : "",
    plan.scoreBreakdown.comfortScore >= 75 ? "舒适度信号不错，适合半日停留。" : "",
    plan.fallbacks.length ? "已经准备同区备用点，现场变化时不需要重新搜索。" : ""
  ]);
  const approved = !shouldVeto && issues.length <= 2 && score >= 68;
  const supervisorScore = clamp(score - issues.length * 4 + strengths.length * 2);

  return {
    planId: plan.planId,
    approved,
    supervisorScore: Math.round(shouldVeto ? Math.min(supervisorScore, 48) : supervisorScore),
    strengths: strengths.length ? strengths : ["路线有基本执行结构，可以作为备选。"],
    issues: issues.length ? issues : ["没有发现明显硬伤，主要关注当天客流。"],
    requiredAdjustments: unique([
      issues.some((issue) => issue.includes("预算")) ? "保留主体验点，把餐饮换成同区轻量选择。" : "",
      issues.some((issue) => issue.includes("停靠点")) ? "把最后一站设为可选，不强制走完。" : "",
      issues.some((issue) => issue.includes("排队")) ? "现场排队超过 5 桌时直接切换备用点。" : "",
      issues.some((issue) => issue.includes("停车")) ? "不要默认自驾，优先轨道或外围下车。" : "",
      explicitMissingFromPlan ? `先替换成${intent.explicitActivityIntent?.requiredSubCategories.join(" / ") || explicitActivityLabel(intent)}，不要用泛化活动代替。` : "",
      explicitFirstStopMismatch ? `把${explicitActivityLabel(intent)}调到第一主活动，餐饮或休息点只能放在之后。` : "",
      shouldVeto && isParentChild ? "替换为儿童活动、自然教育、家庭餐厅或室内亲子点。" : "",
      isParentChild ? "第一站先选坐得住、可休息的位置，避免一开始消耗孩子体力。" : "",
      "出发前确认第一站预约或余位。"
    ]),
    finalVerdict: approved
      ? "可以进入优先选择，整体匹配度和执行确定性都比较稳。"
      : explicitMissingFromPlan
        ? `不建议作为主推荐，因为它没有包含用户明确要求的${explicitActivityLabel(intent)}。`
      : explicitFirstStopMismatch
        ? `不建议作为主推荐，因为用户明确要求的${explicitActivityLabel(intent)}没有成为第一主活动。`
      : shouldVeto
        ? "不建议作为亲子主推荐，儿童参与价值不足，需要替换主活动点。"
      : "建议降到后备位置，先处理风险或减少停靠点再出发。"
  };
}

function ruleSupervisor(
  query: string,
  intent: MoodIntent,
  plans: ActivityPlan[],
  evaluatedPois: EvaluatedPoi[]
): PlanSupervisorResult {
  const planReviews = plans.map((plan) => ruleReview(plan, intent, evaluatedPois));
  const districtSequence = plans.flatMap((plan) => plan.stops.map((stop) => stop.district));
  const uniqueDistrictCount = new Set(districtSequence).size;
  const explicitMatches = hasHardExplicitActivity(intent)
    ? evaluatedPois.filter((item) => poiMatchesExplicitActivity(item.poi, intent))
    : [];
  const globalIssues = unique([
    hasHardExplicitActivity(intent) && !explicitMatches.length ? explicitActivityMissingIssue(intent) : "",
    uniqueDistrictCount <= 2 && plans.length >= 3 ? "三套方案的区域差异不够明显，需要注意多样性。" : "",
    intent.energyLevel === "low" && plans.some((plan) => plan.stops.length > 2)
      ? "低体力输入下，应优先把方案压缩到 2 个核心停靠点。"
      : ""
  ]);

  return {
    llmUsed: false,
    provider: "rules_fallback",
    supervisorSummary: `已按“${query}”的意图、交通可达、舒适度和风险信号审查 ${plans.length} 套方案。`,
    planReviews,
    globalIssues,
    rerankSuggestions: unique(
      planReviews
        .filter((review) => !review.approved || review.supervisorScore < 70)
        .map((review) => `${review.planId} 建议降权或放到后备位置。`)
    )
  };
}

function normalizeLlmSupervisor(
  output: LlmSupervisorOutput,
  fallback: PlanSupervisorResult
): PlanSupervisorResult {
  const fallbackByPlanId = new Map(fallback.planReviews.map((review) => [review.planId, review]));
  const planReviews = fallback.planReviews.map((fallbackReview) => {
    const patch = output.planReviews?.find((review) => review.planId === fallbackReview.planId);
    const hasHardRuleIssue = fallbackReview.issues.some(
      (issue) => issue.includes("不适合作为亲子主推荐") || issue.includes("明确要求")
    );

    return {
      planId: fallbackReview.planId,
      approved:
        fallbackReview.approved === false && hasHardRuleIssue
          ? false
          : typeof patch?.approved === "boolean"
            ? patch.approved
            : fallbackReview.approved,
      supervisorScore: clamp(
        typeof patch?.supervisorScore === "number"
          ? Math.round(patch.supervisorScore)
          : fallbackReview.supervisorScore
      ),
      strengths: safeStringArray(patch?.strengths, fallbackReview.strengths),
      issues: safeStringArray(patch?.issues, fallbackReview.issues).some((issue) =>
        issue.includes("不适合作为亲子主推荐") || issue.includes("明确要求")
      )
        ? safeStringArray(patch?.issues, fallbackReview.issues)
        : safeStringArray(patch?.issues, fallbackReview.issues).concat(
            fallbackReview.issues.filter(
              (issue) => issue.includes("不适合作为亲子主推荐") || issue.includes("明确要求")
            )
          ),
      requiredAdjustments: safeStringArray(
        patch?.requiredAdjustments,
        fallbackReview.requiredAdjustments
      ),
      finalVerdict:
        fallbackReview.approved === false && hasHardRuleIssue
          ? fallbackReview.finalVerdict
          : safeString(patch?.finalVerdict, fallbackReview.finalVerdict)
    };
  });

  output.planReviews?.forEach((review) => {
    if (review.planId && !fallbackByPlanId.has(review.planId)) {
      // Ignore reviews for unknown plans. Supervisor may critique but may not invent plan IDs.
    }
  });

  return {
    llmUsed: true,
    provider: getLlmStatus().provider,
    supervisorSummary: safeString(output.supervisorSummary, fallback.supervisorSummary),
    planReviews,
    globalIssues: safeStringArray(output.globalIssues, fallback.globalIssues),
    rerankSuggestions: safeStringArray(output.rerankSuggestions, fallback.rerankSuggestions)
  };
}

export async function planSupervisorAgent(
  query: string,
  intent: MoodIntent,
  plans: ActivityPlan[],
  evaluatedPois: EvaluatedPoi[]
): Promise<PlanSupervisorRunResult> {
  const fallback = ruleSupervisor(query, intent, plans, evaluatedPois);
  const status = getLlmStatus();

  if (!status.enabled) {
    return {
      ...fallback,
      fallbackReason: "LLM provider is mock or not configured"
    };
  }

  try {
    const outputResult = await withTimeoutResult(
      getLlmProvider().generateJson<LlmSupervisorOutput>({
        temperature: 0.15,
        maxTokens: 1400,
        messages: [
        {
          role: "system",
          content:
            "You are PlanSupervisor for a local-life planning agent. Return JSON only. You may audit, explain risks, approve or reject, and suggest reranking. You must not create new POIs, prices, addresses, reviews, or traffic facts. Use only the provided sandbox facts and keep every planId unchanged."
        },
        {
          role: "user",
          content: JSON.stringify({
            outputSchema: {
              supervisorSummary: "string",
              planReviews: [
                {
                  planId: "string",
                  approved: "boolean",
                  supervisorScore: "number 0-100",
                  strengths: ["string"],
                  issues: ["string"],
                  requiredAdjustments: ["string"],
                  finalVerdict: "string"
                }
              ],
              globalIssues: ["string"],
              rerankSuggestions: ["string"]
            },
            query,
            intent,
            plans: plans.map((plan) => planFacts(plan, evaluatedPois)),
            ruleSupervisorFallback: fallback
          })
        }
        ]
      }),
      2500,
      {}
    );
    if (outputResult.timedOut) {
      return {
        ...fallback,
        fallbackReason: "PlanSupervisor LLM timeout after 2500ms"
      };
    }
    const output = outputResult.value;

    return normalizeLlmSupervisor(output, fallback);
  } catch (error) {
    return {
      ...fallback,
      fallbackReason:
        error instanceof Error
          ? `PlanSupervisor LLM failed: ${error.message}`
          : "PlanSupervisor LLM failed"
    };
  }
}

export function applySupervisorRerank(
  plans: ActivityPlan[],
  supervisor: PlanSupervisorResult,
  intent?: MoodIntent
) {
  const reviewByPlanId = new Map(supervisor.planReviews.map((review) => [review.planId, review]));

  return plans
    .map((plan) => {
      const review = reviewByPlanId.get(plan.planId);
      const explicitPriority = intent ? hardExplicitPlanPriority(plan, intent) : 0;
      const explicitAdjustment = hasHardExplicitActivity(intent ?? ({} as MoodIntent))
        ? explicitPriority === 2
          ? 40
          : explicitPriority === 1
            ? -45
            : -90
        : 0;

      if (!review) {
        return {
          ...plan,
          scoreBreakdown: {
            ...plan.scoreBreakdown,
            totalScore: clamp(plan.scoreBreakdown.totalScore + explicitAdjustment)
          }
        };
      }

      const supervisedTotal = clamp(
        plan.scoreBreakdown.totalScore * 0.75 +
          review.supervisorScore * 0.25 -
          (review.approved ? 0 : 25) +
          explicitAdjustment
      );

      return {
        ...plan,
        scoreBreakdown: {
          ...plan.scoreBreakdown,
          totalScore: Math.round(supervisedTotal)
        }
      };
    })
    .sort((left, right) => {
      if (intent && hasHardExplicitActivity(intent)) {
        const priorityDelta = hardExplicitPlanPriority(right, intent) - hardExplicitPlanPriority(left, intent);
        if (priorityDelta !== 0) return priorityDelta;
      }

      return right.scoreBreakdown.totalScore - left.scoreBreakdown.totalScore;
    });
}
