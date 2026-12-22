export interface VideoBrief {
  kind: "captions";
  host: string;
  url: string;
  title: string;
  channel: string;
  description: string;
}

export interface KnownLine {
  source: string;
  translation: string;
}

export interface CaptionBrief {
  kind: "captions";
  videoId: string;
  host: string;
  generated: boolean;
  topics: string[];
  preceding: string[];
  known: KnownLine[];
}
