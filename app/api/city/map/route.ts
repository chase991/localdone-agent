import fs from "node:fs";
import path from "node:path";
import { readJsonFile } from "@/lib/server/readJson";
import { NextResponse } from "next/server";
import type { MockCityMap } from "@/lib/types/sandbox";

export async function GET() {
  try {
    const data = readJsonFile<MockCityMap>("data/generated/mock_city_map.json");
    const svgPath = path.join(process.cwd(), "data", "generated", "city_map.svg");
    const svgText = fs.existsSync(svgPath) ? fs.readFileSync(svgPath, "utf8") : "";
    return NextResponse.json({ ok: true, data: { ...data, svgText } });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Failed to read city map" },
      { status: 500 }
    );
  }
}
