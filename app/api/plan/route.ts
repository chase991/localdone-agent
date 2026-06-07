import { agentOrchestrator } from "@/lib/agents";
import { getGeneratedAt } from "@/lib/server/sandboxRepository";
import { NextResponse } from "next/server";
import type { PlanRequestBody } from "@/lib/agents";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as PlanRequestBody;
    const query = body.query?.trim();

    if (!query) {
      return NextResponse.json(
        {
          ok: false,
          error: "query is required"
        },
        { status: 400 }
      );
    }

    const data = await agentOrchestrator(query, body.context ?? {});

    return NextResponse.json({
      ok: true,
      data,
      meta: {
        source: "local_sandbox",
        generatedAt: getGeneratedAt()
      }
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Failed to compose plans"
      },
      { status: 500 }
    );
  }
}
