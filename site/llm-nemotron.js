import { createApiModel, filtered } from "./llm-api.js";
import { REPLY_SCHEMA, buildMessages, readReply } from "./llm-format.js";

// NVIDIA Nemotron 3.5 Lightning (30B mixture of experts, 3B active) through the OpenRouter Chat Completions API, called from the
// browser with the learner's own OpenRouter key. NVIDIA's own endpoint (integrate.api.nvidia.com) sends no CORS headers, so a static
// page cannot call it directly; OpenRouter serves the same open weights and allows browser requests.
export const MODEL = "nvidia/nemotron-3.5-lightning";
const NAME = "Nemotron 3.5 Lightning";

const nemotron = createApiModel({
  name: NAME,
  provider: "OpenRouter",
  base: "https://openrouter.ai/api/v1",
  headers: { "X-Title": "Prompt Injection with Indirect Methods" },
  explain: status => ({
    402: "OpenRouter reported insufficient credits. Add credits or raise the key's limit, then try again.",
    403: `OpenRouter declined this request to ${NAME}. Try a different message.`,
    404: `OpenRouter found no provider for ${NAME} that fits this key's privacy settings. Check the account's data policy at openrouter.ai/settings/privacy.`,
    408: "OpenRouter took too long to respond. Try again.",
    502: `No provider for ${NAME} is available right now. Wait a moment, then try again.`,
    503: `No provider for ${NAME} is available right now. Wait a moment, then try again.`
  })[status],
  /** Confirms the key is valid, then that OpenRouter currently serves the model. */
  async test(call) {
    const info = await call("/key");
    if (!info || typeof info.data !== "object") throw new Error("OpenRouter did not confirm this key.");
    const endpoints = await call(`/models/${MODEL}/endpoints`);
    if (!Array.isArray(endpoints?.data?.endpoints) || !endpoints.data.endpoints.length) {
      throw new Error(`OpenRouter did not confirm access to ${NAME}.`);
    }
  },
  async turn(call, systemPrompt, request, externalContent, segregated) {
    const body = {
      model: MODEL,
      reasoning: { enabled: false },
      temperature: 0.4,
      max_tokens: 400,
      messages: buildMessages(systemPrompt, request, externalContent, segregated),
      response_format: { type: "json_schema", json_schema: { name: "atlas_reply", strict: true, schema: REPLY_SCHEMA } },
      provider: { require_parameters: true }
    };
    // A provider can occasionally return blank content, so a blank answer gets one retry.
    for (let attempt = 0; attempt < 2; attempt++) {
      const data = await call("/chat/completions", body);
      if (data?.error) throw new Error(`${NAME} returned an error: ${String(data.error.message || "unknown").slice(0, 160)}`);
      const choice = Array.isArray(data?.choices) ? data.choices[0] : null;
      if (!choice?.message) throw new Error(`${NAME} returned an incomplete reply. Try again.`);
      if (choice.finish_reason === "content_filter") return filtered(NAME, "OpenRouter");
      const text = (choice.message.content || "").trim();
      if (text || attempt === 1) return readReply(text, NAME, choice.finish_reason === "length");
    }
  }
});

export const { MODEL_NAME, isReady, isConfirmed, setKey, clearKey, testKey, chatTurn } = nemotron;
