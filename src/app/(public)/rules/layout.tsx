import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "IPF Technical Rules & Platform Criteria",
  description: "Complete IPF technical rulebook criteria for Squat, Bench Press, Deadlift, commands, and referee disqualification causes.",
  alternates: { canonical: "/rules" },
};

export default function RulesLayout({ children }: { children: ReactNode }) {
  return children;
}
