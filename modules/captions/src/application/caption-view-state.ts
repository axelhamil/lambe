import type { ViewState } from "@lambe/translation/application/view-state";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { CaptionError } from "../domain/playback/caption-error";
import type { CaptionLoadError } from "./caption-load-error";

export type CaptionFailure = ProviderError | CaptionError | CaptionLoadError;

export type CaptionViewState = ViewState<CaptionFailure>;
