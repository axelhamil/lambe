import { Option } from "@lambe/kernel/option";
import { MODE_MODEL, type TranslationMode } from "@lambe/settings/domain/models/translation-mode";

export interface ModeView {
  asked: Option<TranslationMode>;
  missing: Option<TranslationMode>;
}

const REST: ModeView = { asked: Option.none(), missing: Option.none() };

export class ModeChoice {
  private current = REST;

  public constructor(private readonly changed: () => void) {}

  public view(): ModeView {
    return this.current;
  }

  public ask(mode: TranslationMode): ModeView {
    const asking: ModeView = { asked: Option.some(mode), missing: Option.none() };

    this.show(asking);

    return asking;
  }

  public miss(mode: TranslationMode): void {
    this.show({ asked: Option.none(), missing: Option.some(mode) });
  }

  public rest(): void {
    this.show(REST);
  }

  public settle(model: string): boolean {
    const asked = this.current.asked.filter((mode) => MODE_MODEL[mode] === model).isSome();

    if (asked) this.current = REST;

    return asked;
  }

  public forgetMissing(): void {
    if (this.current.missing.isSome()) this.current = REST;
  }

  private show(next: ModeView): void {
    this.current = next;
    this.changed();
  }
}
