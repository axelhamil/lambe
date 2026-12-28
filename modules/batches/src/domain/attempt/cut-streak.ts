const LARGER_TRIES_IN_VAIN = 3;

const LONE_CUTS_BEFORE_WHOLE_BATCHES = 8;

export class CutStreak {
  private loneCuts = 0;

  public delivered(): void {
    this.loneCuts = 0;
  }

  public cutAlone(): void {
    this.loneCuts += 1;
  }

  public allowsLargerTry(): boolean {
    return this.loneCuts < LARGER_TRIES_IN_VAIN;
  }

  public allowsSmallerParts(): boolean {
    return this.loneCuts < LONE_CUTS_BEFORE_WHOLE_BATCHES;
  }
}
