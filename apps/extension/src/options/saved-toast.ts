import type { Result } from "@lambe/kernel/result";
import type { Settings } from "@lambe/settings/domain/settings";
import { toast } from "sonner";
import { problemNotice, type Saved } from "./sections/settings-access";
import { useSettings } from "./use-settings";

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

export function toastSaved(saved: Saved, success: string): void {
  toastResult(saved, success, problemNotice);
}

export function useSavedChange() {
  const { update } = useSettings();

  return (change: (current: Settings) => Settings, success: string): void => {
    void update(change).then((saved) => toastSaved(saved, success));
  };
}
