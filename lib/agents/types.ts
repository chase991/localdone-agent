import type {
  MockAvailability,
  MockPOI,
  MockTrafficEvent
} from "../types/sandbox";
import type { AvailabilityContext } from "../availability/availabilityService";
import type { MapRouteContext } from "../maps/types";
import type { WeatherContext } from "../weather/types";

export type PlanContext = {
  currentDay?: string;
  timeWindow?: "morning" | "afternoon" | "late_afternoon" | "evening" | "night" | "afternoon_to_evening" | "morning_to_evening" | "custom" | string;
  timePreference?: "morning" | "afternoon" | "late_afternoon" | "evening" | "night" | "afternoon_to_evening" | "morning_to_evening" | "custom" | string;
  customStartTime?: string;
  customEndTime?: string;
  weather?: string;
  temperature?: number;
  budget?: "low" | "medium" | "high" | string;
  budgetPreference?: "unlimited" | "0-50" | "50-100" | "100-200" | "200+" | "custom" | "不限" | "省钱" | "中等" | "不设限" | "none" | "saving" | "medium" | "high" | string;
  budgetMaxPerPerson?: number;
  foodPreference?: string[] | string;
  foodAvoidance?: string[];
  customFoodAvoidance?: string;
  ageGroup?: "unknown" | "adult" | "minor" | "child" | "elder" | string;
  hasMinor?: boolean;
  hasChild?: boolean;
  hasElder?: boolean;
  hasPet?: boolean;
  mobilityPreference?: "any" | "metro" | "taxi" | "drive" | "short_walk" | string;
  districtPreference?: string;
  groupSize?: number;
  durationHours?: number;
  memoryHints?: string[];
};

export type ScenarioType =
  | "friends"
  | "couple"
  | "parent_child"
  | "family_kids"
  | "elder_family"
  | "solo"
  | "group_party"
  | "traveler"
  | "low_energy";

export type MoodType =
  | "want_fun"
  | "avoid_awkward"
  | "relax"
  | "safe_choice"
  | "culture"
  | "sports"
  | "rainy_day"
  | "birthday";

export type BudgetLevel = "low" | "medium" | "high" | "unknown";
export type EnergyLevel = "low" | "medium" | "high";
export type TimePreference = "morning" | "afternoon" | "late_afternoon" | "evening" | "night" | "afternoon_to_evening" | "morning_to_evening" | "custom" | "unknown";
export type AgeGroup = "minor" | "adult" | "unknown" | "child" | "elder";

export type ExplicitActivityIntent = {
  activityType: string;
  requiredPlayGroups: string[];
  requiredSubCategories: string[];
  strength: "hard" | "soft";
};

export type AfterMealIntent = {
  meal: "dinner" | "lunch" | "unknown";
  alreadyEaten: boolean;
  preferredActivityStyle: "walk" | "mall" | "park" | "relax" | "light_social" | "unknown";
};


export type MealThenLeisureIntent = {
  meal: "dinner" | "lunch" | "unknown";
  shouldArrangeMeal: boolean;
  afterMealActivity: "walk" | "mall" | "park" | "tea" | "light_social" | "unknown";
};

export type OutdoorActivityIntent = {
  isOutdoorLeisure: boolean;
  preferredSubCategories: string[];
  companions: string[];
  needsLowIntensity: boolean;
  shouldIncludeDinner: boolean;
  timePreference: "morning_to_evening" | "daytime" | "unknown";
};

export type MoodIntent = {
  rawQuery: string;
  scenarioType: ScenarioType;
  groupType?: "adult_with_child" | "friends_group" | "couple" | "solo" | "family_elder" | "visitor_group";
  childAgeRange?: "toddler" | "preschool" | "school_age" | "unknown";
  durationHours?: number;
  mood: MoodType[];
  budgetLevel: BudgetLevel;
  budgetPreference?: PlanContext["budgetPreference"];
  budgetMaxPerPerson?: number;
  foodPreference?: PlanContext["foodPreference"];
  foodAvoidance?: string[];
  customFoodAvoidance?: string;
  ageGroup?: AgeGroup;
  hasMinor?: boolean;
  hasChild?: boolean;
  hasElder?: boolean;
  hasPet?: boolean;
  mobilityPreference?: PlanContext["mobilityPreference"];
  customStartTime?: string;
  customEndTime?: string;
  weather?: string;
  temperature?: number;
  mealWindow?: "lunch" | "dinner" | "none";
  noMeal?: boolean;
  energyLevel: EnergyLevel;
  timePreference: TimePreference;
  constraints: string[];
  preferredPlayGroups: string[];
  avoidPlayGroups?: string[];
  explicitActivityIntent?: ExplicitActivityIntent;
  afterMealIntent?: AfterMealIntent;
  mealThenLeisureIntent?: MealThenLeisureIntent;
  outdoorActivityIntent?: OutdoorActivityIntent;
  districtPreference?: string;
  groupSize?: number;
  memoryHints?: string[];
  appliedMemoryHints?: string[];
};

export type CandidatePoi = {
  poi: MockPOI;
  searchScore: number;
  matchedReasons: string[];
};

export type PoiReviewSignal = {
  poiId: string;
  reviewCount: number;
  highlightSignals: string[];
  riskSignals: string[];
  positiveKeywords: string[];
  negativeKeywords: string[];
  representativeReviewTexts: string[];
  reviewScore: number;
};

export type ScoreBreakdown = {
  intentFitScore: number;
  scenarioFitScore: number;
  mobilityScore: number;
  reviewSignalScore: number;
  executionReadinessScore: number;
  comfortScore: number;
  childSuitabilityScore?: number;
  riskPenalty: number;
  noveltyScore: number;
  totalScore: number;
  scoringConfigVersion: string;
  scoringProfile: string;
  appliedWeights: Record<string, number>;
  reviewScore: number;
  executionScore: number;
  routeCoherenceScore: number;
};

export type EvaluatedPoi = CandidatePoi & {
  reviewSignal: PoiReviewSignal;
  availability?: MockAvailability;
  mapContext?: MapRouteContext;
  weatherContext?: WeatherContext;
  availabilityContext?: AvailabilityContext;
  contextSignals?: string[];
  trafficEvents: MockTrafficEvent[];
  scoreBreakdown: ScoreBreakdown;
};

export type PlanStop = {
  poiId: string;
  name: string;
  type: string;
  district: string;
  suggestedTime: string;
  rating?: number;
  reviewCount?: number;
  whyHere: string;
  reviewSignals: string[];
  riskTips: string[];
  contextSignals?: string[];
  contextPayload?: {
    map?: MapRouteContext;
    weather?: WeatherContext;
    availability?: AvailabilityContext;
  };
  executionHint: string;
};

export type ExecutionAction = {
  type: "reserve" | "buy_ticket" | "send_message" | "set_reminder" | "check_availability";
  target: string;
  status: "mock_ready";
};

export type ActivityPlan = {
  planId: string;
  title: string;
  summary: string;
  bestFor: string[];
  estimatedCostPerPerson: number;
  estimatedDurationMinutes: number;
  stops: PlanStop[];
  whyThisPlan: string[];
  riskWarnings: string[];
  fallbacks: string[];
  executionActions: ExecutionAction[];
  scoreBreakdown: ScoreBreakdown;
};

export type AgentTraceStep = {
  id: string;
  agent: string;
  title: string;
  status: "completed" | "fallback" | "skipped" | "failed";
  inputSummary: string;
  outputSummary: string;
  evidence?: string[];
  durationMs?: number;
};

export type PlanCritique = {
  planId: string;
  strengths: string[];
  weaknesses: string[];
  adjustmentSuggestions: string[];
  finalVerdict: string;
};

export type PlanSupervisorReview = {
  planId: string;
  approved: boolean;
  supervisorScore: number;
  strengths: string[];
  issues: string[];
  requiredAdjustments: string[];
  finalVerdict: string;
};

export type PlanSupervisorResult = {
  llmUsed: boolean;
  provider: string;
  supervisorSummary: string;
  planReviews: PlanSupervisorReview[];
  globalIssues: string[];
  rerankSuggestions: string[];
};

export type PlanQualityGateDebug = {
  checked: true;
  violations: Array<{
    code: string;
    severity: "blocker" | "warning";
    message: string;
    stopId?: string;
    planId?: string;
  }>;
  repaired: boolean;
  droppedPlanIds: string[];
};

export type PlanPerformanceDebug = {
  totalMs: number;
  intentMs: number;
  candidateMs: number;
  scoringMs: number;
  routeMs: number;
  supervisorMs: number;
  llmCalls: number;
  usedTimeoutFallbacks: string[];
};

export type PlanDebug = {
  candidatePoiCount: number;
  usedAgents: string[];
  llmUsed: boolean;
  llmProvider: string;
  llmModel?: string;
  llmFallbackReason?: string;
  orchestrationMode: "multi_agent_trace";
  scoringFormulaVersion?: string;
  supervisorMode?: "llm" | "rules_fallback";
  llmIntentUsed?: boolean;
  llmSupervisorUsed?: boolean;
  qualityGate?: PlanQualityGateDebug;
  appliedMemoryHints?: string[];
  plannerMemory?: {
    recentFeedbackCount: number;
    learnedRules: string[];
    riskyPatterns: string[];
    suggestedTestCases: string[];
    summarizerMode: "llm" | "rules_fallback";
  };
  performance?: PlanPerformanceDebug;
};

export type PlanOrchestrationResult = {
  intent: MoodIntent;
  plans: ActivityPlan[];
  agentTrace: AgentTraceStep[];
  critiques: PlanCritique[];
  supervisor: PlanSupervisorResult;
  debug: PlanDebug;
};

export type PlanRequestBody = {
  query?: string;
  context?: PlanContext;
};
