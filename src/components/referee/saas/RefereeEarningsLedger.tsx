"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  CreditCard,
  Printer,
  CheckCircle2,
  Clock,
  TrendingUp,
  ShieldCheck,
  FileText,
  ArrowUpRight,
  X,
} from "lucide-react";
import {
  buildHonorariumPrintHtml,
  printHtmlInIsolatedFrame,
  type PrintableHonorariumEntry,
} from "@/lib/honorarium-print";

const emptySubscribe = () => () => {};
function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

const FALLBACK_PRINT_STYLES = `
  #print-honorarium-fallback {
    display: none;
  }
  @media print {
    @page {
      size: A4 portrait;
      margin: 12mm;
    }
    html, body {
      background: #ffffff !important;
      color: #0f172a !important;
      margin: 0 !important;
      padding: 0 !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body > *:not(#print-honorarium-fallback) {
      display: none !important;
    }
    #print-honorarium-fallback {
      display: block !important;
      position: static !important;
      width: 100% !important;
      background: #ffffff !important;
      color: #0f172a !important;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif !important;
    }
  }
`;

type HonorariumEntry = PrintableHonorariumEntry;

const SAMPLE_ENTRIES: HonorariumEntry[] = [
  {
    id: "HON-2026-081",
    meetTitle: "Gujarat State Powerlifting Championship 2026",
    date: "Oct 5, 2026",
    platform: "Platform 1",
    role: "Chief Technical Referee & Jury",
    stipendAmount: 2500,
    travelAmount: 1200,
    totalAmount: 3700,
    status: "APPROVED",
  },
  {
    id: "HON-2026-074",
    meetTitle: "District Baroda Open Selection Meet 2026",
    date: "Sep 20, 2026",
    platform: "Platform 1",
    role: "Side Referee (Left)",
    stipendAmount: 2000,
    travelAmount: 800,
    totalAmount: 2800,
    status: "PAID",
    utrNumber: "UPI/628194018291",
  },
  {
    id: "HON-2026-068",
    meetTitle: "West Zone Inter-District Bench Press Cup",
    date: "Aug 15, 2026",
    platform: "Platform 2",
    role: "Technical Jury President",
    stipendAmount: 3000,
    travelAmount: 1500,
    totalAmount: 4500,
    status: "PAID",
    utrNumber: "NEFT/SBIN82910481",
  },
  {
    id: "HON-2026-052",
    meetTitle: "Gujarat State Sub-Junior & Junior Trials",
    date: "Jul 11, 2026",
    platform: "Platform 1",
    role: "Chief Referee",
    stipendAmount: 2500,
    travelAmount: 1000,
    totalAmount: 3500,
    status: "PAID",
    utrNumber: "UPI/519284019281",
  },
];

interface RefereeEarningsLedgerProps {
  refereeName?: string;
  initialEntries?: HonorariumEntry[];
}

export function RefereeEarningsLedger({
  refereeName = "Chief Technical Referee",
  initialEntries,
}: RefereeEarningsLedgerProps) {
  const [entries] = useState<HonorariumEntry[]>(
    initialEntries && initialEntries.length > 0 ? initialEntries : SAMPLE_ENTRIES
  );
  const [selectedVoucher, setSelectedVoucher] = useState<HonorariumEntry | null>(null);
  const [isAnnualStatementOpen, setIsAnnualStatementOpen] = useState(false);
  const isClient = useIsClient();

  const triggerPrint = (target: "annual" | HonorariumEntry) => {
    const statementDate = new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const html = buildHonorariumPrintHtml({
      mode: target === "annual" ? "annual" : "voucher",
      refereeName,
      entries: target === "annual" ? entries : [target],
      generatedDate: statementDate,
    });
    printHtmlInIsolatedFrame(html);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        const target = selectedVoucher ?? "annual";
        const statementDate = new Date().toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
        const html = buildHonorariumPrintHtml({
          mode: target === "annual" ? "annual" : "voucher",
          refereeName,
          entries: target === "annual" ? entries : [target],
          generatedDate: statementDate,
        });
        printHtmlInIsolatedFrame(html);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [entries, refereeName, selectedVoucher]);

  const totalEarned = entries.reduce((acc, curr) => acc + curr.totalAmount, 0);
  const totalStipend = entries.reduce((acc, curr) => acc + curr.stipendAmount, 0);
  const totalTravel = entries.reduce((acc, curr) => acc + curr.travelAmount, 0);
  const totalPaid = entries
    .filter((e) => e.status === "PAID")
    .reduce((acc, curr) => acc + curr.totalAmount, 0);
  const totalPending = entries
    .filter((e) => e.status !== "PAID")
    .reduce((acc, curr) => acc + curr.totalAmount, 0);

  return (
    <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#130a05] to-[#080201] p-5 sm:p-7 shadow-2xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gym-primary/20 text-gym-primary">
              <CreditCard className="h-4 w-4" />
            </span>
            <span className="text-[10px] font-black uppercase tracking-widest text-gym-primary">
              Financial Transparency • Phase 3
            </span>
          </div>
          <h2 className="font-heading text-xl sm:text-2xl font-black uppercase tracking-wider text-white">
            Official Technical Referee Honorarium &amp; Payout Ledger
          </h2>
          <p className="text-xs text-zinc-400">
            Per-meet officiating honorarium allowances, travel reimbursements, and direct bank disbursement vouchers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAnnualStatementOpen(true)}
          className="flex items-center gap-2 rounded-xl border border-gym-primary/40 bg-gym-primary/15 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-gym-primary hover:bg-gym-primary hover:text-white transition-all shrink-0 cursor-pointer"
        >
          <FileText className="h-3.5 w-3.5" />
          <span>Annual Tax Statement</span>
        </button>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-white/10 bg-zinc-900/60 p-4">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Total Season Honorarium</span>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="font-heading text-2xl sm:text-3xl font-bold text-white">
            ₹{totalEarned.toLocaleString("en-IN")}
          </div>
          <span className="text-[11px] text-zinc-500">4 Sanctioned Championship Meets</span>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4">
          <div className="flex items-center justify-between text-emerald-400 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Disbursed to Bank Account</span>
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div className="font-heading text-2xl sm:text-3xl font-bold text-emerald-300">
            ₹{totalPaid.toLocaleString("en-IN")}
          </div>
          <span className="text-[11px] text-emerald-400/80">3 Payments Settled via NEFT / UPI</span>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4">
          <div className="flex items-center justify-between text-amber-400 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Approved Pending Settlement</span>
            <Clock className="h-4 w-4" />
          </div>
          <div className="font-heading text-2xl sm:text-3xl font-bold text-amber-300">
            ₹{totalPending.toLocaleString("en-IN")}
          </div>
          <span className="text-[11px] text-amber-400/80">Session 2 Today (Payable Friday)</span>
        </div>
      </div>

      {/* Detailed Ledger Table */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-zinc-950/80">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead className="border-b border-white/10 bg-zinc-900 text-[10px] font-black uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">Meet &amp; Date</th>
                <th className="px-4 py-3">Role &amp; Platform</th>
                <th className="px-4 py-3">Stipend</th>
                <th className="px-4 py-3">Travel TA/DA</th>
                <th className="px-4 py-3">Total Payable</th>
                <th className="px-4 py-3">Payment Status</th>
                <th className="px-4 py-3 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {entries.map((entry) => (
                <tr key={entry.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="px-4 py-3.5">
                    <div className="font-bold text-white line-clamp-1">{entry.meetTitle}</div>
                    <div className="text-[11px] text-zinc-500">{entry.date}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-zinc-200">{entry.role}</div>
                    <div className="text-[11px] text-gym-primary">{entry.platform}</div>
                  </td>
                  <td className="px-4 py-3.5 font-bold text-white">
                    ₹{entry.stipendAmount.toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3.5 text-zinc-400">
                    ₹{entry.travelAmount.toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3.5 font-bold text-emerald-400">
                    ₹{entry.totalAmount.toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        entry.status === "PAID"
                          ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                          : entry.status === "APPROVED"
                          ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                          : "bg-zinc-500/15 text-zinc-400 border border-zinc-500/30"
                      }`}
                    >
                      {entry.status === "PAID" && <CheckCircle2 className="h-3 w-3" />}
                      {entry.status === "APPROVED" && <Clock className="h-3 w-3" />}
                      <span>{entry.status}</span>
                    </span>
                    {entry.utrNumber && (
                      <div className="text-[10px] text-zinc-500 mt-0.5">{entry.utrNumber}</div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedVoucher(entry)}
                      className="text-[11px] font-bold text-gym-primary hover:text-orange-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Voucher</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Performance Compliance Benchmarks */}
      <div className="rounded-xl border border-white/10 bg-zinc-900/40 p-4">
        <div className="text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-3 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>Technical Official Performance &amp; Compliance Audit Metrics</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
          <div className="p-3 rounded-lg bg-black/40 border border-white/5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">On-Time Report Compliance</span>
            <div className="font-heading text-xl font-bold text-emerald-400 mt-0.5">98.4%</div>
            <p className="text-[10px] text-zinc-400">Reports submitted within 2 hours</p>
          </div>
          <div className="p-3 rounded-lg bg-black/40 border border-white/5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Platform Attendance Rate</span>
            <div className="font-heading text-xl font-bold text-emerald-400 mt-0.5">100%</div>
            <p className="text-[10px] text-zinc-400">Zero missed or unnotified shifts</p>
          </div>
          <div className="p-3 rounded-lg bg-black/40 border border-white/5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Jury Overturn Disparity Rate</span>
            <div className="font-heading text-xl font-bold text-emerald-400 mt-0.5">0.9%</div>
            <p className="text-[10px] text-zinc-400">99.1% decisions upheld by Jury</p>
          </div>
        </div>
      </div>

      {/* In-UI Payment Voucher Modal */}
      {selectedVoucher && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedVoucher(null)}
          className="no-print fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#120906] p-5 sm:p-6 shadow-2xl space-y-4 text-white"
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gym-primary/20 text-gym-primary">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-gym-primary">
                    Official Payment Voucher
                  </p>
                  <h3 className="font-heading text-lg font-bold text-white">
                    #{selectedVoucher.id}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVoucher(null)}
                aria-label="Close voucher"
                className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-black/40 p-4 text-xs">
              <div>
                <span className="text-[10px] uppercase text-zinc-500 block">Payee Official</span>
                <span className="font-bold text-white">{refereeName}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-zinc-500 block">Status</span>
                <span className="font-bold text-emerald-400">{selectedVoucher.status}</span>
              </div>
              <div className="col-span-2">
                <span className="text-[10px] uppercase text-zinc-500 block">Championship Meet</span>
                <span className="font-semibold text-zinc-200">{selectedVoucher.meetTitle}</span>
                <span className="block text-[11px] text-zinc-400">
                  {selectedVoucher.date} • {selectedVoucher.role} ({selectedVoucher.platform})
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-zinc-500 block">Stipend</span>
                <span className="font-semibold text-white">
                  ₹{selectedVoucher.stipendAmount.toLocaleString("en-IN")}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-zinc-500 block">Travel TA/DA</span>
                <span className="font-semibold text-white">
                  ₹{selectedVoucher.travelAmount.toLocaleString("en-IN")}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-zinc-500 block">Total Payable</span>
                <span className="text-base font-bold text-emerald-400">
                  ₹{selectedVoucher.totalAmount.toLocaleString("en-IN")}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-zinc-500 block">UTR / Reference</span>
                <span className="font-mono text-[11px] text-zinc-300">
                  {selectedVoucher.utrNumber || "Pending Disbursement"}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setSelectedVoucher(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-zinc-300 hover:bg-white/10 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => triggerPrint(selectedVoucher)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gym-primary px-4 py-2 text-xs font-bold text-white hover:bg-orange-600 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Clean Voucher</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-UI Annual Tax Statement Modal (matching Official Payment Voucher design) */}
      {isAnnualStatementOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setIsAnnualStatementOpen(false)}
          className="no-print fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#120906] p-5 sm:p-6 shadow-2xl space-y-4 text-white"
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gym-primary/20 text-gym-primary">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-gym-primary">
                    Official Annual Tax Statement
                  </p>
                  <h3 className="font-heading text-lg font-bold text-white">
                    FY 2026–27 • #WPI-GUJ-TAX-2026
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAnnualStatementOpen(false)}
                aria-label="Close annual statement"
                className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-black/40 p-4 text-xs">
              <div>
                <span className="text-[10px] uppercase text-zinc-500 block">Payee Official</span>
                <span className="font-bold text-white">{refereeName}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-zinc-500 block">Tax / TDS Status</span>
                <span className="font-bold text-emerald-400">Nil TDS Deducted</span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-zinc-500 block">Officiating Stipend Total</span>
                <span className="font-semibold text-white">
                  ₹{totalStipend.toLocaleString("en-IN")}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-zinc-500 block">Travel TA/DA Total</span>
                <span className="font-semibold text-white">
                  ₹{totalTravel.toLocaleString("en-IN")}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-zinc-500 block">Disbursed (NEFT/UPI)</span>
                <span className="font-semibold text-emerald-400">
                  ₹{totalPaid.toLocaleString("en-IN")}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-zinc-500 block">Pending Settlement</span>
                <span className="font-semibold text-amber-400">
                  ₹{totalPending.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="col-span-2 pt-2 border-t border-white/10 flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase text-zinc-500 block">Gross Annual Honorarium</span>
                  <span className="text-lg font-bold text-emerald-400">
                    ₹{totalEarned.toLocaleString("en-IN")}
                  </span>
                </div>
                <span className="text-[11px] text-zinc-400">
                  {entries.length} Sanctioned Meets
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/30 divide-y divide-white/5 text-xs">
              {entries.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-200 truncate">{entry.meetTitle}</div>
                    <div className="text-[11px] text-zinc-500">
                      {entry.id} • {entry.date} • {entry.role}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-white">
                      ₹{entry.totalAmount.toLocaleString("en-IN")}
                    </div>
                    <div className="text-[10px] font-bold text-emerald-400">{entry.status}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setIsAnnualStatementOpen(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-zinc-300 hover:bg-white/10 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => triggerPrint("annual")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gym-primary px-4 py-2 text-xs font-bold text-white hover:bg-orange-600 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Clean Annual Statement</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fallback Clean White-Paper Portal if Browser Menu -> Print is triggered directly */}
      {isClient &&
        createPortal(
          <div id="print-honorarium-fallback">
            <style dangerouslySetInnerHTML={{ __html: FALLBACK_PRINT_STYLES }} />
            <div style={{ maxWidth: "780px", margin: "0 auto", fontSize: "12px", color: "#0f172a" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  borderBottom: "2px solid #0f172a",
                  paddingBottom: "10px",
                  marginBottom: "14px",
                }}
              >
                <div>
                  <div style={{ fontSize: "10px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.14em", color: "#c2410c" }}>
                    World Powerlifting India • Association of Gujarat
                  </div>
                  <h1 style={{ fontSize: "18px", fontWeight: 800, margin: "4px 0 2px", color: "#020617" }}>
                    {selectedVoucher
                      ? `OFFICIAL REFEREE PAYMENT VOUCHER (#${selectedVoucher.id})`
                      : "ANNUAL REFEREE HONORARIUM & TAX STATEMENT (FY 2026-27)"}
                  </h1>
                  <div style={{ fontSize: "11px", color: "#475569" }}>
                    Officiating Allowances, Travel Reimbursements &amp; Disbursement Ledger
                  </div>
                </div>
                <div style={{ textAlign: "right", fontSize: "11px" }}>
                  <div><strong>Ref:</strong> {selectedVoucher ? selectedVoucher.id : "WPI-GUJ-TAX-2026"}</div>
                  <div><strong>Official:</strong> {refereeName}</div>
                  <div><strong>Currency:</strong> INR (₹)</div>
                </div>
              </div>

              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", marginBottom: "14px" }}>
                <thead>
                  <tr style={{ background: "#f1f5f9" }}>
                    <th style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "left" }}>Voucher / Date</th>
                    <th style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "left" }}>Championship Meet</th>
                    <th style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "left" }}>Role</th>
                    <th style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "right" }}>Stipend</th>
                    <th style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "right" }}>TA/DA</th>
                    <th style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "right" }}>Total</th>
                    <th style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "left" }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(selectedVoucher ? [selectedVoucher] : entries).map((entry) => (
                    <tr key={entry.id}>
                      <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px" }}>
                        <strong>{entry.id}</strong>
                        <div style={{ fontSize: "10px", color: "#64748b" }}>{entry.date}</div>
                      </td>
                      <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px" }}>{entry.meetTitle}</td>
                      <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px" }}>{entry.role}</td>
                      <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "right" }}>
                        ₹{entry.stipendAmount.toLocaleString("en-IN")}
                      </td>
                      <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "right" }}>
                        ₹{entry.travelAmount.toLocaleString("en-IN")}
                      </td>
                      <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "right", fontWeight: 700 }}>
                        ₹{entry.totalAmount.toLocaleString("en-IN")}
                      </td>
                      <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px" }}>{entry.status}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ background: "#f1f5f9", fontWeight: 700 }}>
                    <td colSpan={3} style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "right" }}>
                      Totals
                    </td>
                    <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "right" }}>
                      ₹{(selectedVoucher ? selectedVoucher.stipendAmount : totalStipend).toLocaleString("en-IN")}
                    </td>
                    <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "right" }}>
                      ₹{(selectedVoucher ? selectedVoucher.travelAmount : totalTravel).toLocaleString("en-IN")}
                    </td>
                    <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px", textAlign: "right" }}>
                      ₹{(selectedVoucher ? selectedVoucher.totalAmount : totalEarned).toLocaleString("en-IN")}
                    </td>
                    <td style={{ border: "1px solid #cbd5e1", padding: "6px 8px" }}>INR Gross</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>,
          document.body
        )}

    </div>
  );
}
