import { CircleAlertIcon, InfoIcon, XIcon } from "lucide-react";
import type { NoteAction } from "../dot/note";
import { Alert } from "../ui/components/alert";
import { Button } from "../ui/components/button";
import { Announcement } from "./announcement";
import { NoticeBody } from "./notice-body";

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
      <NoticeBody failed={failed} message={message} actions={actions} />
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
