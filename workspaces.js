// Shared by the popup and the settings page.
export async function getWorkspaces() {
  return (await chrome.storage.local.get("workspaces")).workspaces || [];
}
export const setWorkspaces = workspaces => chrome.storage.local.set({ workspaces });

// Saving under an existing name replaces that workspace. Pass id to edit (and rename) one.
export async function saveWorkspace(name, urls, id) {
  const list = await getWorkspaces();
  const same = list.find(w => w.name.toLowerCase() === name.toLowerCase());
  if (id && same && same.id !== id) return false;
  const target = id || same?.id || crypto.randomUUID();
  const item = { id: target, name, urls: [...new Set(urls)] };
  const at = list.findIndex(w => w.id === target);
  at < 0 ? list.push(item) : list.splice(at, 1, item);
  await setWorkspaces(list);
  return true;
}
