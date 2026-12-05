import { CATEGORIES } from "./categories.js";
import { getWorkspaces, setWorkspaces, saveWorkspace } from "./workspaces.js";
const $ = id => document.getElementById(id);
let rules = [];

async function save() { await chrome.storage.sync.set({ rules }); render(); }

function render() {
  $("rules").replaceChildren(...rules.map((r, i) => {
    const li = document.createElement("li");
    const text = document.createElement("span");
    text.textContent = `${r.site} → ${r.category}`;
    const del = document.createElement("button");
    del.textContent = "Remove";
    del.onclick = () => { rules.splice(i, 1); save(); };
    li.append(text, del);
    return li;
  }));
  const names = new Set([...CATEGORIES.map(c => c.name), ...rules.map(r => r.category)]);
  $("names").replaceChildren(...[...names].map(n => new Option(n)));
}

$("form").onsubmit = e => {
  e.preventDefault();
  const site = $("site").value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
  const category = $("category").value.trim();
  if (!site || !category) return;
  rules = rules.filter(r => r.site !== site).concat({ site, category });
  e.target.reset();
  save();
};

chrome.storage.sync.get("rules").then(data => { rules = data.rules || []; render(); });

let editing; // id of the workspace in the editor

function button(text, onclick) {
  const b = document.createElement("button");
  b.textContent = text; b.onclick = onclick;
  return b;
}

async function renderSpaces() {
  $("spaceList").replaceChildren(...(await getWorkspaces()).map(w => {
    const li = document.createElement("li");
    const text = document.createElement("span");
    text.textContent = `${w.name} (${w.urls.length} tabs)`;
    const actions = document.createElement("span");
    actions.append(
      button("Edit", () => { editing = w.id; $("spaceName").value = w.name; $("urls").value = w.urls.join("\n"); $("spaceName").focus(); }),
      button("Delete", async () => {
        if (!confirm(`Delete workspace "${w.name}"?`)) return;
        await setWorkspaces((await getWorkspaces()).filter(x => x.id !== w.id));
        if (editing === w.id) $("spaceForm").reset();
        renderSpaces();
      }));
    li.append(text, actions);
    return li;
  }));
}

function toUrl(line) {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(line) ? line : "https://" + line);
    return /^(https?|file):$/.test(url.protocol) ? url.href : null;
  } catch { return null; }
}

$("spaceForm").onreset = () => { editing = undefined; $("error").textContent = ""; };
$("spaceForm").onsubmit = async e => {
  e.preventDefault();
  const lines = $("urls").value.split("\n").map(l => l.trim()).filter(Boolean);
  const name = $("spaceName").value.trim();
  const bad = lines.find(l => !toUrl(l));
  if (bad || !name || !lines.length) { $("error").textContent = bad ? `Not a valid address: ${bad}` : "Add a name and at least one address."; return; }
  if (!editing && (await getWorkspaces()).some(w => w.name.toLowerCase() === name.toLowerCase()) && !confirm(`Replace workspace "${name}"?`)) return;
  if (!await saveWorkspace(name, lines.map(toUrl), editing)) { $("error").textContent = "Another workspace already has that name."; return; }
  e.target.reset();
  renderSpaces();
};

chrome.storage.local.get("alerts").then(d => { $("alerts").checked = d.alerts !== false; });
$("alerts").onchange = () => chrome.storage.local.set({ alerts: $("alerts").checked });
renderSpaces();
