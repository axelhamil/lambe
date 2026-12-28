export const SELECTION_MENU_ID = "lambe-translate-selection";

const PAGES = ["http://*/*", "https://*/*", "file://*/*"];

interface MenuItem {
  id: string;
  title: string;
  contexts: ["selection"];
  documentUrlPatterns: string[];
}

export interface MenuRegistry {
  removeAll(): Promise<void>;
  create(item: MenuItem): unknown;
}

export async function installSelectionMenu(menus: MenuRegistry, title: string): Promise<void> {
  await menus.removeAll();
  menus.create({
    id: SELECTION_MENU_ID,
    title,
    contexts: ["selection"],
    documentUrlPatterns: PAGES,
  });
}
