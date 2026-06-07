import { mockMapAdapter } from "./mockMapAdapter";
import type { MockPOI } from "../types/sandbox";
import type { MapDistrictRouteRequest, MapRouteContext, MapRouteRequest, RouteMode } from "./types";

const routeContextCache = new Map<string, MapRouteContext>();
const districtRouteContextCache = new Map<string, MapRouteContext>();

function routeCacheKey(input: MapRouteRequest) {
  return [
    input.fromPoi?.id ?? "origin",
    input.toPoi.id,
    input.mode ?? "auto",
    input.currentDay ?? "",
    input.timeWindow ?? "",
    input.weatherType ?? "",
    input.hasPet ? "pet" : "no-pet"
  ].join("|");
}

function districtRouteCacheKey(input: MapDistrictRouteRequest) {
  return [
    input.fromDistrictId,
    input.toDistrictId,
    input.mode ?? "auto",
    input.currentDay ?? "",
    input.timeWindow ?? "",
    input.weatherType ?? "",
    input.hasPet ? "pet" : "no-pet"
  ].join("|");
}

export function getMapRouteContext(input: MapRouteRequest) {
  const key = routeCacheKey(input);
  const cached = routeContextCache.get(key);
  if (cached) return cached;
  const value = mockMapAdapter.getRouteContext(input);
  routeContextCache.set(key, value);
  return value;
}

export function getDistrictRouteContext(input: MapDistrictRouteRequest) {
  const key = districtRouteCacheKey(input);
  const cached = districtRouteContextCache.get(key);
  if (cached) return cached;
  const value = mockMapAdapter.getDistrictRouteContext(input);
  districtRouteContextCache.set(key, value);
  return value;
}

export function getBestRoute(
  fromPoi: MockPOI | undefined,
  toPoi: MockPOI,
  context: {
    mode?: RouteMode;
    currentDay?: string;
    timeWindow?: string;
    weatherType?: string;
    hasPet?: boolean;
  } = {}
) {
  return getMapRouteContext({
    fromPoi,
    toPoi,
    mode: context.mode,
    currentDay: context.currentDay,
    timeWindow: context.timeWindow,
    weatherType: context.weatherType,
    hasPet: context.hasPet
  });
}

export function getMapAdapterStatus() {
  return {
    provider: mockMapAdapter.name,
    replaceableWith: ["amapAdapter", "googleMapsAdapter", "meituanMapAdapter"]
  };
}
