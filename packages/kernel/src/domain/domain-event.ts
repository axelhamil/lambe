/**
 * A fact of the business that has just happened, named in the past tense.
 * One class per fact, in the `domain/<aggregate>/events` folder of the module that owns it.
 */
export abstract class DomainEvent<Payload = void> {
  public constructor(public readonly payload: Payload) {}
}
