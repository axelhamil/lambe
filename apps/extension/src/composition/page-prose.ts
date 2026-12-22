const ENOUGH_TEXT = 3000;

const SHORTEST_PROSE = 25;

const NOT_PROSE = "script, style, noscript, template, textarea, code, pre, [contenteditable]";

export function pageProse(): string {
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let prose = "";

  while (prose.length < ENOUGH_TEXT && texts.nextNode()) {
    const text = texts.currentNode.textContent?.trim() ?? "";
    const isProse =
      text.length >= SHORTEST_PROSE && !texts.currentNode.parentElement?.closest(NOT_PROSE);

    if (isProse) prose += `${text}\n`;
  }

  return prose;
}
