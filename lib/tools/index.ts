export type ToolName =
  | "search-pois"
  | "read-reviews"
  | "check-availability"
  | "simulate-booking"
  | "send-message"
  | "create-reminder";

export type ToolResult<TData = unknown> = {
  tool: ToolName;
  ok: boolean;
  data?: TData;
  error?: string;
};
