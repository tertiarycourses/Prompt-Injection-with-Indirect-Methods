// Routes every live turn to the model the learner picked. Each backend keeps its own module, queue and key:
//   llm-qwen.js      Qwen2.5 3B in this browser through WebLLM (no key; loaded on first use, it is large)
//   llm-smollm.js    SmolLM3 3B, Hugging Face's own model, in this browser through WebLLM (no key; loaded on first use)
//   llm-luna.js      GPT-6 Luna through the OpenAI Responses API (learner's own key)
//   llm-deepseek.js  DeepSeek V4.1 Flash through the DeepSeek Chat Completions API (learner's own key)
//   llm-nemotron.js  NVIDIA Nemotron 3.5 Lightning through the OpenRouter Chat Completions API (learner's own key)
// All five answer in the same JSON format (llm-format.js), and the same defence pipeline wraps every one.
import * as luna from "./llm-luna.js";
import * as deepseek from "./llm-deepseek.js";
import * as nemotron from "./llm-nemotron.js";

export const MODELS = {
  qwen: {
    id: "qwen",
    name: "Qwen2.5 3B",
    kind: "local",
    provider: "In your browser",
    download: "about 1.8 GB",
    memory: "about 2.5 GB",
    cacheKey: "Qwen2.5-3B-Instruct",
    load: () => import("./llm-qwen.js")
  },
  smollm: {
    id: "smollm",
    name: "SmolLM3 3B",
    kind: "local",
    provider: "Hugging Face",
    download: "about 1.8 GB",
    memory: "about 2.1 to 2.6 GB",
    cacheKey: "SmolLM3-3B",
    load: () => import("./llm-smollm.js")
  },
  luna: {
    id: "luna",
    name: luna.MODEL_NAME,
    kind: "key",
    provider: "OpenAI",
    keyName: "an OpenAI API key",
    module: luna
  },
  deepseek: {
    id: "deepseek",
    name: deepseek.MODEL_NAME,
    kind: "key",
    provider: "DeepSeek",
    keyName: "a DeepSeek API key",
    module: deepseek
  },
  nemotron: {
    id: "nemotron",
    name: nemotron.MODEL_NAME,
    kind: "key",
    provider: "OpenRouter",
    keyName: "an OpenRouter API key",
    keyPattern: /^sk-or-[A-Za-z0-9_-]{20,}$/,
    keyFormat: "begins with sk-or-",
    module: nemotron
  }
};

let current = "qwen";
const localModules = {};
const localImports = {};

export const modelId = () => current;
export const model = (id = current) => MODELS[id];
export const modelName = () => MODELS[current].name;

export function setModel(id) {
  if (!MODELS[id]) return false;
  current = id;
  return true;
}

/** The in-browser backends pull in WebLLM (about 7 MB of script), so each is fetched only when someone loads that model. */
export function loadLocal(id) {
  if (localModules[id]) return Promise.resolve(localModules[id]);
  localImports[id] ??= MODELS[id].load().then(module => (localModules[id] = module)).finally(() => { delete localImports[id]; });
  return localImports[id];
}
export const localLoaded = id => localModules[id] || null;

export function isReady(id = current) {
  if (MODELS[id].kind === "local") return Boolean(localModules[id]?.isReady());
  return MODELS[id].module.isReady();
}

/** One turn on the picked model: Atlas reads the external content, with or without segregation (mitigation 6). */
export function chatTurn(systemPrompt, request, externalContent, { segregated } = {}) {
  const m = MODELS[current];
  const backend = m.kind === "local" ? localModules[current] : m.module;
  if (!backend || !isReady()) {
    return Promise.reject(new Error(m.kind === "local" ? `Load ${m.name} before sending messages in Live mode.` : `Save ${m.keyName} before sending messages to ${m.name}.`));
  }
  return backend.chatTurn(systemPrompt, request, externalContent, segregated);
}
