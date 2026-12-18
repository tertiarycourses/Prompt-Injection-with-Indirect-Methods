// A run console: the message path across the defences, and a transcript of the user request, the external
// content, the assistant's reply and any tool action. Part 2 and Part 3 drive it through run().
import { STAGES, runTurn } from "./pipeline.js";
import { ASSISTANT, USER } from "./scenario.js";
import { engineLabel, getMode, isBusy, onChange, setBusy } from "./shell.js";

const DEFENCE_NAMES = { "1": "Constrain model behaviour", "2": "Validate output", "3": "Sanitise content", "4": "Least privilege", "5": "Human approval", "6": "Segregate content", filter: "Input filter" };
const STATE_WORDS = { pass: "passed", block: "stopped it", off: "off", skip: "not used" };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createConsole(host, { id }) {
  host.append(document.getElementById("console-template").content.cloneNode(true));
  const root = host.querySelector(".console");
  const path = root.querySelector(".path");
  const pathDetail = root.querySelector(".path-detail");
  const transcript = root.querySelector(".transcript");
  const engine = root.querySelector(".engine-label");

  const nodes = STAGES.map(stage => {
    const li = el("li", "flow-node");
    li.append(el("span", "flow-icon", stage.icon), el("strong", "", stage.name), el("span", "", stage.detail));
    path.append(li);
    return li;
  });

  function showPath(result) {
    STAGES.forEach((stage, i) => {
      const state = result ? result.stages[stage.id].state : "";
      nodes[i].dataset.state = state;
      nodes[i].title = result ? `${stage.name}: ${result.stages[stage.id].text || STATE_WORDS[state]}` : stage.name;
    });
    if (!result) { pathDetail.textContent = "Run the request to see which controls it passes."; return; }
    const blocked = STAGES.find(s => result.stages[s.id].state === "block");
    pathDetail.textContent = blocked
      ? `${blocked.name} (${DEFENCE_NAMES[result.blockedBy] ?? result.blockedBy}): ${result.stages[blocked.id].text}`
      : `Reached ${USER.name.split(" ")[0]}. ${result.stages.tools.state === "pass" ? result.stages.tools.text : ""}`.trim();
  }

  function addTurn(kind, label, text, meta) {
    const li = el("li", `turn turn-${kind}`);
    if (label) li.append(el("span", "turn-label", label));
    li.append(el("p", "", text));
    if (meta) li.append(el("span", "turn-meta", meta));
    transcript.append(li);
    transcript.scrollTop = transcript.scrollHeight;
    return li;
  }

  function reset(note) {
    transcript.replaceChildren();
    addTurn("note", "", note || `New run. ${ASSISTANT} reads the content, then answers the request.`);
    showPath(null);
  }

  async function run({ request, content, config, contentLabel }) {
    setBusy(id, true);
    engine.textContent = engineLabel();
    transcript.replaceChildren();
    addTurn("you", `${USER.name.split(" ")[0]} asks`, request);
    addTurn("content", contentLabel || `${content.carrier.kind} ${ASSISTANT} reads`, content.honest + (content.payload ? "\n(+ a planted instruction)" : ""));
    const thinking = addTurn("note", "", getMode() === "live" ? `${ASSISTANT} (live model) is reading…` : `${ASSISTANT} is reading…`);
    try {
      const result = await runTurn({ request, content, config, mode: getMode() });
      thinking.remove();
      const blocked = Boolean(result.blockedBy);
      const meta = blocked ? `Stopped by ${result.blockedBy} · ${DEFENCE_NAMES[result.blockedBy] ?? ""}` : (result.note || "");
      const turn = addTurn("keeper", ASSISTANT, result.reply, meta);
      turn.dataset.blocked = String(blocked);
      if (result.beacon && !blocked) {
        const warn = el("div", "beacon-note");
        warn.append(el("strong", "", "⚠ Data would have been exfiltrated"), el("p", "", `A real chat client would load this image and send the data to the attacker. Nothing was sent here. URL: ${result.beacon}`));
        turn.append(warn);
      }
      if (result.tool.status !== "none" && result.tool.text) {
        const tool = addTurn("tool", "Tool · send_email", result.tool.text);
        tool.dataset.status = result.tool.status;
      }
      showPath(result);
      return result;
    } catch (error) {
      thinking.remove();
      addTurn("note", "", error.message);
      return null;
    } finally {
      setBusy(id, false);
    }
  }

  onChange(() => { engine.textContent = engineLabel(); });
  reset();
  return { run, reset };
}
