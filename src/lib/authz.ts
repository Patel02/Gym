import type { UserRole } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function requireUserRole(...allowedRoles: UserRole[]) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, isActive: true },
  });
  if (!user?.isActive || !allowedRoles.includes(user.role)) return null;

  return { id: user.id, role: user.role };
}

/** Roles that may run meet operations (enrolment, weigh-in, scoring, flights). */
export const MEET_OFFICIAL_ROLES: readonly UserRole[] = ["ADMIN", "SUPER_ADMIN", "MEET_DIRECTOR", "REFEREE"];

export function isMeetOfficial(role: string | null | undefined): boolean {
  return Boolean(role && (MEET_OFFICIAL_ROLES as readonly string[]).includes(role));
}
