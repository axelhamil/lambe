import { Result } from "@lambe/kernel/result";
import { ValueObject } from "@lambe/kernel/value-object";
import { z } from "zod/mini";

const channelIdSchema = z
  .string()
  .check(z.regex(/^UC[A-Za-z0-9_-]{22}$/, "Channel id must be the 24 character YouTube id."));

export class ChannelId extends ValueObject<string> {
  protected validate(value: string): Result<string, string> {
    const parsed = channelIdSchema.safeParse(value);

    if (!parsed.success)
      return Result.fail(parsed.error.issues[0]?.message ?? "Invalid channel id.");

    return Result.ok(parsed.data);
  }
}
