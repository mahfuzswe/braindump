export class CardNotFoundError extends Error {
  constructor(readonly cardId: string) {
    super(`No card with id ${cardId}`);
    this.name = 'CardNotFoundError';
  }
}
