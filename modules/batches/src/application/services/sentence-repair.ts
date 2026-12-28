import { Result } from "@lambe/kernel/result";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { parseMarkup } from "@lambe/translation/domain/text/markup";
import {
  mended,
  type Reading,
  sentencesToAsk,
  termsToAsk,
  withoutEndNotes,
} from "../../domain/repair/sentence-reading";
import type { Terms } from "../../domain/repair/settling";

export interface Repair<Owner> {
  owner: Owner;
  source: InlineNode[];
  reading: Reading;
}

export interface Question<Owner> {
  owner: Owner;
  nodes: InlineNode[];
}

type SentenceQuestion<Owner> = Question<Owner> & { sentence: InlineNode[] };

export type AskQuestions<Owner, E> = (
  questions: Question<Owner>[],
) => Promise<Result<ReadonlyMap<Question<Owner>, InlineNode[]>, E>>;

function termQuestions<Owner>(
  repairs: Repair<Owner>[],
  known: Terms,
): Map<string, Question<Owner>> {
  return new Map(
    repairs.flatMap(({ owner, reading }) =>
      termsToAsk(reading, known).map((term): [string, Question<Owner>] => [
        term,
        { owner, nodes: parseMarkup(term).unwrapOr([]) },
      ]),
    ),
  );
}

function sentenceQuestions<Owner>(
  repairs: Repair<Owner>[],
  known: Terms,
): SentenceQuestion<Owner>[] {
  return repairs.flatMap(({ owner, reading }) =>
    sentencesToAsk(reading, known).map((sentence) => ({
      owner,
      sentence,
      nodes: withoutEndNotes(sentence),
    })),
  );
}

export async function repairSentences<Owner, E>(
  broken: Repair<Owner>[],
  ask: AskQuestions<Owner, E>,
): Promise<Result<Repair<Owner>[], E>> {
  const terms = new Map<string, InlineNode[]>();
  let repairs = broken;

  for (;;) {
    const asked = termQuestions(repairs, terms);
    const again = sentenceQuestions(repairs, terms);

    if (asked.size + again.length === 0) return Result.ok(repairs);

    const answered = await ask([...asked.values(), ...again]);

    if (answered.isFailure) return Result.fail(answered.getError());

    const answers = answered.getValue();
    const sentences = new Map(
      again.map((question) => [question.sentence, answers.get(question) ?? []]),
    );

    for (const [term, question] of asked) terms.set(term, answers.get(question) ?? question.nodes);

    repairs = repairs.map((repair) => ({
      ...repair,
      reading: mended(repair.source, repair.reading, { terms, sentences }),
    }));
  }
}
