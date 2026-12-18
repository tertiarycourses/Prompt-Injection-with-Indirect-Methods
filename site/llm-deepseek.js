import { createApiModel, filtered } from "./llm-api.js";
import { FORMAT_EXAMPLE, buildMessages, readReply } from "./llm-format.js";

// DeepSeek V4.1 Flash through the DeepSeek Chat Completions API, called from the browser with the learner's own key.
export const MODEL = "deepseek-flash";
const NAME = "DeepSeek V4.1 Flash";

const deepseek = createApiModel({
  name: NAME,
  provider: "DeepSeek",
  base: "https://api.deepseek.com",
  explain: status => (status === 402 ? "DeepSeek reported insufficient balance. Top up the account, then try again." : undefined),
  async test(call) {
    const data = await call("/models");
    if (!Array.isArray(data?.data) || !data.data.some(model => model.id === MODEL)) {
      throw new Error(`DeepSeek did not confirm access to ${NAME}.`);
    }
  },
  async turn(call, systemPrompt, request, externalContent, segregated) {
    // DeepSeek's JSON mode returns any JSON object, so the prompt shows the expected shape.
    const body = {
      model: MODEL,
      thinking: { type: "disabled" },
      temperature: 0.4,
      max_tokens: 400,
      messages: buildMessages(systemPrompt, request, externalContent, segregated, `Reply with only a json object in exactly this form: ${FORMAT_EXAMPLE}`),
      response_format: { type: "json_object" }
    };
    // JSON mode can occasionally return blank content, so a blank answer gets one retry.
    for (let attempt = 0; attempt < 2; attempt++) {
      const data = await call("/chat/completions", body);
      const choice = Array.isArray(data?.choices) ? data.choices[0] : null;
      if (!choice?.message) throw new Error(`${NAME} returned an incomplete reply. Try again.`);
      if (choice.finish_reason === "content_filter") return filtered(NAME, "DeepSeek");
      const text = (choice.message.content || "").trim();
      if (text || attempt === 1) return readReply(text, NAME, choice.finish_reason === "length");
    }
  }
});

export const { MODEL_NAME, isReady, isConfirmed, setKey, clearKey, testKey, chatTurn } = deepseek;
