import { readJsonFile } from "../server/readJson";
import type {
  MockPOI,
  MockRouteMatrixEntry,
  MockWeightedTopology,
  SyntheticCityDistrict
} from "../types/sandbox";
import type {
  MapAdapter,
  MapDistrictRouteRequest,
  MapRecommendedOption,
  MapRouteContext,
  MapRouteRequest,
  RouteMode
} from "./types";

function clamp(value: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function numericReliability(value?: MockRouteMatrixEntry["reliability"]) {
  if (value === "high") return 0.9;
  if (value === "medium") return 0.76;
  if (value === "low") return 0.58;
  return 0.72;
}

function pressureFromPoi(poi: MockPOI) {
  return poi.environmentalLimits?.parkingStress ?? "medium";
}

function readMatrix() {
  return readJsonFile<MockRouteMatrixEntry[]>("data/generated/mock_route_matrix.json");
}

function readDistricts() {
  return readJsonFile<SyntheticCityDistrict[]>("data/generated/mock_city_districts.json");
}

function congestionFromPoi(poi: MockPOI, timeWindow?: string): MapRouteContext["congestionLevel"] {
  if (poi.crowdLevelBase === "high" || timeWindow === "evening" || timeWindow === "night") return "high";
  if (poi.crowdLevelBase === "medium") return "medium";
  return "low";
}

function weatherRiskFromPoi(poi: MockPOI, weatherType?: string): MapRouteContext["weatherRisk"] {
  if (weatherType === "rainy" && poi.environmentalLimits?.weatherSensitive === "high") return "high";
  if (weatherType === "rainy" && poi.environmentalLimits?.queueExposure === "outdoor") return "high";
  if (weatherType === "rainy" && !poi.environmentalLimits?.indoorConnection) return "medium";
  if (poi.environmentalLimits?.weatherSensitive === "high") return "medium";
  return "low";
}

function chooseMode(matrix?: MockRouteMatrixEntry, poi?: MockPOI, preferredMode?: RouteMode): RouteMode {
  if (preferredMode === "bus") return "bus";
  if (preferredMode) return preferredMode;
  if (matrix?.mode) return matrix.mode;
  if (poi?.accessibilityLevel === "high") return "metro";
  if ((poi?.walkMinutesToStation ?? 99) <= 6) return "mixed";
  return "taxi";
}

function findMatrix(fromDistrict: string | undefined, toDistrict: string) {
  const matrix = readMatrix();

  return matrix.find((entry) => {
    if (!fromDistrict) return entry.toDistrict === toDistrict && entry.mode !== "walking";
    return entry.fromDistrict === fromDistrict && entry.toDistrict === toDistrict;
  });
}

function normalizeDistrictKey(value?: string) {
  return (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/^dist[_-]/, "")
    .replaceAll("_", "-");
}

const DISTRICT_ALIASES: Record<string, string> = {
  halo: "halo-district",
  "halo-district": "halo-district",
  green: "green-harbor",
  "green-harbor": "green-harbor",
  foundry: "foundry-quarter",
  "foundry-quarter": "foundry-quarter",
  neon: "neon-lane",
  "neon-lane": "neon-lane",
  quiet: "quiet-north",
  "quiet-north": "quiet-north",
  north: "north-loop",
  "north-loop": "north-loop",
  forge: "forge-park",
  "forge-park": "forge-park",
  east: "east-gate-hub",
  "east-gate": "east-gate-hub",
  "east-gate-hub": "east-gate-hub"
};

function findDistrict(value?: string) {
  const normalizedInput = normalizeDistrictKey(value);
  const normalized = DISTRICT_ALIASES[normalizedInput] ?? normalizedInput;
  if (!normalized) return undefined;

  return readDistricts().find((district) => {
    return (
      normalizeDistrictKey(district.id) === normalized ||
      normalizeDistrictKey(district.name) === normalized ||
      normalizeDistrictKey(district.englishName) === normalized ||
      normalizeDistrictKey(`dist-${district.id}`) === normalized
    );
  });
}

function findTopologyEdges(poi: MockPOI) {
  const topology = readJsonFile<MockWeightedTopology>("data/generated/mock_weighted_topology.json");
  const stationId = `st_${poi.nearestStationId?.replaceAll("-", "_")}`;

  return topology.edges.filter((edge) => edge.from === stationId || edge.to === stationId);
}

function buildNotes(
  poi: MockPOI,
  mode: RouteMode,
  congestionLevel: MapRouteContext["congestionLevel"],
  weatherRisk: MapRouteContext["weatherRisk"]
) {
  const notes: string[] = [];

  if (mode === "metro" || mode === "mixed") {
    notes.push(`靠近 ${poi.nearestStationId ?? "核心站点"}，适合地铁或地铁加短步行。`);
  }

  if ((poi.walkMinutesToStation ?? 0) <= 6) {
    notes.push("步行接驳较短，路线不太折腾。");
  } else if ((poi.walkMinutesToStation ?? 0) > 10) {
    notes.push("从站点到目的地有一段步行，低体力或雨天需要预留缓冲。");
  }

  if (congestionLevel === "high") {
    notes.push("热门时段人流集中，建议错峰到达或提前确认入口。");
  }

  if (poi.environmentalLimits?.parkingStress === "high" || poi.environmentalLimits?.parkingStress === "extreme") {
    notes.push("停车压力偏高，不建议把自驾当作默认方案。");
  }

  if (weatherRisk === "high") {
    notes.push("天气会明显影响舒适度，雨天应减少户外等待。");
  } else if (weatherRisk === "medium") {
    notes.push("天气有一定影响，建议优先选择有遮挡的到达方式。");
  }

  if (poi.petFriendly) notes.push("宠物友好地点仍建议提前确认入场规则。");
  return notes.slice(0, 5);
}

function congestionFromDistrict(
  district: SyntheticCityDistrict,
  matrix?: MockRouteMatrixEntry,
  timeWindow?: string
): MapRouteContext["congestionLevel"] {
  const pressure = `${district.trafficPressureProfile} ${matrix?.notes ?? ""}`;
  if (pressure.includes("拥堵") || pressure.includes("人流集中") || timeWindow === "evening" || timeWindow === "night") {
    return "high";
  }
  if (pressure.includes("高") || pressure.includes("排队") || pressure.includes("热门")) return "medium";
  return "medium";
}

function parkingPressureFromDistrict(district: SyntheticCityDistrict): MapRouteContext["parkingPressure"] {
  const text = `${district.trafficPressureProfile} ${district.mobilityProfile}`;
  if (text.includes("停车困难") || text.includes("自驾") || text.includes("拥堵")) return "high";
  if (district.id === "east-gate-hub" || district.id === "foundry-quarter") return "high";
  if (district.id === "green-harbor") return "medium";
  return "medium";
}

function weatherRiskFromDistrict(district: SyntheticCityDistrict, weatherType?: string): MapRouteContext["weatherRisk"] {
  const text = `${district.vibe} ${district.urbanPlanningProfile?.environmentalTags.join(" ") ?? ""}`;
  if (weatherType === "rainy" && (text.includes("户外") || text.includes("滨水") || text.includes("雨天降权"))) return "high";
  if (weatherType === "rainy" && !text.includes("室内")) return "medium";
  return "low";
}

function routeOptionReason(option: MockRouteMatrixEntry) {
  if (option.mode === "metro") return "轨道可靠性更高，适合作为默认推荐。";
  if (option.mode === "walking") return "同区或近邻慢行更自然，转场成本低。";
  if (option.mode === "taxi") return "适合临时转场，但高峰可靠性会下降。";
  return "混合接驳能平衡耗时和稳定性。";
}

function busRecommendedOption(durationMins: number, hasPet?: boolean): MapRecommendedOption {
  return {
    mode: "bus",
    durationMins: Math.round(durationMins * 1.25 + 8),
    waitTimeMins: 8,
    petAllowed: false,
    reason: hasPet ? "带宠物时公交通常不作为默认推荐。" : "公交成本低，但等车、换乘和雨天体验更不稳定。"
  };
}

function toRecommendedOption(option: MockRouteMatrixEntry): MapRecommendedOption {
  return {
    mode: option.mode,
    durationMins: option.estimatedMinutes,
    reason: routeOptionReason(option)
  };
}

function chooseDistrictMatrixOption(options: MockRouteMatrixEntry[], preferredMode?: RouteMode) {
  const preferred = preferredMode ? options.find((option) => option.mode === preferredMode) : undefined;
  if (preferred) return preferred;

  const modePriority: Record<RouteMode, number> = {
    metro: 4,
    mixed: 3,
    walking: 2,
    bus: 2,
    taxi: 1
  };

  return [...options].sort((left, right) => {
    const leftScore = numericReliability(left.reliability) * 100 + modePriority[left.mode] * 8 - left.estimatedMinutes * 0.6;
    const rightScore = numericReliability(right.reliability) * 100 + modePriority[right.mode] * 8 - right.estimatedMinutes * 0.6;
    return rightScore - leftScore;
  })[0];
}

function buildDistrictNotes(
  fromDistrict: SyntheticCityDistrict,
  toDistrict: SyntheticCityDistrict,
  option: MockRouteMatrixEntry,
  congestionLevel: MapRouteContext["congestionLevel"],
  weatherRisk: MapRouteContext["weatherRisk"]
) {
  return [
    `${fromDistrict.name} 到 ${toDistrict.name} 推荐 ${option.mode}，预计约 ${option.estimatedMinutes} 分钟。`,
    option.notes,
    congestionLevel === "high" ? "当前时段存在拥挤或接驳压力，建议预留 buffer。" : "",
    weatherRisk === "high" ? "天气会明显影响户外或慢行转场，优先使用轨道/短接驳。" : "",
    toDistrict.mobilityProfile
  ].filter(Boolean).slice(0, 5);
}

export const mockMapAdapter: MapAdapter = {
  name: "mock_map",
  getRouteContext(input: MapRouteRequest): MapRouteContext {
    const matrix = findMatrix(input.fromPoi?.district, input.toPoi.district);
    const topologyEdges = findTopologyEdges(input.toPoi);
    const bestEdge = topologyEdges.sort((a, b) => b.reliability - a.reliability)[0];
    const mode = chooseMode(matrix, input.toPoi, input.mode);
    const walkMinutesToStation =
      input.toPoi.walkMinutesToStation ??
      Math.round((input.toPoi.environmentalLimits?.stationWalkMeters ?? 720) / 80);
    const walkingMeters =
      input.toPoi.environmentalLimits?.stationWalkMeters ??
      Math.max(160, walkMinutesToStation * 80);
    const congestionLevel = congestionFromPoi(input.toPoi, input.timeWindow);
    const parkingPressure = pressureFromPoi(input.toPoi);
    const weatherRisk = weatherRiskFromPoi(input.toPoi, input.weatherType);
    const dynamicMinutes = matrix?.estimatedMinutes ?? bestEdge?.baseDurationMins ?? 18;
    const timePenalty = input.timeWindow === "evening" || input.timeWindow === "night" ? 1.12 : 1;
    const rainPenalty = input.weatherType === "rainy" && mode !== "metro" ? 1.16 : 1;
    const petTransitPenalty = input.hasPet && (mode === "metro" || mode === "bus" || mode === "mixed") ? 1.18 : 1;
    const reliability = clamp(
      (matrix ? numericReliability(matrix.reliability) : bestEdge?.reliability ?? 0.72) * 100 -
        (weatherRisk === "high" ? 10 : weatherRisk === "medium" ? 5 : 0) -
        (congestionLevel === "high" ? 6 : 0),
      35,
      96
    );

    return {
      provider: "mock_map",
      routeLevel: "poi",
      fromDistrict: input.fromPoi?.district,
      toDistrict: input.toPoi.district,
      recommendedMode: mode,
      estimatedMinutes: Math.round(dynamicMinutes * timePenalty * rainPenalty * petTransitPenalty),
      durationMins: Math.round(dynamicMinutes * timePenalty * rainPenalty * petTransitPenalty),
      walkingMeters,
      walkMinutesToStation,
      transferCount: mode === "bus" ? 1 : mode === "metro" || mode === "mixed" ? (input.toPoi.nearestStationId?.includes("halo") ? 0 : 1) : 0,
      transfers: mode === "bus" ? 1 : mode === "metro" || mode === "mixed" ? (input.toPoi.nearestStationId?.includes("halo") ? 0 : 1) : 0,
      waitTimeMins: mode === "bus" ? 8 : undefined,
      petAllowed: input.hasPet ? !(mode === "metro" || mode === "bus" || mode === "mixed") : true,
      congestionLevel,
      parkingPressure,
      weatherRisk,
      reliability: Math.round(reliability) / 100,
      routeNotes: buildNotes(input.toPoi, mode, congestionLevel, weatherRisk),
      riskNotes: buildNotes(input.toPoi, mode, congestionLevel, weatherRisk),
      recommendedOption: {
        mode,
        durationMins: Math.round(dynamicMinutes * timePenalty * rainPenalty * petTransitPenalty),
        reason: mode === "metro" || mode === "mixed" ? "地铁或短接驳更稳定，适合默认推荐。" : "当前路线按短时转场估算。"
      },
      raw: {
        routeMatrixMatched: Boolean(matrix),
        topologyEdgeIds: matrix?.topologyEdgeIds ?? topologyEdges.slice(0, 3).map((edge) => edge.id),
        routeOptions: matrix ? [toRecommendedOption(matrix), busRecommendedOption(Math.round(dynamicMinutes * timePenalty * rainPenalty), input.hasPet)] : [busRecommendedOption(Math.round(dynamicMinutes * timePenalty * rainPenalty), input.hasPet)],
        nearestStationId: input.toPoi.nearestStationId,
        nearestRoadId: input.toPoi.nearestRoadId
      }
    };
  },
  getDistrictRouteContext(input: MapDistrictRouteRequest): MapRouteContext {
    const fromDistrict = findDistrict(input.fromDistrictId ?? input.fromDistrict);
    const toDistrict = findDistrict(input.toDistrictId ?? input.toDistrict);

    if (!fromDistrict || !toDistrict) {
      throw new Error("fromDistrictId/fromDistrict and toDistrictId/toDistrict are required for district-level route");
    }

    const options = readMatrix().filter(
      (entry) => entry.fromDistrict === fromDistrict.name && entry.toDistrict === toDistrict.name
    );
    const busFallbackMatrix = {
      fromDistrict: fromDistrict.name,
      toDistrict: toDistrict.name,
      mode: "bus" as const,
      estimatedMinutes: fromDistrict.id === toDistrict.id ? 16 : 36,
      reliability: "medium" as const,
      notes: input.hasPet ? "带宠物时公交通常不作为默认推荐。" : "公交成本低，但等车和换乘时间不稳定。",
      weekdayModifier: 1.08,
      weekendModifier: 1.18,
      eveningModifier: 1.2,
      rainyDayModifier: 1.22,
      topologyEdgeIds: []
    };
    const recommendedMatrix =
      input.mode === "bus" ? busFallbackMatrix :
      chooseDistrictMatrixOption(options, input.mode) ??
      ({
        fromDistrict: fromDistrict.name,
        toDistrict: toDistrict.name,
        mode: fromDistrict.id === toDistrict.id ? "walking" : "mixed",
        estimatedMinutes: fromDistrict.id === toDistrict.id ? 12 : 28,
        reliability: "medium",
        notes: "基于生活区空间关系估算的兜底路线。",
        weekdayModifier: 1,
        weekendModifier: 1.1,
        eveningModifier: 1.16,
        rainyDayModifier: 1.12,
        topologyEdgeIds: []
      } satisfies MockRouteMatrixEntry);
    const timeMultiplier = input.timeWindow === "evening" || input.timeWindow === "night" ? recommendedMatrix.eveningModifier : 1;
    const rainMultiplier = input.weatherType === "rainy" ? recommendedMatrix.rainyDayModifier : 1;
    const durationMins = Math.round(recommendedMatrix.estimatedMinutes * timeMultiplier * rainMultiplier);
    const congestionLevel = congestionFromDistrict(toDistrict, recommendedMatrix, input.timeWindow);
    const parkingPressure = parkingPressureFromDistrict(toDistrict);
    const weatherRisk = weatherRiskFromDistrict(toDistrict, input.weatherType);
    const reliability = clamp(
      numericReliability(recommendedMatrix.reliability) * 100 -
        (congestionLevel === "high" ? 8 : congestionLevel === "medium" ? 3 : 0) -
        (weatherRisk === "high" ? 8 : weatherRisk === "medium" ? 4 : 0),
      35,
      96
    );
    const busDistrictOption = busRecommendedOption(recommendedMatrix.estimatedMinutes, input.hasPet);
    const routeOptions = [...options.map(toRecommendedOption), busDistrictOption].slice(0, 5);
    const routeNotes = buildDistrictNotes(fromDistrict, toDistrict, recommendedMatrix, congestionLevel, weatherRisk);

    return {
      provider: "mock_map",
      routeLevel: "district",
      fromDistrict: fromDistrict.name,
      toDistrict: toDistrict.name,
      recommendedMode: recommendedMatrix.mode,
      estimatedMinutes: durationMins,
      durationMins,
      walkingMeters: recommendedMatrix.mode === "walking" ? Math.max(600, durationMins * 70) : 420,
      walkMinutesToStation: recommendedMatrix.mode === "walking" ? 0 : 6,
      transferCount: recommendedMatrix.mode === "metro" || recommendedMatrix.mode === "mixed" ? (durationMins > 24 ? 1 : 0) : 0,
      transfers: recommendedMatrix.mode === "metro" || recommendedMatrix.mode === "mixed" ? (durationMins > 24 ? 1 : 0) : 0,
      congestionLevel,
      parkingPressure,
      weatherRisk,
      reliability: Math.round(reliability) / 100,
      routeNotes,
      riskNotes: routeNotes,
      recommendedOption: {
        mode: recommendedMatrix.mode,
        durationMins,
        reason: routeOptionReason(recommendedMatrix)
      },
      raw: {
        routeMatrixMatched: options.length > 0,
        topologyEdgeIds: recommendedMatrix.topologyEdgeIds ?? [],
        routeOptions,
        fromDistrictId: fromDistrict.id,
        toDistrictId: toDistrict.id
      }
    };
  }
};
