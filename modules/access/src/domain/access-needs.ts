export interface SiteNeeds {
  origin: string;
  autoTranslate: boolean;
  hideBubble: boolean;
}

export interface AccessNeeds {
  consentAt?: number | undefined;
  bubbleEverywhere: boolean;
  youtube: boolean;
  sites: SiteNeeds[];
  provider: { baseUrl: string };
}
