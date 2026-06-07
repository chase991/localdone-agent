import { getGeneratedAt } from "@/lib/server/sandboxRepository";
import { getWeatherForecast } from "@/lib/weather/weatherService";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type { WeatherType } from "@/lib/weather/types";

type WeatherRequestBody = {
  districtId?: string;
  district?: string;
  currentDay?: string;
  timeWindow?: string;
  weather?: string;
};

function successResponse(forecast: ReturnType<typeof getWeatherForecast>) {
  return NextResponse.json({
    ok: true,
    data: {
      forecast
    },
    meta: {
      count: 1,
      source: "mock_weather_adapter",
      generatedAt: getGeneratedAt()
    }
  });
}

function normalizeWeatherType(value?: string): WeatherType | undefined {
  if (
    value === "sunny" ||
    value === "cloudy" ||
    value === "rainy" ||
    value === "hot" ||
    value === "cool"
  ) {
    return value;
  }

  return undefined;
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const forecast = getWeatherForecast({
      currentDay: searchParams.get("currentDay") ?? undefined,
      timeWindow: searchParams.get("timeWindow") ?? undefined,
      districtId: searchParams.get("districtId") ?? undefined,
      district: searchParams.get("district") ?? undefined
    });

    return successResponse(forecast);
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Failed to build mock forecast" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as WeatherRequestBody;
    const forecast = getWeatherForecast({
      currentDay: body.currentDay ?? "Sunday",
      timeWindow: body.timeWindow ?? "afternoon",
      districtId: body.districtId,
      district: body.district ?? body.districtId
    });

    return successResponse({
      ...forecast,
      weatherType: normalizeWeatherType(body.weather) ?? forecast.weatherType
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Failed to build mock forecast" },
      { status: 500 }
    );
  }
}
