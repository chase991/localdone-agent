import { getSandboxReport } from "@/lib/server/sandboxRepository";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const data = getSandboxReport();

    return NextResponse.json({
      ok: true,
      data,
      meta: {
        count: 1,
        source: "local_sandbox",
        generatedAt: data.generatedAt
      }
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error ? error.message : "Failed to read sandbox report"
      },
      { status: 500 }
    );
  }
}
