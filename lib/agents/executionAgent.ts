import { getPois } from "../server/sandboxRepository";
import type { MockPOI } from "../types/sandbox";
import type { ExecutionAction, ExecutionActionType, ExecutionPlan } from "../execution/types";
import type { ActivityPlan, MoodIntent, PlanStop, PlanSupervisorReview } from "./types";

type ExecutionAgentInput = {
  plan: ActivityPlan;
  intent: MoodIntent;
  supervisorReview?: PlanSupervisorReview;
  userConfirm?: boolean;
};

function unique(values: string[], limit = 8) {
  return Array.from(new Set(values.filter(Boolean))).slice(0, limit);
}

function includesAny(text: string, keywords: string[]) {
  return keywords.some((keyword) => text.includes(keyword));
}

function actionId(planId: string, type: ExecutionActionType, index: number) {
  return `exec_${planId}_${type.toLowerCase()}_${index + 1}`;
}

function poiText(poi: MockPOI | undefined, stop: PlanStop) {
  return [
    stop.name,
    stop.type,
    stop.district,
    stop.whyHere,
    ...stop.reviewSignals,
    ...stop.riskTips,
    poi?.category,
    ...(poi?.tags ?? []),
    ...(poi?.playGroups ?? []),
    ...(poi?.suitableFor ?? []),
    ...(poi?.factualReviewSignals?.pros ?? []),
    ...(poi?.factualReviewSignals?.hiddenFriction ?? []),
    ...(poi?.agentOperationalRules?.preferWhen ?? []),
    ...(poi?.agentOperationalRules?.avoidWhen ?? [])
  ].join(" ");
}

function actionStatus(
  userConfirm: boolean | undefined,
  requiresUserConfirmation: boolean,
  adapterAvailable = false
) {
  if (!adapterAvailable) return "adapter_unavailable" as const;
  if (requiresUserConfirmation || !userConfirm) return "needs_user_confirmation" as const;
  return "ready" as const;
}

function userFacingStatus(status: ExecutionAction["status"]) {
  if (status === "ready") return "Adapter ready";
  if (status === "needs_user_confirmation") return "待用户确认";
  return "待接入真实服务";
}

function makeAction(input: {
  planId: string;
  type: ExecutionActionType;
  title: string;
  target: string;
  index: number;
  targetPoiId?: string;
  stopIndex?: number;
  requiresUserConfirmation?: boolean;
  adapterAvailable?: boolean;
  userConfirm?: boolean;
  reason: string;
  draft?: string;
  riskNotes?: string[];
}): ExecutionAction {
  const status = actionStatus(
    input.userConfirm,
    input.requiresUserConfirmation ?? true,
    input.adapterAvailable
  );

  return {
    id: actionId(input.planId, input.type, input.index),
    type: input.type,
    title: input.title,
    target: input.target,
    targetPoiId: input.targetPoiId,
    stopIndex: input.stopIndex,
    status,
    userFacingStatus: userFacingStatus(status),
    adapter: input.adapterAvailable ? "demo_adapter" : "future_service_adapter",
    requiresUserConfirmation: input.requiresUserConfirmation ?? true,
    reason: input.reason,
    draft: input.draft,
    riskNotes: input.riskNotes ?? []
  };
}

function stopRiskNotes(stop: PlanStop, poi?: MockPOI) {
  const riskText = [
    ...stop.riskTips,
    ...(poi?.transportTips ?? []),
    ...(poi?.agentOperationalRules?.avoidWhen ?? []),
    ...(poi?.factualReviewSignals?.hiddenFriction ?? [])
  ].join(" ");
  const notes = [
    includesAny(riskText, ["排队", "等位", "满座", "拥挤", "人流"]) ? "现场可能需要排队或错峰。" : "",
    includesAny(riskText, ["雨", "户外", "半室外"]) || poi?.environmentalLimits?.weatherSensitive === "high"
      ? "天气变化会影响舒适度。"
      : "",
    includesAny(riskText, ["停车"]) ||
    poi?.environmentalLimits?.parkingStress === "high" ||
    poi?.environmentalLimits?.parkingStress === "extreme"
      ? "停车压力不适合作为默认前提。"
      : "",
    includesAny(riskText, ["噪音", "声学", "吵"]) || poi?.environmentalLimits?.acousticProfile === "loud"
      ? "噪音可能影响聊天、亲子或低能量体验。"
      : ""
  ];

  return unique(notes, 4);
}

function needsTicket(stop: PlanStop, poi?: MockPOI) {
  return includesAny(poiText(poi, stop), [
    "展",
    "展览",
    "演出",
    "Live",
    "影城",
    "儿童活动",
    "家庭亲子",
    "亲子馆",
    "自然课堂",
    "童趣",
    "游泳",
    "票",
    "课程",
    "场馆"
  ]);
}

function isMultiPerson(intent: MoodIntent) {
  return (
    (intent.groupSize ?? 1) > 1 ||
    intent.scenarioType === "friends" ||
    intent.scenarioType === "parent_child" ||
    intent.scenarioType === "family_kids" ||
    intent.groupType === "adult_with_child" ||
    intent.groupType === "friends_group"
  );
}

function buildMessageDraft(plan: ActivityPlan, intent: MoodIntent) {
  const stopLine = plan.stops
    .map((stop, index) => `${index + 1}. ${stop.suggestedTime} ${stop.name}`)
    .join("\n");
  const audience = intent.scenarioType === "parent_child" ? "今天下午亲子安排" : "今天的出门安排";

  return `${audience}先按这版走：\n${stopLine}\n如果第一站排队或天气不合适，就直接切备用点：${plan.fallbacks[0] ?? "同区备用点"}。`;
}

export function executionAgent({
  plan,
  intent,
  supervisorReview,
  userConfirm
}: ExecutionAgentInput): ExecutionPlan {
  const allPois = getPois();
  const poiById = new Map(allPois.map((poi) => [poi.id, poi]));
  const actions: ExecutionAction[] = [];

  plan.stops.forEach((stop, stopIndex) => {
    const poi = poiById.get(stop.poiId);
    const riskNotes = stopRiskNotes(stop, poi);

    if (poi?.reservationRequired || poi?.agentOperationalRules?.reservationCriticality === "high") {
      actions.push(
        makeAction({
          planId: plan.planId,
          type: "TABLE_RESERVATION",
          title: "确认预约或排队状态",
          target: stop.name,
          targetPoiId: stop.poiId,
          stopIndex,
          index: actions.length,
          userConfirm,
          reason: "该停靠点需要预约或存在高峰余位风险。",
          draft: `确认 ${stop.name} 在 ${stop.suggestedTime} 是否可预约或可排队入场。`,
          riskNotes
        })
      );
    }

    if (needsTicket(stop, poi)) {
      actions.push(
        makeAction({
          planId: plan.planId,
          type: "TICKET_BOOKING",
          title: "准备票务/场次确认",
          target: stop.name,
          targetPoiId: stop.poiId,
          stopIndex,
          index: actions.length,
          userConfirm,
          reason: "该停靠点具备展览、演出、儿童活动或场馆票务属性。",
          draft: `检查 ${stop.name} 的票务、场次、年龄限制和入场时间。`,
          riskNotes
        })
      );
    }

    if (riskNotes.length && plan.fallbacks.length) {
      actions.push(
        makeAction({
          planId: plan.planId,
          type: "FALLBACK_SWITCH",
          title: "准备备用点切换",
          target: plan.fallbacks[0],
          targetPoiId: stop.poiId,
          stopIndex,
          index: actions.length,
          userConfirm,
          requiresUserConfirmation: true,
          adapterAvailable: true,
          reason: "当前路线存在排队、天气、停车或噪音风险，需要预设切换条件。",
          draft: `如果 ${stop.name} 出现排队过长、天气变差或噪音不适，切换到 ${plan.fallbacks[0]}。`,
          riskNotes
        })
      );
    }
  });

  if (isMultiPerson(intent)) {
    actions.push(
      makeAction({
        planId: plan.planId,
        type: "MESSAGE_POST",
        title: "生成同行消息草稿",
        target: "同行群",
        index: actions.length,
        userConfirm,
        requiresUserConfirmation: true,
        adapterAvailable: true,
        reason: "多人出行需要同步集合时间、路线和备用点。",
        draft: buildMessageDraft(plan, intent),
        riskNotes: supervisorReview?.issues ?? []
      })
    );
  }

  actions.push(
    makeAction({
      planId: plan.planId,
      type: "REMINDER_SET",
      title: "生成出发提醒草稿",
      target: "出发时间",
      index: actions.length,
      userConfirm,
      requiresUserConfirmation: true,
      adapterAvailable: true,
      reason: "每套方案都需要提醒草稿，避免错过预约、票务或集合时间。",
      draft: `建议在第一站 ${plan.stops[0]?.suggestedTime ?? "出发前"} 前 45 分钟提醒出发。`,
      riskNotes: []
    }),
    makeAction({
      planId: plan.planId,
      type: "NAVIGATION_READY",
      title: "整理导航顺序",
      target: plan.stops.map((stop) => stop.name).join(" -> "),
      index: actions.length + 1,
      userConfirm,
      requiresUserConfirmation: false,
      adapterAvailable: true,
      reason: "每套方案都需要可复制的路线顺序。",
      draft: plan.stops.map((stop) => `${stop.suggestedTime} ${stop.name}`).join(" -> "),
      riskNotes: unique(plan.riskWarnings, 4)
    }),
    makeAction({
      planId: plan.planId,
      type: "CALENDAR_HOLD",
      title: "生成日历占位草稿",
      target: plan.title,
      index: actions.length + 2,
      userConfirm,
      requiresUserConfirmation: true,
      adapterAvailable: true,
      reason: "为整段行程预留时间，但不直接写入真实日历。",
      draft: `${plan.title}，预计 ${plan.estimatedDurationMinutes} 分钟，人均约 ${plan.estimatedCostPerPerson} 元。`,
      riskNotes: []
    })
  );

  if (!userConfirm || supervisorReview?.approved === false) {
    actions.unshift(
      makeAction({
        planId: plan.planId,
        type: "HUMAN_CONFIRMATION_REQUIRED",
        title: "等待用户最终确认",
        target: plan.title,
        index: 0,
        userConfirm,
        requiresUserConfirmation: true,
        adapterAvailable: true,
        reason: supervisorReview?.approved === false
          ? "Supervisor 未批准该方案作为主推荐，需要用户确认是否仍要推进。"
          : "真实服务执行前必须由用户确认。",
        draft: "确认后才会进入真实订座、购票、消息或日历服务。",
        riskNotes: supervisorReview?.issues ?? []
      })
    );
  }

  const requiredConfirmations = actions.filter(
    (action) => action.status === "needs_user_confirmation"
  );
  const readyActions = actions.filter((action) => action.status === "ready");
  const adapterUnavailableActions = actions.filter(
    (action) => action.status === "adapter_unavailable"
  );

  return {
    id: `execution_${plan.planId}_${Date.now()}`,
    planId: plan.planId,
    planTitle: plan.title,
    generatedAt: new Date().toISOString(),
    status: "ready_for_confirmation",
    summary: "Execution-ready demo adapter 已整理动作草稿，不会真实订座、购票、发消息或写入日历。",
    actions,
    requiredConfirmations,
    readyActions,
    adapterUnavailableActions,
    goReadyPack: {
      messageDraft: buildMessageDraft(plan, intent),
      reminderDraft: `出发前 45 分钟提醒：${plan.stops[0]?.name ?? plan.title}，并确认预约/票务/天气。`,
      navigationBrief: plan.stops.map((stop) => `${stop.suggestedTime} ${stop.name}`).join(" -> "),
      calendarHoldDraft: `${plan.title} / ${Math.round(plan.estimatedDurationMinutes / 60)} 小时 / 人均约 ${plan.estimatedCostPerPerson} 元`,
      confirmationChecklist: unique([
        "确认第一站是否需要预约或买票。",
        isMultiPerson(intent) ? "把消息草稿发给同行人确认集合时间。" : "",
        plan.riskWarnings.length ? "确认排队、天气、停车或噪音风险是否可接受。" : "",
        plan.fallbacks.length ? `记住备用点：${plan.fallbacks.slice(0, 2).join(" / ")}` : "",
        "确认后再接入真实服务执行。"
      ]),
      fallbackPolicy:
        plan.fallbacks.length
          ? `排队过长、天气变差或现场不适时，优先切换到 ${plan.fallbacks[0]}。`
          : "如果现场不适合，先暂停执行，由用户重新选择备用方案。"
    }
  };
}
