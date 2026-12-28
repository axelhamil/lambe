import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { CaptionSentence } from "../sentence/caption-sentence";
import { type CaptionTrack, trackSignature } from "../sentence/caption-track";
import { RecentTracks } from "./recent-tracks";
import { requestKey, type SettledSentences, TranslatedTrack } from "./translated-track";

export interface TrackOpening {
  whole: boolean;
  gaveUpOn(key: string): boolean;
}

export class TranslatedTracks {
  private readonly memory = new RecentTracks<SettledSentences>();
  private serial = 0;

  public constructor(private target: LanguageCode) {}

  public isInto(target: LanguageCode): boolean {
    return target.value === this.target.value;
  }

  public retarget(target: LanguageCode): void {
    this.target = target;
    this.memory.forgetAll();
  }

  public open(source: CaptionTrack, { whole, gaveUpOn }: TrackOpening): TranslatedTrack {
    const { target } = this;
    const signature = trackSignature(source);
    const settled = this.memory.get(signature).unwrapOr(new Map());

    this.memory.remember(signature, settled);
    this.serial += 1;

    return new TranslatedTrack({
      source,
      signature,
      serial: this.serial,
      target,
      settled,
      whole,
      gaveUpOn,
    });
  }

  public keyOf(sentence: CaptionSentence): string {
    return requestKey(this.serial, sentence);
  }
}
