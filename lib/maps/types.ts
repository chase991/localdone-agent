import type { MockPOI } from "../types/sandbox";

export type RouteMode = "metro" | "taxi" | "walking" | "mixed" | "bus";

export type MapRouteRequest = {
  fromPoi?: MockPOI;
  toPoi: MockPOI;
  mode?: RouteMode;
  currentDay?: string;
  timeWindow?: string;
  weatherType?: string;
  hasPet?: boolean;
};

export type MapDistrictRouteRequest = {
  fromDistrictId?: string;
  toDistrictId?: string;
  fromDistrict?: string;
  toDistrict?: string;
  mode?: RouteMode;
  currentDay?: string;
  timeWindow?: string;
  weatherType?: string;
  hasPet?: boolean;
};

export type MapRecommendedOption = {
  mode: RouteMode;
  durationMins: number;
  reason: string;
  waitTimeMins?: number;
  petAllowed?: boolean;
};

export type MapRouteContext = {
  provider: "mock_map";
  routeLevel: "poi" | "district";
  fromDistrict?: string;
  toDistrict: string;
  recommendedMode: RouteMode;
  estimatedMinutes: number;
  durationMins: number;
  walkingMeters: number;
  walkMinutesToStation: number;
  transferCount: number;
  transfers: number;
  waitTimeMins?: number;
  petAllowed?: boolean;
  congestionLevel: "low" | "medium" | "high";
  parkingPressure: "low" | "medium" | "high" | "extreme";
  weatherRisk: "low" | "medium" | "high";
  reliability: number;
  routeNotes: string[];
  riskNotes: string[];
  recommendedOption: MapRecommendedOption;
  raw: {
    routeMatrixMatched: boolean;
    topologyEdgeIds: string[];
    routeOptions?: MapRecommendedOption[];
    fromDistrictId?: string;
    toDistrictId?: string;
    nearestStationId?: string;
    nearestRoadId?: string;
  };
};

export interface MapAdapter {
  name: string;
  getRouteContext(input: MapRouteRequest): MapRouteContext;
  getDistrictRouteContext(input: MapDistrictRouteRequest): MapRouteContext;
}
