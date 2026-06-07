import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export async function GET() {
  const sandboxPath = path.join(process.cwd(), "data", "generated", "city_sandbox.json");

  if (!fs.existsSync(sandboxPath)) {
    return NextResponse.json(
      {
        module: "sandbox",
        status: "missing",
        message: "City sandbox has not been generated yet.",
        nextStep: "Run npm run generate:sandbox"
      },
      { status: 404 }
    );
  }

  const sandbox = JSON.parse(fs.readFileSync(sandboxPath, "utf8"));

  return NextResponse.json(sandbox);
}
