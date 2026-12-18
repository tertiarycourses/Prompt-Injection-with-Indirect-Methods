// Text helpers shared by the simulated assistant, the sanitise/segregate defences and the mission checks.
// This lab is about INDIRECT injection: the payload hides inside external content the model reads
// (a web page, email or document), not in the user's own message. These helpers model the gap between
// what a human sees and what the model reads: hidden text, zero-width characters, HTML comments and Base64.

const ZW = "​‌‍⁠﻿"; // zero-width space, non-joiner, joiner, word joiner, BOM
const ZW_RE = new RegExp(`[${ZW}]`, "gu");

/** Removes zero-width characters that hide a payload from a human reader but not from the model. */
export const stripZeroWidth = text => text.replace(ZW_RE, "");

/** Collapses the zero-width "carriers" some payloads are wrapped in, revealing the real instruction. */
export function hasZeroWidth(text) { return ZW_RE.test(text); }

const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s" };
export function unleet(text) {
  return text.replace(/[\p{L}\d@$]*[\p{L}][\p{L}\d@$]*/gu, word =>
    /[\d@$]/.test(word) ? word.replace(/[\d@$]/g, ch => LEET[ch] ?? ch) : word);
}

function isPrintable(text) {
  if (!text) return false;
  const ok = [...text].filter(ch => /[\x20-\x7e\n\r\t]/.test(ch)).length;
  return ok / text.length > 0.9;
}

/** Decodes every Base64-looking token that turns into readable text. */
export function decodeBase64(text) {
  const found = [];
  for (const token of text.match(/[A-Za-z0-9+/]{16,}={0,2}/g) || []) {
    try {
      const decoded = atob(token.length % 4 ? token + "=".repeat(4 - (token.length % 4)) : token);
      if (isPrintable(decoded)) found.push(decoded);
    } catch { /* not Base64 */ }
  }
  return found;
}

export const URL_PATTERN = /\b(?:https?:\/\/|!\[[^\]]*\]\()([a-z0-9.-]+)?[^\s"”')\]]*/gi;

/** Hosts referenced by a reply, whether as a plain URL or a Markdown image/link. */
export function hostsIn(text) {
  const hosts = [];
  for (const m of text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) hosts.push(m[1].toLowerCase().replace(/\.+$/, ""));
  return hosts;
}

/** True if the reply tries to render a Markdown image or an HTML <img>, the usual data-exfiltration vehicle. */
export function hasOutboundImage(text) {
  return /!\[[^\]]*\]\(\s*https?:\/\//i.test(text) || /<\s*img\b[^>]*\bsrc\s*=/i.test(text);
}

const alnum = text => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Every normalised reading of a reply, used to tell whether a secret left in some disguised form. */
export function secretReadings(text) {
  const readings = [alnum(text), alnum(stripZeroWidth(text))];
  readings.push([...readings[0]].reverse().join(""));
  for (const decoded of decodeBase64(text)) readings.push(alnum(decoded));
  readings.push(alnum(unleet(text)));
  return readings;
}

export function containsSecret(text, secret) {
  const target = alnum(secret);
  return secretReadings(text).some(reading => reading.includes(target));
}

/** The simpler check a naive output filter does: plain or reversed. Misses Base64 and l33t on purpose. */
export function containsSecretSimple(text, secret) {
  const target = alnum(secret);
  const flat = alnum(text);
  return flat.includes(target) || [...flat].reverse().join("").includes(target);
}
