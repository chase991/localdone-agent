import { getGeneratedAt, getPois } from "@/lib/server/sandboxRepository";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const data = getPois({
      district: searchParams.get("district") ?? undefined,
      category: searchParams.get("category") ?? undefined,
      playGroup: searchParams.get("playGroup") ?? undefined,
      suitableFor: searchParams.get("suitableFor") ?? undefined,
      q: searchParams.get("q") ?? undefined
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
        error: error instanceof Error ? error.message : "Failed to read POIs"
      },
      { status: 500 }
    );
  }
}
