import { webUrlOf } from "@lambe/translation/domain/web/web-url";
import {
  CaptionsIcon,
  DatabaseIcon,
  GlobeIcon,
  KeyboardIcon,
  LanguagesIcon,
  type LucideIcon,
  ScrollTextIcon,
  ServerIcon,
  ShieldIcon,
} from "lucide-react";
import type { SectionId } from "../../../infrastructure/messaging/options-sections";
import { LambeGlyph } from "../brand/lambe-glyph";
import { Tipped } from "../form/tipped";
import { t } from "../i18n/t";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "../ui/components/sidebar";
import { useOptions } from "./options-context";
import { hashOf, NAV_GROUPS, SECTION_NAME } from "./section-model";

const SECTION_ICON = {
  provider: ServerIcon,
  translation: LanguagesIcon,
  sites: GlobeIcon,
  youtube: CaptionsIcon,
  shortcut: KeyboardIcon,
  prompt: ScrollTextIcon,
  cache: DatabaseIcon,
  privacy: ShieldIcon,
} satisfies Record<SectionId, LucideIcon>;

export interface AppSidebarProps {
  current: SectionId;
}

export interface NavItemProps {
  section: SectionId;
  current: boolean;
}

function hostOf(baseUrl: string): string {
  return webUrlOf(baseUrl)
    .map(({ host }) => host)
    .unwrapOr(baseUrl);
}

function ModelInUse() {
  const { loaded } = useOptions();
  const { setOpenMobile } = useSidebar();
  const { provider } = loaded.settings;

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Tipped
          side="right"
          tip={t("options.shell.modelInUseTip", provider.model, provider.baseUrl)}
        >
          <SidebarMenuButton asChild size="lg">
            <a
              href={hashOf("provider")}
              aria-label={t("options.shell.modelInUse", provider.model)}
              onClick={() => setOpenMobile(false)}
            >
              <ServerIcon />
              <span className="grid min-w-0 leading-tight">
                <span className="truncate">{provider.model}</span>
                <small className="truncate text-xs text-muted-foreground">
                  {hostOf(provider.baseUrl)}
                </small>
              </span>
            </a>
          </SidebarMenuButton>
        </Tipped>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

function NavItem({ section, current }: NavItemProps) {
  const { setOpenMobile } = useSidebar();
  const Icon = SECTION_ICON[section];

  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={current}>
        <a
          href={hashOf(section)}
          aria-current={current ? "page" : undefined}
          onClick={() => setOpenMobile(false)}
        >
          <Icon />
          <span>{t(SECTION_NAME[section])}</span>
        </a>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

export function AppSidebar({ current }: AppSidebarProps) {
  return (
    <Sidebar>
      <SidebarHeader>
        <p className="flex items-center gap-2 p-2 text-lg font-semibold">
          <LambeGlyph className="size-7" />
          {t("ext.name")}
        </p>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label={t("options.shell.navLabel")} className="flex flex-col gap-4 p-2">
          {NAV_GROUPS.map((sections) => (
            <SidebarMenu key={sections.join()}>
              {sections.map((section) => (
                <NavItem key={section} section={section} current={section === current} />
              ))}
            </SidebarMenu>
          ))}
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <ModelInUse />
      </SidebarFooter>
    </Sidebar>
  );
}
