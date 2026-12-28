import { isAnchoredPath, isDottedPath, isUrl } from "./address-text";
import { hasLetters } from "./letters";

const FILE_EXTENSIONS = [
  "avif|bash|bat|bmp|c|cc|cfg|cjs|conf|cpp|cs|css|csv|cts|dart|deb|dmg|doc|docx|env|epub|exe",
  "gguf|gif|go|gradle|graphql|gz|h|hpp|htm|html|ico|ini|ipynb|jar|java|jpeg|jpg|js|json|jsonc|jsx",
  "kt|lock|log|lua|md|mdx|mjs|mkv|mod|mov|mp3|mp4|mts|nix|ogg|patch|pdf|php|pkg|png|ppt|pptx|proto|ps1|py",
  "rar|rb|rpm|rs|rst|rtf|sass|scala|scss|sh|sql|sum|svg|swift|tar|tf|tgz|toml|ts|tsv|tsx|ttf|txt",
  "vue|wasm|wav|webm|webp|woff|woff2|xls|xlsx|xml|xz|yaml|yml|zig|zip|zsh",
].join("|");

const TOP_LEVEL_DOMAINS = "ai|app|co|com|de|dev|edu|eu|fr|gov|io|net|org|uk";

const PRE_RELEASE = "alpha|beta|canary|dev|next|nightly|post|pre|preview|rc|snapshot";

const PLAIN_TOKENS: RegExp[] = [
  new RegExp(`^[\\p{L}\\p{N}_.@+-]+\\.(?:${FILE_EXTENSIONS})$`, "u"),
  new RegExp(`^[\\w-]+(?:\\.[\\w-]+)*\\.(?:${TOP_LEVEL_DOMAINS})$`),
  /^\.[a-z][\w.-]*$/,
  /^(?:Brew|Docker|Gem|Jenkins|Make|Proc|Rake|Vagrant)file$/,
  /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/,
  new RegExp(`^[~^<>=]*v?\\d+(?:\\.(?:\\d+|x|\\*))+(?:[-+.]?(?:${PRE_RELEASE})(?:[-.]?\\d+)*)?$`),
  new RegExp(`^v\\d+(?:-(?:${PRE_RELEASE})(?:[-.]?\\d+)*)?$`),
  /^(?:@[\w-]+\/)?[\w.-]+@v?\d[\w.-]*$/,
  /^@\w[\w.-]*(?:[@/][\w.-]+)?$/,
  /^\/?[ur]\/\w+$/,
  /^(?=.*\d)(?=.*[a-f])[0-9a-f]{7,64}$/,
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,
  /^sha\d+[:-][\w+/=-]+$/,
  /^[\w$.]*[A-Za-z0-9]_[A-Za-z0-9][\w$.]*$/,
  /^[a-z][a-z0-9]+(?:[A-Z][a-z0-9]*)+$/,
  /^[A-Za-z_$][\w$]*(?:\.[\w$]+)*\(\)$/,
  /^--[a-z][\w-]*(?:=\S*)?$/,
];

const EDGE_PUNCTUATION = /^[("'“«[{]+|[)"'”»\]},;:.!?…]+$/gu;

function isDeepPath(text: string): boolean {
  return isAnchoredPath(text) && /[^/][/.][^/]/.test(text);
}

const matches = (token: string): boolean =>
  isUrl(token) ||
  isDeepPath(token) ||
  isDottedPath(token) ||
  PLAIN_TOKENS.some((pattern) => pattern.test(token));

export function isPlainToken(token: string): boolean {
  return !hasLetters(token) || matches(token) || matches(token.replace(EDGE_PUNCTUATION, ""));
}
