import { prisma } from "@/lib/prisma";

export type Medal = "GOLD" | "SILVER" | "BRONZE" | "PARTICIPATION";

/**
 * IPF placing of one lifter at one meet: within their gender + weight class,
 * by total, among lifters with a valid total (good lifts in all three
 * disciplines). Ties go to the lighter lifter. place = 0 means no valid total.
 */
export async function getClassPlacing(eventId: string, userId: string) {
  const me = await prisma.user.findUnique({
    where: { id: userId },
    select: { profile: { select: { gender: true, weightClass: true } } },
  });
  const gender = me?.profile?.gender;
  const weightClass = me?.profile?.weightClass;
  const classResults = await prisma.result.findMany({
    where: { eventId, user: { profile: { gender, weightClass } } },
    select: { userId: true, total: true, ipfGlPoints: true },
  });
  const regs = await prisma.meetRegistration.findMany({
    where: { eventId, userId: { in: classResults.map((c) => c.userId) } },
    select: { userId: true, bodyweight: true },
  });
  const bw = new Map(regs.map((r) => [r.userId, r.bodyweight ?? 0]));
  const placed = classResults
    .filter((c) => (c.ipfGlPoints ?? 0) > 0)
    .sort((a, b) => (b.total ?? 0) - (a.total ?? 0) || (bw.get(a.userId) ?? 0) - (bw.get(b.userId) ?? 0));
  const place = placed.findIndex((c) => c.userId === userId) + 1;
  return { place, classSize: classResults.length, ...medalFor(place, classResults.length) };
}

export function medalFor(place: number, classSize: number): { medal: Medal; medalText: string } {
  if (place === 1) return { medal: "GOLD", medalText: "1ST PLACE • GOLD MEDAL" };
  if (place === 2) return { medal: "SILVER", medalText: "2ND PLACE • SILVER MEDAL" };
  if (place === 3) return { medal: "BRONZE", medalText: "3RD PLACE • BRONZE MEDAL" };
  if (place > 3) return { medal: "PARTICIPATION", medalText: `PLACE ${place} OF ${classSize}` };
  return { medal: "PARTICIPATION", medalText: "PARTICIPATION" };
}
