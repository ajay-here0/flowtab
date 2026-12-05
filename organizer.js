// The extension's backend: watches for duplicate tabs and opens workspaces.
// Everything the worker must remember lives in storage, because the browser stops idle workers.
const webUrl = u => /^https?:/.test(u || "");

// Run state changes one at a time so quick tab events cannot overwrite each other.
let chain = Promise.resolve();
const queue = job => (chain = chain.then(job).catch(e => console.warn(e)));

async function state() {
  const { seen = {}, quiet = {} } = await chrome.storage.session.get(["seen", "quiet"]);
  return { seen, quiet }; // seen: tabId -> last checked URL, quiet: tabIds opened by a workspace
}

async function remember() {
  const { seen, quiet } = await state();
  for (const t of await chrome.tabs.query({})) if (webUrl(t.url)) seen[t.id] = t.url;
  await chrome.storage.session.set({ seen, quiet });
}
chrome.runtime.onInstalled.addListener(() => queue(remember));
chrome.runtime.onStartup.addListener(() => queue(remember));

async function check(tabId, change, tab) {
  const { seen, quiet } = await state();
  if (quiet[tabId]) {
    // Workspace tabs (including their redirects) never raise an alert.
    if (webUrl(tab.url)) seen[tabId] = tab.url;
    if (change.status === "complete") delete quiet[tabId];
    return chrome.storage.session.set({ seen, quiet });
  }
  if (!webUrl(tab.url) || seen[tabId] === tab.url) return;
  seen[tabId] = tab.url;
  await chrome.storage.session.set({ seen });

  const { alerts = true } = await chrome.storage.local.get("alerts");
  if (!alerts) return;
  const old = (await chrome.tabs.query({})).find(t => t.id !== tabId && t.incognito === tab.incognito && t.url === tab.url);
  if (old) await ask(old, tab);
}

async function ask(old, tab) {
  if (tab.incognito) return; // the prompt window cannot act safely across private browsing
  const page = chrome.runtime.getURL("duplicate.html");
  // Only one prompt at a time: replace any earlier one.
  const earlier = (await chrome.runtime.getContexts({ contextTypes: ["TAB"] })).filter(c => c.documentUrl.startsWith(page));
  for (const c of earlier) await chrome.windows.remove(c.windowId).catch(() => {});
  const parent = await chrome.windows.get(tab.windowId);
  const width = 440, height = 270;
  await chrome.windows.create({
    url: `${page}?old=${old.id}&new=${tab.id}`, type: "popup", width, height,
    left: Math.max(0, Math.round(parent.left + (parent.width - width) / 2)),
    top: Math.max(0, parent.top + 90)
  });
}

chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (change.url || change.status === "complete") queue(() => check(tabId, change, tab));
});

chrome.tabs.onRemoved.addListener(tabId => queue(async () => {
  const { seen, quiet } = await state();
  delete seen[tabId]; delete quiet[tabId];
  await chrome.storage.session.set({ seen, quiet });
}));

// mode "keep": add to the window, skipping pages already open there.
// mode "fresh": replace the window's tabs. Pinned tabs always stay.
async function openWorkspace(id, windowId, mode) {
  const { workspaces = [] } = await chrome.storage.local.get("workspaces");
  const space = workspaces.find(w => w.id === id);
  if (!space?.urls.length) return;
  const before = await chrome.tabs.query({ windowId });
  const staying = mode === "fresh" ? before.filter(t => t.pinned) : before;
  const present = new Set(staying.map(t => t.url || t.pendingUrl));
  const opened = [];
  for (const url of new Set(space.urls)) {
    if (present.has(url)) continue;
    // Queued so the tab is marked quiet before its first update is checked.
    await queue(async () => {
      const tab = await chrome.tabs.create({ windowId, url, active: false });
      const { quiet } = await state();
      quiet[tab.id] = true;
      await chrome.storage.session.set({ quiet });
      opened.push(tab.id);
    });
  }
  if (opened.length) {
    await chrome.tabs.update(opened[0], { active: true });
    const groupId = await chrome.tabs.group({ tabIds: opened, createProperties: { windowId } });
    await chrome.tabGroups.update(groupId, { title: space.name, color: "orange" });
  }
  // Close old tabs only after the new ones exist, so the window never empties.
  if (mode === "fresh") {
    const wanted = new Set(space.urls);
    const extra = before.filter(t => !t.pinned).map(t => t.id);
    if (!opened.length && !staying.some(t => wanted.has(t.url))) return;
    if (extra.length) await chrome.tabs.remove(extra);
  }
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type !== "openWorkspace") return;
  openWorkspace(msg.id, msg.windowId, msg.mode).then(() => reply({ ok: true }), e => reply({ ok: false, error: e.message }));
  return true;
});
