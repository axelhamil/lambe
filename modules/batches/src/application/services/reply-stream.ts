import { Option } from "@lambe/kernel/option";
import { draftOf } from "../../domain/answer/piece-draft";
import { earlyMarkup, hasLeak } from "../../domain/answer/piece-reading";
import { decodeStreamedBatch, lineBeingWritten } from "../../domain/piece/batch-format";
import { markupsOf, type Piece } from "../../domain/piece/piece";
import type { BatchAssembly } from "./batch-assembly";

interface StreamRules {
  mayLeak: boolean;
  showsDrafts: boolean;
}

export class ReplyStream {
  private readonly sources: string[];
  private readonly seen = new Set<number>();
  private written = "";
  private drafted: Piece | undefined;

  public constructor(
    private readonly pieces: Piece[],
    private readonly assembly: BatchAssembly,
    private readonly rules: StreamRules,
  ) {
    this.sources = markupsOf(pieces);
  }

  public receive(delta: string): void {
    this.written += delta;

    if (delta.includes("]")) this.previewWholeLines();
    if (this.rules.showsDrafts) this.draftLineBeingWritten();
  }

  private previewWholeLines(): void {
    for (const [n, line] of decodeStreamedBatch(this.written, this.sources)) {
      const piece = this.pieces[n - 1];

      if (this.seen.has(n) || piece === undefined) continue;

      this.seen.add(n);
      this.previewLine(piece, line);
    }
  }

  private previewLine(piece: Piece, line: string): void {
    if (this.rules.mayLeak && hasLeak(piece, line)) return;

    const markup = earlyMarkup(piece, line);

    if (markup.isSuccess) this.assembly.preview(piece, markup.getValue());
  }

  private draftLineBeingWritten(): void {
    const line = lineBeingWritten(this.written, this.sources);
    const piece = line.flatMap(({ n }) => Option.fromNullable(this.pieces[n - 1])).toUndefined();

    if (this.drafted !== undefined && this.drafted !== piece) this.assembly.withdraw(this.drafted);

    this.drafted = piece;

    if (piece === undefined) return;

    const draft = line.flatMap((written) => draftOf(piece, written));

    if (draft.isSome()) this.assembly.draft(piece, draft.unwrap());
  }
}
