import nodemailer from "nodemailer";
import { z } from "zod";
import { resend } from "@/inngest/client";

const emailMessageSchema = z.object({
  to: z.string().email(),
  subject: z.string().min(1).max(200),
  html: z.string().min(1),
});

function getSmtpConfig() {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.replace(/\s+/g, "");
  if (!user || !pass) return null;

  const parsedPort = Number(process.env.SMTP_PORT || "465");
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 465;

  return {
    host: process.env.SMTP_HOST?.trim() || "smtp.gmail.com",
    port,
    secure: port === 465,
    user,
    pass,
    from: process.env.SMTP_FROM_EMAIL?.trim() || `Federation <${user}>`,
  };
}

async function sendViaSmtp(input: { to: string; subject: string; html: string }) {
  const smtp = getSmtpConfig();
  if (!smtp) {
    throw new Error("SMTP email delivery is not configured.");
  }

  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
  });

  const info = await transporter.sendMail({
    from: smtp.from,
    to: input.to,
    subject: input.subject,
    html: input.html,
  });

  if (!info.messageId) {
    throw new Error("SMTP provider did not confirm delivery.");
  }

  return info.messageId;
}

export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  html: string;
}) {
  const parsed = emailMessageSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error("Invalid transactional email message.");
  }

  const fromResend = process.env.RESEND_FROM_EMAIL?.trim();
  const hasResend = Boolean(resend && fromResend);
  const smtpConfig = getSmtpConfig();
  const isResendSandbox = Boolean(fromResend?.toLowerCase().includes("onboarding@resend.dev"));

  if (!hasResend && !smtpConfig) {
    // Local development without an email provider: print the message to the
    // server console (e.g. to read a registration OTP). Never in production.
    if (process.env.NODE_ENV !== "production") {
      const text = parsed.data.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      console.info(`[email:dev] to=${parsed.data.to} subject="${parsed.data.subject}"\n${text}`);
      return "dev-console";
    }
    throw new Error("Email delivery is not configured (set RESEND_* or SMTP_*).");
  }

  // Skip Resend sandbox sender when SMTP is available so external recipient emails succeed immediately
  if (hasResend && !(isResendSandbox && smtpConfig)) {
    try {
      const result = await resend!.emails.send({
        from: fromResend!,
        ...parsed.data,
      });
      if (result.error) {
        throw new Error("Transactional email delivery failed.");
      }
      if (!result.data?.id) {
        throw new Error("Transactional email provider did not confirm delivery.");
      }

      return result.data.id;
    } catch (error) {
      if (!smtpConfig) {
        throw error;
      }
      console.warn(
        "Resend email delivery failed, falling back to SMTP:",
        error instanceof Error ? error.message : "Unknown email error",
      );
    }
  }

  return sendViaSmtp(parsed.data);
}

export function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      '"': "&quot;",
    };

    return entities[character] ?? character;
  });
}
