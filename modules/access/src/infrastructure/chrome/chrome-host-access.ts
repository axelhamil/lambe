import type { HostAccess } from "../../application/ports/host-access";

export const chromeHostAccess: HostAccess = {
  granted: async () => (await chrome.permissions.getAll()).origins ?? [],
  request: (origins) => chrome.permissions.request({ origins }),
  remove: (origins) => chrome.permissions.remove({ origins }),
};
