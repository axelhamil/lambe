import { describe, expect, test } from "bun:test";
import { cardPlace } from "./card-place";

const phone = { width: 390, height: 844 };

const card = { width: 360, height: 200 };

describe("where the card goes", () => {
  test("it_opens_under_the_text_and_stays_inside_a_narrow_screen", () => {
    expect(cardPlace({ left: 300, top: 100, bottom: 120 }, card.width, phone)).toEqual({
      side: "below",
      left: 22,
      offset: 128,
      room: 708,
    });
  });

  test("it_opens_above_a_text_at_the_foot_of_the_screen", () => {
    expect(cardPlace({ left: 20, top: 780, bottom: 800 }, card.width, phone)).toEqual({
      side: "above",
      left: 20,
      offset: 72,
      room: 764,
    });
  });

  test("a_text_scrolled_out_of_sight_keeps_the_card_on_the_screen", () => {
    const gone = [-900, 2000].map((top) =>
      cardPlace({ left: 20, top, bottom: top + 20 }, card.width, phone),
    );

    for (const { offset, room } of gone) {
      expect(offset).toBeGreaterThanOrEqual(8);
      expect(offset + room).toBeLessThanOrEqual(phone.height - 8);
      expect(room).toBeGreaterThanOrEqual(card.height);
    }
  });

  test("a_selection_taller_than_the_screen_leaves_room_to_read_the_card", () => {
    const { room } = cardPlace({ left: 0, top: -500, bottom: 1500 }, card.width, phone);

    expect(room).toBeGreaterThanOrEqual(card.height);
  });
});
