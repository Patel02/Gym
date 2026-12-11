import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Referee Exam & IPF Technical Certification",
  description: "Interactive IPF referee certification exam, platform light scenarios, and technical official licensing.",
  alternates: { canonical: "/rules/referee-exam" },
};

export default function RefereeExamLayout({ children }: { children: ReactNode }) {
  return children;
}
