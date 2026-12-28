import { useEffect, useState } from "react";

export interface AnnouncementProps {
  message: string;
}

const AFTER_THE_REGION_EXISTS_MS = 50;

export function Announcement({ message }: AnnouncementProps) {
  const [announced, setAnnounced] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setAnnounced(message), AFTER_THE_REGION_EXISTS_MS);

    return () => window.clearTimeout(timer);
  }, [message]);

  return (
    <p role="status" className="sr-only">
      {announced}
    </p>
  );
}
