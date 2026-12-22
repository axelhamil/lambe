import { CircleAlertIcon, InfoIcon, XIcon } from "lucide-react";
import type { NoteAction } from "../dot/note";
import { Alert, AlertDescription } from "../ui/components/alert";
import { Button } from "../ui/components/button";
import { Announcement } from "./announcement";

export interface NoticeProps {
  role: "alert" | "status";
  message: string;
  actions: NoteAction[];
  closeLabel: string;
  onClose(): void;
}

export function Notice({ role, message, actions, closeLabel, onClose }: NoticeProps) {
  const failed = role === "alert";

  return (
    <Alert
      role="group"
      variant={failed ? "destructive" : "default"}
      className="pointer-events-auto animate-in pr-12 shadow-md fade-in-0 zoom-in-95"
    >
      {failed ? <CircleAlertIcon /> : <InfoIcon />}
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
      <Button
        variant="ghost"
        size="icon-sm"
        className="absolute top-1.5 right-1.5 text-foreground"
        aria-label={closeLabel}
        onClick={onClose}
      >
        <XIcon />
      </Button>
      {!failed && <Announcement message={message} />}
    </Alert>
  );
}
