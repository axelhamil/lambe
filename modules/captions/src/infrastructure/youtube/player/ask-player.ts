export interface PlayerQuestion {
  question: string;
  answer: string;
  detail?: string;
}

export function askPlayer(doc: Document, { question, answer, detail }: PlayerQuestion): unknown {
  let reply: unknown;
  const receive = (event: Event): void => {
    if (event instanceof CustomEvent) reply = event.detail;
  };

  doc.addEventListener(answer, receive, { once: true });
  doc.dispatchEvent(new CustomEvent(question, { detail }));
  doc.removeEventListener(answer, receive);

  return reply;
}
