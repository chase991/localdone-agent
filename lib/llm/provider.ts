import { mockProvider } from "./mockProvider";
import { openaiCompatibleProvider } from "./openaiCompatibleProvider";
import type { LlmProvider, LlmStatus } from "./types";

function hasOpenAiCompatibleConfig() {
  return Boolean(
    process.env.LLM_API_KEY?.trim() &&
      process.env.LLM_BASE_URL?.trim() &&
      process.env.LLM_MODEL?.trim()
  );
}

export function getLlmProvider(): LlmProvider {
  if (process.env.LLM_PROVIDER === "openai-compatible" && hasOpenAiCompatibleConfig()) {
    return openaiCompatibleProvider;
  }

  return mockProvider;
}

export function getLlmStatus(): LlmStatus {
  const provider = getLlmProvider();

  return {
    enabled: provider.name !== "mock",
    provider: provider.name,
    model: process.env.LLM_MODEL?.trim() || undefined,
    hasApiKey: Boolean(process.env.LLM_API_KEY?.trim())
  };
}
