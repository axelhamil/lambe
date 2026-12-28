import { DomainEvent } from "@lambe/kernel/domain-event";
import type { PageView } from "../../pages/page-view";

export class PageViewChangedEvent extends DomainEvent<{ pageView: PageView }> {}
