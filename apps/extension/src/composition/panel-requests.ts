import type { ModelCatalog } from "@lambe/translation/application/ports/model-catalog";
import type { HostAccess } from "../access/host-access";
import { isGranted } from "../access/registrations";
import { sitePatternOf } from "../access/web-origin";
import { isConsented } from "../activation/consent-gate";
import type { OpenOptionsMessage } from "../messaging/worker-messages";
import type { ProviderSettings } from "../settings/settings";
import type { SettingsStore } from "../settings/settings-store";
import { changeSiteRule } from "../settings/site-rule";

export interface PanelRequestDeps {
  settings: SettingsStore;
  access: Pick<HostAccess, "granted">;
  catalogOf(provider: ProviderSettings): ModelCatalog;
  openOptions(message: OpenOptionsMessage): Promise<void>;
}

export interface PanelRequests {
  installedModels(): Promise<string[] | undefined>;
  autoTranslate(origin: string): Promise<void>;
}

const LIST_TIMEOUT_MS = 3000;

export function panelRequests(deps: PanelRequestDeps): PanelRequests {
  const mayTranslate = async (origin: string): Promise<boolean> => {
    const { settings } = await deps.settings.load();
    const granted = await deps.access.granted();

    return (
      isConsented(settings) &&
      sitePatternOf(origin)
        .filter((pattern) => isGranted(granted, pattern))
        .isSome()
    );
  };

  return {
    async installedModels() {
      const { provider } = (await deps.settings.load()).settings;
      const listed = await deps.catalogOf({ ...provider, timeoutMs: LIST_TIMEOUT_MS }).listModels();

      return listed.isSuccess ? listed.getValue() : undefined;
    },
    async autoTranslate(origin) {
      if (!(await mayTranslate(origin)))
        return deps.openOptions({ type: "lambe/open-options", section: "sites", origin });

      const saved = await deps.settings.update((current) => ({
        ...current,
        sites: changeSiteRule(current.sites, origin, { autoTranslate: true }),
      }));

      if (saved.isFailure)
        console.warn("Lambë could not translate this site on its own.", saved.getError().code);
    },
  };
}
