import { cookies } from "next/headers";
import { getRouteCopy, type LocaleCode } from "@/lib/i18n-routes";

export async function getLocalizedSectionCopy(
  section: "championships" | "dashboard" | "live" | "tools"
) {
  let rawLocale: string | undefined;
  try {
    const cookieStore = await cookies();
    rawLocale =
      cookieStore.get("wpi_locale")?.value ||
      cookieStore.get("locale")?.value ||
      cookieStore.get("lang")?.value;
  } catch {
    rawLocale = "en";
  }

  const locale: LocaleCode = rawLocale === "hi" || rawLocale === "gu" ? rawLocale : "en";
  const copy = getRouteCopy(locale);

  const sectionMap = {
    championships: { title: copy.championshipsTitle, subtitle: copy.championshipsSubtitle },
    dashboard: { title: copy.dashboardTitle, subtitle: copy.dashboardSubtitle },
    live: { title: copy.liveArenaTitle, subtitle: copy.liveArenaSubtitle },
    tools: { title: copy.toolsTitle, subtitle: copy.toolsSubtitle },
  };

  return {
    locale,
    ...sectionMap[section],
  };
}
