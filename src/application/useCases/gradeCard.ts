import { applyReview } from '../../domain/schedule';
import type { Card, Grade } from '../../domain/types';
import { CardNotFoundError } from '../errors';
import type { CardRepository } from '../ports/CardRepository';
import type { Clock } from '../ports/Clock';

export interface GradeCardDeps {
  readonly cards: CardRepository;
  readonly clock: Clock;
}

/** Records a self-grade for one card now and saves its new schedule. */
export function makeGradeCard(deps: GradeCardDeps) {
  return async function gradeCard(cardId: string, grade: Grade): Promise<Card> {
    const card = await deps.cards.get(cardId);
    if (!card) throw new CardNotFoundError(cardId);
    const graded = applyReview(card, grade, deps.clock.now(), deps.clock.zoneOffset);
    await deps.cards.update(graded);
    return graded;
  };
}

export type GradeCard = ReturnType<typeof makeGradeCard>;
