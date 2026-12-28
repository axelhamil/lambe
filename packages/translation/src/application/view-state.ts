import type { ProviderError } from "../domain/contract/provider-error";

export interface TranslationProgress {
  done: number;
  total: number;
}

export type ViewState<Failure = ProviderError> =
  | { kind: "original" }
  | { kind: "translating"; progress?: TranslationProgress }
  | { kind: "translated"; untranslated?: number }
  | { kind: "error"; error: Failure };

type StateListener<Failure> = (state: ViewState<Failure>) => void;

export function isShowingTranslation(state: ViewState<unknown>): boolean {
  return state.kind === "translating" || state.kind === "translated";
}

export function translatedView(untranslated: number): ViewState<never> {
  return untranslated > 0 ? { kind: "translated", untranslated } : { kind: "translated" };
}

export function translatingView(progress: TranslationProgress): ViewState<never> {
  return progress.done > 0 ? { kind: "translating", progress } : { kind: "translating" };
}

export class ViewStateStore<Failure = ProviderError> {
  private view: ViewState<Failure> = { kind: "original" };
  private readonly listeners = new Set<StateListener<Failure>>();

  public current(): ViewState<Failure> {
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

  public subscribe(listener: StateListener<Failure>): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  public set(state: ViewState<Failure>): void {
    this.view = state;

    for (const listener of this.listeners) listener(state);
  }
}

export abstract class ViewStateSource<Failure = ProviderError> {
  protected readonly views = new ViewStateStore<Failure>();

  public state(): ViewState<Failure> {
    return this.views.current();
  }

  public subscribe(listener: StateListener<Failure>): () => void {
    return this.views.subscribe(listener);
  }
}
