import type { SectionId } from "../../infrastructure/messaging/options-sections";
import { Onboarding } from "../../presentation/access/onboarding";
import { SitesSection } from "../../presentation/access/sites-section";
import { YoutubeSection } from "../../presentation/captions/options/youtube-section";
import { ProviderSection } from "../../presentation/providers/provider-section";
import { CacheSection } from "../../presentation/settings/cache/cache-section";
import { ShortcutSection } from "../../presentation/settings/pages/shortcut-section";
import { PrivacySection } from "../../presentation/settings/privacy/privacy-section";
import { SettingsProblem } from "../../presentation/settings/settings-problem";
import { PromptSection } from "../../presentation/settings/text/prompt-section";
import { TranslationSection } from "../../presentation/settings/text/translation-section";
import { LambeGlyph } from "../../presentation/shell/brand/lambe-glyph";
import { t } from "../../presentation/shell/i18n/t";
import { AppSidebar } from "../../presentation/shell/options-page/app-sidebar";
import {
  SECTION_NAME,
  SECTION_SUMMARY,
  sectionFromHash,
} from "../../presentation/shell/options-page/section-model";
import { useHash } from "../../presentation/shell/options-page/use-hash";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "../../presentation/shell/ui/components/sidebar";
import { Toaster } from "../../presentation/shell/ui/components/sonner";

const SECTION_VIEW = {
  provider: ProviderSection,
  translation: TranslationSection,
  sites: SitesSection,
  youtube: YoutubeSection,
  shortcut: ShortcutSection,
  prompt: PromptSection,
  cache: CacheSection,
  privacy: PrivacySection,
} satisfies Record<SectionId, () => React.JSX.Element>;

export function App() {
  const section = sectionFromHash(useHash().hash);
  const View = SECTION_VIEW[section];

  return (
    <SidebarProvider>
      <AppSidebar current={section} />
      <SidebarInset>
        <header className="flex items-center gap-2 p-2 md:hidden">
          <SidebarTrigger className="size-11" aria-label={t("options.shell.openMenu")} />
          <LambeGlyph className="size-6" />
          <span className="font-semibold">{t("ext.name")}</span>
        </header>
        <SettingsProblem />
        <Onboarding />
        <div className="flex w-full max-w-4xl flex-col gap-6 px-4 py-6 md:p-8">
          <hgroup className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight text-balance">
              {t(SECTION_NAME[section])}
            </h1>
            <p className="text-muted-foreground text-pretty">{t(SECTION_SUMMARY[section])}</p>
          </hgroup>
          <View />
        </div>
      </SidebarInset>
      <Toaster />
    </SidebarProvider>
  );
}
