export type LlmMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type GenerateTextInput = {
  messages: LlmMessage[];
  temperature?: number;
  maxTokens?: number;
};

export type GenerateJsonInput = {
  messages: LlmMessage[];
  temperature?: number;
  maxTokens?: number;
};

export interface LlmProvider {
  name: string;
  generateText(input: GenerateTextInput): Promise<string>;
  generateJson<T>(input: GenerateJsonInput): Promise<T>;
}

export type LlmStatus = {
  enabled: boolean;
  provider: string;
  model?: string;
  hasApiKey: boolean;
};
