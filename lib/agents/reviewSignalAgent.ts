import { getReviews } from "../server/sandboxRepository";
import type { CandidatePoi, PoiReviewSignal } from "./types";

function unique(values: string[], limit = 8) {
  return Array.from(new Set(values.filter(Boolean))).slice(0, limit);
}

function average(values: number[]) {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function computeReviewScore(ratings: number[], positiveCount: number, riskCount: number) {
  const avgRating = average(ratings);
  const signalScore = Math.min(12, positiveCount * 1.2) - Math.min(10, riskCount * 0.8);

  return Math.max(0, Math.min(100, avgRating * 18 + signalScore));
}

export function reviewSignalAgent(candidates: CandidatePoi[]): PoiReviewSignal[] {
  return candidates.map((candidate) => {
    const reviews = getReviews({ poiId: candidate.poi.id });
    const positiveReviews = reviews.filter((review) => review.sentiment === "positive");
    const riskReviews = reviews.filter((review) => review.sentiment !== "positive");
    const highlightSignals = unique(
      reviews.flatMap((review) => review.highlightSignals),
      8
    );
    const riskSignals = unique(reviews.flatMap((review) => review.riskSignals), 8);
    const positiveKeywords = unique(
      positiveReviews.flatMap((review) => review.keywords),
      8
    );
    const negativeKeywords = unique(riskReviews.flatMap((review) => review.riskSignals), 8);
    const representativeReviewTexts = [
      ...positiveReviews.slice(0, 2),
      ...riskReviews.slice(0, 2)
    ].map((review) => review.text);
    const ecology = candidate.poi.environmentalLimits;
    const operational = candidate.poi.agentOperationalRules;
    const factual = candidate.poi.factualReviewSignals;
    const ecologyRisks = [
      ecology?.queueExposure && ecology.queueExposure !== "none"
        ? `排队暴露：${ecology.queueExposure === "outdoor" ? "户外排队，雨天舒适度下降" : ecology.queueExposure === "semi_covered" ? "半室外排队，坏天气要预留耐心" : "有遮挡排队，但饭点仍可能拥挤"}`
        : "",
      ecology?.parkingStress === "extreme" || ecology?.parkingStress === "high"
        ? `停车压力${ecology.parkingStress === "extreme" ? "极高" : "偏高"}，不建议自驾作为默认方案`
        : "",
      ecology?.acousticProfile === "loud" ? "声学环境偏吵，不适合安静聊天局" : "",
      ecology?.weatherSensitive === "high" ? "天气敏感，雨天需要降权" : "",
      ecology?.stationWalkMeters && ecology.stationWalkMeters > 650
        ? `最近站点步行约 ${ecology.stationWalkMeters} 米，带小孩或下雨时会变累`
        : "",
      operational?.reservationCriticality === "high" ? "预约关键度高，临时前往风险大" : ""
    ];
    const ecologyHighlights = [
      ecology?.indoorConnection ? "室内连通，雨天更稳" : "",
      ecology?.seatingComfort === "high" ? "座位舒适度较高，适合聊天停留" : "",
      ecology?.acousticProfile === "quiet" || ecology?.acousticProfile === "private_room" ? "声学环境更安静，适合长辈或低能量局" : "",
      ...(operational?.preferWhen ?? [])
    ];

    return {
      poiId: candidate.poi.id,
      reviewCount: reviews.length,
      highlightSignals: unique([...highlightSignals, ...ecologyHighlights, ...(factual?.pros ?? [])], 8),
      riskSignals: unique([...riskSignals, ...ecologyRisks, ...(factual?.cons ?? []), ...(factual?.hiddenFriction ?? [])], 10),
      positiveKeywords: unique([...positiveKeywords, ...(factual?.pros ?? [])], 8),
      negativeKeywords: unique([...negativeKeywords, ...(factual?.cons ?? []), ...(factual?.hiddenFriction ?? [])], 10),
      representativeReviewTexts,
      reviewScore: computeReviewScore(
        reviews.map((review) => review.rating),
        highlightSignals.length,
        riskSignals.length
      )
    };
  });
}
