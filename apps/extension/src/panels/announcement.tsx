import { useEffect, useState } from "react";

export interface AnnouncementProps {
  message: string;
}

export function Announcement({ message }: AnnouncementProps) {
  const [announced, setAnnounced] = useState("");

  useEffect(() => setAnnounced(message), [message]);

  return (
    <p role="status" className="sr-only">
      {announced}
    </p>
  );
}
