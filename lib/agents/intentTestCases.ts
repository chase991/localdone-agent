import type { ScenarioType } from "./types";

export const intentTestCases: Array<{
  query: string;
  expectedScenarioType: ScenarioType;
  expectedPreferredPlayGroups?: string[];
  expectedAvoidPlayGroups?: string[];
  firstRecommendationCannotInclude?: string[];
  note: string;
}> = [
  {
    query: "下午带 5 岁小朋友出去 4 小时，别太累。",
    expectedScenarioType: "parent_child",
    expectedPreferredPlayGroups: [
      "kids_activity",
      "parent_child",
      "family_restaurant",
      "nature_education",
      "indoor_safe_choice"
    ],
    expectedAvoidPlayGroups: ["high_noise", "nightlife", "bar", "livehouse", "long_walk"],
    firstRecommendationCannotInclude: ["咖啡", "小酒馆", "KTV", "K 歌", "足疗", "慢坐", "寄存"],
    note: "小朋友和年龄信号必须优先识别为亲子，而不是 friends；玩法组应包含 kids_activity / parent_child / family_restaurant / nature_education / indoor_safe_choice。"
  },
  {
    query: "今天周日，想和好朋友找个地方玩玩，别太贵，别冷场。",
    expectedScenarioType: "friends",
    note: "好朋友是明确朋友局表达。"
  },
  {
    query: "今天下雨，想找个不踩雷的室内安排。",
    expectedScenarioType: "friends",
    note: "无同行信息时保留默认场景，但 mood 应包含 rainy_day / safe_choice。"
  },
  {
    query: "今天不想折腾，只想安静坐坐。",
    expectedScenarioType: "low_energy",
    note: "低体力和安静坐坐应进入 low_energy，不应推荐高噪音或高转场方案。"
  }
];
