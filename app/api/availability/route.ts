import { getAvailability, getGeneratedAt } from "@/lib/server/sandboxRepository";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const data = getAvailability({
      poiId: searchParams.get("poiId") ?? undefined,
      timeType: searchParams.get("timeType") ?? undefined,
      availableOnly: searchParams.get("availableOnly") === "true"
    });

    return NextResponse.json({
      ok: true,
      data,
      meta: {
        count: data.length,
        source: "local_sandbox",
        generatedAt: getGeneratedAt()
      }
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Failed to read availability"
      },
      { status: 500 }
    );
  }
}
