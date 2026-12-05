const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const oldId = Number(params.get("old")), newId = Number(params.get("new"));
const get = id => chrome.tabs.get(id).catch(() => null);

async function finish() {
  if ($("off").checked) await chrome.storage.local.set({ alerts: false });
  window.close();
}

$("switch").onclick = async () => {
  const [old, copy] = await Promise.all([get(oldId), get(newId)]);
  // Close the copy only if both tabs still show the same page.
  if (old && copy && old.url === copy.url) {
    await chrome.tabs.update(oldId, { active: true });
    await chrome.windows.update(old.windowId, { focused: true });
    await chrome.tabs.remove(newId);
  }
  await finish();
};
$("keep").onclick = finish;

get(oldId).then(tab => {
  if (!tab) return window.close();
  $("title").textContent = tab.title;
  $("url").textContent = tab.url;
});
