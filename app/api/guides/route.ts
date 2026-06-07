import { getGeneratedAt, getGuides } from "@/lib/server/sandboxRepository";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const data = getGuides({
      district: searchParams.get("district") ?? undefined,
      bestFor: searchParams.get("bestFor") ?? undefined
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
        error: error instanceof Error ? error.message : "Failed to read guides"
      },
      { status: 500 }
    );
  }
}
