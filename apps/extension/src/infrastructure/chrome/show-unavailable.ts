export interface ActionBadge {
  setBadgeText(details: { tabId: number; text: string }): Promise<void>;
  setTitle(details: { tabId: number; title: string }): Promise<void>;
}

export interface UnavailableTitles {
  unavailable: string;
  idle: string;
}

const UNAVAILABLE_MS = 3000;

export async function showUnavailable(
  action: ActionBadge,
  tabId: number,
  titles: UnavailableTitles,
): Promise<void> {
  await action.setBadgeText({ tabId, text: "!" });
  await action.setTitle({ tabId, title: titles.unavailable });

  setTimeout(() => {
    void action.setBadgeText({ tabId, text: "" }).catch(() => undefined);
    void action.setTitle({ tabId, title: titles.idle }).catch(() => undefined);
  }, UNAVAILABLE_MS);
}
