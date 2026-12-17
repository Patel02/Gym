import fs from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";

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

  // Best-effort local dev mirror only; serverless production deployments have a read-only FS.
  if (process.env.NODE_ENV !== "production") {
    try {
      const targetDir = path.join(process.cwd(), "src", "data");
      await fs.mkdir(/*turbopackIgnore: true*/ targetDir, { recursive: true });
      await fs.writeFile(
        /*turbopackIgnore: true*/ path.join(targetDir, SITE_CONTENT_FILENAMES[key]),
        serialized,
        "utf-8"
      );
    } catch {
      // Ignore EROFS / EACCES on read-only serverless filesystems
    }
  }
}
