import { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { Block } from "@lambe/translation/domain/text/block";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { PageSurface, SurfaceView } from "../ports/page-surface";
import type { PassagesListener } from "../ports/page-translation-status";
import type { PageBlocks } from "./page-blocks";

export class PassageReading {
  private readonly asked = new Map<string, BlockId>();
  private readonly views = new Map<string, SurfaceView>();
  private readonly listeners = new Set<PassagesListener>();
  private pageView: SurfaceView = "original";
  private paired = false;
  private announced = "";

  public constructor(
    private readonly surface: PageSurface,
    private readonly blocks: PageBlocks,
  ) {}

  public follow(listener: PassagesListener): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  public showPage(view: SurfaceView): void {
    this.clear();
    this.pageView = view;
    this.surface.show(view);
  }

  public expectTranslatedPage(): void {
    this.clear();
    this.pageView = "translated";
  }

  public isPageTranslated(): boolean {
    return this.pageView === "translated";
  }

  public isPaired(): boolean {
    return this.paired;
  }

  public pair(paired: boolean, target: LanguageCode): void {
    this.paired = paired;
    this.surface.pair(paired ? Option.some(target) : Option.none());
  }

  public flip(id: BlockId): void {
    const shown = this.views.get(id.value) ?? this.pageView;
    const view = shown === "translated" ? "original" : "translated";

    this.views.set(id.value, view);
    this.surface.showPassage(id, view);
  }

  public ask(id: BlockId): void {
    if (this.pageView === "original") this.views.set(id.value, "translated");

    this.asked.set(id.value, id);
    this.announce(this.waiting());
  }

  public answer(key: string): void {
    if (this.asked.delete(key)) this.announce(this.waiting());
  }

  public forget(key: string): void {
    this.views.delete(key);
    this.answer(key);
  }

  public rest(): void {
    this.announce([]);
  }

  public waiting(): BlockId[] {
    return [...this.asked.values()];
  }

  public waitingBlocks(): Block[] {
    return this.blocks.among(this.waiting());
  }

  public missed(): string[] {
    return [...this.asked.keys()].filter((key) => this.blocks.isLeftOriginal(key));
  }

  public isAsked(key: string): boolean {
    return this.asked.has(key);
  }

  public isWatched(key: string): boolean {
    return this.blocks.isNear(key) || this.isAsked(key);
  }

  public isInSight(key: string): boolean {
    return this.blocks.isOnScreen(key) || this.isAsked(key);
  }

  public holdsTranslation(): boolean {
    return this.asked.size > 0 || [...this.views.values()].includes("translated");
  }

  private clear(): void {
    this.views.clear();
    this.asked.clear();
    this.rest();
  }

  private announce(waiting: BlockId[]): void {
    const keys = waiting.map(({ value }) => value).join(" ");

    if (keys === this.announced) return;

    this.announced = keys;

    for (const listener of this.listeners) listener(waiting);
  }
}
