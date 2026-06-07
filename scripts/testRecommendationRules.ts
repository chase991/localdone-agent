import { agentOrchestrator } from "../lib/agents/agentOrchestrator";

function containsAny(text: string, terms: string[]) {
  return terms.some((term) => text.includes(term));
}

async function runCase(query: string, context: Record<string, unknown> = {}) {
  process.env.LLM_PROVIDER = "mock";
  process.env.LLM_API_KEY = "";
  process.env.LLM_BASE_URL = "";
  process.env.LLM_MODEL = "";

  return agentOrchestrator(query, {
    currentDay: "Sunday",
    timeWindow: "afternoon",
    groupSize: 4,
    ...context
  });
}

async function main() {
  const friends = await runCase("今天周日，想和好朋友找个地方玩玩，别太贵，别冷场。", {
    budgetPreference: "省钱",
    ageGroup: "adult"
  });
  const firstFriendsText = JSON.stringify(friends.plans[0]?.stops ?? []);
  if (containsAny(firstFriendsText, ["亲子会所", "儿童", "童趣", "小朋友"])) {
    throw new Error("Friends first plan should not contain child-centered POIs");
  }

  const parentChild = await runCase("下午带 5 岁小朋友出去 4 小时，别太累。", {
    ageGroup: "minor",
    hasMinor: true
  });
  const firstChildText = JSON.stringify(parentChild.plans[0]?.stops ?? []);
  if (!containsAny(firstChildText, ["亲子", "童趣", "家庭", "自然", "儿童", "孩子"])) {
    throw new Error("Parent-child first plan should contain family/child/nature signals");
  }

  const dinner = await runCase("今天晚上和朋友吃饭再找个地方放松一下。", {
    timeWindow: "evening",
    foodPreference: "正餐优先",
    ageGroup: "adult"
  });
  const dinnerFirstStop = dinner.plans[0]?.stops[0];
  if (!dinnerFirstStop || !containsAny(`${dinnerFirstStop.name} ${dinnerFirstStop.type}`, ["餐", "食", "饭", "甜品"])) {
    throw new Error(`Dinner first stop should be restaurant-like, got ${dinnerFirstStop?.name}`);
  }
  if (containsAny(dinnerFirstStop.name, ["足疗", "按摩", "慢坐", "客厅"])) {
    throw new Error("Dinner first stop should not be rest/lounge/massage");
  }

  const quiet = await runCase("今天不想折腾，只想安静坐坐。", {
    ageGroup: "adult"
  });
  const quietText = JSON.stringify(quiet.plans.flatMap((plan) => plan.stops));
  if (containsAny(quietText, ["剧本", "密室", "篮球", "羽毛球", "飞盘", "小酒馆"])) {
    throw new Error("Low-energy quiet scenario should not recommend high-intensity venues");
  }

  const sports = await runCase("想打羽毛球或者运动一下。", {
    ageGroup: "adult"
  });
  const sportsText = JSON.stringify(sports.plans[0]?.stops ?? []);
  if (!containsAny(sportsText, ["羽毛球", "运动", "健身", "球馆", "篮球", "攀岩", "飞盘"])) {
    throw new Error("Sports scenario should recommend sports_active venues");
  }
  if (containsAny(sportsText, ["电竞", "网吧", "开黑"])) {
    throw new Error("Sports scenario should not treat esports as sports_active");
  }

  const swimming = await runCase("想去游泳", { ageGroup: "adult" });
  const swimmingText = JSON.stringify(swimming.plans[0]?.stops ?? []);
  if (!containsAny(swimmingText, ["游泳", "泳", "体育场馆"])) {
    throw new Error("Explicit swimming intent should lock the first plan to swimming/sports venue");
  }

  const movie = await runCase("想看电影", { ageGroup: "adult" });
  const movieText = JSON.stringify(movie.plans[0]?.stops ?? []);
  if (!containsAny(movieText, ["电影", "影城", "影院"])) {
    throw new Error("Explicit movie intent should lock the first plan to cinema");
  }

  const ktv = await runCase("想唱歌", { ageGroup: "adult" });
  const ktvText = JSON.stringify(ktv.plans[0]?.stops ?? []);
  if (!containsAny(ktvText, ["KTV", "K 歌", "唱歌", "歌"])) {
    throw new Error("Explicit KTV/singing intent should lock the first plan to KTV");
  }

  const boardGame = await runCase("想玩桌游", { ageGroup: "adult" });
  const boardGameText = JSON.stringify(boardGame.plans[0]?.stops ?? []);
  if (!containsAny(boardGameText, ["桌游"])) {
    throw new Error("Explicit board game intent should lock the first plan to board game venue");
  }

  const minor = await runCase("我和同学都是未成年，想周末出去玩。", {
    ageGroup: "minor",
    hasMinor: true
  });
  const minorText = JSON.stringify(minor.plans.flatMap((plan) => plan.stops));
  if (containsAny(minorText, ["酒", "足疗", "按摩", "夜生活", "K 歌", "KTV"])) {
    throw new Error("Minor scenario should not recommend age-sensitive adult venues");
  }

  console.log(
    JSON.stringify(
      {
        friendsFirstStop: friends.plans[0]?.stops[0]?.name,
        parentChildFirstStop: parentChild.plans[0]?.stops[0]?.name,
        quietFirstStop: quiet.plans[0]?.stops[0]?.name,
        dinnerFirstStop: dinnerFirstStop?.name,
        sportsFirstStop: sports.plans[0]?.stops[0]?.name,
        swimmingFirstStop: swimming.plans[0]?.stops[0]?.name,
        movieFirstStop: movie.plans[0]?.stops[0]?.name,
        ktvFirstStop: ktv.plans[0]?.stops[0]?.name,
        boardGameFirstStop: boardGame.plans[0]?.stops[0]?.name,
        minorFirstStop: minor.plans[0]?.stops[0]?.name
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Recommendation rules test failed");
  process.exit(1);
});
