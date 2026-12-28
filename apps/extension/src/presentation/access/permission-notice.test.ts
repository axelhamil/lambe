import { describe, expect, test } from "bun:test";
import type {
  PermissionChangeDone,
  PermissionChangeError,
} from "@lambe/access/application/services/permission-changes";
import { Result } from "@lambe/kernel/result";
import { t } from "../shell/i18n/t";
import { type Change, changeNoticeOf } from "./permission-notice";

describe("permission notice", () => {
  test("an_access_that_stays_says_why_once", () => {
    const needed: Change = Result.ok<PermissionChangeDone, PermissionChangeError>({
      kept: ["neededElsewhere", "neededElsewhere"],
    });
    const http: Change = Result.ok<PermissionChangeDone, PermissionChangeError>({
      kept: ["httpSites"],
    });

    expect(changeNoticeOf(needed).unwrap()).toBe(t("options.sites.keptNeeded"));
    expect(changeNoticeOf(http).unwrap()).toBe(t("options.sites.keptHttp"));
  });
});
