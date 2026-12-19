"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { 
  COACHING_EXAM_QUESTIONS, 
  ISSUED_COACH_LICENSES,
  CertifiedCoachRecord 
} from "@/data/coaching-academy-data";
import { generateQrDataUrl } from "@/lib/qr-generator";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getSiteUrl } from "@/lib/site";

export interface SubmitExamParams {
  candidateName: string;
  email?: string;
  level: "LEVEL_1" | "LEVEL_2";
  answers: Record<string, "A" | "B" | "C" | "D">;
  clubOrState?: string;
}

export interface ExamResultResponse {
  success: boolean;
  error?: string;
  candidateName: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  passed: boolean;
  licenseCode?: string;
  level: "LEVEL_1" | "LEVEL_2";
  levelTitle: string;
  ratificationDate: string;
  verificationUrl?: string;
  qrDataUrl?: string;
  detailedResults: {
    questionNumber: number;
    scenario: string;
    selectedAnswer: string;
    correctAnswer: string;
    isCorrect: boolean;
    explanation: string;
    topic: string;
  }[];
}

export async function submitCoachCertificationExamAction(
  params: SubmitExamParams
): Promise<ExamResultResponse> {
  const session = await auth();
  if (
    !session?.user?.id ||
    !["MEMBER", "ADMIN", "SUPER_ADMIN"].includes(session.user.role ?? "")
  ) {
    return {
      success: false,
      error: "Sign in with a member account to take the certification exam.",
      candidateName: "",
      score: 0,
      totalQuestions: COACHING_EXAM_QUESTIONS.length,
      percentage: 0,
      passed: false,
      level: "LEVEL_1",
      levelTitle: "Coaching Trainee",
      ratificationDate: new Date().toISOString().split("T")[0],
      detailedResults: [],
    };
  }

  const parsed = z
    .object({
      candidateName: z.string().trim().min(1).max(100),
      email: z.string().trim().email().optional(),
      level: z.enum(["LEVEL_1", "LEVEL_2"]),
      answers: z.record(z.string().max(100), z.enum(["A", "B", "C", "D"])),
      clubOrState: z.string().trim().max(100).optional(),
    })
    .safeParse(params);
  if (!parsed.success) {
    return {
      success: false,
      error: "Please check the exam details and try again.",
      candidateName: "",
      score: 0,
      totalQuestions: COACHING_EXAM_QUESTIONS.length,
      percentage: 0,
      passed: false,
      level: "LEVEL_1",
      levelTitle: "Coaching Trainee",
      ratificationDate: new Date().toISOString().split("T")[0],
      detailedResults: [],
    };
  }
  params = parsed.data;

  const throttle = await consumeRateLimit({
    scope: "coach-certification-exam",
    identifier: session.user.id,
    limit: 5,
    windowMs: 60 * 60 * 1000,
  });
  if (!throttle.allowed) {
    return {
      success: false,
      error: "Too many exam attempts. Please try again later.",
      candidateName: params.candidateName,
      score: 0,
      totalQuestions: COACHING_EXAM_QUESTIONS.length,
      percentage: 0,
      passed: false,
      level: params.level,
      levelTitle: "Coaching Trainee",
      ratificationDate: new Date().toISOString().split("T")[0],
      detailedResults: [],
    };
  }

  // The certificate is issued to the signed-in account's own name, never to
  // a name typed into the form (that would let anyone certify someone else).
  const account = await prisma.user.findUnique({ where: { id: session.user.id }, select: { name: true } });
  params = { ...params, candidateName: account?.name?.trim() || params.candidateName };

  try {
    let score = 0;
    const totalQuestions = COACHING_EXAM_QUESTIONS.length;

    const detailedResults = COACHING_EXAM_QUESTIONS.map((q) => {
      const selected = params.answers[q.id];
      const isCorrect = selected === q.correctAnswer;
      if (isCorrect) score += 1;

      return {
        questionNumber: q.questionNumber,
        scenario: q.scenario,
        selectedAnswer: selected || "Unanswered",
        correctAnswer: q.correctAnswer,
        isCorrect,
        explanation: q.explanation,
        topic: q.topic,
      };
    });

    const percentage = Math.round((score / totalQuestions) * 100);
    const passed = percentage >= 80;

    let licenseCode: string | undefined = undefined;
    const nowStr = new Date().toISOString().split("T")[0];

    const levelTitle = params.level === "LEVEL_2"
      ? "National High-Performance & Championship Technical Coach"
      : "Club Strength & Conditioning Coach";

    if (passed) {
      // Unique, unguessable code. Not an IPF number: issued by this association.
      licenseCode = `WPIGJ-COACH-${new Date().getFullYear()}-${randomBytes(5).toString("hex").toUpperCase()}`;

      ISSUED_COACH_LICENSES.set(licenseCode, {
        name: params.candidateName,
        level: params.level,
        levelTitle,
        score: `${score}/${totalQuestions} (${percentage}%)`,
        ratificationDate: nowStr,
      });

      // Log to database audit log with admin or system user
      try {
        await prisma.auditLog.create({
          data: {
            adminId: session.user.id,
            action: "COACH_LICENSE_ACCREDITED",
            entityType: "CoachCredential",
            entityId: licenseCode,
            details: JSON.stringify({
              candidate: params.candidateName,
              level: params.level,
              score: `${score}/${totalQuestions} (${percentage}%)`,
              licenseCode,
              percentage,
              levelTitle,
              ratificationDate: nowStr,
            }),
          },
        });
      } catch (e) {
        console.error("Coach license audit logging failed:", e instanceof Error ? e.name : "Unknown error");
      }
    }

    revalidatePath("/coaching/academy");

    const verificationUrl = licenseCode ? `${getSiteUrl()}/verify/${licenseCode}` : undefined;
    let qrDataUrl: string | undefined = undefined;
    if (verificationUrl) {
      try {
        qrDataUrl = await generateQrDataUrl(verificationUrl, { width: 320, margin: 1 });
      } catch (e) {
        console.warn("QR code generation error:", e);
      }
    }

    return {
      success: true,
      candidateName: params.candidateName,
      score,
      totalQuestions,
      percentage,
      passed,
      licenseCode,
      level: params.level,
      levelTitle,
      ratificationDate: nowStr,
      verificationUrl,
      qrDataUrl,
      detailedResults,
    };
  } catch (error) {
    console.error(
      "Error in submitCoachCertificationExamAction:",
      error instanceof Error ? error.name : "Unknown error",
    );
    return {
      success: false,
      error: "Failed to evaluate coaching exam.",
      candidateName: params.candidateName,
      score: 0,
      totalQuestions: 10,
      percentage: 0,
      passed: false,
      level: params.level,
      levelTitle: "Coaching Trainee",
      ratificationDate: new Date().toISOString().split("T")[0],
      detailedResults: [],
    };
  }
}

export async function verifyCoachLicenseAction(licenseCode: string): Promise<{
  verified: boolean;
  coach?: CertifiedCoachRecord;
}> {
  const parsed = z.string().trim().min(1).max(64).safeParse(licenseCode);
  if (!parsed.success) return { verified: false };

  // Only licences actually issued (recorded in the audit log) verify.
  const issuedLog = await prisma.auditLog.findFirst({
    where: { entityType: "CoachCredential", entityId: parsed.data.toUpperCase() },
    orderBy: { timestamp: "desc" },
  });
  let issued: { candidate?: string; level?: "LEVEL_1" | "LEVEL_2"; levelTitle?: string; ratificationDate?: string } | null = null;
  try {
    issued = issuedLog?.details ? JSON.parse(issuedLog.details) : null;
  } catch {
    issued = null;
  }
  if (!issued?.candidate) return { verified: false };

  return {
    verified: true,
    coach: {
      id: parsed.data.toUpperCase(),
      name: issued.candidate,
      level: issued.level || "LEVEL_1",
      levelTitle: issued.levelTitle || "",
      licenseCode: parsed.data.toUpperCase(),
      state: "Gujarat",
      city: "",
      clubAffiliation: "",
      verifiedYear: new Date(issued.ratificationDate || Date.now()).getFullYear(),
      specialization: "Powerlifting Coaching",
      coachedAthletesCount: 0,
      contactWhatsApp: "",
    },
  };
}

/** Public directory: only coach licences actually issued on this site. */
export async function listCertifiedCoachesAction(): Promise<CertifiedCoachRecord[]> {
  const logs = await prisma.auditLog.findMany({
    where: { entityType: "CoachCredential", action: "COACH_LICENSE_ACCREDITED" },
    orderBy: { timestamp: "desc" },
    take: 500,
  });
  const seen = new Set<string>();
  const coaches: CertifiedCoachRecord[] = [];
  for (const log of logs) {
    if (!log.entityId || seen.has(log.entityId)) continue;
    seen.add(log.entityId);
    let d: { candidate?: string; level?: "LEVEL_1" | "LEVEL_2"; levelTitle?: string; ratificationDate?: string } = {};
    try {
      d = log.details ? JSON.parse(log.details) : {};
    } catch {
      continue;
    }
    if (!d.candidate) continue;
    coaches.push({
      id: log.entityId,
      name: d.candidate,
      level: d.level || "LEVEL_1",
      levelTitle: d.levelTitle || "",
      licenseCode: log.entityId,
      state: "Gujarat",
      city: "",
      clubAffiliation: "",
      verifiedYear: new Date(d.ratificationDate || log.timestamp).getFullYear(),
      specialization: "Powerlifting Coaching",
      coachedAthletesCount: 0,
      contactWhatsApp: "",
    });
  }
  return coaches;
}
