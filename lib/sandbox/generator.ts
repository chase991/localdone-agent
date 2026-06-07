import type {
  CitySandbox,
  DistrictSeed,
  PoiTemplateSeed,
  ReviewRuleSeed,
  SandboxAvailabilityStatus,
  SandboxCrowdLevel,
  SandboxDistrict,
  SandboxPoi,
  SandboxScenario,
  ScenarioSeed,
  TrafficRuleSeed
} from "../types/sandbox";

export type GenerateCitySandboxInput = {
  city?: string;
  area?: string;
  generatedAt?: string;
  districts: DistrictSeed[];
  poiTemplates: PoiTemplateSeed[];
  reviewRules: ReviewRuleSeed[];
  trafficRules: TrafficRuleSeed[];
  scenarios: ScenarioSeed[];
};

const DISTRICT_CENTERS: Record<string, { lat: number; lng: number }> = {
  "东郊记忆—二仙桥": { lat: 30.6785, lng: 104.1258 },
  "建设路—电子科大": { lat: 30.6762, lng: 104.1066 },
  "万象城—双桥子": { lat: 30.6469, lng: 104.1128 },
  "动物园—昭觉寺": { lat: 30.7139, lng: 104.1048 },
  "杉板桥—理工大学": { lat: 30.6691, lng: 104.1468 },
  "龙潭寺—北湖": { lat: 30.7068, lng: 104.1859 },
  "猛追湾—新华公园": { lat: 30.6622, lng: 104.0964 },
  "熊猫基地—白莲池": { lat: 30.7389, lng: 104.1472 }
};

function hashString(value: string) {
  let hash = 2166136261;

  for (const char of value) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function seededNumber(seed: string, min: number, max: number) {
  const ratio = hashString(seed) / 0xffffffff;
  return Math.round(min + ratio * (max - min));
}

function seededOffset(seed: string, scale = 0.012) {
  return (hashString(seed) / 0xffffffff - 0.5) * scale;
}

function includesAny(text: string, keywords: string[]) {
  return keywords.some((keyword) => text.includes(keyword));
}

function textOf(template: PoiTemplateSeed) {
  return [
    template.name,
    template.district,
    template.primaryCategory,
    template.sampleType,
    ...template.attributes,
    ...template.tags
  ].join(" ");
}

function inferDurationMinutes(template: PoiTemplateSeed) {
  const text = textOf(template);

  if (includesAny(text, ["公园", "绿道", "商圈", "街区", "园区"])) {
    return seededNumber(template.id, 90, 180);
  }

  if (includesAny(text, ["演出", "Live", "电影", "KTV", "密室", "桌游"])) {
    return seededNumber(template.id, 120, 210);
  }

  if (includesAny(text, ["餐厅", "火锅", "茶馆", "咖啡", "甜品"])) {
    return seededNumber(template.id, 60, 120);
  }

  return seededNumber(template.id, 60, 150);
}

function inferCostCny(template: PoiTemplateSeed) {
  const text = textOf(template);

  if (includesAny(text, ["公园", "绿道", "街区", "园区", "书店"])) {
    return seededNumber(template.id, 0, 60);
  }

  if (includesAny(text, ["演出", "Live", "KTV", "密室", "电玩", "儿童乐园"])) {
    return seededNumber(template.id, 80, 260);
  }

  if (includesAny(text, ["餐厅", "火锅", "韩", "甜品", "咖啡", "茶"])) {
    return seededNumber(template.id, 35, 180);
  }

  return seededNumber(template.id, 30, 160);
}

function inferCrowdLevel(template: PoiTemplateSeed, trafficRule?: TrafficRuleSeed): SandboxCrowdLevel {
  const text = `${textOf(template)} ${trafficRule?.rawInfo ?? ""}`;

  if (
    trafficRule?.crowding.matched ||
    includesAny(text, ["人多", "拥挤", "排队", "爆满", "热门", "周末"])
  ) {
    return "high";
  }

  if (includesAny(text, ["商场", "餐厅", "咖啡", "展览", "影院", "茶馆"])) {
    return "medium";
  }

  return "low";
}

function inferAvailability(
  template: PoiTemplateSeed,
  trafficRule: TrafficRuleSeed | undefined,
  crowdLevel: SandboxCrowdLevel
): SandboxAvailabilityStatus {
  const text = `${textOf(template)} ${trafficRule?.rawInfo ?? ""}`;

  if (includesAny(text, ["闭店", "暂停", "不可预约"])) {
    return "closed";
  }

  if (trafficRule?.reservation.matched || includesAny(text, ["预约", "订位", "门票", "购票"])) {
    return seededNumber(template.id, 0, 10) > 7 ? "limited" : "reservation_required";
  }

  if (crowdLevel === "high") {
    return seededNumber(template.id, 0, 10) > 8 ? "sold_out" : "limited";
  }

  return "available";
}

function buildExecutionHints(
  template: PoiTemplateSeed,
  availabilityStatus: SandboxAvailabilityStatus,
  trafficRule?: TrafficRuleSeed
) {
  const text = `${textOf(template)} ${trafficRule?.rawInfo ?? ""}`;
  const canBuyTicket = includesAny(text, ["门票", "购票", "演出", "电影", "展览", "Live"]);
  const canReserve =
    availabilityStatus === "reservation_required" ||
    availabilityStatus === "limited" ||
    includesAny(text, ["预约", "订位", "订座", "排号"]);

  return {
    canReserve,
    canBuyTicket,
    canOrder: includesAny(text, ["餐厅", "咖啡", "茶", "甜品", "火锅", "外卖"]),
    canSendMessage: true,
    canSetReminder: canReserve || canBuyTicket || includesAny(text, ["档期", "排期", "开放"])
  };
}

function buildDistricts(seeds: DistrictSeed[]): SandboxDistrict[] {
  return seeds.map((seed) => {
    const center = DISTRICT_CENTERS[seed.name] ?? {
      lat: 30.67 + seededOffset(seed.id, 0.08),
      lng: 104.12 + seededOffset(`${seed.id}-lng`, 0.08)
    };

    return {
      id: seed.id,
      name: seed.name,
      center,
      sampleCount: seed.sampleCount,
      heatScore: Math.min(100, 40 + seed.sampleCount * 4 + seed.risks.length * 3),
      tags: seed.tags,
      audiences: seed.audiences,
      playTypes: seed.playTypes,
      risks: seed.risks
    };
  });
}

function buildPois(input: GenerateCitySandboxInput, districts: SandboxDistrict[]): SandboxPoi[] {
  const districtByName = new Map(districts.map((district) => [district.name, district]));
  const reviewBySampleId = new Map(
    input.reviewRules.map((rule) => [rule.sourceSampleId, rule])
  );
  const trafficBySampleId = new Map(
    input.trafficRules.map((rule) => [rule.sourceSampleId, rule])
  );
  const scenarioIdsByTemplateId = new Map<string, string[]>();

  input.scenarios.forEach((scenario) => {
    scenario.poiTemplateIds.forEach((templateId) => {
      scenarioIdsByTemplateId.set(templateId, [
        ...(scenarioIdsByTemplateId.get(templateId) ?? []),
        scenario.id
      ]);
    });
  });

  return input.poiTemplates.map((template) => {
    const district = districtByName.get(template.district);
    const trafficRule = trafficBySampleId.get(template.sourceSampleId);
    const reviewRule = reviewBySampleId.get(template.sourceSampleId);
    const crowdLevel = inferCrowdLevel(template, trafficRule);
    const availabilityStatus = inferAvailability(template, trafficRule, crowdLevel);

    return {
      id: template.id.replace("poi-template", "sandbox-poi"),
      templateId: template.id,
      sourceSampleId: template.sourceSampleId,
      name: template.name,
      district: template.district,
      location: {
        lat: Number(((district?.center.lat ?? 30.67) + seededOffset(template.id)).toFixed(6)),
        lng: Number(((district?.center.lng ?? 104.12) + seededOffset(`${template.id}-lng`)).toFixed(6))
      },
      primaryCategory: template.primaryCategory,
      sampleType: template.sampleType,
      tags: template.tags,
      attributes: template.attributes,
      popularityScore: seededNumber(template.id, 55, 98),
      estimatedDurationMinutes: inferDurationMinutes(template),
      estimatedCostCny: inferCostCny(template),
      crowdLevel,
      availabilityStatus,
      bookingRequired:
        availabilityStatus === "reservation_required" || availabilityStatus === "limited",
      trafficHints: {
        parking: trafficRule?.parking ?? { matched: false, keywords: [] },
        metro: trafficRule?.metro ?? { matched: false, keywords: [] },
        queue: trafficRule?.queue ?? { matched: false, keywords: [] },
        reservation: trafficRule?.reservation ?? { matched: false, keywords: [] },
        taxi: trafficRule?.taxi ?? { matched: false, keywords: [] },
        crowding: trafficRule?.crowding ?? { matched: false, keywords: [] }
      },
      reviewSignals: {
        positiveKeywords: reviewRule?.positiveKeywords ?? [],
        negativeKeywords: reviewRule?.negativeKeywords ?? []
      },
      scenarioIds: scenarioIdsByTemplateId.get(template.id) ?? [],
      executionHints: buildExecutionHints(template, availabilityStatus, trafficRule)
    };
  });
}

function buildScenarios(seeds: ScenarioSeed[], pois: SandboxPoi[]): SandboxScenario[] {
  const poiIdsByTemplateId = new Map(pois.map((poi) => [poi.templateId, poi.id]));

  return seeds.map((seed) => ({
    id: seed.id,
    name: seed.name,
    description: seed.description,
    matchingTags: seed.matchingTags,
    matchingTypes: seed.matchingTypes,
    poiIds: seed.poiTemplateIds
      .map((templateId) => poiIdsByTemplateId.get(templateId))
      .filter((poiId): poiId is string => Boolean(poiId))
  }));
}

export function generateCitySandbox(input: GenerateCitySandboxInput): CitySandbox {
  const districts = buildDistricts(input.districts);
  const pois = buildPois(input, districts);
  const scenarios = buildScenarios(input.scenarios, pois);

  return {
    id: "city-sandbox-chengdu-chenghua",
    city: input.city ?? "成都",
    area: input.area ?? "成华区",
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    source: {
      version: "city-sandbox-v1",
      seedCounts: {
        districts: input.districts.length,
        poiTemplates: input.poiTemplates.length,
        reviewRules: input.reviewRules.length,
        trafficRules: input.trafficRules.length,
        scenarios: input.scenarios.length
      }
    },
    summary: {
      districtCount: districts.length,
      poiCount: pois.length,
      scenarioCount: scenarios.length,
      highCrowdPoiCount: pois.filter((poi) => poi.crowdLevel === "high").length,
      reservationRequiredPoiCount: pois.filter((poi) => poi.bookingRequired).length
    },
    districts,
    pois,
    scenarios
  };
}
