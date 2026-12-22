import type { Result } from "../primitives/result";

export abstract class ValueObject<T> {
  private readonly frozen: T;

  public constructor(value: T) {
    this.frozen = Object.freeze(value);
  }

  get value(): T {
    return this.frozen;
  }

  protected abstract validate(value: T): Result<T, string>;

  public static create<T extends ValueObject<V>, V>(
    this: new (
      value: V,
    ) => T,
    value: NoInfer<V>,
  ): Result<T, string> {
    const candidate = new this(value);

    return candidate
      .validate(value)
      .map((validated) => (Object.is(validated, value) ? candidate : new this(validated)));
  }
}
