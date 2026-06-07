import { readJsonFile } from "./readJson";
import type {
  AvailabilityFilters,
  GeneratedSandboxReport,
  GuideFilters,
  MockAvailability,
  MockGuide,
  MockPOI,
  MockReview,
  MockWeightedTopology,
  MockTrafficEvent,
  PoiFilters,
  ReviewFilters,
  TrafficEventFilters
} from "../types/sandbox";

const GENERATED_DIR = "data/generated";

const PLAY_GROUP_ALIASES: Record<string, string[]> = {
  social_entertainment: ["朋友局", "生日局"],
  friends: ["朋友局"],
  family: ["亲子局"],
  kids: ["亲子局"],
  elders: ["长辈局"],
  rainy_day: ["雨天局"],
  birthday: ["生日局"],
  visitors: ["外地朋友局"],
  low_energy: ["低能量放松局"]
};

function includesText(value: string, query?: string) {
  return !query || value.toLowerCase().includes(query.toLowerCase());
}

function listIncludes(values: string[], query?: string) {
  return !query || values.some((value) => includesText(value, query));
}

function playGroupMatches(values: string[], query?: string) {
  if (!query) {
    return true;
  }

  const aliases = PLAY_GROUP_ALIASES[query] ?? [query];

  return aliases.some((alias) => listIncludes(values, alias));
}

function readGeneratedAt() {
  return getSandboxReport().generatedAt;
}

function hasAvailableSlot(values: string[]) {
  return values.some((slot) => !slot.includes("满座") && !slot.includes("无"));
}

export function getGeneratedAt() {
  return readGeneratedAt();
}

export function getPois(filters: PoiFilters = {}) {
  const pois = readJsonFile<MockPOI[]>(`${GENERATED_DIR}/mock_pois.json`);
  const q = filters.q?.trim();

  return pois.filter((poi) => {
    const searchableText = [
      poi.name,
      poi.district,
      poi.category,
      poi.addressHint,
      ...poi.tags,
      ...poi.playGroups,
      ...poi.suitableFor,
      ...poi.notSuitableFor
    ].join(" ");

    return (
      includesText(poi.district, filters.district) &&
      includesText(poi.category, filters.category) &&
      playGroupMatches(poi.playGroups, filters.playGroup) &&
      listIncludes(poi.suitableFor, filters.suitableFor) &&
      includesText(searchableText, q)
    );
  });
}

export function getReviews(filters: ReviewFilters = {}) {
  const reviews = readJsonFile<MockReview[]>(`${GENERATED_DIR}/mock_reviews.json`);

  return reviews.filter((review) => {
    return (
      (!filters.poiId || review.poiId === filters.poiId) &&
      (!filters.sentiment || review.sentiment === filters.sentiment) &&
      includesText(review.scenario, filters.scenario) &&
      includesText(review.userType, filters.userType)
    );
  });
}

export function getGuides(filters: GuideFilters = {}) {
  const guides = readJsonFile<MockGuide[]>(`${GENERATED_DIR}/mock_guides.json`);

  return guides.filter((guide) => {
    return (
      includesText(guide.district, filters.district) &&
      listIncludes(guide.bestFor, filters.bestFor)
    );
  });
}

export function getAvailability(filters: AvailabilityFilters = {}) {
  const availability = readJsonFile<MockAvailability[]>(
    `${GENERATED_DIR}/mock_availability.json`
  );

  return availability.filter((item) => {
    const timeType = filters.timeType?.trim();
    const timeBuckets = [
      ...item.weekday.afternoon,
      ...item.weekday.evening,
      ...item.weekend.afternoon,
      ...item.weekend.evening,
      ...item.availableSlots
    ];
    const matchesTime =
      !timeType ||
      timeBuckets.some((slot) => includesText(slot, timeType)) ||
      (timeType === "weekday" &&
        (hasAvailableSlot(item.weekday.afternoon) || hasAvailableSlot(item.weekday.evening))) ||
      (timeType === "weekend" &&
        (hasAvailableSlot(item.weekend.afternoon) || hasAvailableSlot(item.weekend.evening))) ||
      (timeType === "afternoon" &&
        (hasAvailableSlot(item.weekday.afternoon) || hasAvailableSlot(item.weekend.afternoon))) ||
      (timeType === "evening" &&
        (hasAvailableSlot(item.weekday.evening) || hasAvailableSlot(item.weekend.evening)));

    const isAvailable =
      item.soldOutRisk !== "high" ||
      item.availableSlots.some((slot) => !slot.includes("满座"));

    return (
      (!filters.poiId || item.poiId === filters.poiId) &&
      matchesTime &&
      (!filters.availableOnly || isAvailable)
    );
  });
}

export function getTrafficEvents(filters: TrafficEventFilters = {}) {
  const trafficEvents = readJsonFile<MockTrafficEvent[]>(
    `${GENERATED_DIR}/mock_traffic_events.json`
  );

  return trafficEvents.filter((event) => {
    return (
      includesText(event.district, filters.district) &&
      (!filters.eventType || event.eventType === filters.eventType) &&
      (!filters.severity || event.severity === filters.severity)
    );
  });
}

export function getWeightedTopology() {
  return readJsonFile<MockWeightedTopology>(
    `${GENERATED_DIR}/mock_weighted_topology.json`
  );
}

export function getSandboxReport() {
  return readJsonFile<GeneratedSandboxReport>(
    `${GENERATED_DIR}/sandbox_generation_report.json`
  );
}
