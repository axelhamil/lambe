import type { Result } from "@lambe/kernel/result";
import type { SavedSettings } from "@lambe/settings/application/ports/settings-repository";
import type { SettingsChange } from "@lambe/settings/domain/settings-change";
import { toast } from "sonner";
import { renderError } from "../i18n/render-error";
import { useOptions } from "./options-context";

export function toastResult<E>(
  result: Result<unknown, E>,
  success: string,
  failure?: (error: E) => string,
): void {
  if (result.isSuccess) {
    toast.success(success);

    return;
  }

  if (failure) toast.error(failure(result.getError()));
}

export function toastSaved(saved: SavedSettings, success: string): void {
  toastResult(saved, success, renderError);
}

export function useSavedChange() {
  const { actions } = useOptions();

  return (change: SettingsChange, success: string): void => {
    void actions.changeSettings.execute(change).then((saved) => toastSaved(saved, success));
  };
}
