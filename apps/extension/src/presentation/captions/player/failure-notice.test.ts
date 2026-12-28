import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { CaptionViewState as ViewState } from "@lambe/captions/application/caption-view-state";
import { YOUTUBE_SELECTORS } from "@lambe/captions/infrastructure/youtube/surface/youtube-selectors";
import {
  type ProviderErrorCode,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import { installPanels, removePanels } from "../../../composition/panels/testing/install-panels";
import { fakeUiText } from "../../shell/i18n/testing/fake-ui-text";
import { type FailureNotice, mountFailureNotice } from "./failure-notice";

const FIXTURE = readFileSync(
  new URL(
    "../../../../../../packages/translation/fixtures/youtube/watch-player.html",
    import.meta.url,
  ),
  "utf8",
);

const ACTION = "[data-slot=alert-description] button";

const onRetry = mock(() => {});
const onSettings = mock(() => {});
let notice: FailureNotice;

function shadow(): ShadowRoot | undefined {
  const host = document.querySelector(`${YOUTUBE_SELECTORS.player} > lambe-failure-notice`);

  return host?.shadowRoot ?? undefined;
}

function click(selector: string): void {
  shadow()
    ?.querySelector(selector)
    ?.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
}

function failure(code: ProviderErrorCode): ViewState {
  return { kind: "error", error: providerError(code, code, { baseUrl: "http://server" }) };
}

beforeEach(() => {
  installPanels();
  document.body.innerHTML = new DOMParser().parseFromString(FIXTURE, "text/html").body.innerHTML;
  onRetry.mockClear();
  onSettings.mockClear();
  notice = mountFailureNotice(document, { onRetry, onSettings }, fakeUiText);
});

afterEach(() => {
  notice.destroy();
  removePanels();
  document.body.replaceChildren();
});

describe("failure notice", () => {
  test("a_failure_is_announced_and_leaves_when_the_captions_resume", () => {
    notice.render(failure("PROVIDER_UNREACHABLE"));

    expect(shadow()?.querySelector("[role=alert]")?.textContent).toBe(
      "No model server at http://server.",
    );

    notice.render({ kind: "translating" });

    expect(shadow()).toBeUndefined();
  });

  test("each_failure_offers_the_action_that_fixes_it", () => {
    notice.render(failure("PROVIDER_UNREACHABLE"));
    click(ACTION);
    notice.render(failure("PROVIDER_UNAUTHORIZED"));
    click(ACTION);

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onSettings).toHaveBeenCalledTimes(1);

    notice.render({ kind: "error", error: { code: "NO_CAPTIONS", message: "" } });

    expect(shadow()?.querySelector(ACTION)).toBeNull();
  });

  test("closing_the_notice_never_reaches_the_player", () => {
    const onPlayer = mock(() => {});

    document.querySelector(YOUTUBE_SELECTORS.player)?.addEventListener("click", onPlayer);
    notice.render(failure("PROVIDER_UNREACHABLE"));
    click("[aria-label='<failure.close>']");

    expect(shadow()).toBeUndefined();
    expect(onPlayer).not.toHaveBeenCalled();
  });
});
