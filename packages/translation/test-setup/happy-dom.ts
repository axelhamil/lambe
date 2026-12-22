import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register({
  settings: {
    disableCSSFileLoading: true,
    disableJavaScriptFileLoading: true,
    disableIframePageLoading: true,
    handleDisabledFileLoadingAsSuccess: true,
  },
});

function assignedSlotOf(node: Element | Text): HTMLSlotElement | null {
  const slots = node.parentElement?.shadowRoot?.querySelectorAll("slot") ?? [];

  return [...slots].find((slot) => slot.assignedNodes().includes(node)) ?? null;
}

for (const { prototype } of [Element, Text])
  Object.defineProperty(prototype, "assignedSlot", {
    configurable: true,
    get(this: Element | Text) {
      return assignedSlotOf(this);
    },
  });
