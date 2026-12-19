import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/ui/Footer";
import FloatingWhatsApp from "@/components/shared/FloatingWhatsApp";
import { AuthSessionProvider } from "@/components/providers/AuthSessionProvider";
import { LanguageProvider } from "@/components/providers/LanguageProvider";
import { getSiteUrl } from "@/lib/site";
import "@/styles/globals.css";

// Self-hosted (SIL Open Font License) so builds never depend on Google Fonts.
const inter = localFont({
  src: "./fonts/Inter-Variable.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
});

const outfit = localFont({
  src: "./fonts/Outfit-Variable.woff2",
  variable: "--font-outfit",
  weight: "100 900",
  display: "swap",
});

const siteUrl = getSiteUrl();

export const viewport: Viewport = {
  themeColor: "#FF5500",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "WPI Association of Gujarat | Official Powerlifting Federation & Academy",
    template: "%s | WPI Association of Gujarat",
  },
  description:
    "Official World Powerlifting India (WPI) Association of Gujarat portal. Sanctioned championships, state records, referee switchboard, coaching academy, and anti-doping administration.",
  keywords: [
    "WPI Gujarat",
    "WPI Association of Gujarat",
    "World Powerlifting India",
    "Gujarat powerlifting",
    "powerlifting federation",
    "A&T Fitness",
    "online coaching",
    "Akash Tanvi fitness",
  ],
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: "WPI Association of Gujarat | World Powerlifting India",
    description:
      "Official Gujarat State Governing Body for Powerlifting. Championships, rankings, certified coaching, and platform refereeing.",
    type: "website",
    url: siteUrl,
    siteName: "WPI Association of Gujarat",
  },
  twitter: {
    card: "summary_large_image",
    title: "WPI Association of Gujarat | World Powerlifting India",
    description:
      "Official Gujarat State Governing Body for Powerlifting. Championships, live platform scoring, rankings, and coaching academy.",
  },
  // ── PWA Metadata ──
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "WPI Referee",
  },
  other: {
    "mobile-web-app-capable": "yes",
    "msapplication-TileColor": "#FF5500",
  },
};

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "SportsOrganization",
  name: "WPI Association of Gujarat",
  alternateName: "World Powerlifting India — Gujarat State Governing Body",
  url: siteUrl,
  logo: `${siteUrl}/images/wpi-logo-transparent.webp`,
  sport: "Powerlifting",
  foundingDate: "1975",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${outfit.variable} scroll-smooth`}
    >
      <body
        className="flex min-h-screen flex-col bg-gym-black text-gym-white"
        suppressHydrationWarning
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <AuthSessionProvider>
          <LanguageProvider>
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
            <FloatingWhatsApp />
          </LanguageProvider>
        </AuthSessionProvider>

        {/* ── Service Worker Registration (afterInteractive = non-blocking) ── */}
        <Script
          id="sw-registration"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
                  navigator.serviceWorker.getRegistrations().then(function(regs) {
                    for (var r of regs) { r.unregister(); }
                  });
                  if ('caches' in window) {
                    caches.keys().then(function(names) {
                      for (var n of names) { caches.delete(n); }
                    });
                  }
                } else {
                  window.addEventListener('load', function() {
                    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
                      .then(function(reg) {
                        console.log('[PWA] SW registered:', reg.scope);
                        var lastUpdateCheck = Date.now();
                        setInterval(function() {
                          if (document.visibilityState === 'visible') {
                            lastUpdateCheck = Date.now();
                            reg.update().catch(function() {});
                          }
                        }, 600000);
                        document.addEventListener('visibilitychange', function() {
                          if (document.visibilityState === 'visible' && Date.now() - lastUpdateCheck >= 600000) {
                            lastUpdateCheck = Date.now();
                            reg.update().catch(function() {});
                          }
                        });
                        reg.addEventListener('updatefound', function() {
                          var newWorker = reg.installing;
                          if (newWorker) {
                            newWorker.addEventListener('statechange', function() {
                              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                                newWorker.postMessage({ type: 'SKIP_WAITING' });
                              }
                            });
                          }
                        });
                      })
                      .catch(function(err) {
                        console.warn('[PWA] SW registration failed:', err);
                      });
                  });
                }
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
