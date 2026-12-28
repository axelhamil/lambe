export class SelectionTurn {
  private current = 0;

  public next(): () => boolean {
    this.current += 1;

    const mine = this.current;

    return () => mine === this.current;
  }
}
