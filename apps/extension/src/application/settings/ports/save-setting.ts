import type { PageChange } from "@lambe/settings/domain/settings-change";

export type SaveSetting = (change: PageChange) => Promise<boolean>;
