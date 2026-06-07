import fs from "node:fs";
import path from "node:path";

const jsonCache = new Map<string, { mtimeMs: number; value: unknown }>();

export function readJsonFile<T>(relativePath: string): T {
  const filePath = path.join(process.cwd(), relativePath);

  if (!fs.existsSync(filePath)) {
    throw new Error(`JSON file not found: ${relativePath}`);
  }

  try {
    const stat = fs.statSync(filePath);
    const cached = jsonCache.get(filePath);
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return cached.value as T;
    }

    const value = JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
    jsonCache.set(filePath, { mtimeMs: stat.mtimeMs, value });
    return value;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown JSON parse error";
    throw new Error(`Failed to read JSON file ${relativePath}: ${message}`);
  }
}
