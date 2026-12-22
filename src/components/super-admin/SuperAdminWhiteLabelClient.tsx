"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  FileCheck2,
  Globe,
  History,
  Palette,
  Save,
  ShieldCheck,
} from "lucide-react";
import TenantBrandingsManager from "@/components/super-admin/TenantBrandingsManager";
import {
  superAdminSyncVercelDomainAction,
  superAdminVerifyDomainDnsAction,
  updateTenantBrandingAction,
} from "@/actions/branding.actions";

interface TenantAdminOption {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  subscription?: { organizationName: string; status: string } | null;
}

interface BrandingAuditItem {
  id: string;
  action: string;
  entityId: string;
  details: string;
  timestamp: Date | string;
  admin: { name: string | null; email: string | null };
}

interface BrandingRow {
  id: string;
  userId: string;
  organizationName: string;
  tagline?: string | null;
  slug?: string | null;
  logoUrl?: string | null;
  primaryColor: string;
  secondaryColor: string;
  sealText?: string | null;
  presidentName?: string | null;
  secretaryName?: string | null;
  isApproved: boolean;
  user?: {
    id: string;
    name: string | null;
    email: string | null;
    role: string;
    subscription?: unknown;
  };
}

export default function SuperAdminWhiteLabelClient({
  initialBrandings,
  tenantAdmins,
  initialLogs,
}: {
  initialBrandings: BrandingRow[];
  tenantAdmins: TenantAdminOption[];
  initialLogs: BrandingAuditItem[];
}) {
  const [brandings, setBrandings] = useState<BrandingRow[]>(initialBrandings);
  const [logs, setLogs] = useState<BrandingAuditItem[]>(initialLogs);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const defaultOwner = tenantAdmins[0]?.id || brandings[0]?.userId || "";
  const [selectedUserId, setSelectedUserId] = useState<string>(defaultOwner);

  const seedFromOwner = (ownerId: string) => {
    const existing = brandings.find((b) => b.userId === ownerId);
    const admin = tenantAdmins.find((a) => a.id === ownerId);
    setOrganizationName(
      existing?.organizationName ||
        admin?.subscription?.organizationName ||
        "State Powerlifting Association"
    );
    setSlug(existing?.slug || "");
    setTagline(existing?.tagline || "");
    setPrimaryColor(existing?.primaryColor || "#e6501b");
    setSecondaryColor(existing?.secondaryColor || "#0a0a0a");
    setSealText(existing?.sealText || "OFFICIAL RATIFIED SEAL");
    setPresidentName(existing?.presidentName || "");
    setSecretaryName(existing?.secretaryName || "");
    setIsApproved(existing?.isApproved ?? false);
  };

  const firstExisting = brandings.find((b) => b.userId === defaultOwner);
  const firstAdmin = tenantAdmins.find((a) => a.id === defaultOwner);

  const [organizationName, setOrganizationName] = useState(
    firstExisting?.organizationName ||
      firstAdmin?.subscription?.organizationName ||
      "State Powerlifting Association"
  );
  const [slug, setSlug] = useState(firstExisting?.slug || "");
  const [tagline, setTagline] = useState(firstExisting?.tagline || "");
  const [primaryColor, setPrimaryColor] = useState(firstExisting?.primaryColor || "#e6501b");
  const [secondaryColor, setSecondaryColor] = useState(firstExisting?.secondaryColor || "#0a0a0a");
  const [sealText, setSealText] = useState(firstExisting?.sealText || "OFFICIAL RATIFIED SEAL");
  const [presidentName, setPresidentName] = useState(firstExisting?.presidentName || "");
  const [secretaryName, setSecretaryName] = useState(firstExisting?.secretaryName || "");
  const [isApproved, setIsApproved] = useState<boolean>(firstExisting?.isApproved ?? false);
  const [dnsDomain, setDnsDomain] = useState("");
  const [isCheckingDns, setIsCheckingDns] = useState(false);
  const [isSyncingVercel, setIsSyncingVercel] = useState<"ATTACH" | "VERIFY" | null>(null);
  const [vercelSyncStatus, setVercelSyncStatus] = useState<{
    ok: boolean;
    domain: string;
    verified?: boolean;
    misconfigured?: boolean;
    reason?: string;
    mode: "ATTACH" | "VERIFY";
  } | null>(null);
  const [dnsResult, setDnsResult] = useState<{
    domain: string;
    cnameRecords: string[];
    aRecords: string[];
    vercelCnameConfigured: boolean;
    rootDomainConfigured: boolean;
  } | null>(null);

  const handleVercelDomainSync = async (mode: "ATTACH" | "VERIFY") => {
    if (!dnsDomain.trim()) {
      showToast("error", "Enter a custom hostname before calling Vercel Domains API.");
      return;
    }
    const activeBranding = brandings.find((b) => b.userId === selectedUserId) ?? null;
    setIsSyncingVercel(mode);
    try {
      const res = await superAdminSyncVercelDomainAction({
        brandingId: activeBranding?.id ?? null,
        domain: dnsDomain,
        mode,
      });
      if (res.ok) {
        setVercelSyncStatus({
          ok: true,
          domain: res.domain,
          verified: res.verified,
          misconfigured: res.misconfigured,
          mode,
        });
        showToast(
          "success",
          res.verified
            ? `${res.domain} verified on Vercel.`
            : `${res.domain} ${mode === "ATTACH" ? "attached" : "checked"} (pending DNS/SSL verification).`
        );
      } else {
        setVercelSyncStatus({
          ok: false,
          domain: res.domain,
          reason: res.reason,
          mode,
        });
        showToast(
          "error",
          res.reason === "VERCEL_ENV_MISSING"
            ? "Set VERCEL_TOKEN and VERCEL_PROJECT_ID in environment variables first."
            : `Vercel domain ${mode.toLowerCase()} failed: ${res.reason}`
        );
      }
    } finally {
      setIsSyncingVercel(null);
    }
  };

  const handleDnsVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dnsDomain.trim()) {
      showToast("error", "Enter a custom hostname to inspect DNS records.");
      return;
    }
    setIsCheckingDns(true);
    try {
      const res = await superAdminVerifyDomainDnsAction(dnsDomain);
      if (res.success && res.domain) {
        setDnsResult({
          domain: res.domain,
          cnameRecords: res.cnameRecords || [],
          aRecords: res.aRecords || [],
          vercelCnameConfigured: Boolean(res.vercelCnameConfigured),
          rootDomainConfigured: Boolean(res.rootDomainConfigured),
        });
      } else {
        setDnsResult(null);
        showToast("error", res.error || "DNS check failed.");
      }
    } finally {
      setIsCheckingDns(false);
    }
  };

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) {
      showToast("error", "Please select a tenant administrator account.");
      return;
    }

    startTransition(async () => {
      const res = await updateTenantBrandingAction({
        userId: selectedUserId,
        organizationName,
        tagline,
        slug,
        primaryColor,
        secondaryColor,
        sealText,
        presidentName,
        secretaryName,
        isApproved,
      });

      if (res.success && res.branding) {
        const saved = res.branding;
        showToast("success", res.message || "White-label tenant updated.");
        setBrandings((prev) => {
          const idx = prev.findIndex((b) => b.userId === selectedUserId);
          const ownerInfo = tenantAdmins.find((a) => a.id === selectedUserId);
          const nextRow: BrandingRow = {
            ...saved,
            user: ownerInfo
              ? {
                  id: ownerInfo.id,
                  name: ownerInfo.name,
                  email: ownerInfo.email,
                  role: ownerInfo.role,
                  subscription: ownerInfo.subscription,
                }
              : prev[idx]?.user,
          };
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = nextRow;
            return copy;
          }
          return [nextRow, ...prev];
        });
        setLogs((prev) => [
          {
            id: `local-${Date.now()}`,
            action: "UPDATE_BRANDING",
            entityId: saved.id,
            details: JSON.stringify({ targetUserId: selectedUserId, organizationName, isApproved }),
            timestamp: new Date().toISOString(),
            admin: { name: "You (Super Admin)", email: null },
          },
          ...prev,
        ]);
      } else {
        showToast("error", res.error || "Failed to update white-label branding.");
      }
    });
  };

  return (
    <div className="min-h-screen bg-[#07090e] px-6 pb-20 pt-28 text-slate-100 md:px-12">
      <div className="mx-auto max-w-7xl space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <Link
              href="/super-admin"
              className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-amber-400 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Super Admin Console
            </Link>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-purple-400">
              <ShieldCheck className="h-4 w-4" />
              Super Admin Gate &bull; Multi-Tenant Studio
            </div>
            <h1 className="font-heading text-3xl sm:text-4xl font-black uppercase tracking-tight text-white mt-1">
              White-Label <span className="text-gym-primary">Tenant Control</span>
            </h1>
          </div>

          {toast && (
            <div
              className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
                toast.type === "success"
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-red-500/40 bg-red-500/15 text-red-300"
              }`}
            >
              {toast.text}
            </div>
          )}
        </div>

        {/* Create / Edit Tenant Branding with Draft vs Publish toggle */}
        <form
          onSubmit={handleSave}
          className="rounded-3xl border border-white/10 bg-[#0d1018] p-6 sm:p-8 shadow-2xl space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-2.5">
              <Palette className="h-5 w-5 text-gym-primary" />
              <div>
                <h2 className="font-heading text-lg font-bold uppercase text-white">
                  Provision or Edit Tenant Branding
                </h2>
                <p className="text-xs text-slate-400">
                  Changes record a field-level diff in AuditLog and respect host subdomain routing.
                </p>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-black/40 px-3.5 py-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={isApproved}
                onChange={(e) => setIsApproved(e.target.checked)}
                className="accent-emerald-500 h-4 w-4"
              />
              <span className={isApproved ? "text-emerald-400" : "text-amber-400"}>
                {isApproved ? "Published (Live Subdomain)" : "Draft (Hidden / Suspended)"}
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Tenant Owner (Admin Account)
              </label>
              <select
                value={selectedUserId}
                onChange={(e) => {
                  setSelectedUserId(e.target.value);
                  seedFromOwner(e.target.value);
                }}
                className="w-full rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5 text-sm text-white focus:border-gym-primary focus:outline-none"
              >
                {tenantAdmins.map((admin) => (
                  <option key={admin.id} value={admin.id}>
                    {admin.name || admin.email || admin.id} ({admin.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Organization Name
              </label>
              <input
                type="text"
                required
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5 text-sm text-white focus:border-gym-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Subdomain Slug (3–48 chars)
              </label>
              <div className="relative">
                <Globe className="h-4 w-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="e.g. wpi-gujarat"
                  className="w-full rounded-xl border border-white/10 bg-black/60 pl-9 pr-3.5 py-2.5 text-sm font-mono text-white focus:border-gym-primary focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Tagline
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Official State Body"
                className="w-full rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5 text-sm text-white focus:border-gym-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Seal Text
              </label>
              <input
                type="text"
                value={sealText}
                onChange={(e) => setSealText(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5 text-sm text-white focus:border-gym-primary focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Primary Hex
                </label>
                <input
                  type="text"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2.5 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Secondary Hex
                </label>
                <input
                  type="text"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2.5 text-xs font-mono text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                President Signatory
              </label>
              <input
                type="text"
                value={presidentName}
                onChange={(e) => setPresidentName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5 text-sm text-white focus:border-gym-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Secretary Signatory
              </label>
              <input
                type="text"
                value={secretaryName}
                onChange={(e) => setSecretaryName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5 text-sm text-white focus:border-gym-primary focus:outline-none"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={isPending}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-gym-primary to-gym-red px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>{isPending ? "Saving..." : "Save White-Label Config"}</span>
              </button>
            </div>
          </div>
        </form>

        {/* Existing Approval Matrix & Certificate Preview */}
        <TenantBrandingsManager initialBrandings={brandings} showToast={showToast} />

        {/* Custom Domain / CNAME DNS Readiness Checker */}
        <div className="rounded-3xl border border-white/10 bg-[#0d1018] p-6 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-base font-bold uppercase text-white flex items-center gap-2">
                <Globe className="h-4 w-4 text-emerald-400" />
                <span>Custom Domain &amp; CNAME DNS Readiness</span>
              </h3>
              <p className="text-xs text-slate-400">
                Verify CNAME / A DNS propagation before linking a partner subdomain to Vercel.
              </p>
            </div>
          </div>

          <form onSubmit={handleDnsVerify} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={dnsDomain}
              onChange={(e) => setDnsDomain(e.target.value)}
              placeholder="e.g. gujarat.wpigujarat.in"
              className="flex-1 rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5 text-sm font-mono text-white focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isCheckingDns || isSyncingVercel !== null}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
            >
              <Globe className="h-4 w-4" />
              <span>{isCheckingDns ? "Checking DNS..." : "Inspect DNS"}</span>
            </button>
            <button
              type="button"
              onClick={() => handleVercelDomainSync("ATTACH")}
              disabled={isCheckingDns || isSyncingVercel !== null}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-gym-primary/40 bg-gym-primary/15 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-gym-primary hover:bg-gym-primary/25 disabled:opacity-50 cursor-pointer"
            >
              <span>{isSyncingVercel === "ATTACH" ? "Attaching..." : "Attach Vercel"}</span>
            </button>
            <button
              type="button"
              onClick={() => handleVercelDomainSync("VERIFY")}
              disabled={isCheckingDns || isSyncingVercel !== null}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-white/10 disabled:opacity-50 cursor-pointer"
            >
              <span>{isSyncingVercel === "VERIFY" ? "Verifying..." : "Verify SSL"}</span>
            </button>
          </form>

          {vercelSyncStatus && (
            <div className="rounded-2xl border border-white/10 bg-black/40 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono text-white font-bold">{vercelSyncStatus.domain}</span>
                <span className="text-slate-400 ml-2">({vercelSyncStatus.mode})</span>
              </div>
              {vercelSyncStatus.ok ? (
                <span className={vercelSyncStatus.verified && !vercelSyncStatus.misconfigured ? "text-emerald-400 font-bold" : "text-amber-400 font-bold"}>
                  {vercelSyncStatus.verified && !vercelSyncStatus.misconfigured
                    ? "Vercel Verified & SSL Active"
                    : vercelSyncStatus.misconfigured
                      ? "Attached — DNS Misconfigured"
                      : "Attached — Awaiting DNS Verification"}
                </span>
              ) : (
                <span className="text-rose-400 font-mono">
                  Fail-Closed: {vercelSyncStatus.reason}
                </span>
              )}
            </div>
          )}

          {dnsResult && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-2xl border border-white/10 bg-black/40 p-4 text-xs">
              <div>
                <div className="text-slate-400 uppercase font-bold text-[10px]">CNAME Records ({dnsResult.domain})</div>
                <div className="mt-1 font-mono text-white break-all">
                  {dnsResult.cnameRecords.length > 0 ? dnsResult.cnameRecords.join(", ") : "None found"}
                </div>
              </div>
              <div>
                <div className="text-slate-400 uppercase font-bold text-[10px]">A Records (IPv4)</div>
                <div className="mt-1 font-mono text-white">
                  {dnsResult.aRecords.length > 0 ? dnsResult.aRecords.join(", ") : "None found"}
                </div>
              </div>
              <div>
                <div className="text-slate-400 uppercase font-bold text-[10px]">Routing Status</div>
                <div className="mt-1 space-y-1">
                  <div className={dnsResult.vercelCnameConfigured || dnsResult.aRecords.length > 0 ? "text-emerald-400 font-bold" : "text-amber-400 font-bold"}>
                    {dnsResult.vercelCnameConfigured
                      ? "Vercel CNAME Detected (Ready for SSL)"
                      : dnsResult.aRecords.length > 0
                        ? "DNS A-Record Resolving"
                        : "Point CNAME -> cname.vercel-dns.com"}
                  </div>
                  <div className="text-slate-400">
                    Env NEXT_PUBLIC_ROOT_DOMAIN: {dnsResult.rootDomainConfigured ? "Configured" : "Not Set (Fallback ORG)"}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Audit Trail for White-Label Changes */}
        <div className="rounded-3xl border border-white/10 bg-[#0d1018] p-6 shadow-xl">
          <div className="flex items-center gap-2 mb-4">
            <History className="h-4 w-4 text-purple-400" />
            <h3 className="font-heading text-base font-bold uppercase text-white">
              Recent White-Label Audit Diffs
            </h3>
          </div>
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500">No branding audit events recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {logs.slice(0, 8).map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-white/5 bg-black/40 px-4 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <FileCheck2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span className="font-bold text-white">{log.action}</span>
                    <span className="text-slate-400">by {log.admin.name || log.admin.email || "Admin"}</span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-400 truncate max-w-xl">
                    {log.details}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
