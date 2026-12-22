import type { CaptionError } from "../domain/caption/caption-error";
import type { ProviderError } from "../domain/provider/provider-error";
import type { CaptionLoadError } from "./caption-load-error";

export interface TranslationProgress {
  done: number;
  total: number;
}

export type ViewState =
  | { kind: "original" }
  | { kind: "translating"; progress?: TranslationProgress }
  | { kind: "translated"; untranslated?: number }
  | { kind: "error"; error: ProviderError | CaptionError | CaptionLoadError };

type StateListener = (state: ViewState) => void;

export function isShowingTranslation(state: ViewState): boolean {
  return state.kind === "translating" || state.kind === "translated";
}

export function translatedView(untranslated: number): ViewState {
  return untranslated > 0 ? { kind: "translated", untranslated } : { kind: "translated" };
}

export function translatingView(progress: TranslationProgress): ViewState {
  return progress.done > 0 ? { kind: "translating", progress } : { kind: "translating" };
}

export class ViewStateStore {
  private view: ViewState = { kind: "original" };
  private readonly listeners = new Set<StateListener>();

  public current(): ViewState {
    return this.view;
  }

  public isShowingTranslation(): boolean {
    return isShowingTranslation(this.view);
  }

  public complete(untranslated: number): void {
    const { view } = this;

    if (!isShowingTranslation(view)) return;

    if (view.kind === "translated" && (view.untranslated ?? 0) === untranslated) return;

    this.set(translatedView(untranslated));
  }

  public advance(progress: TranslationProgress): void {
    if (this.view.kind !== "translating") return;

    this.set(translatingView(progress));
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  public set(state: ViewState): void {
    this.view = state;

    for (const listener of this.listeners) listener(state);
  }
}

export abstract class ViewStateSource {
  protected readonly views = new ViewStateStore();

  public state(): ViewState {
    return this.views.current();
  }

  public subscribe(listener: StateListener): () => void {
    return this.views.subscribe(listener);
  }
}
