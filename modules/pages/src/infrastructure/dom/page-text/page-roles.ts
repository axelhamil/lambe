import type { BlockRole } from "@lambe/translation/domain/text/block";
import { flatClosest, flatContains, flatParent } from "../tree/flat-tree";
import { GeneralRoles, holds } from "./general-roles";
import { isInMenu, MENU_SELECTOR } from "./menu-selector";
import { type SiteTextRule, siteTextRuleOf } from "./site-text-rules";

type SiteRole = "first" | "last" | "never" | "none";

const selectorOf = (parts: string[]): string => parts.join(", ") || ":not(*)";

const addressOf = (href: string): string => href.split("#")[0] ?? "";

const isFilled = (text: Text): boolean => text.data.trim() !== "";

class SiteRoles {
  private readonly first: string;
  private readonly last: string;
  private readonly never: string;
  private readonly any: string;
  private found = false;

  public constructor(rule: SiteTextRule) {
    this.first = selectorOf(rule.first);
    this.last = selectorOf(rule.last);
    this.never = selectorOf(rule.never);
    this.any = `${this.first}, ${this.last}, ${this.never}`;
  }

  public learn(root: ParentNode): void {
    this.found ||= holds(root, this.first);
  }

  public knowsMainText(): boolean {
    return this.found;
  }

  public roleOf(el: Element): SiteRole {
    const nearest = flatClosest(el, this.any);

    if (!nearest) return "none";

    if (nearest.matches(this.never)) return "never";

    if (nearest.matches(this.last)) return "last";

    const menu = flatClosest(el, MENU_SELECTOR);

    return menu && menu !== nearest && flatContains(nearest, menu) ? "last" : "first";
  }
}

export class PageRoles {
  private address: string | undefined;
  private general: GeneralRoles | undefined;
  private site: SiteRoles | undefined;

  public constructor(
    private readonly doc: Document,
    private readonly href: () => string = () => doc.location?.href ?? "",
  ) {}

  public learn(root: ParentNode): void {
    const href = this.href();
    const address = addressOf(href);

    if (this.general && this.address === address) {
      this.general.learn(root);
      this.site?.learn(root);

      return;
    }

    const rule = siteTextRuleOf(href, this.doc);

    this.address = address;
    this.general = new GeneralRoles(this.doc);
    this.site = rule && new SiteRoles(rule);
    this.site?.learn(this.doc);
  }

  public roleOf(texts: Text[]): BlockRole {
    const filled = texts.filter(isFilled);

    for (const text of filled) {
      const el = flatParent(text);
      const role = el ? this.siteRoleOf(el) : "none";

      if (role === "never") continue;

      if (role === "first") return "main";

      return role === "last" || !el ? "menu" : this.generalRoleOf(el, filled);
    }

    return "never";
  }

  public isLeftOut(el: Element): boolean {
    return this.siteRoleOf(el) === "never";
  }

  private siteRoleOf(el: Element): SiteRole {
    return this.site?.roleOf(el) ?? "none";
  }

  private generalRoleOf(el: Element, texts: Text[]): BlockRole {
    const role = this.general?.roleOf(el, texts) ?? (isInMenu(el) ? "menu" : "main");

    return role === "main" && this.site?.knowsMainText() ? "side" : role;
  }
}
