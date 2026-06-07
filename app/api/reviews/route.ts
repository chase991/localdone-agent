import { getGeneratedAt, getReviews } from "@/lib/server/sandboxRepository";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type { MockReview } from "@/lib/types/sandbox";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const data = getReviews({
      poiId: searchParams.get("poiId") ?? undefined,
      sentiment: (searchParams.get("sentiment") as MockReview["sentiment"] | null) ?? undefined,
      scenario: searchParams.get("scenario") ?? undefined,
      userType: searchParams.get("userType") ?? undefined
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
        error: error instanceof Error ? error.message : "Failed to read reviews"
      },
      { status: 500 }
    );
  }
}
