import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";

function addressOf({ url }: PageBrief): string {
  return url.split("#")[0] ?? "";
}

export function isSameAddress(left: PageBrief, right: PageBrief): boolean {
  return addressOf(left) === addressOf(right);
}

export function isSameVisit(left: PageBrief, right: PageBrief): boolean {
  return left.url === right.url && left.title === right.title;
}
