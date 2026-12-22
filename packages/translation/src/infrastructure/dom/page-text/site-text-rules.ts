export interface SiteTextRule {
  hosts?: string[];
  path?: RegExp;
  marker?: string;
  first: string[];
  last: string[];
  never: string[];
}

const SITE_TEXT_RULES: SiteTextRule[] = [
  {
    hosts: ["github.com", "gist.github.com"],
    first: [
      ".markdown-body",
      "main h1",
      '[data-testid="issue-listitem-title-link"]',
      '[data-component^="SplitPageLayout"] h2 + p',
      '.Box-body a[href*="/releases/tag/"]',
    ],
    last: [
      '[data-testid="repo-header-actions"]',
      "#partial-discussion-sidebar",
      '[data-testid="issue-viewer-metadata-container"]',
      ".wiki-rightbar",
    ],
    never: [
      "nav",
      'header[role="banner"]',
      'header[aria-label="Global navigation menu"]',
      '[data-testid="directory-content"]',
      '[data-testid="latest-commit"]',
      '[data-testid="sponsor-button"]',
      '[data-component="LinkButton"][href*="/commits/"]',
      '[data-component="LinkButton"][href*="/commits/"] + [role="tooltip"]',
      "#repos-file-tree",
      "file-tree",
      'input[aria-controls="file-results-list"]',
      ".diff-table",
      ".file-header",
      ".Box-footer",
      '[data-testid="anchor-button"]',
      '[data-testid="repo-name-wrapper"]',
      '[data-testid="repo-visibility-label"]',
      '[class*="IssueLabel"]',
      '[class*="issueTypeToken"]',
      '[class*="labelsList"]',
      ".commit-ref",
      '[class*="branchName"]',
      ".Counter",
      '[data-component="CounterLabel"]',
      ".author",
      ".user-mention",
      '[data-hovercard-type="user"]',
      '[data-testid="avatar-link"]',
      '[data-testid="issue-body-header-author"]',
      "relative-time",
    ],
  },
  {
    marker: 'meta[name="generator"][content^="MediaWiki"]',
    first: ["#firstHeading", ".mw-parser-output"],
    last: [
      '.mw-parser-output [role="navigation"]',
      '.mw-parser-output [role="note"]',
      ".mw-pt-languages",
      ".infobox",
      ".sidebar",
      ".refbegin",
      ".ambox",
      ".metadata",
      ".side-box",
      ".toc",
      "#catlinks",
      "#siteNotice",
      "#siteSub",
      "#contentSub",
      ".vector-page-toolbar",
      ".vector-column-end",
    ],
    never: [".mw-editsection"],
  },
  {
    hosts: [
      "stackoverflow.com",
      "*.stackoverflow.com",
      "*.stackexchange.com",
      "superuser.com",
      "serverfault.com",
      "askubuntu.com",
      "mathoverflow.net",
    ],
    first: ['#question-header [itemprop="name"]', "#question-header h1", ".js-post-body"],
    last: ["#sidebar", "#left-sidebar", ".js-post-menu", "#answers-header"],
    never: [
      ".post-tag",
      ".comment-user",
      ".user-details",
      ".js-vote-count",
      '[itemprop="author"]',
      '[itemprop="datePublished"]',
    ],
  },
  {
    hosts: ["reddit.com", "sh.reddit.com"],
    first: [
      'shreddit-post [slot="title"]',
      "shreddit-post h1",
      'shreddit-post [slot="text-body"]',
      'shreddit-comment [slot="comment"]',
    ],
    last: ["#right-sidebar-container", "#left-sidebar-container", '[slot="post-flair"]'],
    never: ['[slot="credit-bar"]', '[slot="authorName"]', '[slot="commentMeta"]'],
  },
  {
    hosts: ["news.ycombinator.com"],
    first: [".titleline > a", ".toptext", ".commtext"],
    last: [".yclinks", ".pagetop"],
    never: [".sitebit", ".subtext", ".comhead", ".rank"],
  },
  {
    hosts: ["developer.mozilla.org"],
    first: ["main h1", "main .content-section"],
    last: ["aside", ".article-footer", ".page-layout__header"],
    never: [],
  },
  {
    hosts: ["npmjs.com"],
    path: /^\/package\//,
    first: ["#readme"],
    last: ['[role="tablist"]'],
    never: ["#top h1"],
  },
];

const isOn = (hostname: string, host: string): boolean =>
  host.startsWith("*.")
    ? hostname.endsWith(host.slice(1))
    : hostname === host || hostname === `www.${host}`;

function applies(rule: SiteTextRule, url: URL, doc: Document): boolean {
  if (rule.hosts && !rule.hosts.some((host) => isOn(url.hostname, host))) return false;

  if (rule.path && !rule.path.test(url.pathname)) return false;

  return !rule.marker || doc.querySelector(rule.marker) !== null;
}

export function siteTextRuleOf(href: string, doc: Document): SiteTextRule | undefined {
  if (!URL.canParse(href)) return undefined;

  const url = new URL(href);

  return SITE_TEXT_RULES.find((rule) => applies(rule, url, doc));
}
