import type { Option } from "@lambe/kernel/option";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { GroundAt } from "../../shell/page/page-ground";

export interface PassageMarksDeps {
  boxOf(id: BlockId): Option<DOMRect>;
  groundAt: GroundAt;
}

export interface PassageMarks {
  show(waiting: BlockId[]): void;
  destroy(): void;
}

const GAP = 10;

const EDGE = 2;

export function mountPassageMarks(shadow: ShadowRoot, deps: PassageMarksDeps): PassageMarks {
  const marks = new Map<BlockId, HTMLElement>();
  let frame = 0;

  const place = (id: BlockId, mark: HTMLElement): void => {
    const box = deps.boxOf(id).toUndefined();

    mark.hidden = box === undefined;

    if (box === undefined) return;

    mark.style.transform = `translate(${Math.max(EDGE, box.left - GAP)}px, ${box.top}px)`;
    mark.style.height = `${box.height}px`;
  };

  const follow = (): void => {
    for (const [id, mark] of marks) place(id, mark);

    frame = marks.size > 0 ? window.requestAnimationFrame(follow) : 0;
  };

  const add = (id: BlockId): void => {
    const mark = document.createElement("div");
    const box = deps.boxOf(id).toUndefined();
    const ground = deps.groundAt(box?.left ?? 0, box?.top ?? 0);

    mark.className = "passage-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.setAttribute("data-ground", ground.dark ? "dark" : "light");
    marks.set(id, mark);
    shadow.append(mark);
  };

  const remove = (id: BlockId): void => {
    marks.get(id)?.remove();
    marks.delete(id);
  };

  return {
    show(waiting) {
      for (const id of [...marks.keys()]) if (!waiting.includes(id)) remove(id);

      for (const id of waiting) if (!marks.has(id)) add(id);

      window.cancelAnimationFrame(frame);
      follow();
    },
    destroy() {
      window.cancelAnimationFrame(frame);

      for (const id of [...marks.keys()]) remove(id);
    },
  };
}
