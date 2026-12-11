import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Anti-Doping & Clean Sport Policy",
  description: "NADA & WADA strict liability anti-doping compliance and prohibited substances guidance.",
  alternates: { canonical: "/anti-doping" },
};

export default function AntiDopingLayout({ children }: { children: ReactNode }) {
  return children;
}
