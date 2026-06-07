import dotenv from "dotenv";

dotenv.config({ path: ".env.local", quiet: true });
dotenv.config({ quiet: true });

type LlmSmokeResult = {
  ok?: boolean;
};

async function main() {
  const { getLlmProvider, getLlmStatus } = await import("../lib/llm/provider");
  const status = getLlmStatus();
  const provider = getLlmProvider();

  console.log(`LLM provider: ${status.provider}`);
  console.log(`LLM enabled: ${status.enabled}`);
  console.log(`LLM model: ${status.model ?? "none"}`);
  console.log(`LLM base url configured: ${Boolean(process.env.LLM_BASE_URL?.trim())}`);
  console.log(`LLM api key configured: ${Boolean(process.env.LLM_API_KEY?.trim())}`);

  const result = await provider.generateJson<LlmSmokeResult>({
    messages: [
      {
        role: "user",
        content: '请只返回 JSON：{"ok":true}'
      }
    ],
    temperature: 0,
    maxTokens: 128
  });

  if (result.ok !== true) {
    throw new Error("LLM generateJson smoke test did not return ok=true");
  }

  console.log("generateJson parsed ok=true");
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "Unknown LLM smoke test error";
  console.error(message);
  process.exit(1);
});
