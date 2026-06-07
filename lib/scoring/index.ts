export type ScoreBreakdown = {
  interest: number;
  distance: number;
  budget: number;
  availability: number;
  crowding: number;
};

export const calculatePlanScore = (score: ScoreBreakdown) => {
  return (
    score.interest * 0.35 +
    score.distance * 0.2 +
    score.budget * 0.15 +
    score.availability * 0.2 +
    score.crowding * 0.1
  );
};
