import fs from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { withComputedDaysLeft } from "@/lib/meet-dates";

export type SiteContentKey = "about" | "stats" | "facility" | "services" | "events";

const SITE_CONTENT_FILENAMES: Record<SiteContentKey, string> = {
  about: "federation-about.json",
  stats: "federation-stats.json",
  facility: "federation-facility.json",
  services: "federation-services.json",
  events: "federation-events.json",
};

function getSiteContentSlug(key: SiteContentKey): string {
  return `__site_content:${key}__`;
}

/**
 * Reads structured CMS content from PostgreSQL (serverless-safe),
 * falling back to the bundled src/data/*.json file or provided default.
 */
export async function readSiteContent<T>(key: SiteContentKey, fallbackDefault: T): Promise<T> {
  return hydrate(key, await readSiteContentRaw(key, fallbackDefault));
}

// Meets: "days left" is always computed from the start date, never stored.
function hydrate<T>(key: SiteContentKey, data: T): T {
  if (key !== "events" || !data || typeof data !== "object") return data;
  const record = data as { events?: unknown };
  if (!Array.isArray(record.events)) return data;
  return {
    ...data,
    events: record.events.map((ev) =>
      ev && typeof ev === "object" ? withComputedDaysLeft(ev as { startDate?: string; dates?: string }) : ev,
    ),
  } as T;
}

async function readSiteContentRaw<T>(key: SiteContentKey, fallbackDefault: T): Promise<T> {
  try {
    const record = await prisma.news.findUnique({
      where: { slug: getSiteContentSlug(key) },
      select: { content: true },
    });
    if (record?.content) {
      return JSON.parse(record.content) as T;
    }
  } catch (dbErr) {
    console.warn(`[SiteContent:${key}] DB read skipped, using static JSON fallback:`, dbErr instanceof Error ? dbErr.message : dbErr);
  }

  try {
    const raw = await fs.readFile(
      path.join(process.cwd(), "src", "data", SITE_CONTENT_FILENAMES[key]),
      "utf-8"
    );
    return JSON.parse(raw) as T;
  } catch {
    return fallbackDefault;
  }
}

/**
 * Persists structured CMS content in PostgreSQL so admin edits work reliably
 * across Vercel serverless instances, and best-effort syncs local dev JSON without failing on EROFS.
 */
export async function writeSiteContent<T>(key: SiteContentKey, data: T): Promise<void> {
  const serialized = JSON.stringify(data, null, 2);
  const slug = getSiteContentSlug(key);

  await prisma.news.upsert({
    where: { slug },
    update: {
      title: `CMS Site Content (${key})`,
      content: serialized,
      published: false,
      publishedAt: new Date(),
    },
    create: {
      title: `CMS Site Content (${key})`,
      slug,
      content: serialized,
      published: false,
      publishedAt: new Date(),
    },
  });

}
