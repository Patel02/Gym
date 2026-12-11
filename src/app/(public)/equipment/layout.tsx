import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "IPF Approved Powerlifting Equipment",
  description: "Official IPF technical specifications for singlets, belts, knee sleeves, wrist wraps, and calibrated plates.",
  alternates: { canonical: "/equipment" },
};

export default function EquipmentLayout({ children }: { children: ReactNode }) {
  return children;
}
