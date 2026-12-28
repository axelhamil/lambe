import { Button } from "../../shell/ui/components/button";
import { Progress } from "../../shell/ui/components/progress";
import type { MessageView } from "./transcript-state";

export interface TranscriptMessageProps {
  view: MessageView;
}

export function TranscriptMessage({ view }: TranscriptMessageProps) {
  const { message, action, progress } = view;

  return (
    <>
      {progress !== undefined && (
        <Progress aria-hidden className="h-1" value={(progress.value / progress.max) * 100} />
      )}
      <p
        role="status"
        aria-live={progress === undefined ? "polite" : "off"}
        className="min-w-0 flex-[1_1_12ch] text-muted-foreground tabular-nums wrap-anywhere"
      >
        {message}
      </p>
      {action !== undefined && (
        <Button size="sm" onClick={action.run}>
          {action.label}
        </Button>
      )}
    </>
  );
}
