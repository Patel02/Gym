import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Official IPF Strength & GL Points Calculator",
  description: "Calculate IPF Goodlift (GL), DOTS, Wilks scores, and 1RM attempt projections.",
  alternates: { canonical: "/tools/strength-calculator" },
};

export default function StrengthCalculatorLayout({ children }: { children: ReactNode }) {
  return children;
}
