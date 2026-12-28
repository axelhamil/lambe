import { Option } from "@lambe/kernel/option";
import type { CachePolicy } from "@lambe/translation/domain/contract/cache-policy";
import type { ProximityRank } from "@lambe/translation/domain/dispatch/translation-queue";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { Block, TranslatedRole } from "@lambe/translation/domain/text/block";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { isMenu, translatedRoleOf } from "../../domain/block/block-role";
import type { PageProgress } from "../../domain/translation/page-state";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";

export interface QueuePlace {
  id: BlockId;
  rank: ProximityRank;
  role: TranslatedRole;
  position: number;
}

export class PageBlocks {
  private readonly blocks = new Map<string, Block>();
  private readonly ranks = new Map<string, ProximityRank>();
  private readonly positions = new Map<string, number>();
  private readonly detected = new Map<string, LanguageCode>();
  private readonly located = new Set<string>();
  private readonly plain = new Set<string>();
  private readonly settled = new Set<string>();
  private readonly refused = new Set<string>();
  private readonly menusToFinish = new Set<string>();
  private readonly refreshing = new Set<string>();
  private nextPosition = 0;

  public constructor(private readonly page: PageTranslation) {}

  public add(block: Block): void {
    const key = block.id.value;

    this.blocks.set(key, block);
    this.positions.set(key, this.positions.get(key) ?? this.nextPosition++);
    this.reopen(key);
  }

  public forget(key: string): void {
    this.blocks.delete(key);
    this.ranks.delete(key);
    this.positions.delete(key);
    this.detected.delete(key);
    this.located.delete(key);
    this.plain.delete(key);
    this.menusToFinish.delete(key);
    this.refreshing.delete(key);
    this.reopen(key);
  }

  public reopen(key: string): void {
    this.settled.delete(key);
    this.refused.delete(key);
  }

  public startOver(): void {
    this.settled.clear();
    this.refused.clear();
    this.menusToFinish.clear();
  }

  public all(): Block[] {
    return [...this.blocks.values()];
  }

  public among(keys: string[]): Block[] {
    return keys.flatMap((key) => this.blocks.get(key) ?? []);
  }

  public awaited(): Block[] {
    return this.among(this.page.waitingPassages().map(({ value }) => value));
  }

  public locate(key: string, rank: Option<ProximityRank>): void {
    this.located.add(key);

    if (rank.isSome()) this.ranks.set(key, rank.unwrap());
    else this.ranks.delete(key);
  }

  public nearKeys(): string[] {
    return [...this.ranks.keys()];
  }

  public nearestFirst(): Block[] {
    return this.among(
      [...this.ranks].sort(([, left], [, right]) => left - right).map(([key]) => key),
    );
  }

  public isWatched(key: string): boolean {
    return this.ranks.has(key) || this.page.awaitsPassage(key);
  }

  public isInSight(key: string): boolean {
    return this.isOnScreen(key) || this.page.awaitsPassage(key);
  }

  public mainTextOnScreen(): string[] {
    return this.nearKeys().filter(
      (key) => this.isOnScreen(key) && this.blocks.get(key)?.role === "main",
    );
  }

  public isTextOnScreen(key: string): boolean {
    const block = this.blocks.get(key);

    return block !== undefined && this.isOnScreen(key) && !isMenu(block.role);
  }

  public placeInQueue(key: string): Option<QueuePlace> {
    const block = this.blocks.get(key);
    const rank = this.ranks.get(key);

    if (block === undefined || rank === undefined) return Option.none();

    const position = this.positions.get(key) ?? 0;

    return this.roleOf(block).map((role) => ({ id: block.id, rank, role, position }));
  }

  public markPlain(key: string, plain: boolean): void {
    if (plain) this.plain.add(key);
    else this.plain.delete(key);
  }

  public isPlain(key: string): boolean {
    return this.plain.has(key);
  }

  public holdsText(key: string): boolean {
    return this.blocks.has(key) && !this.plain.has(key);
  }

  public noteLanguage(key: string, language: Option<LanguageCode>): void {
    if (language.isSome()) this.detected.set(key, language.unwrap());
    else this.detected.delete(key);
  }

  public notedLanguage(key: string): Option<LanguageCode> {
    return Option.fromNullable(this.detected.get(key));
  }

  public finishMenus(keys: string[]): void {
    for (const key of keys) {
      const block = this.blocks.get(key);

      if (block !== undefined && isMenu(block.role)) this.menusToFinish.add(key);
    }
  }

  public isMenuToFinish(key: string): boolean {
    return this.menusToFinish.has(key);
  }

  public refreshAll(): void {
    this.refreshing.clear();

    for (const key of this.blocks.keys()) this.refreshing.add(key);
  }

  public cachePolicyFor(batch: Block[]): CachePolicy {
    return batch.some(({ id }) => this.refreshing.has(id.value)) ? "refresh" : "use";
  }

  public settle(blocks: Block[]): void {
    for (const key of this.stillHere(blocks)) {
      this.settled.add(key);
      this.refreshing.delete(key);
    }
  }

  public refuse(blocks: Block[]): void {
    for (const key of this.stillHere(blocks)) this.refused.add(key);
  }

  public isSettled(key: string): boolean {
    return this.settled.has(key);
  }

  public settledBlocks(): Block[] {
    return this.among([...this.settled]);
  }

  public isTranslated(key: string): boolean {
    return this.settled.has(key) && !this.refused.has(key);
  }

  public isRefused(key: string): boolean {
    return this.refused.has(key);
  }

  public leavesTextOut(): boolean {
    return this.all().some((block) => !this.plain.has(block.id.value) && this.isLeftOut(block));
  }

  public areAllLocated(): boolean {
    return [...this.blocks].every(([key, block]) => this.located.has(key) || this.isLeftOut(block));
  }

  public progress(): PageProgress {
    const inReach = this.nearKeys().filter((key) => this.isWanted(key));

    return { done: this.settled.size, total: new Set([...this.settled, ...inReach]).size };
  }

  private isOnScreen(key: string): boolean {
    return this.ranks.get(key) === 0;
  }

  private isWanted(key: string): boolean {
    const block = this.blocks.get(key);

    return block !== undefined && !this.isLeftOut(block);
  }

  private isLeftOut(block: Block): boolean {
    return this.roleOf(block).isNone();
  }

  private roleOf({ id, role }: Block): Option<TranslatedRole> {
    return this.plain.has(id.value)
      ? Option.none()
      : translatedRoleOf(role, this.page.hasMenusAsked());
  }

  private stillHere(blocks: Block[]): string[] {
    return blocks.map(({ id }) => id.value).filter((key) => this.blocks.has(key));
  }
}
