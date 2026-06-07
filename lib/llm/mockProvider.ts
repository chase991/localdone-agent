import type { GenerateJsonInput, GenerateTextInput, LlmProvider } from "./types";

function lastUserMessage(messages: GenerateTextInput["messages"]) {
  return [...messages].reverse().find((message) => message.role === "user")?.content ?? "";
}

export const mockProvider: LlmProvider = {
  name: "mock",
  async generateText(input: GenerateTextInput) {
    const prompt = lastUserMessage(input.messages);
    return `mock:${prompt.slice(0, 120)}`;
  },
  async generateJson<T>(input: GenerateJsonInput) {
    const prompt = lastUserMessage(input.messages);
    const jsonLike = prompt.match(/\{[\s\S]*\}/)?.[0];

    if (jsonLike) {
      try {
        return JSON.parse(jsonLike) as T;
      } catch {
        // Keep mock deterministic even when the prompt contains malformed JSON.
      }
    }

    return { ok: true, provider: "mock" } as T;
  }
};
