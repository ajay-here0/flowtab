import { CATEGORIES, categorize, colorOf } from "./categories.js";
import { getWorkspaces, saveWorkspace } from "./workspaces.js";
const $ = id => document.getElementById(id);
let tabs = [], custom = [], currentWindow;
const closed = new Set(); // collapsed category names

async function load() {
  ({ rules: custom = [] } = await chrome.storage.sync.get("rules"));
  currentWindow = (await chrome.windows.getCurrent()).id;
  tabs = await chrome.tabs.query({});
  render();
  await renderSpaces();
}

const address = t => t.url || t.pendingUrl || "";

function filtered() {
  const words = $("search").value.toLowerCase().split(/\s+/).filter(Boolean);
  return tabs.map(t => ({ ...t, category: categorize(address(t), custom) }))
    .filter(t => words.every(w => `${t.title} ${address(t)} ${t.category}`.toLowerCase().includes(w)));
}

async function jump(tab) {
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
  window.close();
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function render() {
  const shown = filtered();
  const searching = $("search").value.trim() !== "";
  const order = [...new Set([...CATEGORIES.map(c => c.name), ...custom.map(r => r.category), "Other"])];
  $("summary").textContent = `${shown.length} of ${tabs.length} tabs`;
  $("list").replaceChildren();

  for (const name of order) {
    const items = shown.filter(t => t.category === name);
    if (!items.length) continue;
    const section = el("details");
    section.open = searching || !closed.has(name);
    const head = el("summary");
    const keep = el("button", "mini", "Save");
    keep.title = "Save these tabs as a workspace";
    keep.onclick = e => { e.preventDefault(); e.stopPropagation(); askName(items.map(address), name); };
    head.append(el("span", "dot " + colorOf(name)), el("span", "name", name), keep, el("span", "count", String(items.length)));
    head.onclick = () => { if (!searching) section.open ? closed.add(name) : closed.delete(name); };
    section.append(head);

    for (const tab of items) {
      const row = el("div", "tab" + (tab.active && tab.windowId === currentWindow ? " active" : ""));
      const open = el("button", "open");
      open.title = address(tab);
      const icon = el("img");
      icon.alt = "";
      icon.src = tab.favIconUrl || "icons/icon16.png";
      icon.onerror = () => { icon.onerror = null; icon.src = "icons/icon16.png"; };
      open.append(icon, el("span", "title", tab.title || address(tab)));
      open.onclick = () => jump(tab);
      const close = el("button", "close", "×");
      close.title = "Close tab";
      close.onclick = async () => { await chrome.tabs.remove(tab.id); tabs = tabs.filter(t => t.id !== tab.id); render(); };
      row.append(open, close);
      section.append(row);
    }
    $("list").append(section);
  }
  if (!shown.length) $("list").append(el("p", "empty", "No matching tabs."));
}

// Native tab groups, current window only. Pinned tabs and your existing manual groups are left alone.
async function groupTabs() {
  const here = await chrome.tabs.query({ currentWindow: true, pinned: false });
  const buckets = {};
  for (const t of here.filter(t => t.groupId === -1)) {
    (buckets[categorize(address(t), custom)] ||= []).push(t.id);
  }
  const groups = await chrome.tabGroups.query({ windowId: currentWindow });
  for (const [name, tabIds] of Object.entries(buckets)) {
    if (name === "Other") continue;
    const existing = groups.find(g => g.title === name);
    const groupId = await chrome.tabs.group(existing ? { groupId: existing.id, tabIds } : { tabIds });
    await chrome.tabGroups.update(groupId, { title: name, color: colorOf(name) });
  }
  await load();
}

async function ungroupTabs() {
  const ids = (await chrome.tabs.query({ currentWindow: true })).filter(t => t.groupId !== -1).map(t => t.id);
  if (ids.length) await chrome.tabs.ungroup(ids);
  await load();
}

// Keeps the active or pinned copy of each URL. Pinned tabs are never closed.
async function closeDuplicates() {
  const seen = new Set(), extra = [];
  const ranked = [...tabs].sort((a, b) => (b.pinned - a.pinned) || (b.active - a.active));
  for (const t of ranked) {
    const key = `${t.incognito}|${address(t)}`;
    if (seen.has(key) && !t.pinned && !t.active) extra.push(t.id);
    seen.add(key);
  }
  if (!extra.length) { $("summary").textContent = "No duplicate tabs."; return; }
  if (confirm(`Close ${extra.length} duplicate tab(s)?`)) { await chrome.tabs.remove(extra); await load(); }
}

let pending = []; // URLs waiting for a workspace name

function askName(urls, suggestion = "") {
  pending = urls.filter(u => /^(https?|file):/.test(u));
  if (!pending.length) { $("summary").textContent = "No web pages to save."; return; }
  $("saveForm").hidden = false;
  $("spaceName").value = suggestion;
  $("spaceName").select();
}

async function renderSpaces() {
  const list = await getWorkspaces();
  $("spaceList").replaceChildren(...list.map(space => {
    const row = el("div", "row");
    const label = el("span", "name", `${space.name} (${space.urls.length})`);
    label.title = space.urls.join("\n");
    const open = el("button", "", "Open");
    open.onclick = () => {
      const run = mode => async () => {
        // The background worker does the work, so it finishes even if this popup closes.
        const res = await chrome.runtime.sendMessage({ type: "openWorkspace", id: space.id, windowId: currentWindow, mode });
        res?.ok ? window.close() : ($("summary").textContent = "Could not open: " + (res?.error || "unknown error"));
      };
      const keep = el("button", "primary", "Keep tabs");
      keep.title = "Add the workspace to your current tabs";
      keep.onclick = run("keep");
      const fresh = el("button", "danger", "Start fresh");
      fresh.title = "Close this window's unpinned tabs, then open the workspace";
      fresh.onclick = run("fresh");
      const back = el("button", "", "Cancel");
      back.onclick = renderSpaces;
      row.replaceChildren(label, keep, fresh, back);
    };
    row.append(label, open);
    return row;
  }));
  if (!list.length) $("spaceList").append(el("div", "empty", "None yet. Save this window or a category."));
}

$("save").onclick = async () => askName((await chrome.tabs.query({ windowId: currentWindow })).map(address));
$("cancel").onclick = () => { $("saveForm").hidden = true; };
$("saveForm").onsubmit = async e => {
  e.preventDefault();
  const name = $("spaceName").value.trim();
  if (!name) return;
  if ((await getWorkspaces()).some(w => w.name.toLowerCase() === name.toLowerCase()) && !confirm(`Replace workspace "${name}"?`)) return;
  await saveWorkspace(name, pending);
  $("saveForm").hidden = true;
  await renderSpaces();
};

$("search").oninput = render;
$("search").onkeydown = e => { if (e.key === "Enter") { const first = $("list").querySelector(".open"); first?.click(); } };
$("group").onclick = groupTabs;
$("ungroup").onclick = ungroupTabs;
$("dupes").onclick = closeDuplicates;
$("settings").onclick = () => chrome.runtime.openOptionsPage();
load();

// FocusFlow: session status, rabbit-hole alert and dashboard shortcut.
const mins = ms => { const m = Math.floor(ms / 6e4); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
async function renderFocus() {
  const { ff = {} } = await chrome.storage.local.get("ff"), s = ff.session, a = ff.alert;
  $("focusText").textContent = s ? `Focus ${s.status} · ${mins(s.focusMs)} · ${s.task}` : "No focus session. Start one in the dashboard.";
  $("focusText").title = s?.task || "";
  $("alertRow").hidden = !a;
  if (a) $("alertText").textContent = `Rabbit hole: ${a.mins} min on ${a.host}`;
}
$("dashboard").onclick = async () => {
  const url = chrome.runtime.getURL("dashboard.html"), [open] = await chrome.tabs.query({ url });
  if (open) { await chrome.tabs.update(open.id, { active: true }); await chrome.windows.update(open.windowId, { focused: true }); }
  else await chrome.tabs.create({ url });
  window.close();
};
$("back").onclick = () => chrome.runtime.sendMessage({ type: "alertAct", act: "back" }).then(() => window.close());
$("snooze").onclick = () => chrome.runtime.sendMessage({ type: "alertAct", act: "snooze" });
chrome.storage.onChanged.addListener(c => c.ff && renderFocus());
renderFocus();
