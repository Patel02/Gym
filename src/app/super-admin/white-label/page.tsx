import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { requireSuperAdminSession } from "@/lib/tenant-context";
import { superAdminGetWhiteLabelWorkspaceAction } from "@/actions/branding.actions";
import SuperAdminWhiteLabelClient from "@/components/super-admin/SuperAdminWhiteLabelClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "White-Label Tenant Studio | Super Admin",
  description: "Multi-tenant subdomain branding, draft/publish approvals, and audit trail.",
};

export default async function SuperAdminWhiteLabelPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login?callbackUrl=/super-admin/white-label");
  }

  const guard = await requireSuperAdminSession();
  if (!guard.ok) {
    if (session.user.role === "ADMIN") {
      redirect("/admin");
    }
    redirect("/dashboard");
  }

  const res = await superAdminGetWhiteLabelWorkspaceAction();
  if (!res.success) {
    return (
      <div className="min-h-screen bg-[#07090e] flex items-center justify-center p-6 text-slate-200">
        <div className="max-w-md rounded-2xl border border-red-500/40 bg-red-950/30 p-6 text-center">
          <h1 className="text-lg font-bold text-red-400">White-Label Workspace Error</h1>
          <p className="text-sm text-slate-300 mt-2">{res.error || "Failed to load workspace."}</p>
        </div>
      </div>
    );
  }

  return (
    <SuperAdminWhiteLabelClient
      initialBrandings={res.brandings ?? []}
      tenantAdmins={res.tenantAdmins ?? []}
      initialLogs={res.recentLogs ?? []}
    />
  );
}
