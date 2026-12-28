import { expect, test } from "bun:test";
import { Aggregate } from "../domain/aggregate";
import { DomainEvent } from "../domain/domain-event";
import { EventBus } from "./event-bus";

class DoorOpenedEvent extends DomainEvent<{ by: string }> {}

class DoorClosedEvent extends DomainEvent {}

class Door extends Aggregate {
  public open(by: string): void {
    this.addEvent(new DoorOpenedEvent({ by }));
  }

  public close(): void {
    this.addEvent(new DoorClosedEvent());
  }
}

test("each_handler_gets_its_own_events_once_in_order_until_it_stops", () => {
  const door = new Door();
  const bus = new EventBus();
  const heard: string[] = [];

  const stop = bus.subscribe(DoorOpenedEvent, ({ payload }) =>
    heard.push(`opened by ${payload.by}`),
  );
  bus.subscribe(DoorClosedEvent, () => heard.push("closed"));

  door.open("Ana");
  door.close();
  bus.publish(door.pullDomainEvents());
  bus.publish(door.pullDomainEvents());
  stop();
  door.open("Bo");
  bus.publish(door.pullDomainEvents());

  expect(heard).toEqual(["opened by Ana", "closed"]);
});
