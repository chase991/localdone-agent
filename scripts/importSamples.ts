import fs from "node:fs";
import path from "node:path";
import { readFile, utils } from "xlsx";
import type {
  DistrictSeed,
  PoiTemplateSeed,
  RawSample,
  ReviewRuleSeed,
  ScenarioSeed,
  TrafficRuleFlag,
  TrafficRuleSeed
} from "../lib/types/sandbox";

const ROOT_DIR = process.cwd();
const RAW_DIR = path.join(ROOT_DIR, "data", "raw");
const SEEDS_DIR = path.join(ROOT_DIR, "data", "seeds");
const GENERATED_DIR = path.join(ROOT_DIR, "data", "generated");
const INPUT_FILE = path.join(RAW_DIR, "chenghua_samples_cleaned.xlsx");
const SHEET_NAME = "合并清洗表";

const OUTPUT_FILES = {
  rawSamples: path.join(SEEDS_DIR, "seed_samples_raw.json"),
  districts: path.join(SEEDS_DIR, "seed_districts.json"),
  poiTemplates: path.join(SEEDS_DIR, "seed_poi_templates.json"),
  reviewRules: path.join(SEEDS_DIR, "seed_review_rules.json"),
  trafficRules: path.join(SEEDS_DIR, "seed_traffic_rules.json"),
  scenarios: path.join(SEEDS_DIR, "seed_scenarios.json"),
  report: path.join(GENERATED_DIR, "import_samples_report.json")
};

type ExcelRow = Record<string, unknown>;

type ImportReport = {
  sourceFile: string;
  sheetName: string;
  importedRows: number;
  emptyValueCounts: Record<keyof Omit<RawSample, "id" | "rowNumber">, number>;
  warnings: string[];
  generatedFiles: string[];
};

const REQUIRED_COLUMNS = [
  "序号",
  "片区",
  "一级小类",
  "样本名称",
  "样本类型",
  "样本属性",
  "真实标签",
  "好评关键词",
  "差评/避雷关键词",
  "时间/交通/预约信息",
  "可信度",
  "适合进入哪个 seed 文件",
  "主要来源 URL",
  "来源文件/备注"
] as const;

const LIST_SPLIT_PATTERN = /[、,，;；/|｜\n\r]+/;

function ensureDirectories() {
  [RAW_DIR, SEEDS_DIR, GENERATED_DIR].forEach((dir) => {
    fs.mkdirSync(dir, { recursive: true });
  });
}

function safeString(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value).trim();
}

function splitList(value: unknown): string[] {
  const text = safeString(value);

  if (!text) {
    return [];
  }

  return Array.from(
    new Set(
      text
        .split(LIST_SPLIT_PATTERN)
        .map((item) => item.trim())
        .filter(Boolean)
    )
  );
}

function normalizeColumnName(value: string) {
  return value.replace(/\s+/g, "").toLowerCase();
}

function createId(prefix: string, parts: Array<string | number>) {
  const safe = parts
    .map((part) => String(part).trim())
    .filter(Boolean)
    .join("-")
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}-]+/gu, "")
    .slice(0, 72);

  return safe ? `${prefix}-${safe}` : `${prefix}-${Date.now()}`;
}

function getRowValue(row: ExcelRow, column: (typeof REQUIRED_COLUMNS)[number]) {
  if (row[column] !== undefined) {
    return row[column] ?? "";
  }

  const normalizedColumn = normalizeColumnName(column);
  const matchedKey = Object.keys(row).find(
    (key) => normalizeColumnName(key) === normalizedColumn
  );

  return matchedKey ? row[matchedKey] ?? "" : "";
}

function parseRows(rows: ExcelRow[]): RawSample[] {
  return rows
    .map((row, index) => {
      const serialNumber = safeString(getRowValue(row, "序号"));
      const sampleName = safeString(getRowValue(row, "样本名称"));
      const district = safeString(getRowValue(row, "片区"));

      return {
        id: createId("sample", [serialNumber || index + 2, sampleName || district]),
        rowNumber: index + 2,
        serialNumber,
        district,
        primaryCategory: safeString(getRowValue(row, "一级小类")),
        sampleName,
        sampleType: safeString(getRowValue(row, "样本类型")),
        sampleAttributes: splitList(getRowValue(row, "样本属性")),
        realTags: splitList(getRowValue(row, "真实标签")),
        positiveKeywords: splitList(getRowValue(row, "好评关键词")),
        negativeKeywords: splitList(getRowValue(row, "差评/避雷关键词")),
        timeTrafficReservationInfo: safeString(getRowValue(row, "时间/交通/预约信息")),
        confidence: safeString(getRowValue(row, "可信度")),
        seedTarget: safeString(getRowValue(row, "适合进入哪个 seed 文件")),
        sourceUrl: safeString(getRowValue(row, "主要来源 URL")),
        sourceNote: safeString(getRowValue(row, "来源文件/备注"))
      } satisfies RawSample;
    })
    .filter((sample) => sample.sampleName || sample.district || sample.serialNumber);
}

function countEmptyValues(samples: RawSample[]): ImportReport["emptyValueCounts"] {
  const counts: ImportReport["emptyValueCounts"] = {
    serialNumber: 0,
    district: 0,
    primaryCategory: 0,
    sampleName: 0,
    sampleType: 0,
    sampleAttributes: 0,
    realTags: 0,
    positiveKeywords: 0,
    negativeKeywords: 0,
    timeTrafficReservationInfo: 0,
    confidence: 0,
    seedTarget: 0,
    sourceUrl: 0,
    sourceNote: 0
  };

  samples.forEach((sample) => {
    (Object.keys(counts) as Array<keyof typeof counts>).forEach((key) => {
      const value = sample[key];

      if (Array.isArray(value) ? value.length === 0 : !value) {
        counts[key] += 1;
      }
    });
  });

  return counts;
}

function unique(values: string[], limit = 12) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean))).slice(
    0,
    limit
  );
}

function textOf(sample: RawSample) {
  return [
    sample.district,
    sample.primaryCategory,
    sample.sampleName,
    sample.sampleType,
    sample.timeTrafficReservationInfo,
    ...sample.sampleAttributes,
    ...sample.realTags,
    ...sample.positiveKeywords,
    ...sample.negativeKeywords
  ].join(" ");
}

function inferAudiences(samples: RawSample[]) {
  const text = samples.map(textOf).join(" ");
  const audiences = [
    [/亲子|儿童|孩子|遛娃|家庭/, "亲子家庭"],
    [/朋友|好友|聚会|社交|拍照/, "朋友结伴"],
    [/长辈|老人|父母|安静/, "长辈同行"],
    [/情侣|约会|浪漫/, "情侣约会"],
    [/游客|外地|地标|成都特色/, "外地朋友"],
    [/独处|一个人|放松|疗愈|咖啡|书店/, "低能量放松人群"]
  ]
    .filter(([pattern]) => (pattern as RegExp).test(text))
    .map(([, label]) => label as string);

  return unique(audiences.length ? audiences : ["周末探索者"]);
}

function inferPlayTypes(samples: RawSample[]) {
  const text = samples.map(textOf).join(" ");
  const playTypes = [
    [/美食|餐饮|火锅|咖啡|茶|酒|甜品/, "美食探店"],
    [/公园|绿道|自然|露营|散步|骑行/, "户外散步"],
    [/博物馆|展览|文化|艺术|剧场|演出/, "文化逛展"],
    [/商场|市集|购物|街区|夜市/, "商圈闲逛"],
    [/运动|球|健身|攀岩|滑板/, "运动体验"],
    [/亲子|儿童|遛娃/, "亲子活动"],
    [/夜|酒吧|Live|音乐/, "夜间放松"]
  ]
    .filter(([pattern]) => (pattern as RegExp).test(text))
    .map(([, label]) => label as string);

  return unique(playTypes.length ? playTypes : ["本地探索"]);
}

function inferRisks(samples: RawSample[]) {
  const text = samples.map(textOf).join(" ");
  const risks = [
    [/排队|等位|拥挤|人多|爆满|高峰/, "高峰拥挤"],
    [/停车|车位|堵车|开车/, "交通停车压力"],
    [/预约|订位|订座|门票|购票/, "需要提前预约"],
    [/贵|价格|预算|消费/, "预算波动"],
    [/下雨|天气|室外|晒/, "天气影响"]
  ]
    .filter(([pattern]) => (pattern as RegExp).test(text))
    .map(([, label]) => label as string);

  return unique(risks);
}

function buildDistrictSeeds(samples: RawSample[]): DistrictSeed[] {
  const groups = new Map<string, RawSample[]>();

  samples.forEach((sample) => {
    const district = sample.district || "未标注片区";
    groups.set(district, [...(groups.get(district) ?? []), sample]);
  });

  return Array.from(groups.entries()).map(([name, group]) => ({
    id: createId("district", [name]),
    name,
    sampleCount: group.length,
    tags: unique(group.flatMap((sample) => sample.realTags), 16),
    audiences: inferAudiences(group),
    playTypes: inferPlayTypes(group),
    risks: inferRisks(group),
    sampleIds: group.map((sample) => sample.id)
  }));
}

function buildPoiTemplateSeeds(samples: RawSample[]): PoiTemplateSeed[] {
  return samples.map((sample) => ({
    id: createId("poi-template", [sample.serialNumber || sample.rowNumber, sample.sampleName]),
    sourceSampleId: sample.id,
    name: sample.sampleName || "未命名样本",
    district: sample.district,
    primaryCategory: sample.primaryCategory,
    sampleType: sample.sampleType,
    attributes: sample.sampleAttributes,
    tags: unique([...sample.realTags, sample.primaryCategory, sample.sampleType], 16),
    confidence: sample.confidence,
    sourceUrl: sample.sourceUrl,
    sourceNote: sample.sourceNote
  }));
}

function buildReviewRuleSeeds(samples: RawSample[]): ReviewRuleSeed[] {
  return samples.map((sample) => ({
    id: createId("review-rule", [sample.serialNumber || sample.rowNumber, sample.sampleName]),
    sourceSampleId: sample.id,
    sourceSampleName: sample.sampleName,
    positiveKeywords: sample.positiveKeywords,
    negativeKeywords: sample.negativeKeywords,
    reviewToneHints: unique([
      ...sample.positiveKeywords.map((keyword) => `突出${keyword}`),
      ...sample.negativeKeywords.map((keyword) => `避雷${keyword}`)
    ])
  }));
}

function matchRule(text: string, keywords: string[]): TrafficRuleFlag {
  const matchedKeywords = keywords.filter((keyword) => text.includes(keyword));

  return {
    matched: matchedKeywords.length > 0,
    keywords: matchedKeywords
  };
}

function buildTrafficRuleSeeds(samples: RawSample[]): TrafficRuleSeed[] {
  return samples.map((sample) => {
    const text = sample.timeTrafficReservationInfo;

    return {
      id: createId("traffic-rule", [sample.serialNumber || sample.rowNumber, sample.sampleName]),
      sourceSampleId: sample.id,
      sourceSampleName: sample.sampleName,
      district: sample.district,
      rawInfo: text,
      parking: matchRule(text, ["停车", "车位", "开车", "自驾"]),
      metro: matchRule(text, ["地铁", "站", "步行", "换乘"]),
      queue: matchRule(text, ["排队", "等位", "取号", "排号"]),
      reservation: matchRule(text, ["预约", "订位", "订座", "门票", "购票"]),
      taxi: matchRule(text, ["打车", "网约车", "出租车"]),
      crowding: matchRule(text, ["拥挤", "人多", "高峰", "周末", "爆满"])
    };
  });
}

const SCENARIO_DEFINITIONS = [
  {
    id: "friends",
    name: "朋友局",
    description: "适合好友结伴、拍照、聊天、聚会和轻社交的本地活动。",
    pattern: /朋友|好友|聚会|社交|拍照|桌游|Live|酒|咖啡|市集/
  },
  {
    id: "family-kids",
    name: "亲子局",
    description: "适合带孩子、家庭周末、遛娃和低风险体验的活动。",
    pattern: /亲子|儿童|孩子|家庭|遛娃|公园|自然|安全/
  },
  {
    id: "elders",
    name: "长辈局",
    description: "适合与父母长辈同行，节奏舒缓、噪音较低、交通清晰的活动。",
    pattern: /长辈|老人|父母|安静|公园|文化|茶|散步/
  },
  {
    id: "rainy-day",
    name: "雨天局",
    description: "适合天气不佳时选择的室内、近地铁和少折返路线。",
    pattern: /室内|商场|展览|影院|剧场|咖啡|书店|雨/
  },
  {
    id: "birthday",
    name: "生日局",
    description: "适合庆生、聚餐、拍照和需要仪式感的多人活动。",
    pattern: /生日|庆生|仪式感|聚餐|蛋糕|拍照|包间|订位/
  },
  {
    id: "visitors",
    name: "外地朋友局",
    description: "适合带外地朋友体验成都气质、片区特色和代表性玩法。",
    pattern: /外地|游客|成都|地标|特色|文化|博物馆|街区/
  },
  {
    id: "low-energy",
    name: "低能量放松局",
    description: "适合不想赶场、低体力消耗、慢节奏恢复能量的活动。",
    pattern: /放松|疗愈|咖啡|茶|书店|散步|公园|按摩|安静|低强度/
  }
] as const;

function buildScenarioSeeds(
  samples: RawSample[],
  poiTemplates: PoiTemplateSeed[]
): ScenarioSeed[] {
  const poiBySampleId = new Map(
    poiTemplates.map((template) => [template.sourceSampleId, template.id])
  );

  return SCENARIO_DEFINITIONS.map((scenario) => {
    const matchedSamples = samples.filter((sample) => scenario.pattern.test(textOf(sample)));

    return {
      id: createId("scenario", [scenario.id]),
      name: scenario.name,
      description: scenario.description,
      matchingTags: unique(matchedSamples.flatMap((sample) => sample.realTags), 18),
      matchingTypes: unique(
        matchedSamples.flatMap((sample) => [sample.sampleType, sample.primaryCategory]),
        18
      ),
      poiTemplateIds: unique(
        matchedSamples
          .map((sample) => poiBySampleId.get(sample.id) ?? "")
          .filter(Boolean),
        60
      ),
      positiveSignals: unique(
        matchedSamples.flatMap((sample) => sample.positiveKeywords),
        18
      ),
      riskSignals: unique(matchedSamples.flatMap((sample) => sample.negativeKeywords), 18)
    };
  });
}

function writeJson(filePath: string, data: unknown) {
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function main() {
  ensureDirectories();

  if (!fs.existsSync(INPUT_FILE)) {
    throw new Error(
      `Excel source file not found: ${path.relative(ROOT_DIR, INPUT_FILE)}. Please place chenghua_samples_cleaned.xlsx under data/raw/.`
    );
  }

  const workbook = readFile(INPUT_FILE, { cellDates: false });
  const sheet = workbook.Sheets[SHEET_NAME];

  if (!sheet) {
    throw new Error(
      `Sheet "${SHEET_NAME}" not found. Available sheets: ${workbook.SheetNames.join(", ")}`
    );
  }

  const headerRow = utils.sheet_to_json<string[]>(sheet, {
    header: 1,
    defval: "",
    blankrows: false
  })[0] ?? [];
  const warnings: string[] = [];
  const normalizedHeaders = headerRow.map((column) => normalizeColumnName(column));
  const missingColumns = REQUIRED_COLUMNS.filter(
    (column) => !normalizedHeaders.includes(normalizeColumnName(column))
  );

  if (missingColumns.length > 0) {
    warnings.push(`Missing columns: ${missingColumns.join(", ")}`);
  }

  const excelRows = utils.sheet_to_json<ExcelRow>(sheet, {
    defval: "",
    raw: false,
    blankrows: false
  });
  const samples = parseRows(excelRows);
  const districts = buildDistrictSeeds(samples);
  const poiTemplates = buildPoiTemplateSeeds(samples);
  const reviewRules = buildReviewRuleSeeds(samples);
  const trafficRules = buildTrafficRuleSeeds(samples);
  const scenarios = buildScenarioSeeds(samples, poiTemplates);

  if (districts.length !== 8) {
    warnings.push(`Expected 8 districts, but generated ${districts.length}.`);
  }

  writeJson(OUTPUT_FILES.rawSamples, samples);
  writeJson(OUTPUT_FILES.districts, districts);
  writeJson(OUTPUT_FILES.poiTemplates, poiTemplates);
  writeJson(OUTPUT_FILES.reviewRules, reviewRules);
  writeJson(OUTPUT_FILES.trafficRules, trafficRules);
  writeJson(OUTPUT_FILES.scenarios, scenarios);

  const generatedFiles = Object.entries(OUTPUT_FILES)
    .filter(([key]) => key !== "report")
    .map(([, filePath]) => path.relative(ROOT_DIR, filePath));

  const report: ImportReport = {
    sourceFile: path.relative(ROOT_DIR, INPUT_FILE),
    sheetName: SHEET_NAME,
    importedRows: samples.length,
    emptyValueCounts: countEmptyValues(samples),
    warnings,
    generatedFiles
  };

  writeJson(OUTPUT_FILES.report, report);

  console.log(`Imported ${samples.length} samples from ${SHEET_NAME}.`);
  console.log(`Generated files:\n${generatedFiles.map((file) => `- ${file}`).join("\n")}`);

  if (warnings.length > 0) {
    console.warn(`Warnings:\n${warnings.map((warning) => `- ${warning}`).join("\n")}`);
  }
}

main();
