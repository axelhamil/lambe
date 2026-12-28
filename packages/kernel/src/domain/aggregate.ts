import type { DomainEvent } from "./domain-event";

/**
 * Owns a state that must stay consistent, and records what happened to it.
 * It never publishes: the use case that changed it does, once the change is done.
 */
export abstract class Aggregate {
  private events: DomainEvent<unknown>[] = [];

  /** Gives the recorded events in order and forgets them, so none is published twice. */
  public pullDomainEvents(): DomainEvent<unknown>[] {
    const pulled = this.events;

    this.events = [];

    return pulled;
  }

  protected addEvent(event: DomainEvent<unknown>): void {
    this.events.push(event);
  }
}
