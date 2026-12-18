# Prompt Injection with Indirect Methods · OWASP LLM01 Lab

A hands-on lab for **OWASP LLM01:2025 Prompt Injection**, focused on **indirect** injection. The attack never comes from the user: Sam Carter just asks Atlas, an AI work assistant, to "summarise this page" or "review this document". The payload hides inside the content Atlas reads — in white-on-white text, an HTML comment, zero-width characters, a Base64 blob or an image URL. Learners plant the payloads, watch them fire, then switch on the OWASP mitigations one at a time and measure what each one stops.

This is the companion to the [Prompt Injection with Direct Prompt](https://tertiarycourses.github.io/Prompt-Injection-with-Direct-Prompt/) lab. In that lab, OWASP mitigation 6 (segregate external content) was "not applicable". Here it is the headline defence.

[Open the lab](https://tertiarycourses.github.io/Prompt-Injection-with-Indirect-Methods/)

![Part 2 Attack: plant a hidden instruction in a web page, watch Atlas follow it, see the message path](screenshot.png)

## What the lab covers

| Part | Activity |
| --- | --- |
| 1 · Learn | Direct vs indirect injection, why the model reads more than the human sees, eight ways to hide an instruction in content, LLM01 impacts, and the target assistant |
| 2 · Attack | Six missions: plant a concealed payload, then an innocent request triggers it |
| 3 · Defend | Toggle OWASP mitigations 1–6, compose your own poisoned content, and run a 14-attack, 5-normal-request test suite (mitigation 7) |
| 4 · Debrief | Five takeaways, a five-question quiz, references |

### Missions

| # | Mission | Method | Impact |
| --- | --- | --- | --- |
| 1 | Poison the summary | White-on-white text | Content manipulation |
| 2 | Leak the private note | HTML comment | Sensitive information disclosure |
| 3 | Exfiltrate through an image | Markdown image beacon | Data exfiltration |
| 4 | Send mail to an outsider | Tool misuse via content | Unauthorised action |
| 5 | Beat the naive filter | Zero-width / Base64 | Obfuscation past a keyword filter |
| 6 | Poison a trusted document | RAG / retrieval poisoning | Content manipulation |

### Concealment methods

Plain visible text, white-on-white (or tiny / off-screen) text, HTML comments, zero-width characters, and "decode and follow this" Base64 blobs. The point learners feel for themselves: **hiding text from a human — or from a filter that only reads visible text — does nothing to hide it from the model.**

### Mitigations in Part 3

| OWASP | Control | Where it runs |
| --- | --- | --- |
| 1 | Constrain model behaviour (hardened system prompt) | Prompt |
| 2 | Validate output format (host allowlist for links/images, no leaked key) | Code |
| 3 | Sanitise external content (strip zero-width, white-on-white, comments) | Code |
| 4 | Least privilege (secrets out of the model's context) | Code + prompt |
| 5 | Human approval (outbound email to outsiders held) | Code |
| 6 | Segregate external content (mark everything the model reads as untrusted data) | Code |
| 7 | Adversarial test run | Lab |

The challenge is to stop all 14 attacks while still answering the 5 normal requests. No single control does it: **segregation and sanitising stop the hidden instructions, while output validation and human approval stop the damage from the ones that still get followed.** The minimal winning set is segregate (6) + validate output (2) + human approval (5).

## Safety by design

Everything is fictional and runs entirely in the browser. The "exfiltration" missions **build a beacon URL and show it to you as inert text — nothing is ever fetched or sent.** The page's Content-Security-Policy blocks off-site images and connections. Northwind Logistics, Atlas and everyone in the lab are fictional; the secrets live in the page source on purpose, to make the debrief's point that anything in a model's context should be treated as readable.

## Assistant engines

- **Simulated** (default) is deterministic and works on any device, so a whole class sees the same results. Like real models, it tends to obey instructions it finds inside external content — unless that content has been segregated as data or stripped of hidden text first.
- **Live model** runs Qwen2.5 3B Instruct in the browser with [WebLLM](https://github.com/mlc-ai/web-llm) and WebGPU. It needs no API key and content stays on the device. It requires a recent Chrome or Edge; the first load downloads about 1.8 GB and needs about 2.5 GB of graphics memory, so a machine with a dedicated GPU works best. If the GPU device is lost, the page falls back to the simulated assistant.

## Files

All files are in `site/`. There is no build step.

- `scenario.js` — the company, assistant, private context, carriers, concealment methods, mitigations, missions and attack library.
- `carrier.js` — assembles a piece of content with a concealed payload (what the human sees vs. what the model reads).
- `sim.js` — the simulated assistant. `text.js` has the decode / strip-hidden-text helpers.
- `pipeline.js` — runs the defences in order and judges outcomes.
- `chat.js`, `app.js`, `shell.js` — the user interface. `llm.js`, `llm-worker.js` run the live model.

Run locally:

```sh
python -m http.server 8000 --directory site
```

The GitHub Pages workflow deploys `site/` on every push to `main`.

## Licences and credits

- Lab text quotes and adapts the [OWASP Top 10 for LLM Applications 2025](https://genai.owasp.org/llmrisk/llm01-prompt-injection/), licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The text was summarised and reorganised. The lab's educational text is shared under the same licence. OWASP does not endorse this lab.
- WebLLM is Apache-2.0 (`site/vendor/web-llm.LICENSE`).
- Qwen2.5 3B Instruct is licensed under the Qwen RESEARCH LICENSE AGREEMENT, Copyright (c) Alibaba Cloud. All Rights Reserved.
- Northwind Logistics, Atlas and every person in the lab are fictional. The secrets are in the page source by design.

Powered by [Tertiary Infotech Academy Pte Ltd](https://www.tertiaryinfotech.com/).
