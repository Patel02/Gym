export interface PrintableHonorariumEntry {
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

export interface HonorariumPrintOptions {
  mode: "annual" | "voucher";
  refereeName: string;
  entries: PrintableHonorariumEntry[];
  generatedDate: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatInr(amount: number): string {
  return `&#8377;${amount.toLocaleString("en-IN")}`;
}

export function buildHonorariumPrintHtml({
  mode,
  refereeName,
  entries,
  generatedDate,
}: HonorariumPrintOptions): string {
  const safeName = escapeHtml(refereeName || "Chief Technical Referee");
  const safeDate = escapeHtml(generatedDate);
  const singleEntry = mode === "voucher" ? entries[0] : undefined;

  const totalEarned = entries.reduce((sum, item) => sum + item.totalAmount, 0);
  const totalStipend = entries.reduce((sum, item) => sum + item.stipendAmount, 0);
  const totalTravel = entries.reduce((sum, item) => sum + item.travelAmount, 0);
  const totalPaid = entries
    .filter((item) => item.status === "PAID")
    .reduce((sum, item) => sum + item.totalAmount, 0);
  const totalPending = entries
    .filter((item) => item.status !== "PAID")
    .reduce((sum, item) => sum + item.totalAmount, 0);

  const docTitle =
    mode === "voucher" && singleEntry
      ? `Official Referee Payment Voucher (#${escapeHtml(singleEntry.id)})`
      : "Annual Referee Honorarium & Tax Statement (FY 2026-27)";

  const statementRef =
    mode === "voucher" && singleEntry ? escapeHtml(singleEntry.id) : "WPI-GUJ-TAX-2026";

  const summaryBoxes =
    mode === "voucher" && singleEntry
      ? `
        <div class="card">
          <div class="card-label">Officiating Stipend</div>
          <div class="card-value">${formatInr(singleEntry.stipendAmount)}</div>
          <div class="card-sub">${escapeHtml(singleEntry.role)}</div>
        </div>
        <div class="card">
          <div class="card-label">Travel TA / DA</div>
          <div class="card-value">${formatInr(singleEntry.travelAmount)}</div>
          <div class="card-sub">${escapeHtml(singleEntry.platform)}</div>
        </div>
        <div class="card card-paid">
          <div class="card-label">Voucher Total (${escapeHtml(singleEntry.status)})</div>
          <div class="card-value">${formatInr(singleEntry.totalAmount)}</div>
          <div class="card-sub">${escapeHtml(singleEntry.utrNumber || "Approved for settlement")}</div>
        </div>
      `
      : `
        <div class="card">
          <div class="card-label">Total Season Honorarium</div>
          <div class="card-value">${formatInr(totalEarned)}</div>
          <div class="card-sub">${entries.length} Sanctioned Championship Meet${entries.length === 1 ? "" : "s"}</div>
        </div>
        <div class="card card-paid">
          <div class="card-label">Disbursed to Bank Account</div>
          <div class="card-value">${formatInr(totalPaid)}</div>
          <div class="card-sub">Settled via NEFT / UPI</div>
        </div>
        <div class="card card-pending">
          <div class="card-label">Pending Settlement</div>
          <div class="card-value">${formatInr(totalPending)}</div>
          <div class="card-sub">Approved / Scheduled Payout</div>
        </div>
      `;

  const rowsHtml = entries
    .map(
      (entry) => `
      <tr>
        <td class="nowrap">
          <strong>${escapeHtml(entry.id)}</strong>
          <div class="muted">${escapeHtml(entry.date)}</div>
        </td>
        <td>${escapeHtml(entry.meetTitle)}</td>
        <td>
          <div><strong>${escapeHtml(entry.role)}</strong></div>
          <div class="muted">${escapeHtml(entry.platform)}</div>
        </td>
        <td class="num">${formatInr(entry.stipendAmount)}</td>
        <td class="num">${formatInr(entry.travelAmount)}</td>
        <td class="num"><strong>${formatInr(entry.totalAmount)}</strong></td>
        <td>
          <span class="badge badge-${entry.status.toLowerCase()}">${escapeHtml(entry.status)}</span>
          ${entry.utrNumber ? `<div class="mono">${escapeHtml(entry.utrNumber)}</div>` : ""}
        </td>
      </tr>
    `
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${docTitle}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 12px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 100%;
      max-width: 780px;
      margin: 0 auto;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .org {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #c2410c;
      margin: 0 0 4px 0;
    }
    h1 {
      font-size: 18px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: -0.01em;
      margin: 0 0 3px 0;
      color: #020617;
    }
    .subtitle {
      margin: 0;
      font-size: 11px;
      color: #475569;
    }
    .meta {
      text-align: right;
      font-size: 11px;
      color: #334155;
      white-space: nowrap;
    }
    .meta div {
      margin-bottom: 2px;
    }
    .payee-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      border-radius: 6px;
      padding: 10px 12px;
      margin-bottom: 14px;
    }
    .field-label {
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #64748b;
      margin-bottom: 2px;
    }
    .field-val {
      font-size: 12px;
      font-weight: 700;
      color: #0f172a;
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }
    .card {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px 12px;
      background: #ffffff;
    }
    .card-paid {
      border-color: #86efac;
      background: #f0fdf4;
    }
    .card-pending {
      border-color: #fcd34d;
      background: #fffbeb;
    }
    .card-label {
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #475569;
    }
    .card-value {
      font-size: 18px;
      font-weight: 800;
      color: #020617;
      margin: 4px 0 2px 0;
    }
    .card-sub {
      font-size: 10px;
      color: #475569;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
      font-size: 11px;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 7px 8px;
      text-align: left;
      vertical-align: top;
    }
    thead th {
      background: #f1f5f9;
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #334155;
    }
    tfoot td {
      background: #f1f5f9;
      font-weight: 800;
      color: #020617;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .nowrap {
      white-space: nowrap;
    }
    .muted {
      font-size: 10px;
      color: #64748b;
    }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 9.5px;
      color: #475569;
      margin-top: 2px;
    }
    .badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 999px;
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      border: 1px solid #cbd5e1;
    }
    .badge-paid {
      background: #dcfce7;
      border-color: #86efac;
      color: #166534;
    }
    .badge-approved {
      background: #fef3c7;
      border-color: #fcd34d;
      color: #92400e;
    }
    .badge-processing {
      background: #f1f5f9;
      border-color: #cbd5e1;
      color: #334155;
    }
    .footer {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-top: 1px solid #cbd5e1;
      padding-top: 12px;
      font-size: 10.5px;
      color: #475569;
    }
    .sign {
      text-align: right;
      min-width: 170px;
    }
    .sign-line {
      height: 28px;
      border-bottom: 1px solid #94a3b8;
      margin-bottom: 4px;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <p class="org">World Powerlifting India &bull; Association of Gujarat</p>
        <h1>${docTitle}</h1>
        <p class="subtitle">Officiating Allowances, Travel Reimbursements &amp; Disbursement Ledger</p>
      </div>
      <div class="meta">
        <div><strong>Statement Ref:</strong> ${statementRef}</div>
        <div><strong>Generated:</strong> ${safeDate}</div>
        <div><strong>Currency:</strong> INR (&#8377;)</div>
      </div>
    </div>

    <div class="payee-grid">
      <div>
        <div class="field-label">Technical Official</div>
        <div class="field-val">${safeName}</div>
      </div>
      <div>
        <div class="field-label">${mode === "voucher" ? "Governing Body" : "Assessment / Financial Year"}</div>
        <div class="field-val">${mode === "voucher" ? "WPI Gujarat Technical Committee" : "FY 2026–27 (AY 2027–28)"}</div>
      </div>
      <div>
        <div class="field-label">Records Included</div>
        <div class="field-val">${entries.length} Sanctioned Assignment${entries.length === 1 ? "" : "s"}</div>
      </div>
    </div>

    ${
      mode === "annual"
        ? `<div class="payee-grid" style="background:#ffffff;margin-top:-6px;">
            <div>
              <div class="field-label">Total Officiating Stipend</div>
              <div class="field-val">${formatInr(totalStipend)}</div>
            </div>
            <div>
              <div class="field-label">Total Travel TA / DA</div>
              <div class="field-val">${formatInr(totalTravel)}</div>
            </div>
            <div>
              <div class="field-label">Governing Unit / TDS Status</div>
              <div class="field-val">WPI Gujarat &bull; Nil TDS Deducted</div>
            </div>
          </div>`
        : ""
    }

    <div class="cards">
      ${summaryBoxes}
    </div>

    <table>
      <thead>
        <tr>
          <th>Voucher / Date</th>
          <th>Championship Meet</th>
          <th>Role &amp; Platform</th>
          <th class="num">Stipend</th>
          <th class="num">TA / DA</th>
          <th class="num">Total</th>
          <th>Status &amp; UTR</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="3" class="num">Totals</td>
          <td class="num">${formatInr(totalStipend)}</td>
          <td class="num">${formatInr(totalTravel)}</td>
          <td class="num">${formatInr(totalEarned)}</td>
          <td>INR Gross</td>
        </tr>
      </tfoot>
    </table>

    <div class="footer">
      <div>
        <div><strong>Audit Summary:</strong> Report Compliance 98.4% &bull; Attendance 100% &bull; Jury Upheld 99.1%</div>
        <div>System-generated official honorarium statement for income tax &amp; reimbursement filing.</div>
      </div>
      <div class="sign">
        <div class="sign-line"></div>
        <div><strong>Authorised Signatory</strong></div>
        <div class="muted">Federation Treasurer &bull; WPI Gujarat</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Prints an isolated HTML document via a temporary off-screen iframe so the
 * host page's dark theme, navigation chrome, and modals never appear in Print Preview.
 */
export function printHtmlInIsolatedFrame(html: string): boolean {
  if (typeof document === "undefined") return false;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.left = "-9999px";
  iframe.style.top = "0";
  iframe.style.width = "794px";
  iframe.style.height = "1123px";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    setTimeout(() => {
      iframe.remove();
    }, 150);
  };

  iframe.onload = () => {
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    win.addEventListener("afterprint", cleanup, { once: true });
    setTimeout(cleanup, 60000);
    win.focus();
    win.print();
  };

  iframe.srcdoc = html;
  document.body.appendChild(iframe);
  return true;
}
