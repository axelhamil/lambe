import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { AutostartRule } from "../../domain/playback/autostart-rule";
import { ChannelId } from "../../domain/playback/value-objects/channel-id.vo";
import type { AutostartSession } from "../sessions/autostart-session";

export interface AutostartRuleInput {
  always: boolean;
  channels: string[];
  target: string;
}

export interface AutostartRuleError {
  code: "TARGET_LANGUAGE_INVALID" | "CHANNEL_ID_INVALID";
  message: string;
}

export class ChangeAutostartRuleUseCase {
  public constructor(private readonly autostart: AutostartSession) {}

  public execute(input: Option<AutostartRuleInput>): Result<void, AutostartRuleError> {
    if (input.isNone()) {
      this.autostart.follow(Option.none());

      return Result.ok();
    }

    return this.ruleOf(input.unwrap()).map((rule) => this.autostart.follow(Option.some(rule)));
  }

  private ruleOf(input: AutostartRuleInput): Result<AutostartRule, AutostartRuleError> {
    const target = LanguageCode.create(input.target);

    if (target.isFailure)
      return Result.fail({ code: "TARGET_LANGUAGE_INVALID", message: target.getError() });

    const channels: ChannelId[] = [];

    for (const id of input.channels) {
      const channel = ChannelId.create(id);

      if (channel.isFailure)
        return Result.fail({ code: "CHANNEL_ID_INVALID", message: channel.getError() });

      channels.push(channel.getValue());
    }

    return Result.ok({ always: input.always, channels, target: target.getValue() });
  }
}
