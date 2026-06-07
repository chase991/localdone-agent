import { readJsonFile } from "@/lib/server/readJson";
import { NextResponse } from "next/server";
import type { SyntheticCityDistrict } from "@/lib/types/sandbox";

export async function GET() {
  try {
    const data = readJsonFile<SyntheticCityDistrict[]>("data/generated/mock_city_districts.json");
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Failed to read city districts" },
      { status: 500 }
    );
  }
}
