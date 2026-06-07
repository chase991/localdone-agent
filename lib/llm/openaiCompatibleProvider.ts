import type {
  GenerateJsonInput,
  GenerateTextInput,
  LlmMessage,
  LlmProvider
} from "./types";

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

function requireEnv(name: string) {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }

  return value;
}

function requestTimeoutMs() {
  const value = Number(process.env.LLM_REQUEST_TIMEOUT_MS ?? "2500");
  return Number.isFinite(value) && value > 0 ? value : 2500;
}

function endpoint() {
  const baseUrl = requireEnv("LLM_BASE_URL").replace(/\/+$/, "");
  const path = (process.env.LLM_CHAT_COMPLETIONS_PATH?.trim() || "/chat/completions").replace(
    /^\/?/,
    "/"
  );

  return `${baseUrl}${path}`;
}

function extractJsonContent(content: string) {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = (fenced?.[1] ?? content).trim();

  try {
    JSON.parse(candidate);
    return candidate;
  } catch {
    // Some OpenAI-compatible models add a short explanation before or after JSON.
  }

  const objectJson = extractBalancedJson(candidate, "{", "}");
  if (objectJson) {
    return objectJson;
  }

  const arrayJson = extractBalancedJson(candidate, "[", "]");
  if (arrayJson) {
    return arrayJson;
  }

  return candidate;
}

function extractBalancedJson(text: string, openChar: "{" | "[", closeChar: "}" | "]") {
  const start = text.indexOf(openChar);

  if (start === -1) {
    return "";
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < text.length; index += 1) {
    const char = text[index];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (char === "\\") {
      escaped = true;
      continue;
    }

    if (char === "\"") {
      inString = !inString;
      continue;
    }

    if (inString) {
      continue;
    }

    if (char === openChar) {
      depth += 1;
    } else if (char === closeChar) {
      depth -= 1;
    }

    if (depth === 0) {
      return text.slice(start, index + 1);
    }
  }

  return "";
}

async function callChatCompletions(
  messages: LlmMessage[],
  temperature = 0.2,
  maxTokens = 1000
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs());

  const response = await fetch(endpoint(), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${requireEnv("LLM_API_KEY")}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: requireEnv("LLM_MODEL"),
      messages,
      temperature,
      max_tokens: maxTokens
    }),
    signal: controller.signal
  }).finally(() => clearTimeout(timeout));

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`LLM request failed: ${response.status} ${body.slice(0, 200)}`);
  }

  const data = (await response.json()) as ChatCompletionResponse;
  const content = data.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("LLM response did not include message.content");
  }

  return content;
}

export const openaiCompatibleProvider: LlmProvider = {
  name: "openai-compatible",
  async generateText(input: GenerateTextInput) {
    return callChatCompletions(input.messages, input.temperature, input.maxTokens);
  },
  async generateJson<T>(input: GenerateJsonInput) {
    const content = await callChatCompletions(input.messages, input.temperature, input.maxTokens);

    try {
      return JSON.parse(extractJsonContent(content)) as T;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown JSON parse error";
      throw new Error(`Failed to parse LLM JSON response: ${message}`);
    }
  }
};
