import fs from "fs";
import path from "path";
import type { MockPOI } from "../lib/types/sandbox";

const POIS_FILE = path.join(process.cwd(), "data/generated/mock_pois.json");
const pois = JSON.parse(fs.readFileSync(POIS_FILE, "utf8")) as MockPOI[];

function countValues(values: string[]) {
  return values.reduce<Record<string, number>>((acc, value) => {
    if (!value) return acc;
    acc[value] = (acc[value] ?? 0) + 1;
    return acc;
  }, {});
}

const byPlayGroup = countValues(pois.flatMap((poi) => poi.playGroups ?? []));
const bySubCategory = countValues(pois.map((poi) => poi.subCategory ?? poi.subcategory ?? poi.type ?? "unknown"));
const byScenarioTag = countValues(pois.flatMap((poi) => poi.scenarioTags ?? []));
const byAudienceTag = countValues(pois.flatMap((poi) => poi.audienceTags ?? []));
const byContextTag = countValues(pois.flatMap((poi) => poi.contextTags ?? []));

console.log(JSON.stringify({
  total: pois.length,
  byPlayGroup,
  bySubCategory,
  byScenarioTag,
  byAudienceTag,
  byContextTag
}, null, 2));
