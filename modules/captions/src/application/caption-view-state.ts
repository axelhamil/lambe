import type { ViewState } from "@lambe/translation/application/view-state";
import type { CaptionFailure } from "../domain/playback/caption-error";

export type { CaptionFailure };

export type CaptionViewState = ViewState<CaptionFailure>;
