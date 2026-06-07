import { appendPlannerFeedback } from "@/lib/learning/plannerMemory";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const query = typeof body.query === "string" ? body.query.trim() : "";
    const feedbackType = typeof body.feedbackType === "string" ? body.feedbackType.trim() : "";

    if (!query || !feedbackType) {
      return NextResponse.json(
        { ok: false, error: "query and feedbackType are required" },
        { status: 400 }
      );
    }

    const record = appendPlannerFeedback({
      query,
      selectedPlanId: body.selectedPlanId,
      planTitle: body.planTitle,
      planSummary: body.planSummary,
      stops: Array.isArray(body.stops) ? body.stops : [],
      feedbackType,
      feedbackText: typeof body.feedbackText === "string" ? body.feedbackText : undefined,
      context: typeof body.context === "object" && body.context ? body.context : {},
      timestamp: typeof body.timestamp === "string" ? body.timestamp : undefined
    });

    return NextResponse.json({
      ok: true,
      data: { feedback: record },
      meta: {
        source: "planner_feedback_memory",
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Failed to save feedback" },
      { status: 500 }
    );
  }
}
