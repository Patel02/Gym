"use client";

import React, { useState, useSyncExternalStore } from "react";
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

const emptySubscribe = () => () => {};
function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface HonorariumEntry {
  id: string;
  meetTitle: string;
  date: string;
  platform: string;
  role: string;
  stipendAmount: number;
  travelAmount: number;
  totalAmount: number;
  status: "PAID" | "PROCESSING" | "APPROVED";
  utrNumber?: string;
}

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
}

export function RefereeEarningsLedger({
  refereeName = "Chief Technical Referee",
}: RefereeEarningsLedgerProps) {
  const [entries] = useState<HonorariumEntry[]>(SAMPLE_ENTRIES);
  const [selectedVoucher, setSelectedVoucher] = useState<HonorariumEntry | null>(null);
  const [printTarget, setPrintTarget] = useState<"annual" | HonorariumEntry>("annual");
  const isClient = useIsClient();

  const triggerPrint = (target: "annual" | HonorariumEntry) => {
    setPrintTarget(target);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  const totalEarned = entries.reduce((acc, curr) => acc + curr.totalAmount, 0);
  const totalStipend = entries.reduce((acc, curr) => acc + curr.stipendAmount, 0);
  const totalTravel = entries.reduce((acc, curr) => acc + curr.travelAmount, 0);
  const totalPaid = entries
    .filter((e) => e.status === "PAID")
    .reduce((acc, curr) => acc + curr.totalAmount, 0);
  const totalPending = entries
    .filter((e) => e.status !== "PAID")
    .reduce((acc, curr) => acc + curr.totalAmount, 0);

  const printableEntries = printTarget === "annual" ? entries : [printTarget];
  const printableTotalStipend =
    printTarget === "annual" ? totalStipend : printTarget.stipendAmount;
  const printableTotalTravel =
    printTarget === "annual" ? totalTravel : printTarget.travelAmount;
  const printableGrandTotal =
    printTarget === "annual" ? totalEarned : printTarget.totalAmount;
  const statementDate = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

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
          onClick={() => triggerPrint("annual")}
          className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:bg-white/10 hover:text-white transition-all shrink-0 cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5 text-gym-primary" />
          <span>Print Annual Tax Statement</span>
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

      {/* Clean White-Paper 1-Page Printable Statement (Hidden on Screen, Isolated on Print) */}
      {isClient &&
        createPortal(
          <div
            id="print-honorarium-root"
            className="hidden print:block bg-white text-slate-900 p-6 max-w-4xl mx-auto font-sans"
          >
            {/* Formal Header */}
            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4 mb-5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-orange-700">
                  World Powerlifting India • Association of Gujarat
                </p>
                <h1 className="text-xl font-extrabold uppercase tracking-tight text-slate-950 mt-1">
                  {printTarget === "annual"
                    ? "Annual Referee Honorarium & Tax Statement (FY 2026–27)"
                    : `Official Referee Payment Voucher (#${printTarget.id})`}
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  Officiating Allowances, Travel Reimbursements &amp; Disbursement Record
                </p>
              </div>
              <div className="text-right text-xs text-slate-700 space-y-0.5">
                <p>
                  <span className="font-semibold text-slate-900">Statement Ref:</span>{" "}
                  {printTarget === "annual" ? "WPI-GUJ-TAX-2026" : printTarget.id}
                </p>
                <p>
                  <span className="font-semibold text-slate-900">Generated:</span> {statementDate}
                </p>
                <p>
                  <span className="font-semibold text-slate-900">Currency:</span> INR (₹)
                </p>
              </div>
            </div>

            {/* Payee Details */}
            <div className="grid grid-cols-3 gap-4 rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 mb-5 text-xs">
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Technical Official
                </span>
                <span className="font-bold text-slate-900">{refereeName}</span>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Governing Body
                </span>
                <span className="font-semibold text-slate-800">WPI Gujarat Technical Committee</span>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Records Included
                </span>
                <span className="font-semibold text-slate-800">
                  {printableEntries.length} Sanctioned Assignment{printableEntries.length > 1 ? "s" : ""}
                </span>
              </div>
            </div>

            {/* Clean Financial Summary */}
            {printTarget === "annual" ? (
              <div className="grid grid-cols-3 gap-3 mb-5">
                <div className="rounded-lg border border-slate-300 p-3">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Total Season Honorarium
                  </span>
                  <span className="block text-xl font-extrabold text-slate-950 mt-1">
                    ₹{totalEarned.toLocaleString("en-IN")}
                  </span>
                  <span className="text-[11px] text-slate-600">{entries.length} Sanctioned Meets</span>
                </div>
                <div className="rounded-lg border border-emerald-300 bg-emerald-50/50 p-3">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                    Disbursed to Bank
                  </span>
                  <span className="block text-xl font-extrabold text-emerald-900 mt-1">
                    ₹{totalPaid.toLocaleString("en-IN")}
                  </span>
                  <span className="text-[11px] text-emerald-700">Settled via NEFT / UPI</span>
                </div>
                <div className="rounded-lg border border-amber-300 bg-amber-50/50 p-3">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    Pending Settlement
                  </span>
                  <span className="block text-xl font-extrabold text-amber-900 mt-1">
                    ₹{totalPending.toLocaleString("en-IN")}
                  </span>
                  <span className="text-[11px] text-amber-700">Approved / Payable</span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3 mb-5">
                <div className="rounded-lg border border-slate-300 p-3">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Officiating Stipend
                  </span>
                  <span className="block text-xl font-extrabold text-slate-950 mt-1">
                    ₹{printTarget.stipendAmount.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="rounded-lg border border-slate-300 p-3">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Travel TA / DA
                  </span>
                  <span className="block text-xl font-extrabold text-slate-950 mt-1">
                    ₹{printTarget.travelAmount.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="rounded-lg border border-emerald-300 bg-emerald-50/50 p-3">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                    Voucher Total ({printTarget.status})
                  </span>
                  <span className="block text-xl font-extrabold text-emerald-900 mt-1">
                    ₹{printTarget.totalAmount.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            )}

            {/* Structured Black-on-White Table */}
            <table className="w-full border-collapse border border-slate-300 text-xs mb-5">
              <thead>
                <tr className="bg-slate-100 text-left text-[10px] font-bold uppercase tracking-wider text-slate-700">
                  <th className="border border-slate-300 px-3 py-2">Voucher / Date</th>
                  <th className="border border-slate-300 px-3 py-2">Championship Meet</th>
                  <th className="border border-slate-300 px-3 py-2">Role &amp; Platform</th>
                  <th className="border border-slate-300 px-3 py-2 text-right">Stipend</th>
                  <th className="border border-slate-300 px-3 py-2 text-right">TA / DA</th>
                  <th className="border border-slate-300 px-3 py-2 text-right">Total</th>
                  <th className="border border-slate-300 px-3 py-2">Status &amp; UTR</th>
                </tr>
              </thead>
              <tbody>
                {printableEntries.map((entry) => (
                  <tr key={entry.id} className="align-top">
                    <td className="border border-slate-300 px-3 py-2 whitespace-nowrap">
                      <div className="font-bold text-slate-900">{entry.id}</div>
                      <div className="text-[11px] text-slate-600">{entry.date}</div>
                    </td>
                    <td className="border border-slate-300 px-3 py-2 font-medium text-slate-900">
                      {entry.meetTitle}
                    </td>
                    <td className="border border-slate-300 px-3 py-2">
                      <div className="font-medium text-slate-900">{entry.role}</div>
                      <div className="text-[11px] text-slate-600">{entry.platform}</div>
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-right tabular-nums">
                      ₹{entry.stipendAmount.toLocaleString("en-IN")}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-right tabular-nums">
                      ₹{entry.travelAmount.toLocaleString("en-IN")}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-right font-bold tabular-nums text-slate-950">
                      ₹{entry.totalAmount.toLocaleString("en-IN")}
                    </td>
                    <td className="border border-slate-300 px-3 py-2">
                      <span className="font-bold text-slate-900">{entry.status}</span>
                      {entry.utrNumber && (
                        <div className="text-[10px] font-mono text-slate-600 mt-0.5">
                          {entry.utrNumber}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold text-slate-950">
                  <td colSpan={3} className="border border-slate-300 px-3 py-2 text-right uppercase text-[10px] tracking-wider">
                    Totals
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-right tabular-nums">
                    ₹{printableTotalStipend.toLocaleString("en-IN")}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-right tabular-nums">
                    ₹{printableTotalTravel.toLocaleString("en-IN")}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-right tabular-nums">
                    ₹{printableGrandTotal.toLocaleString("en-IN")}
                  </td>
                  <td className="border border-slate-300 px-3 py-2 text-[11px] text-slate-700">
                    INR Gross
                  </td>
                </tr>
              </tfoot>
            </table>

            {/* Compliance & Authorization Footer */}
            <div className="flex items-end justify-between border-t border-slate-300 pt-4 text-[11px] text-slate-600">
              <div className="space-y-1">
                <p className="font-bold text-slate-800">
                  Audit Summary: Report Compliance 98.4% • Attendance 100% • Jury Upheld 99.1%
                </p>
                <p>
                  System-generated official honorarium statement for income tax &amp; reimbursement filing.
                </p>
              </div>
              <div className="text-right shrink-0 pl-6">
                <div className="h-8 border-b border-slate-400 w-44 mb-1" />
                <p className="font-bold text-slate-800">Authorised Signatory</p>
                <p className="text-[10px] text-slate-500">Federation Treasurer • WPI Gujarat</p>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
