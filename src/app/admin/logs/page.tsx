import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PageNavigation } from "@/components/ui/PageNavigation";

export const dynamic = "force-dynamic";

export default async function AdminLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; action?: string }>;
}) {
  const session = await auth();
  if (session?.user?.role !== "ADMIN" && session?.user?.role !== "SUPER_ADMIN") {
    redirect("/dashboard");
  }

  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page || "1", 10) || 1);
  const actionFilter = (sp.action || "").trim();
  const pageSize = 25;

  const where = actionFilter
    ? { action: { contains: actionFilter, mode: "insensitive" as const } }
    : undefined;

  const [logs, totalCount] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { timestamp: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        admin: {
          select: { name: true, email: true, role: true },
        },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="min-h-screen bg-gym-black px-6 pb-20 pt-32 sm:pt-36 lg:pt-40 text-white md:px-12">
      <div className="mx-auto max-w-7xl space-y-6">
        <PageNavigation href="/admin" label="Back to Command Center" badge="Security Audit" />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <h1 className="font-heading text-3xl font-black uppercase tracking-tight text-white flex items-center gap-3">
              <ShieldAlert className="h-7 w-7 text-gym-primary" />
              Federation <span className="text-gym-primary">Audit Ledger</span>
            </h1>
            <p className="text-xs text-gray-400 mt-1">
              Total {totalCount} recorded governance, scoring, and compliance events.
            </p>
          </div>

          <form method="GET" className="flex items-center gap-2">
            <input
              type="text"
              name="action"
              defaultValue={actionFilter}
              placeholder="Filter action (e.g. SCORE, RECORD)"
              className="rounded-xl border border-white/10 bg-[#140402] px-3.5 py-2 text-xs text-white placeholder:text-gray-500 focus:border-gym-primary focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-xl bg-gym-primary px-4 py-2 text-xs font-bold uppercase tracking-wider text-black hover:bg-orange-500 transition-colors"
            >
              Filter
            </button>
          </form>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0d0301]">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-white/10 bg-[#160503] text-[11px] font-bold uppercase text-gray-400">
              <tr>
                <th className="px-5 py-3.5">Timestamp</th>
                <th className="px-5 py-3.5">Officer</th>
                <th className="px-5 py-3.5">Action</th>
                <th className="px-5 py-3.5">Entity</th>
                <th className="px-5 py-3.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-gray-300">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-gray-500">
                    No matching audit records found.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3 font-mono text-gray-400 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString("en-IN")}
                    </td>
                    <td className="px-5 py-3 font-semibold text-white">
                      {log.admin.name || log.admin.email || "Officer"}
                      <span className="ml-1.5 text-[10px] text-gray-500">({log.admin.role})</span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold text-gym-primary">
                        {log.action.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-mono text-gray-400">
                      {log.entityType}: {log.entityId}
                    </td>
                    <td className="px-5 py-3 max-w-md truncate text-gray-400" title={log.details}>
                      {log.details}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-gray-400">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 font-bold text-gray-300 hover:text-gym-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Return to Dashboard
          </Link>
          <div className="flex items-center gap-2">
            {page > 1 && (
              <Link
                href={`/admin/logs?page=${page - 1}${actionFilter ? `&action=${encodeURIComponent(actionFilter)}` : ""}`}
                className="rounded-lg border border-white/10 px-3 py-1.5 hover:bg-white/5"
              >
                Previous
              </Link>
            )}
            <span>
              Page {page} of {totalPages}
            </span>
            {page < totalPages && (
              <Link
                href={`/admin/logs?page=${page + 1}${actionFilter ? `&action=${encodeURIComponent(actionFilter)}` : ""}`}
                className="rounded-lg border border-white/10 px-3 py-1.5 hover:bg-white/5"
              >
                Next
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
