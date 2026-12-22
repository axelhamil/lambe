import { describe, expect, test } from "bun:test";
import { BlockId } from "../block/value-objects/block-id.vo";
import { TranslationQueue, VISIBLE_MAIN_TEXT } from "./translation-queue";

const id = (value: string): BlockId => BlockId.create(value).getValue();

const values = (ids: BlockId[]): string[] => ids.map((blockId) => blockId.value);

describe("TranslationQueue", () => {
  test("visible_before_next_screen_regardless_of_insertion_order", () => {
    const queue = new TranslationQueue();
    queue.enqueue(id("ahead-1"), 1, "main", 0);
    queue.enqueue(id("visible-1"), 0, "main", 1);
    queue.enqueue(id("ahead-2"), 1, "main", 2);
    queue.enqueue(id("visible-2"), 0, "main", 3);

    const taken = queue.take(4);

    expect(values(taken)).toEqual(["visible-1", "visible-2", "ahead-1", "ahead-2"]);
  });

  test("document_order_within_a_rank_regardless_of_insertion_order", () => {
    const queue = new TranslationQueue();
    queue.enqueue(id("c"), 0, "main", 2);
    queue.enqueue(id("a"), 0, "main", 0);
    queue.enqueue(id("b"), 0, "main", 1);

    const taken = queue.take(3);

    expect(values(taken)).toEqual(["a", "b", "c"]);
  });

  test("main_text_then_the_rest_then_menus_each_from_the_screen_outwards", () => {
    const queue = new TranslationQueue();
    queue.enqueue(id("navbar"), 0, "menu", 0);
    queue.enqueue(id("file-info"), 0, "side", 1);
    queue.enqueue(id("next-paragraph"), 1, "main", 2);
    queue.enqueue(id("title"), 0, "main", 3);
    queue.enqueue(id("footer"), 1, "menu", 4);
    queue.enqueue(id("next-info"), 1, "side", 5);

    const taken = queue.take(6);

    expect(values(taken)).toEqual([
      "title",
      "next-paragraph",
      "file-info",
      "next-info",
      "navbar",
      "footer",
    ]);
  });

  test("a_step_is_taken_alone_even_when_the_request_has_room_left", () => {
    const queue = new TranslationQueue();
    queue.enqueue(id("navbar"), 0, "menu", 0);
    queue.enqueue(id("title"), 0, "main", 1);
    queue.enqueue(id("next-paragraph"), 1, "main", 2);
    queue.enqueue(id("file-info"), 0, "side", 3);

    const taken = queue.take(5, VISIBLE_MAIN_TEXT);

    expect(values(taken)).toEqual(["title"]);
    expect(queue.nextStep().unwrap()).toEqual({ role: "main", rank: 1 });
  });

  test("a_first_request_of_long_texts_holds_only_the_shortest_one", () => {
    const queue = new TranslationQueue();
    const lengths = new Map([
      ["long", 465],
      ["caption", 279],
      ["paragraph", 308],
    ]);

    for (const [index, name] of [...lengths.keys()].entries())
      queue.enqueue(id(name), 0, "main", index);

    const first = queue.takeFirst(3, VISIBLE_MAIN_TEXT, ({ value }) => {
      const length = lengths.get(value) ?? 0;

      return { letters: length, length };
    });

    expect(values(first)).toEqual(["caption"]);
    expect(queue.size()).toBe(2);
  });

  test("reenqueue_moves_the_block_to_its_new_rank_in_both_directions", () => {
    const queue = new TranslationQueue();
    queue.enqueue(id("scrolled-out"), 0, "main", 0);
    queue.enqueue(id("scrolled-in"), 1, "main", 1);
    queue.enqueue(id("still-visible"), 0, "main", 2);
    queue.enqueue(id("ahead"), 1, "main", 3);

    queue.enqueue(id("scrolled-out"), 1, "main", 0);
    queue.enqueue(id("scrolled-in"), 0, "main", 1);

    expect(values(queue.take(4))).toEqual([
      "scrolled-in",
      "still-visible",
      "scrolled-out",
      "ahead",
    ]);
    expect(queue.size()).toBe(0);
  });

  test("drop_removes_and_ignores_absent", () => {
    const queue = new TranslationQueue();
    queue.enqueue(id("kept"), 0, "main", 0);
    queue.enqueue(id("far"), 1, "main", 1);

    queue.drop(id("far"));
    queue.drop(id("never-enqueued"));

    expect(values(queue.take(5))).toEqual(["kept"]);
  });

  test("take_removes_returned_ids", () => {
    const queue = new TranslationQueue();
    queue.enqueue(id("a"), 0, "main", 0);
    queue.enqueue(id("b"), 0, "main", 1);
    queue.enqueue(id("c"), 1, "main", 2);

    const first = queue.take(2);

    expect(values(first)).toEqual(["a", "b"]);
    expect(queue.size()).toBe(1);
    expect(values(queue.take(2))).toEqual(["c"]);
    expect(queue.take(2)).toEqual([]);
  });
});
