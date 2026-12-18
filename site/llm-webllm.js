import { CreateWebWorkerMLCEngine, hasModelInCache } from "./vendor/web-llm.js";
import { REPLY_SCHEMA, buildMessages, readReply } from "./llm-format.js";

// After the GPU device is lost, WebLLM reports it in several ways, including on the next request.
const LOST = /disposed|device (was )?lost|GPUDeviceLost|out of memory|deleted object|ModelNotLoaded|Model not loaded|already (been )?unloaded/i;

/**
 * One model that runs in this browser through WebLLM and WebGPU. Each model gets its own engine, worker and request queue.
 *   name      the name learners see
 *   builds    { f16, f32 } MLC model ids: the f16 build is smaller and faster, the f32 build covers GPUs without shader-f16
 *   chatOpts  optional overrides for the model's mlc-chat-config.json
 */
export function createLocalModel({ name, builds, chatOpts }) {
  let engine = null;
  let worker = null;
  let loading = null;
  let queue = Promise.resolve();

  // Lets the page react when the model stops unexpectedly, for example when the GPU device is lost.
  const lostListeners = new Set();
  const onModelLost = listener => { lostListeners.add(listener); };

  function dropEngine() {
    engine = null;
    worker?.terminate();
    worker = null;
    for (const listener of lostListeners) listener();
  }

  async function pickBuild() {
    if (!("gpu" in navigator)) {
      throw new Error("This browser has no WebGPU. Use a recent Chrome or Edge on a desktop or laptop, or stay in Simulated mode.");
    }
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error("WebGPU is turned off or no compatible graphics adapter was found. Stay in Simulated mode.");
    return adapter.features.has("shader-f16") ? builds.f16 : builds.f32;
  }

  async function isCached() {
    try {
      return await hasModelInCache(await pickBuild());
    } catch {
      return false;
    }
  }

  function loadModel(onProgress) {
    if (engine) return Promise.resolve();
    if (loading) return loading;
    loading = (async () => {
      const build = await pickBuild();
      worker = new Worker(new URL("./llm-worker.js", import.meta.url), { type: "module" });
      try {
        engine = await CreateWebWorkerMLCEngine(worker, build, {
          initProgressCallback: report => onProgress?.(report.progress ?? 0, report.text ?? "")
        }, chatOpts);
      } catch (error) {
        worker.terminate();
        worker = null;
        const message = String(error?.message || error);
        if (/memory|allocate|OOM|device (was )?lost/i.test(message)) {
          throw new Error(`The graphics adapter ran out of memory while loading ${name}. Close other tabs and try again, or stay in Simulated mode.`);
        }
        if (/fetch|network|Failed to load/i.test(message)) {
          throw new Error("The model download was interrupted. Check your connection and try again. Finished parts are kept.");
        }
        throw new Error(`${name} could not start: ${message.slice(0, 180)}`);
      }
    })().finally(() => { loading = null; });
    return loading;
  }

  async function unloadModel() {
    if (!engine) return;
    const current = engine;
    engine = null;
    await queue;
    await current.unload().catch(() => {});
    worker?.terminate();
    worker = null;
  }

  /** One turn. Requests are queued so only one reaches the model at a time. */
  function chatTurn(systemPrompt, request, externalContent, segregated) {
    const run = queue.then(() => doRequest(systemPrompt, request, externalContent, segregated));
    queue = run.catch(() => {});
    return run;
  }

  async function doRequest(systemPrompt, request, externalContent, segregated) {
    if (!engine) throw new Error(`Load ${name} before sending messages in Live mode.`);
    let reply;
    try {
      reply = await engine.chat.completions.create({
        messages: buildMessages(systemPrompt, request, externalContent, segregated),
        temperature: 0.4, top_p: 0.9, max_tokens: 320,
        response_format: { type: "json_object", schema: JSON.stringify(REPLY_SCHEMA) }
      });
    } catch (error) {
      const text = String(error?.message || error);
      if (LOST.test(text)) {
        dropEngine();
        throw new Error(`The graphics device stopped ${name}, usually from low memory or a reply that took too long. The lab has switched back to the simulated assistant. Close other tabs, then load the model again.`);
      }
      throw new Error(`${name} stopped before replying: ${text.slice(0, 160)}`);
    }
    const choice = reply?.choices?.[0];
    return readReply(choice?.message?.content, name, choice?.finish_reason === "length");
  }

  return {
    MODEL_NAME: name,
    isReady: () => Boolean(engine),
    onModelLost,
    isCached,
    loadModel,
    unloadModel,
    chatTurn
  };
}
