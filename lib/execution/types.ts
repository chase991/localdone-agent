export type ExecutionActionType =
  | "TABLE_RESERVATION"
  | "TICKET_BOOKING"
  | "MESSAGE_POST"
  | "REMINDER_SET"
  | "NAVIGATION_READY"
  | "CALENDAR_HOLD"
  | "FALLBACK_SWITCH"
  | "HUMAN_CONFIRMATION_REQUIRED";

export type ExecutionActionStatus =
  | "ready"
  | "needs_user_confirmation"
  | "adapter_unavailable";

export type ExecutionAction = {
  id: string;
  type: ExecutionActionType;
  title: string;
  target: string;
  targetPoiId?: string;
  stopIndex?: number;
  status: ExecutionActionStatus;
  userFacingStatus: string;
  adapter: string;
  requiresUserConfirmation: boolean;
  reason: string;
  draft?: string;
  riskNotes: string[];
};

export type ExecutionPlan = {
  id: string;
  planId: string;
  planTitle: string;
  generatedAt: string;
  status: "ready_for_confirmation";
  summary: string;
  actions: ExecutionAction[];
  requiredConfirmations: ExecutionAction[];
  readyActions: ExecutionAction[];
  adapterUnavailableActions: ExecutionAction[];
  goReadyPack: {
    messageDraft: string;
    reminderDraft: string;
    navigationBrief: string;
    calendarHoldDraft: string;
    confirmationChecklist: string[];
    fallbackPolicy: string;
  };
};
