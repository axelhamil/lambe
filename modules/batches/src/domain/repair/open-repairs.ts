import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { parseMarkup } from "@lambe/translation/domain/text/markup";
import type { Question, Repair } from "./piece-repair";
import { mended, sentencesToAsk, termsToAsk, withoutEndNotes } from "./sentence-reading";

type SentenceQuestion = Question & { sentence: InlineNode[] };

export interface RepairRound {
  terms: Map<string, Question>;
  sentences: SentenceQuestion[];
}

export type RepairAnswers = ReadonlyMap<Question, InlineNode[]>;

export function questionsOf({ terms, sentences }: RepairRound): Question[] {
  return [...terms.values(), ...sentences];
}

export class OpenRepairs {
  private readonly terms = new Map<string, InlineNode[]>();

  public constructor(private repairs: Repair[]) {}

  public nextRound(): RepairRound {
    return { terms: this.termQuestions(), sentences: this.sentenceQuestions() };
  }

  public learn(round: RepairRound, answers: RepairAnswers): void {
    const sentences = new Map(
      round.sentences.map((question) => [question.sentence, answers.get(question) ?? []]),
    );

    for (const [term, question] of round.terms)
      this.terms.set(term, answers.get(question) ?? question.nodes);

    this.repairs = this.repairs.map(({ piece, reading }) => ({
      piece,
      reading: mended(piece.nodes, reading, { terms: this.terms, sentences }),
    }));
  }

  public all(): Repair[] {
    return this.repairs;
  }

  private termQuestions(): Map<string, Question> {
    return new Map(
      this.repairs.flatMap(({ piece, reading }) =>
        termsToAsk(reading, this.terms).map((term): [string, Question] => [
          term,
          { piece, nodes: parseMarkup(term).unwrapOr([]) },
        ]),
      ),
    );
  }

  private sentenceQuestions(): SentenceQuestion[] {
    return this.repairs.flatMap(({ piece, reading }) =>
      sentencesToAsk(reading, this.terms).map((sentence) => ({
        piece,
        sentence,
        nodes: withoutEndNotes(sentence),
      })),
    );
  }
}
