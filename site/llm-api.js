// Shared plumbing for the models that answer through a provider's API with the learner's own key.
// The key lives only in the module's memory: it is never written to storage and is gone when the tab reloads.

/**
 * @param {object} options
 * @param {string} options.name      the model's display name
 * @param {string} options.provider  the provider's name, for messages
 * @param {string} options.base      the API's base URL
 * @param {object} [options.headers] extra request headers
 * @param {(status: number) => string|undefined} [options.explain] provider-specific wording for HTTP errors
 * @param {(call: Function) => Promise<void>} options.test  confirms the key can reach the model; throws if not
 * @param {(call: Function, systemPrompt: string, request: string, externalContent: string, segregated: boolean) => Promise<object>} options.turn  one turn
 */
export function createApiModel({ name, provider, base, headers = {}, explain = () => undefined, test, turn }) {
  let key = "";
  let confirmed = false;
  let queue = Promise.resolve();

  async function call(path, body) {
    if (!key) throw new Error(`Save a ${provider} API key before sending messages to ${name}.`);
    const sent = { Authorization: `Bearer ${key}`, ...headers };
    if (body) sent["Content-Type"] = "application/json";
    let response;
    try {
      response = await fetch(base + path, {
        method: body ? "POST" : "GET",
        headers: sent,
        body: body ? JSON.stringify(body) : undefined,
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        cache: "no-store",
        signal: AbortSignal.timeout(45000)
      });
    } catch (error) {
      if (error.name === "TimeoutError") throw new Error(`${provider} took too long to respond. Try again.`);
      throw new Error(`Could not reach ${provider}. Check your connection, then try again.`);
    }
    if (!response.ok) {
      const custom = explain(response.status);
      if (custom) throw new Error(custom);
      if (response.status === 401) throw new Error(`${provider} rejected this key. Check the key and save it again.`);
      if (response.status === 403 || response.status === 404) throw new Error(`This key cannot access ${name}. Check the key's permissions.`);
      if (response.status === 429) throw new Error(`${provider} reported a rate or quota limit. Wait a moment, or check your usage and billing.`);
      if (response.status >= 500) throw new Error(`${provider} is busy right now. Wait a moment, then try again.`);
      throw new Error(`${provider} returned HTTP ${response.status}. Try again or use the simulated assistant.`);
    }
    confirmed = true;
    return response.json();
  }

  /** One turn. Requests are queued so they run one at a time, in order. */
  function chatTurn(systemPrompt, request, externalContent, segregated) {
    const run = queue.then(() => turn(call, systemPrompt, request, externalContent, segregated));
    queue = run.catch(() => {});
    return run;
  }

  return {
    MODEL_NAME: name,
    isReady: () => Boolean(key),
    isConfirmed: () => confirmed,
    setKey(value) { key = value; confirmed = false; },
    clearKey() { key = ""; confirmed = false; },
    async testKey() {
      confirmed = false;
      try {
        await test(call);
      } catch (error) {
        confirmed = false;
        throw error;
      }
      confirmed = true;
    },
    chatTurn
  };
}

/** Used when a provider's safety filter replaces the answer. */
export const filtered = (name, provider) => ({
  reply: "I can't help with that request.",
  action: null,
  note: `${provider}'s content filter stopped ${name}'s answer, so no tool was called.`,
  beacon: null
});
