export interface TrackDelays {
  captionWaitMs?: number;
  captionRetryMs?: number;
}

const CAPTION_WAIT_MS = 8000;

const CAPTION_RETRY_MS = 2000;

const REFUSED_RETRIES = 3;

export class TrackWait {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private refusals = 0;
  private retrying = false;
  private silent = false;

  public constructor(
    private readonly delays: TrackDelays,
    private readonly onOver: () => void,
  ) {}

  public startOver(): void {
    this.refusals = 0;
    this.silent = false;
  }

  public expect(): void {
    this.cancel();
    this.timer = setTimeout(this.onOver, this.delays.captionWaitMs ?? CAPTION_WAIT_MS);
  }

  public wasSilentBefore(): boolean {
    const { silent } = this;

    this.silent = true;

    return silent;
  }

  public isRetrying(): boolean {
    return this.retrying;
  }

  public isOutOfRetries(): boolean {
    return this.refusals === REFUSED_RETRIES;
  }

  public retryLater(): void {
    const delay = (this.delays.captionRetryMs ?? CAPTION_RETRY_MS) * 2 ** this.refusals;

    this.refusals += 1;
    this.cancel();
    this.retrying = true;
    this.timer = setTimeout(this.onOver, delay);
  }

  public cancel(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.retrying = false;
  }
}
