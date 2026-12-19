import { prisma } from "@/lib/prisma";

/**
 * Returns the admin's federation subscription, creating the free starter
 * month on first use and marking expired plans as EXPIRED.
 *
 * Server-only helper. It is deliberately NOT a server action: exported
 * functions in "use server" files can be called by anyone with any userId.
 */
export async function ensureAdminSubscription(userId: string) {
  let sub = await prisma.federationSubscription.findUnique({
    where: { userId },
  });

  const now = new Date();

  if (!sub) {
    // Create default active starter subscription (1 Month duration, 4 events quota)
    const startDate = new Date();
    const endDate = new Date(startDate.getTime() + 30 * 24 * 60 * 60 * 1000);
    sub = await prisma.federationSubscription.create({
      data: {
        userId,
        organizationName: "State Powerlifting Association",
        planType: "MONTHLY",
        status: "ACTIVE",
        startDate,
        endDate,
        monthlyEventQuota: 4,
        extraEventCredits: 0,
        // Free starter month: nothing has been paid.
        pricePaid: 0,
      },
    });
  } else if (sub.status === "ACTIVE" && new Date(sub.endDate) < now) {
    // Automatically transition to EXPIRED
    sub = await prisma.federationSubscription.update({
      where: { id: sub.id },
      data: { status: "EXPIRED" },
    });
  }

  return sub;
}
