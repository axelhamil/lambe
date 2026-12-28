import { createContext, useContext } from "react";

const PortalContainer = createContext<HTMLElement | undefined>(undefined);

export const PortalContainerProvider = PortalContainer.Provider;

export function usePortalContainer(): HTMLElement | undefined {
  return useContext(PortalContainer);
}
