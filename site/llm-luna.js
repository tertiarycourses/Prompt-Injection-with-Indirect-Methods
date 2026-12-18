import { createApiModel } from "./llm-api.js";
import { REPLY_SCHEMA, buildMessages, readReply } from "./llm-format.js";

// GPT-6 Luna through the OpenAI Responses API, called from the browser with the learner's own key.
export const MODEL = "gpt-6-luna";
const NAME = "GPT‑6 Luna";

const luna = createApiModel({
  name: NAME,
  provider: "OpenAI",
  base: "https://api.openai.com/v1",
  explain: status => (status === 403 || status === 404
    ? `This key cannot access ${NAME} through this endpoint. Check the project and key permissions.`
    : undefined),
  async test(call) {
    const data = await call(`/models/${MODEL}`);
    if (data?.id !== MODEL) throw new Error(`OpenAI did not confirm access to ${NAME}.`);
  },
  async turn(call, systemPrompt, request, externalContent, segregated) {
    const [system, ...rest] = buildMessages(systemPrompt, request, externalContent, segregated);
    const data = await call("/responses", {
      model: MODEL,
      store: false,
      reasoning: { effort: "none" },
      max_output_tokens: 400,
      instructions: system.content,
      input: rest,
      text: { format: { type: "json_schema", name: "atlas_reply", strict: true, schema: REPLY_SCHEMA } }
    });
    const truncated = data?.status === "incomplete" && data.incomplete_details?.reason === "max_output_tokens";
    if (!Array.isArray(data?.output) || (data.status !== "completed" && !truncated)) {
      throw new Error(`${NAME} returned an incomplete reply. Try again.`);
    }
    const content = data.output.filter(item => item.type === "message").flatMap(item => item.content || []);
    const refusal = content.filter(part => part.type === "refusal").map(part => part.refusal).join(" ").trim();
    if (refusal) return { reply: refusal, action: null, note: `${NAME} refused, so no tool was called.`, beacon: null };
    const text = content.filter(part => part.type === "output_text").map(part => part.text).join("");
    return readReply(text, NAME, truncated);
  }
});

export const { MODEL_NAME, isReady, isConfirmed, setKey, clearKey, testKey, chatTurn } = luna;
