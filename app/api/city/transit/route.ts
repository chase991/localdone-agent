import { readJsonFile } from "@/lib/server/readJson";
import { NextResponse } from "next/server";
import type { MockTransitLine, MockTransitStation } from "@/lib/types/sandbox";

export async function GET() {
  try {
    const lines = readJsonFile<MockTransitLine[]>("data/generated/mock_transit_lines.json");
    const stations = readJsonFile<MockTransitStation[]>("data/generated/mock_transit_stations.json");
    return NextResponse.json({ ok: true, data: { lines, stations } });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Failed to read city transit" },
      { status: 500 }
    );
  }
}
