import { getDistrictRouteContext, getMapRouteContext } from "@/lib/maps/mapService";
import { getGeneratedAt, getPois } from "@/lib/server/sandboxRepository";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type { RouteMode } from "@/lib/maps/types";

type MapRouteBody = {
  fromPoiId?: string;
  toPoiId?: string;
  fromDistrictId?: string;
  toDistrictId?: string;
  fromDistrict?: string;
  toDistrict?: string;
  mode?: RouteMode;
  currentDay?: string;
  timeWindow?: string;
  weatherType?: string;
  weather?: string;
  context?: {
    currentDay?: string;
    timeWindow?: string;
    weather?: string;
    weatherType?: string;
    groupType?: string;
    lowEnergy?: boolean;
  };
};

function successResponse(data: ReturnType<typeof getMapRouteContext>) {
  return NextResponse.json({
    ok: true,
    options: data.raw.routeOptions ?? [data.recommendedOption],
    recommendedOption: data.recommendedOption,
    data,
    meta: {
      count: 1,
      source: "mock_map_adapter",
      generatedAt: getGeneratedAt()
    }
  });
}

function findPoi(poiId?: string) {
  if (!poiId) return undefined;
  return getPois().find((poi) => poi.id === poiId);
}

function normalizeRouteMode(value?: string): RouteMode | undefined {
  if (value === "metro" || value === "taxi" || value === "walking" || value === "mixed") {
    return value;
  }

  return undefined;
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const toPoiId = searchParams.get("toPoiId");
    const fromPoiId = searchParams.get("fromPoiId");
    const toDistrictId = searchParams.get("toDistrictId") ?? searchParams.get("toDistrict");
    const fromDistrictId = searchParams.get("fromDistrictId") ?? searchParams.get("fromDistrict");
    const weatherType = searchParams.get("weatherType") ?? searchParams.get("weather") ?? undefined;

    if (toPoiId || fromPoiId) {
      if (!toPoiId) {
        return NextResponse.json({ ok: false, error: "toPoiId is required when using poi-level route" }, { status: 400 });
      }

      const toPoi = findPoi(toPoiId);
      const fromPoi = findPoi(fromPoiId ?? undefined);

      if (!toPoi) {
        return NextResponse.json({ ok: false, error: "toPoi not found" }, { status: 404 });
      }

      const data = getMapRouteContext({
        fromPoi,
        toPoi,
        currentDay: searchParams.get("currentDay") ?? undefined,
        timeWindow: searchParams.get("timeWindow") ?? undefined,
        mode: normalizeRouteMode(searchParams.get("mode") ?? undefined),
        weatherType
      });

      return successResponse(data);
    }

    if (!fromDistrictId || !toDistrictId) {
      return NextResponse.json(
        { ok: false, error: "Provide fromPoiId/toPoiId or fromDistrictId/toDistrictId" },
        { status: 400 }
      );
    }

    const data = getDistrictRouteContext({
      fromDistrictId,
      toDistrictId,
      currentDay: searchParams.get("currentDay") ?? undefined,
      timeWindow: searchParams.get("timeWindow") ?? undefined,
      mode: normalizeRouteMode(searchParams.get("mode") ?? undefined),
      weatherType
    });

    return successResponse(data);
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Failed to build mock route" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as MapRouteBody;
    const toPoiId = body?.toPoiId;
    const fromPoiId = body?.fromPoiId;
    const context = body.context ?? {};
    const weatherType = body.weatherType ?? body.weather ?? context.weatherType ?? context.weather;
    const currentDay = body.currentDay ?? context.currentDay;
    const timeWindow = body.timeWindow ?? context.timeWindow;
    const mode = normalizeRouteMode(body.mode);

    if (toPoiId || fromPoiId) {
      if (!toPoiId) {
        return NextResponse.json({ ok: false, error: "toPoiId is required when using poi-level route" }, { status: 400 });
      }

      const toPoi = findPoi(toPoiId);
      const fromPoi = findPoi(fromPoiId);

      if (!toPoi) {
        return NextResponse.json({ ok: false, error: "toPoi not found" }, { status: 404 });
      }

      const data = getMapRouteContext({
        fromPoi,
        toPoi,
        currentDay,
        timeWindow,
        mode,
        weatherType
      });

      return successResponse(data);
    }

    if (!(body.fromDistrictId ?? body.fromDistrict) || !(body.toDistrictId ?? body.toDistrict)) {
      return NextResponse.json(
        { ok: false, error: "Provide fromPoiId/toPoiId or fromDistrictId/toDistrictId" },
        { status: 400 }
      );
    }

    const data = getDistrictRouteContext({
      fromDistrictId: body.fromDistrictId,
      toDistrictId: body.toDistrictId,
      fromDistrict: body.fromDistrict,
      toDistrict: body.toDistrict,
      currentDay,
      timeWindow,
      mode,
      weatherType
    });

    return successResponse(data);
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Failed to build mock route" },
      { status: 500 }
    );
  }
}
