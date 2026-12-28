import type { PermissionChange } from "@lambe/access/application/services/permission-changes";
import type { AllowSiteUseCase } from "@lambe/access/application/use-cases/allow-site.use-case";
import type { KeptReason } from "@lambe/access/domain/needed-access";
import { Option } from "@lambe/kernel/option";
import { renderError } from "../shell/i18n/render-error";
import { type MessageKey, t } from "../shell/i18n/t";

export type Change = PermissionChange | Awaited<ReturnType<AllowSiteUseCase["execute"]>>;

const KEPT_NOTICE: Record<KeptReason, MessageKey> = {
  neededElsewhere: "options.sites.keptNeeded",
  httpSites: "options.sites.keptHttp",
};

function problemOf(code: string): string {
  switch (code) {
    case "PERMISSION_DENIED":
      return t("options.sites.denied");
    case "SITE_ADDRESS_INVALID":
      return t("options.sites.addInvalid");
    default:
      return renderError({ code });
  }
}

export function changeNoticeOf(change: Change): Option<string> {
  if (change.isFailure) return Option.some(problemOf(change.getError().code));

  const reasons = [...new Set(change.getValue().kept)];

  if (reasons.length === 0) return Option.none();

  return Option.some(reasons.map((reason) => t(KEPT_NOTICE[reason])).join(" "));
}
