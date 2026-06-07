import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type PlannerRuleSeverity = "blocker" | "warning";

export type ActivePlannerRule = {
  id: string;
  status: "active";
  problem: string;
  rule: string;
  targetModules: string[];
  severity: PlannerRuleSeverity;
};

export type PendingPlannerRule = {
  id: string;
  status: "pending";
  failedCaseId: string;
  observedFailure: string;
  suggestedRule: string;
  targetModules: string[];
  severity: PlannerRuleSeverity;
  createdAt: string;
};

export type PlannerRuleMemory = {
  rules: ActivePlannerRule[];
  pendingRules: PendingPlannerRule[];
};

const MEMORY_PATH = join(process.cwd(), "data", "planner_rule_memory.json");

function defaultMemory(): PlannerRuleMemory {
  return {
    rules: [
      {
        id: "after-dinner-no-restaurant-first",
        status: "active",
        problem: "用户说吃了晚饭准备逛逛时，系统仍安排餐饮作为第一主活动",
        rule: "afterMealIntent.alreadyEaten=true 时，餐饮类不能作为 first main stop",
        targetModules: ["MoodIntentAgent", "PlanComposerAgent", "planQualityGate"],
        severity: "blocker"
      },
      {
        id: "meal-time-priority",
        status: "active",
        problem: "饭点没有优先考虑吃饭",
        rule: "行程覆盖 17:00-19:00 且用户未表示已吃过时，餐饮应提高优先级",
        targetModules: ["PlanEvaluatorAgent", "PlanComposerAgent"],
        severity: "warning"
      }
    ],
    pendingRules: []
  };
}

function normalizeMemory(value: unknown): PlannerRuleMemory {
  const fallback = defaultMemory();

  if (Array.isArray(value)) {
    return {
      ...fallback,
      pendingRules: value
        .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object")
        .map((entry, index) => ({
          id: typeof entry.id === "string" ? entry.id : `legacy-pending-${index + 1}`,
          status: "pending" as const,
          failedCaseId: typeof entry.failedCaseId === "string" ? entry.failedCaseId : "legacy",
          observedFailure: typeof entry.observedFailure === "string" ? entry.observedFailure : JSON.stringify(entry),
          suggestedRule: typeof entry.suggestedRule === "string" ? entry.suggestedRule : "Review this legacy planner regression memory entry.",
          targetModules: typeof entry.targetModule === "string"
            ? [entry.targetModule]
            : Array.isArray(entry.targetModules)
              ? entry.targetModules.filter((item): item is string => typeof item === "string")
              : ["planQualityGate"],
          severity: "warning" as const,
          createdAt: new Date().toISOString()
        }))
    };
  }

  if (!value || typeof value !== "object") return fallback;
  const record = value as Record<string, unknown>;
  const rules = Array.isArray(record.rules) ? record.rules : fallback.rules;
  const pendingRules = Array.isArray(record.pendingRules) ? record.pendingRules : [];

  return {
    rules: rules.filter((rule): rule is ActivePlannerRule => Boolean(rule) && typeof rule === "object" && (rule as ActivePlannerRule).status === "active"),
    pendingRules: pendingRules.filter((rule): rule is PendingPlannerRule => Boolean(rule) && typeof rule === "object" && (rule as PendingPlannerRule).status === "pending")
  };
}

export function readPlannerRuleMemory(): PlannerRuleMemory {
  if (!existsSync(MEMORY_PATH)) return defaultMemory();

  try {
    const raw = readFileSync(MEMORY_PATH, "utf8").replace(/^﻿/, "");
    return normalizeMemory(JSON.parse(raw));
  } catch {
    return defaultMemory();
  }
}

export function writePlannerRuleMemory(memory: PlannerRuleMemory) {
  writeFileSync(MEMORY_PATH, `${JSON.stringify(memory, null, 2)}
`);
}

export function appendPendingPlannerRules(entries: Array<Omit<PendingPlannerRule, "id" | "status" | "createdAt">>) {
  if (!entries.length) return;
  const memory = readPlannerRuleMemory();
  const seen = new Set(memory.pendingRules.map((entry) => `${entry.failedCaseId}|${entry.observedFailure}`));
  let changed = false;

  entries.forEach((entry) => {
    const key = `${entry.failedCaseId}|${entry.observedFailure}`;
    if (seen.has(key)) return;
    memory.pendingRules.push({
      ...entry,
      id: `pending-${entry.failedCaseId}-${memory.pendingRules.length + 1}`.replace(/[^a-zA-Z0-9_-]/g, "-"),
      status: "pending",
      createdAt: new Date().toISOString()
    });
    seen.add(key);
    changed = true;
  });

  if (changed) writePlannerRuleMemory(memory);
}
