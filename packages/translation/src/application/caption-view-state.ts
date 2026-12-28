import type { CaptionError } from "../domain/caption/caption-error";
import type { ProviderError } from "../domain/contract/provider-error";
import type { CaptionLoadError } from "./caption-load-error";
import type { ViewState } from "./view-state";

export type CaptionFailure = ProviderError | CaptionError | CaptionLoadError;

export type CaptionViewState = ViewState<CaptionFailure>;
