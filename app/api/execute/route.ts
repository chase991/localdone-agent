import { NextResponse } from "next/server";
import { executionAgent } from "../../../lib/agents/executionAgent";
import type { ActivityPlan, MoodIntent, PlanSupervisorReview } from "../../../lib/agents/types";

type ExecuteRequestBody = {
  plan?: ActivityPlan;
  intent?: MoodIntent;
  supervisorReview?: PlanSupervisorReview;
  userConfirm?: boolean;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ExecuteRequestBody;

    if (!body.plan || !body.intent) {
      return NextResponse.json(
        {
          ok: false,
          error: "Missing required fields: plan and intent"
        },
        { status: 400 }
      );
    }

    const executionPlan = executionAgent({
      plan: body.plan,
      intent: body.intent,
      supervisorReview: body.supervisorReview,
      userConfirm: body.userConfirm
    });

    return NextResponse.json({
      ok: true,
      data: {
        executionPlan
      },
      meta: {
        source: "execution_adapter_demo",
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Execution adapter failed"
      },
      { status: 500 }
    );
  }
}
