import type { NoteAction } from "../dot/note";
import { AlertDescription } from "../ui/components/alert";
import { Button } from "../ui/components/button";

export interface NoticeBodyProps {
  failed: boolean;
  message: string;
  actions: NoteAction[];
}

export function NoticeBody({ failed, message, actions }: NoticeBodyProps) {
  return (
    <AlertDescription className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <p role={failed ? "alert" : undefined} className="flex-1 basis-56 wrap-anywhere">
        {message}
      </p>
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actions.map(({ label, run }, index) => (
            <Button
              key={label}
              size="sm"
              variant={index === 0 ? "default" : "outline"}
              className={index === 0 ? undefined : "text-foreground"}
              onClick={run}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
    </AlertDescription>
  );
}
