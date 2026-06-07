import type { MoodIntent } from "../agents/types";

export const SCORING_CONFIG_VERSION = "scoring-v2-supervised-explicit";

export type ScoringWeights = {
  intentFitScore: number;
  scenarioFitScore: number;
  mobilityScore: number;
  reviewSignalScore: number;
  executionReadinessScore: number;
  comfortScore: number;
  noveltyScore: number;
};

export type ScoringProfileName = "base" | "parent_child" | "rainy_indoor" | "low_energy" | "friends";

export type ScoringProfile = {
  name: ScoringProfileName;
  weights: ScoringWeights;
  riskPenaltyScale: number;
  notes: string[];
};

export const BASE_SCORING_WEIGHTS: ScoringWeights = {
  intentFitScore: 0.25,
  scenarioFitScore: 0.18,
  mobilityScore: 0.15,
  reviewSignalScore: 0.15,
  executionReadinessScore: 0.12,
  comfortScore: 0.1,
  noveltyScore: 0.05
};

export const SCORING_PROFILES: Record<ScoringProfileName, ScoringProfile> = {
  base: {
    name: "base",
    weights: BASE_SCORING_WEIGHTS,
    riskPenaltyScale: 1,
    notes: ["通用本地生活规划评分。"]
  },
  parent_child: {
    name: "parent_child",
    weights: {
      intentFitScore: 0.18,
      scenarioFitScore: 0.28,
      mobilityScore: 0.2,
      reviewSignalScore: 0.08,
      executionReadinessScore: 0.08,
      comfortScore: 0.16,
      noveltyScore: 0.02
    },
    riskPenaltyScale: 1.35,
    notes: ["亲子出行提高舒适度、可达性和场景匹配，降低新奇感权重。"]
  },
  rainy_indoor: {
    name: "rainy_indoor",
    weights: {
      intentFitScore: 0.22,
      scenarioFitScore: 0.2,
      mobilityScore: 0.18,
      reviewSignalScore: 0.13,
      executionReadinessScore: 0.12,
      comfortScore: 0.13,
      noveltyScore: 0.02
    },
    riskPenaltyScale: 1.15,
    notes: ["雨天提高室内连通、轨道可达和天气敏感惩罚。"]
  },
  low_energy: {
    name: "low_energy",
    weights: {
      intentFitScore: 0.23,
      scenarioFitScore: 0.2,
      mobilityScore: 0.18,
      reviewSignalScore: 0.12,
      executionReadinessScore: 0.12,
      comfortScore: 0.13,
      noveltyScore: 0.02
    },
    riskPenaltyScale: 1.12,
    notes: ["低能量提高少转场、少步行和坐得住的权重。"]
  },
  friends: {
    name: "friends",
    weights: {
      intentFitScore: 0.25,
      scenarioFitScore: 0.16,
      mobilityScore: 0.13,
      reviewSignalScore: 0.18,
      executionReadinessScore: 0.11,
      comfortScore: 0.09,
      noveltyScore: 0.08
    },
    riskPenaltyScale: 1.05,
    notes: ["朋友局提高评价信号和新奇感，但仍保留预算、排队和冷场风险控制。"]
  }
};

export function resolveScoringProfile(intent: MoodIntent): ScoringProfile {
  if (
    intent.scenarioType === "parent_child" ||
    intent.scenarioType === "family_kids" ||
    intent.groupType === "adult_with_child" ||
    intent.childAgeRange
  ) {
    return SCORING_PROFILES.parent_child;
  }

  if (intent.mood.includes("rainy_day") || intent.constraints.includes("优先室内")) {
    return SCORING_PROFILES.rainy_indoor;
  }

  if (intent.scenarioType === "low_energy" || intent.energyLevel === "low") {
    return SCORING_PROFILES.low_energy;
  }

  if (intent.scenarioType === "friends") {
    return SCORING_PROFILES.friends;
  }

  return SCORING_PROFILES.base;
}

export function calculateWeightedScore(
  scores: ScoringWeights & { riskPenalty: number },
  profile: ScoringProfile
) {
  const { weights } = profile;

  return (
    scores.intentFitScore * weights.intentFitScore +
    scores.scenarioFitScore * weights.scenarioFitScore +
    scores.mobilityScore * weights.mobilityScore +
    scores.reviewSignalScore * weights.reviewSignalScore +
    scores.executionReadinessScore * weights.executionReadinessScore +
    scores.comfortScore * weights.comfortScore +
    scores.noveltyScore * weights.noveltyScore -
    scores.riskPenalty
  );
}
