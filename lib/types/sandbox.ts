export type RawSample = {
  id: string;
  rowNumber: number;
  serialNumber: string;
  district: string;
  primaryCategory: string;
  sampleName: string;
  sampleType: string;
  sampleAttributes: string[];
  realTags: string[];
  positiveKeywords: string[];
  negativeKeywords: string[];
  timeTrafficReservationInfo: string;
  confidence: string;
  seedTarget: string;
  sourceUrl: string;
  sourceNote: string;
};

export type DistrictSeed = {
  id: string;
  name: string;
  sampleCount: number;
  tags: string[];
  audiences: string[];
  playTypes: string[];
  risks: string[];
  sampleIds: string[];
};

export type PlayTypeSeed = {
  id: string;
  name: string;
  categories: string[];
  tags: string[];
  sampleIds: string[];
};

export type PoiTemplateSeed = {
  id: string;
  sourceSampleId: string;
  name: string;
  district: string;
  primaryCategory: string;
  sampleType: string;
  attributes: string[];
  tags: string[];
  confidence: string;
  sourceUrl: string;
  sourceNote: string;
};

export type ReviewRuleSeed = {
  id: string;
  sourceSampleId: string;
  sourceSampleName: string;
  positiveKeywords: string[];
  negativeKeywords: string[];
  reviewToneHints: string[];
};

export type TrafficRuleFlag = {
  matched: boolean;
  keywords: string[];
};

export type TrafficRuleSeed = {
  id: string;
  sourceSampleId: string;
  sourceSampleName: string;
  district: string;
  rawInfo: string;
  parking: TrafficRuleFlag;
  metro: TrafficRuleFlag;
  queue: TrafficRuleFlag;
  reservation: TrafficRuleFlag;
  taxi: TrafficRuleFlag;
  crowding: TrafficRuleFlag;
};

export type ScenarioSeed = {
  id: string;
  name: string;
  description: string;
  matchingTags: string[];
  matchingTypes: string[];
  poiTemplateIds: string[];
  positiveSignals: string[];
  riskSignals: string[];
};

export type SandboxCrowdLevel = "low" | "medium" | "high";

export type SandboxAvailabilityStatus =
  | "available"
  | "limited"
  | "reservation_required"
  | "sold_out"
  | "closed";

export type GeoPoint = {
  lat: number;
  lng: number;
};

export type SandboxDistrict = {
  id: string;
  name: string;
  center: GeoPoint;
  sampleCount: number;
  heatScore: number;
  tags: string[];
  audiences: string[];
  playTypes: string[];
  risks: string[];
};

export type SandboxPoi = {
  id: string;
  templateId: string;
  sourceSampleId: string;
  name: string;
  district: string;
  location: GeoPoint;
  primaryCategory: string;
  sampleType: string;
  tags: string[];
  attributes: string[];
  popularityScore: number;
  estimatedDurationMinutes: number;
  estimatedCostCny: number;
  crowdLevel: SandboxCrowdLevel;
  availabilityStatus: SandboxAvailabilityStatus;
  bookingRequired: boolean;
  trafficHints: {
    parking: TrafficRuleFlag;
    metro: TrafficRuleFlag;
    queue: TrafficRuleFlag;
    reservation: TrafficRuleFlag;
    taxi: TrafficRuleFlag;
    crowding: TrafficRuleFlag;
  };
  reviewSignals: {
    positiveKeywords: string[];
    negativeKeywords: string[];
  };
  scenarioIds: string[];
  executionHints: {
    canReserve: boolean;
    canBuyTicket: boolean;
    canOrder: boolean;
    canSendMessage: boolean;
    canSetReminder: boolean;
  };
};

export type SandboxScenario = {
  id: string;
  name: string;
  description: string;
  matchingTags: string[];
  matchingTypes: string[];
  poiIds: string[];
};

export type CitySandbox = {
  id: string;
  city: string;
  area: string;
  generatedAt: string;
  source: {
    version: string;
    seedCounts: {
      districts: number;
      poiTemplates: number;
      reviewRules: number;
      trafficRules: number;
      scenarios: number;
    };
  };
  summary: {
    districtCount: number;
    poiCount: number;
    scenarioCount: number;
    highCrowdPoiCount: number;
    reservationRequiredPoiCount: number;
  };
  districts: SandboxDistrict[];
  pois: SandboxPoi[];
  scenarios: SandboxScenario[];
};

export type MockPOI = {
  id: string;
  name: string;
  district: string;
  districtId?: string;
  category: string;
  subCategory?: string;
  subcategory?: string;
  type?: string;
  playGroups: string[];
  scenarioTags?: string[];
  audienceTags?: string[];
  contextTags?: string[];
  tags: string[];
  suitableFor: string[];
  notSuitableFor: string[];
  riskTags?: string[];
  environmentTags?: string[];
  avgCost: number;
  durationMinutes: number;
  durationMins?: number;
  rating: number;
  reviewCount: number;
  popularityScore: number;
  qualityScore: number;
  location: GeoPoint;
  addressHint: string;
  reservationRequired: boolean;
  timeWindowFit?: string[];
  weatherSensitive?: "low" | "medium" | "high";
  ageRange?: string[];
  cuisineType?: string;
  equipmentRequired?: boolean;
  equipmentNotes?: string;
  noiseLevel?: "low" | "medium" | "high";
  energyLevel?: "low" | "medium" | "high";
  groupSizeFit?: string | {
    min?: number;
    max?: number;
  };
  isMainActivity?: boolean;
  isSupportService?: boolean;
  outdoorExposure?: "low" | "medium" | "high";
  hasShade?: boolean;
  restroomNearby?: boolean;
  parkingFriendly?: boolean;
  seatingAvailable?: boolean;
  petFriendly?: boolean;
  notesForAgent?: string[];
  indoorOutdoor: "indoor" | "outdoor" | "mixed";
  crowdLevelBase: SandboxCrowdLevel;
  confidence: string;
  sourceSampleIds: string[];
  coordinate?: {
    x: number;
    y: number;
  };
  nearestStationId?: string;
  walkMinutesToStation?: number;
  nearestRoadId?: string;
  accessibilityLevel?: "high" | "medium" | "low";
  transportTips?: string[];
  environmentalLimits?: {
    hasOutdoorSeating: boolean;
    weatherSensitive: "low" | "medium" | "high";
    acousticProfile: "quiet" | "medium" | "loud" | "private_room";
    seatingComfort: "low" | "medium" | "high";
    stationWalkMeters: number;
    indoorConnection: boolean;
    queueExposure: "covered" | "semi_covered" | "outdoor" | "none";
    parkingStress: "low" | "medium" | "high" | "extreme";
  };
  agentOperationalRules?: {
    rainyDayPriorityScore: number;
    crowdWarningThreshold: string;
    reservationCriticality: "low" | "medium" | "high";
    fallbackPoiIds: string[];
    avoidWhen: string[];
    preferWhen: string[];
  };
  factualReviewSignals?: {
    pros: string[];
    cons: string[];
    hiddenFriction: string[];
  };
};

export type MockReview = {
  id: string;
  poiId: string;
  rating: number;
  userType: string;
  scenario: string;
  sentiment: "positive" | "mixed" | "negative";
  keywords: string[];
  text: string;
  visitTimeType: string;
  riskSignals: string[];
  highlightSignals: string[];
};

export type MockGuide = {
  id: string;
  district: string;
  title: string;
  bestFor: string[];
  timeTips: string[];
  avoidTips: string[];
  routeHints: string[];
  sourceSeedIds: string[];
};

export type MockAvailability = {
  id: string;
  poiId: string;
  weekday: {
    afternoon: string[];
    evening: string[];
  };
  weekend: {
    afternoon: string[];
    evening: string[];
  };
  availableSlots: string[];
  soldOutRisk: "low" | "medium" | "high";
  bookingRequired: boolean;
  fallbackPoiIds: string[];
};

export type MockTrafficEvent = {
  id: string;
  district: string;
  eventType:
    | "parking_pressure"
    | "metro_recommended"
    | "taxi_difficult"
    | "weekend_crowd"
    | "rainy_day_outdoor_penalty"
    | "dinner_queue"
    | "event_dispersal";
  timeWindow: string;
  severity: "low" | "medium" | "high";
  affectedPoiIds: string[];
  message: string;
  mitigation: string;
};

export type GeneratedSandboxReport = {
  cityName?: string;
  districtCount?: number;
  roadCount?: number;
  transitLineCount?: number;
  stationCount?: number;
  poiCount?: number;
  reviewCount?: number;
  guideCount?: number;
  syntheticCity?: boolean;
  syntheticNames?: boolean;
  syntheticTransit?: boolean;
  syntheticRoadNetwork?: boolean;
  syntheticMap?: boolean;
  sourceSamplesUsedAsArchetypes?: boolean;
  realSampleNamesExposedInMockPois?: boolean;
  realDistrictNamesExposed?: boolean;
  mapFilesGenerated?: {
    svg: boolean;
    png: boolean;
  };
  forbiddenNameHits?: Array<{
    file: string;
    name: string;
  }>;
  generatedAt: string;
  sourceSeeds: {
    districts: number;
    poiTemplates: number;
    reviewRules: number;
    trafficRules: number;
    scenarios: number;
  };
  generatedCounts: {
    pois: number;
    reviews: number;
    guides: number;
    availability: number;
    trafficEvents: number;
  };
  districtPoiCounts: Record<string, number>;
  warnings: string[];
  degradedFields: string[];
};

export type SyntheticCityDistrict = {
  id: string;
  name: string;
  englishName: string;
  role: string;
  vibe: string;
  centerPoint: {
    x: number;
    y: number;
  };
  boundary: Array<{
    x: number;
    y: number;
  }>;
  adjacentDistricts: string[];
  mobilityProfile: string;
  trafficPressureProfile: string;
  recommendedTransitModes: string[];
  urbanPlanningProfile?: {
    planningType: string;
    spatialCharacteristics: string;
    socialFunction: string;
    mobilityRole: string;
    environmentalTags: string[];
    agentReasoningHints: string[];
  };
};

export type MockTransitLine = {
  id: string;
  name: string;
  chineseName: string;
  color: string;
  stations: string[];
  pathPoints: Array<{
    x: number;
    y: number;
  }>;
  headwayMinutes: number;
  serviceHours: string;
  role: string;
};

export type MockTransitStation = {
  id: string;
  name: string;
  chineseName: string;
  district: string;
  coordinate: {
    x: number;
    y: number;
  };
  lineIds: string[];
  isInterchange: boolean;
  nearPoiIds: string[];
  entryHints: string[];
  crowdProfile: string;
};

export type MockRoad = {
  id: string;
  name: string;
  chineseName: string;
  type: "arterial" | "collector" | "pedestrian" | "connector" | "ring";
  fromDistrict: string;
  toDistrict: string;
  pathPoints: Array<{
    x: number;
    y: number;
  }>;
  congestionBase: "low" | "medium" | "high";
  peakMultiplier: number;
  notes: string;
};

export type MockRouteMatrixEntry = {
  fromDistrict: string;
  toDistrict: string;
  mode: "metro" | "taxi" | "walking" | "mixed" | "bus";
  estimatedMinutes: number;
  reliability: "low" | "medium" | "high";
  notes: string;
  weekdayModifier: number;
  weekendModifier: number;
  eveningModifier: number;
  rainyDayModifier: number;
  topologyEdgeIds?: string[];
};

export type WeightedTopologyNode = {
  id: string;
  type: "station" | "district" | "poi_cluster" | "road_junction";
  districtId: string;
  name: string;
  isInterchange?: boolean;
  mobilityRole: string;
};

export type WeightedTopologyEdge = {
  id: string;
  from: string;
  to: string;
  transitType: "metro" | "walking" | "taxi" | "mixed";
  baseDurationMins: number;
  reliability: number;
  dynamicMultipliers: {
    weekdayMorningPeak: number;
    weekdayEveningPeak: number;
    sunnyWeekendAfternoon: number;
    rainyWeekendAfternoon: number;
    eventDispersal: number;
  };
  riskNotes: string[];
  modeSuitability: string[];
};

export type MockWeightedTopology = {
  cityName: string;
  generatedAt: string;
  nodes: WeightedTopologyNode[];
  edges: WeightedTopologyEdge[];
};

export type MockCityMap = {
  cityName: string;
  viewBox: string;
  districts: SyntheticCityDistrict[];
  transitLines: MockTransitLine[];
  transitStations: MockTransitStation[];
  roads: MockRoad[];
  representativePoiIds: string[];
  assets: {
    svg: string;
    png?: string;
  };
};

export type SandboxApiMeta = {
  count: number;
  source: "local_sandbox";
  generatedAt: string;
};

export type SandboxApiSuccess<T> = {
  ok: true;
  data: T;
  meta: SandboxApiMeta;
};

export type SandboxApiError = {
  ok: false;
  error: string;
};

export type SandboxApiResponse<T> = SandboxApiSuccess<T> | SandboxApiError;

export type PoiFilters = {
  district?: string;
  category?: string;
  playGroup?: string;
  suitableFor?: string;
  q?: string;
};

export type ReviewFilters = {
  poiId?: string;
  sentiment?: MockReview["sentiment"];
  scenario?: string;
  userType?: string;
};

export type GuideFilters = {
  district?: string;
  bestFor?: string;
};

export type AvailabilityFilters = {
  poiId?: string;
  timeType?: string;
  availableOnly?: boolean;
};

export type TrafficEventFilters = {
  district?: string;
  eventType?: MockTrafficEvent["eventType"];
  severity?: MockTrafficEvent["severity"];
};
