export type UserIntent = {
  rawText: string;
  city?: string;
  people?: string;
  timeWindow?: string;
  budgetCny?: number;
  preferences?: string[];
};

export type ActivityPlan = {
  id: string;
  title: string;
  summary: string;
  estimatedCostCny: number;
  steps: ActivityStep[];
};

export type ActivityStep = {
  id: string;
  title: string;
  startsAt?: string;
  location?: string;
  actionRequired?: string;
};

export type {
  GeneratedSandboxReport,
  DistrictSeed,
  AvailabilityFilters,
  GuideFilters,
  MockCityMap,
  MockRoad,
  MockRouteMatrixEntry,
  MockTransitLine,
  MockTransitStation,
  MockAvailability,
  MockGuide,
  MockPOI,
  MockReview,
  MockTrafficEvent,
  PlayTypeSeed,
  PoiFilters,
  PoiTemplateSeed,
  RawSample,
  ReviewRuleSeed,
  ReviewFilters,
  SandboxApiError,
  SandboxApiMeta,
  SandboxApiResponse,
  SandboxApiSuccess,
  ScenarioSeed,
  SyntheticCityDistrict,
  TrafficRuleFlag,
  TrafficRuleSeed,
  TrafficEventFilters
} from "./sandbox";
