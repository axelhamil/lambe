import type { HostAccess } from "../../application/ports/host-access";

export const chromeHostAccess: HostAccess = {
  granted: async () => (await chrome.permissions.getAll()).origins ?? [],
  request: (origins) => chrome.permissions.request({ origins }),
  remove: (origins) => chrome.permissions.remove({ origins }),
};

export function onGrantsChanged(listener: () => void): () => void {
  const { onAdded, onRemoved } = chrome.permissions;

  onAdded.addListener(listener);
  onRemoved.addListener(listener);

  return () => {
    onAdded.removeListener(listener);
    onRemoved.removeListener(listener);
  };
}
