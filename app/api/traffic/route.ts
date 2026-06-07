import { getGeneratedAt, getTrafficEvents } from "@/lib/server/sandboxRepository";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type { MockTrafficEvent } from "@/lib/types/sandbox";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const data = getTrafficEvents({
      district: searchParams.get("district") ?? undefined,
      eventType:
        (searchParams.get("eventType") as MockTrafficEvent["eventType"] | null) ??
        undefined,
      severity:
        (searchParams.get("severity") as MockTrafficEvent["severity"] | null) ??
        undefined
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
        error: error instanceof Error ? error.message : "Failed to read traffic events"
      },
      { status: 500 }
    );
  }
}
