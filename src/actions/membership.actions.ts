"use server";

type MembershipPurchaseResult =
  | {
      success: true;
      cardNumber: string;
    }
  | {
      success: false;
      error: string;
    };

export async function purchaseMembership(
  ...args: unknown[]
): Promise<MembershipPurchaseResult> {
  void args;
  return {
    success: false,
    error:
      "Online membership checkout is temporarily unavailable. " +
      "No payment was processed. Please contact federation support.",
  };
}
