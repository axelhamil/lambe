import type { DomainEvent } from "../domain/domain-event";

type EventClass<Event> = abstract new (...args: never[]) => Event;

type Handler = (event: DomainEvent<unknown>) => void;

/** What a use case needs to tell the rest of the application what happened. */
export interface EventPublisher {
  publish(events: DomainEvent<unknown>[]): void;
}

/**
 * Carries the domain events of one context (a page, a player, the worker, the options).
 * Synchronous on purpose: every handler has run when `publish` returns, in the order they
 * subscribed, so an event never lets the page be painted between a fact and its consequences.
 */
export class EventBus implements EventPublisher {
  private readonly handlers = new Set<Handler>();

  /** Calls `handler` for each event of this class. Returns what stops it. */
  public subscribe<Event extends DomainEvent<unknown>>(
    type: EventClass<Event>,
    handler: (event: Event) => void,
  ): () => void {
    const handleItsOwn: Handler = (event) => {
      if (event instanceof type) handler(event);
    };

    this.handlers.add(handleItsOwn);

    return () => {
      this.handlers.delete(handleItsOwn);
    };
  }

  public publish(events: DomainEvent<unknown>[]): void {
    for (const event of events) for (const handle of this.handlers) handle(event);
  }
}
