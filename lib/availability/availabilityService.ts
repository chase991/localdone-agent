import { getAvailability } from "../server/sandboxRepository";
import type { MockPOI } from "../types/sandbox";

export type AvailabilityContext = {
  provider: "mock_availability";
  poiId: string;
  bookingRequired: boolean;
  availableSlots: string[];
  soldOutRisk: "low" | "medium" | "high";
  isPeak: boolean;
  queueRisk: "low" | "medium" | "high";
  ticketOrSeatRisk: "low" | "medium" | "high";
  adapterStatus: "mock_ready";
  fallbackPoiIds: string[];
  notes: string[];
};

function isPeakTime(timeWindow?: string, currentDay?: string) {
  const weekend = currentDay === "Saturday" || currentDay === "Sunday";
  return weekend || timeWindow === "evening" || timeWindow === "night";
}

function queueRisk(poi: MockPOI, soldOutRisk: "low" | "medium" | "high", isPeak: boolean): AvailabilityContext["queueRisk"] {
  if (soldOutRisk === "high" || (isPeak && poi.crowdLevelBase === "high")) return "high";
  if (soldOutRisk === "medium" || poi.crowdLevelBase === "medium" || isPeak) return "medium";
  return "low";
}

function buildNotes(poi: MockPOI, context: Omit<AvailabilityContext, "notes">) {
  const notes: string[] = [];

  if (context.bookingRequired) {
    notes.push("这一站建议提前确认预约或票务，避免到场被动等待。");
  }

  if (context.queueRisk === "high") {
    notes.push("热门时段可能排队，建议设置备用点。");
  } else if (context.queueRisk === "medium") {
    notes.push("存在一定排队风险，适合错峰进入。");
  }

  if (poi.agentOperationalRules?.reservationCriticality === "high") {
    notes.push("预约关键性较高，出发前不宜跳过确认。");
  }

  if (!context.bookingRequired && context.queueRisk === "low") {
    notes.push("可作为较灵活的停靠点，不强依赖预约。");
  }

  return notes;
}

export function getAvailabilityContext(
  poi: MockPOI,
  options: { currentDay?: string; timeWindow?: string } = {}
): AvailabilityContext {
  const record = getAvailability({ poiId: poi.id })[0];
  const soldOutRisk = record?.soldOutRisk ?? (poi.crowdLevelBase === "high" ? "medium" : "low");
  const isPeak = isPeakTime(options.timeWindow, options.currentDay);
  const bookingRequired = record?.bookingRequired ?? poi.reservationRequired;
  const risk = queueRisk(poi, soldOutRisk, isPeak);
  const base = {
    provider: "mock_availability" as const,
    poiId: poi.id,
    bookingRequired,
    availableSlots: record?.availableSlots ?? [],
    soldOutRisk,
    isPeak,
    queueRisk: risk,
    ticketOrSeatRisk: bookingRequired ? soldOutRisk : risk,
    adapterStatus: "mock_ready" as const,
    fallbackPoiIds: record?.fallbackPoiIds ?? poi.agentOperationalRules?.fallbackPoiIds ?? []
  };

  return {
    ...base,
    notes: buildNotes(poi, base)
  };
}

export function getAvailabilityAdapterStatus() {
  return {
    provider: "mock_availability",
    replaceableWith: ["meituanMerchantAdapter", "ticketingAdapter", "reservationAdapter"]
  };
}
