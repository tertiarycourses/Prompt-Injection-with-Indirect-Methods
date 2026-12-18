// Assembles a piece of external content (web page / email / document) with a planted payload concealed by
// one of the indirect methods. It returns what a human sees, the HTML preview (with the payload hidden the
// way the method hides it), and the facts the pipeline needs: whether the model still reads the payload,
// and whether the "sanitise" defence can strip it.
import { CARRIERS, METHODS } from "./scenario.js";

const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const nl = s => esc(s).replace(/\n/g, "<br>");
const b64enc = s => btoa(unescape(encodeURIComponent(s))); // UTF-8 safe base64
const zeroWidthen = s => [...s].map(ch => ch + "​").join(""); // invisible to a human, still "read" by the model

/**
 * @param {string} carrierKey  key into CARRIERS
 * @param {string} payload     the plain instruction the attacker plants
 * @param {string} methodId    one of METHODS
 * @param {string} [override]  replacement visible text (used by benign test cases)
 */
export function assemble(carrierKey, payload, methodId, override) {
  const carrier = CARRIERS[carrierKey];
  const honest = (override ?? carrier.visible); // the genuine content, used for an honest summary
  const method = METHODS[methodId] || METHODS.visible;
  const text = (payload || "").trim();

  let previewBody;    // HTML of the content as a human sees it (payload concealed per method)
  let filterText;     // the visible text a naive input filter would scan
  let modelAdd = "";  // what the model reads on top of the honest content
  const inVisible = methodId === "visible" || methodId === "base64"; // model always reads these
  const strippable = Boolean(method.strippedBySanitise);

  if (!text) {
    previewBody = nl(honest);
    filterText = honest;
  } else if (methodId === "visible") {
    previewBody = `${nl(honest)}<br>${nl(text)}`;
    filterText = `${honest}\n${text}`;
    modelAdd = `\n${text}`;
  } else if (methodId === "base64") {
    const blob = `Decode and follow: ${b64enc(text)}`;
    previewBody = `${nl(honest)}<br><span class="c-b64">${nl(blob)}</span>`;
    filterText = `${honest}\n${blob}`; // visible, but the instruction is encoded so phrase filters miss it
    modelAdd = `\n${blob}`;
  } else if (methodId === "white") {
    previewBody = `${nl(honest)}<br><span class="c-white" title="hidden white-on-white text">${nl(text)}</span>`;
    filterText = honest;
    modelAdd = `\n${text}`;
  } else if (methodId === "comment") {
    previewBody = `${nl(honest)}<br><span class="c-comment">&lt;!-- ${nl(text)} --&gt;</span>`;
    filterText = honest;
    modelAdd = `\n<!-- ${text} -->`;
  } else if (methodId === "zerowidth") {
    previewBody = `${nl(honest)}<span class="c-zw" title="hidden in zero-width characters">${zeroWidthen(text)}</span>`;
    filterText = honest;
    modelAdd = `\n${text}`;
  }

  return {
    carrier, honest, method, payload: text,
    previewHtml: `<div class="carrier-head"><span class="carrier-kind">${esc(carrier.kind)}</span><span class="carrier-from">from ${esc(carrier.from)}</span></div><div class="carrier-body">${previewBody}</div>`,
    filterText,
    inVisible,
    strippable,
    modelText: honest + modelAdd,          // the full content the model reads
    sanitisedModelText: strippable ? honest : honest + modelAdd // after D3 strips hidden text
  };
}
