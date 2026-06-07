import { agentOrchestrator } from "../lib/agents/agentOrchestrator";

async function main() {
  process.env.LLM_PROVIDER = "mock";
  process.env.LLM_API_KEY = "";
  process.env.LLM_BASE_URL = "";
  process.env.LLM_MODEL = "";

  const result = await agentOrchestrator("下午带 5 岁小朋友出去 4 小时，别太累。", {
    currentDay: "Sunday",
    timeWindow: "afternoon",
    groupSize: 2
  });
  const firstPlan = result.plans[0];
  const firstStop = firstPlan?.stops[0];
  const forbiddenFirstStopTerms = ["咖啡", "小酒馆", "KTV", "K 歌", "足疗", "慢坐", "寄存", "客厅"];

  if (result.intent.scenarioType !== "parent_child") {
    throw new Error(`Expected parent_child, got ${result.intent.scenarioType}`);
  }

  ["kids_activity", "parent_child", "family_restaurant", "nature_education", "indoor_safe_choice"].forEach(
    (group) => {
      if (!result.intent.preferredPlayGroups.includes(group)) {
        throw new Error(`Expected preferredPlayGroups to include ${group}`);
      }
    }
  );

  if (!firstStop) {
    throw new Error("Expected at least one plan stop");
  }

  if (forbiddenFirstStopTerms.some((term) => firstStop.name.includes(term))) {
    throw new Error(`First stop should not be adult leisure: ${firstStop.name}`);
  }

  console.log(
    JSON.stringify(
      {
        scenarioType: result.intent.scenarioType,
        preferredPlayGroups: result.intent.preferredPlayGroups,
        avoidPlayGroups: result.intent.avoidPlayGroups,
        firstPlan: firstPlan.title,
        firstStop,
        childSuitabilityScore: firstPlan.scoreBreakdown.childSuitabilityScore
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Parent-child plan test failed");
  process.exit(1);
});
