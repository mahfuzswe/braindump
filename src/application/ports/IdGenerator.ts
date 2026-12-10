export interface IdGenerator {
  /**
   * A new, globally unique id. Ids MUST sort lexicographically in the order they were generated:
   * use cases rely on this to keep cards created in the same instant in writing order.
   */
  newId(): string;
}
