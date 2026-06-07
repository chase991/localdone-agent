import { readJsonFile } from "@/lib/server/readJson";
import { NextResponse } from "next/server";
import type { MockRoad, MockRouteMatrixEntry, MockWeightedTopology } from "@/lib/types/sandbox";

export async function GET() {
  try {
    const roads = readJsonFile<MockRoad[]>("data/generated/mock_road_network.json");
    const matrix = readJsonFile<MockRouteMatrixEntry[]>("data/generated/mock_route_matrix.json");
    const topology = readJsonFile<MockWeightedTopology>("data/generated/mock_weighted_topology.json");
    return NextResponse.json({ ok: true, data: { roads, matrix, topology } });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Failed to read city routes" },
      { status: 500 }
    );
  }
}
