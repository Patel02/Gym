import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";

const PUBLIC_ROUTES = [
  "",
  "/about",
  "/about/governance",
  "/about/honors",
  "/about/mission",
  "/about/timeline",
  "/anti-doping",
  "/athletes",
  "/championships",
  "/circulars",
  "/clubs",
  "/coaching",
  "/coaching/academy",
  "/doping-control",
  "/equipment",
  "/facility",
  "/leaderboard",
  "/live",
  "/live/jumbotron",
  "/live/overlay",
  "/live/warmup",
  "/records",
  "/rules",
  "/rules/referee-exam",
  "/services",
  "/shop",
  "/tools/attempt-strategy",
  "/tools/strength-calculator",
  "/tools/warmup-calculator",
  "/tools/weigh-in-planner",
  "/verify",
  "/privacy",
  "/terms",
  "/refund-policy",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl();
  const lastModified = new Date();

  return PUBLIC_ROUTES.map((route) => ({
    url: `${siteUrl}${route}`,
    lastModified,
    changeFrequency:
      route === "" || route === "/live" || route === "/leaderboard"
        ? "hourly"
        : "weekly",
    priority: route === "" ? 1.0 : route === "/championships" || route === "/live" ? 0.9 : 0.7,
  }));
}
