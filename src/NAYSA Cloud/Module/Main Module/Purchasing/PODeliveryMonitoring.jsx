import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle, ArrowRight, BarChart3, CalendarDays, CheckCircle2, ChevronDown,
  ClipboardList, Clock3,
  Eye, FileText, Info, PackageCheck, Printer, RefreshCw, Search,
  SlidersHorizontal, Sparkles, Target, TrendingUp, Truck, X, XCircle,
} from "lucide-react";
import { fetchData } from "@/NAYSA Cloud/Configuration/BaseURL.jsx";
import { useAuth } from "@/NAYSA Cloud/Authentication/AuthContext.jsx";
import { LoadingSpinner } from "@/NAYSA Cloud/Global/utilities.jsx";
import SearchGlobalReportTable from "@/NAYSA Cloud/Lookup/SearchGlobalReportTable.jsx";

/*
  NAYSA Financials Cloud | Purchasing > Reports > PO Delivery Monitoring
  UI follows the PO Tracker dashboard pattern from POInq.jsx.
  Uses the existing GET endpoint, existing tenant-aware fetchData helper, and
  dbo.sproc_PHP_PO_DeliveryMonitoring's pre-evaluated dt1 / monthly dt2.
  No database writes. The score and status are taken from SQL, not fabricated.
*/

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const currentMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const DEFAULT_MONTH = currentMonth();
const inputClass = "h-10 min-w-0 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] text-slate-800 outline-none transition focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100 sm:h-11 sm:rounded-2xl sm:px-3.5";
const actionClass = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 sm:rounded-2xl sm:px-4";
const cardClass = "rounded-[28px] border border-white/70 bg-white/95 shadow-sm shadow-slate-200/70 ring-1 ring-slate-200/50";

const safeNumber = (value) => value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value);
const displayNumber = (value, digits = 0) => safeNumber(value) == null ? "—" : Number(value).toLocaleString("en-PH", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const displayPercent = (value) => safeNumber(value) == null ? "—" : `${displayNumber(value, 2)}%`;
const dateOnly = (value) => {
  const v = String(value || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
};
const displayDate = (value) => {
  const iso = dateOnly(value);
  return iso ? `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}` : "—";
};
const monthName = (value) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value || "")) return "—";
  return `${MONTHS[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}`;
};
const cl = (...items) => items.filter(Boolean).join(" ");

// The authenticated user record is not guaranteed to contain COMPANY master fields.
// The already-registered /api/company-brand endpoint reads COMP_NAME from the selected
// tenant's COMPANY table and returns { companyName: "..." }.
const getUserCompanyName = (user) => String(user?.companyName || user?.COMP_NAME || user?.COMPANY_NAME || user?.compName || "").trim();
const extractCompanyBrand = (response) => {
  const source = response?.data?.data ?? response?.data ?? response;
  const record = Array.isArray(source) ? source[0] : source;
  return String(record?.companyName || record?.COMP_NAME || record?.company_name || "").trim();
};


// Compatible with both Axios responses and the existing NAYSA fetchData wrapper.
// Laravel returns { success: true, data: [{ result: '{"dt1":[],"dt2":[]}' }] }.
function unpackReport(response) {
  let value = response;
  for (let i = 0; i < 10; i += 1) {
    if (typeof value === "string") {
      try { value = JSON.parse(value); } catch { break; }
    }
    if (value?.success === false) throw new Error(value.message || "Report API returned an error.");
    if (value && typeof value === "object" && Array.isArray(value.dt1)) {
      return { dt1: value.dt1, dt2: Array.isArray(value.dt2) ? value.dt2 : [] };
    }
    if (Array.isArray(value)) {
      if (!value.length) break;
      value = value[0];
    } else if (value && typeof value === "object" && value.result !== undefined) {
      value = value.result;
    } else if (value && typeof value === "object" && value.data !== undefined) {
      value = value.data;
    } else {
      break;
    }
  }
  throw new Error("Unexpected delivery report response. Expected dt1 and dt2 from SQL Server.");
}

function normalizePOs(rows) {
  return rows.map((r) => {
    const evaluationStatus = String(r.evaluationStatus || "NOT EVALUATED").trim().toUpperCase();
    const remarks = evaluationStatus === "EVALUATED"
      ? String(r.remarks || "NOT EVALUATED").trim().toUpperCase()
      : "NOT EVALUATED";
    return {
      key: `${r.branchCode || ""}|${r.poNo || ""}`,
      poNo: String(r.poNo || ""), branchCode: String(r.branchCode || ""),
      supplierCode: String(r.vendCode || ""), supplier: String(r.vendName || ""),
      poStatus: String(r.poStatus || ""), poDate: dateOnly(r.poDate),
      deliveryDate: dateOnly(r.actualReceiptDate),
      targetDays: safeNumber(r.targetDays), targetPercent: safeNumber(r.targetPercent),
      orderedQty: safeNumber(r.orderedQty) ?? 0,
      receivedQty: safeNumber(r.receivedQty) ?? 0,
      rrCount: safeNumber(r.rrCount) ?? 0,
      actualDays: evaluationStatus === "EVALUATED" ? safeNumber(r.actualDays) : null,
      actualPercent: evaluationStatus === "EVALUATED" ? safeNumber(r.actualPercent) : null,
      evaluationStatus, remarks, period: String(r.period || ""),
    };
  }).filter((r) => r.poNo).sort((a, b) => (b.poDate || "").localeCompare(a.poDate || "") || a.poNo.localeCompare(b.poNo));
}

function normalizeMonths(rows) {
  return rows.map((r) => ({
    period: String(r.period || ""), month: String(r.month || ""), year: safeNumber(r.year),
    totalPO: safeNumber(r.totalPO) ?? 0, passed: safeNumber(r.passed) ?? 0,
    failed: safeNumber(r.failed) ?? 0, notEvaluated: safeNumber(r.notEvaluated) ?? 0,
    actualPercent: safeNumber(r.actualPercent), remarks: String(r.remarks || "NO DATA").toUpperCase(),
  })).sort((a, b) => a.period.localeCompare(b.period));
}

function RatingBadge({ value, size = "sm" }) {
  const status = String(value || "NOT EVALUATED").toUpperCase();
  const styles = status === "PASSED"
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : status === "FAILED"
      ? "border-rose-200 bg-rose-50 text-rose-700"
      : "border-amber-200 bg-amber-50 text-amber-700";
  const Icon = status === "PASSED" ? CheckCircle2 : status === "FAILED" ? XCircle : Clock3;
  return <span className={cl("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-semibold", styles, size === "sm" ? "px-2.5 py-1 text-[10px]" : "px-3 py-1.5 text-xs")}>
    <Icon size={size === "sm" ? 12 : 14} />{status === "NO DATA" ? "NO DATA" : status}
  </span>;
}

function MetricCard({ title, value, sub, icon: Icon, color, tint }) {
  return <div className="flex min-w-0 flex-col gap-0.5 rounded-2xl border border-white/70 bg-white/95 p-2.5 shadow-sm shadow-blue-950/10 backdrop-blur transition sm:gap-1 sm:rounded-3xl sm:p-4 sm:hover:-translate-y-0.5 sm:hover:shadow-lg">
    <div className="mb-1 flex items-center justify-between gap-2">
      <span className="text-[10px] font-medium text-slate-500 sm:text-[11px]">{title}</span>
      <div className={cl("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border sm:h-8 sm:w-8 sm:rounded-xl", tint)}><Icon size={14} className={color} /></div>
    </div>
    <div className="truncate text-lg font-bold leading-none text-slate-900 tabular-nums sm:text-2xl">{value}</div>
    <span className="mt-1 hidden text-[11px] text-slate-400 sm:block">{sub}</span>
  </div>;
}

function Field({ label, children, note }) {
  return <label className="block min-w-0">
    <span className="mb-1.5 block text-[11px] font-semibold text-slate-600">{label}</span>
    {children}
    {note && <span className="mt-1 block text-[10px] text-slate-400">{note}</span>}
  </label>;
}

function ProgressBar({ value, status, height = "h-2" }) {
  const pct = Math.min(100, Math.max(0, Number(value) || 0));
  return <div className={cl("w-full overflow-hidden rounded-full bg-slate-100", height)}>
    <div className={cl("h-full rounded-full transition-all duration-300", status === "PASSED" ? "bg-emerald-500" : status === "FAILED" ? "bg-rose-500" : "bg-blue-500")} style={{ width: `${pct}%` }} />
  </div>;
}

// Column metadata drives SearchGlobalReportTable's search, sort, filters, totals,
// column chooser, responsive card layout, and built-in NAYSA Excel export.
// Delivery percentages and target values stay text to avoid invalid grand totals.
const monitorColumns = [
  { key: "poNo", label: "PO Number", renderType: "text", width: 135 },
  { key: "supplier", label: "Payee Name", renderType: "text", width: 230, maxWidth: 360 },
  { key: "branchCode", label: "Branch", renderType: "text", width: 95 },
  { key: "deliveryDate", label: "Actual RR Date", renderType: "date", width: 140 },
  { key: "remarks", label: "Rating", renderType: "text", width: 145 },
  { key: "poDate", label: "PO Date", renderType: "date", width: 140 },
  { key: "orderedQty", label: "Ordered Qty", renderType: "number", roundingOff: 2, width: 135 },
  { key: "receivedQty", label: "Received Qty", renderType: "number", roundingOff: 2, width: 135 },
  { key: "actualDaysText", label: "Actual Days", renderType: "text", width: 110 },
  { key: "actualPercentText", label: "Actual %", renderType: "text", width: 110 },
  { key: "targetDaysText", label: "Target Days", renderType: "text", width: 110 },
  { key: "targetPercentText", label: "Passing Target %", renderType: "text", width: 145 },
  { key: "rrCount", label: "RR Count", renderType: "number", roundingOff: 0, width: 100 },
  { key: "supplierCode", label: "Payee Code", renderType: "text", width: 140 },
  { key: "poStatus", label: "PO Status", renderType: "text", width: 105 },
  { key: "evaluationStatus", label: "Evaluation Status", renderType: "text", width: 150 },
];
const summaryColumns = [
  { key: "periodLabel", label: "Period", renderType: "text", width: 160 },
  { key: "rateText", label: "Pass Rate", renderType: "text", width: 110 },
  { key: "remarks", label: "Rating", renderType: "text", width: 140 },
  { key: "totalPO", label: "Total PO", renderType: "number", roundingOff: 0, width: 110 },
  { key: "passed", label: "Passed", renderType: "number", roundingOff: 0, width: 105 },
  { key: "failed", label: "Failed", renderType: "number", roundingOff: 0, width: 105 },
  { key: "notEvaluated", label: "Not Evaluated", renderType: "number", roundingOff: 0, width: 140 },
];

function PrintableReport({ rows, months, period, companyName, userCode, targetPercent }) {
  const printDate = new Date().toLocaleString("en-PH", { timeZone: "Asia/Manila" });
  return <section className="pd-print-layout hidden print:block" aria-label="Printable PO Delivery Monitoring">
    <h1 className="text-lg font-bold">{companyName || "Company Report"}</h1>
    <h2 className="mt-1 text-base font-semibold">PO Delivery Monitoring</h2>
    <p className="mb-3 text-[10px]">Period: {period} · Passing Target: {displayPercent(targetPercent)} · Prepared by: {userCode || "—"} · Printed: {printDate}</p>
    <h3 className="mb-1 text-xs font-bold">Delivery Monitoring</h3>
    <table className="w-full border-collapse text-[9px]"><thead><tr>{["Branch", "PO No.", "Supplier", "PO Date", "Last RR Date", "Ordered", "Received", "Actual Days", "Actual %", "Remarks"].map(x=><th key={x} className="border border-slate-400 bg-slate-100 p-1 text-left">{x}</th>)}</tr></thead><tbody>
      {rows.map(r=><tr key={r.key}>{[r.branchCode,r.poNo,r.supplier,displayDate(r.poDate),displayDate(r.deliveryDate),displayNumber(r.orderedQty,2),displayNumber(r.receivedQty,2),r.actualDays ?? "—",displayPercent(r.actualPercent),r.remarks].map((value,i)=><td key={i} className="border border-slate-300 p-1 align-top">{value}</td>)}</tr>)}
    </tbody></table>
    <h3 className="mb-1 mt-4 text-xs font-bold">Delivery Summary</h3>
    <table className="w-full border-collapse text-[9px]"><thead><tr>{["Period", "Total POs", "Passed", "Failed", "Not Evaluated", "Pass Rate", "Remarks"].map(x=><th key={x} className="border border-slate-400 bg-slate-100 p-1 text-left">{x}</th>)}</tr></thead><tbody>
      {months.map(m=><tr key={m.period}>{[monthName(m.period),m.totalPO,m.passed,m.failed,m.notEvaluated,displayPercent(m.actualPercent),m.remarks].map((value,i)=><td key={i} className="border border-slate-300 p-1">{value}</td>)}</tr>)}
    </tbody></table>
    <p className="mt-4 text-[9px] text-slate-600">Actual % = 100% when delivery is within the target days; otherwise Target Days ÷ Actual Days × 100.</p>
  </section>;
}

function PODetailModal({ row, onClose, onOpenPO }) {
  if (!row) return null;
  const receivedPercent = row.orderedQty > 0 ? 100 * row.receivedQty / row.orderedQty : 0;
  const fields = [
    ["PO Date", displayDate(row.poDate)], ["Last Receiving Date", displayDate(row.deliveryDate)],
    ["Target Days", row.targetDays ?? "—"], ["Actual Days", row.actualDays ?? "—"],
    ["Passing Target", displayPercent(row.targetPercent)], ["Actual Rating", displayPercent(row.actualPercent)],
    ["Ordered Quantity", displayNumber(row.orderedQty, 2)], ["Received Quantity", displayNumber(row.receivedQty, 2)],
    ["Receiving Reports", displayNumber(row.rrCount)], ["Evaluation", row.evaluationStatus],
  ];
  return <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4 print:hidden" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} role="dialog" aria-modal="true" aria-label="Purchase Order Delivery Details">
    <div className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[24px] bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-[28px]">
      <div className="relative overflow-hidden bg-gradient-to-br from-blue-700 to-indigo-700 px-4 py-4 text-white sm:px-6 sm:py-5">
        <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/20 bg-white/10"><Truck size={21} /></div>
            <div><p className="text-[11px] font-medium text-blue-200">Purchase Order Delivery</p><h2 className="text-lg font-bold">PO {row.poNo}</h2><p className="text-[11px] text-blue-200">{row.branchCode || "—"} · {row.supplier || "Supplier unavailable"}</p></div>
          </div>
          <button type="button" aria-label="Close details" onClick={onClose} className="rounded-full border border-white/20 bg-white/10 p-2 hover:bg-white/20"><X size={17} /></button>
        </div>
      </div>
      <div className="overflow-y-auto bg-slate-50/60 p-3.5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-800">Delivery Evaluation</h3><RatingBadge value={row.remarks} size="md" /></div>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 sm:grid-cols-2">
          {fields.map(([label, value]) => <div key={label} className="bg-white px-3 py-2.5 sm:px-4 sm:py-3"><p className="text-[11px] text-slate-400">{label}</p><p className="mt-1 break-words text-sm font-semibold text-slate-800">{value}</p></div>)}
        </div>
        <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="mb-2 flex justify-between gap-3 text-xs"><span className="font-semibold text-slate-600">Quantity Received</span><strong className="text-slate-800">{displayNumber(row.receivedQty, 2)} / {displayNumber(row.orderedQty, 2)}</strong></div>
          <ProgressBar value={receivedPercent} status={row.remarks} height="h-2.5" />
          {row.remarks === "NOT EVALUATED" && <p className="mt-3 text-[11px] text-amber-700">Not yet rated: {row.evaluationStatus.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}.</p>}
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white p-4">
        <button type="button" onClick={onClose} className={cl(actionClass, "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50")}>Close</button>
        <button type="button" onClick={() => onOpenPO(row)} className={cl(actionClass, "bg-blue-600 text-white hover:bg-blue-700")}><Eye size={14} />View PO Document<ArrowRight size={13} /></button>
      </div>
    </div>
  </div>;
}

export default function PODeliveryMonitoring() {
  const navigate = useNavigate();
  const { currentUserRow } = useAuth();
  const [companyHeader, setCompanyHeader] = useState("");
  const [tab, setTab] = useState("monitoring");
  const [startPeriod, setStartPeriod] = useState(DEFAULT_MONTH);
  const [endPeriod, setEndPeriod] = useState(DEFAULT_MONTH);
  const [targetDays, setTargetDays] = useState(15);
  const [targetPercent, setTargetPercent] = useState(80);
  const [applied, setApplied] = useState(null);
  const [report, setReport] = useState({ dt1: [], dt2: [] });
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState(null);
  const [reportVersion, setReportVersion] = useState(0);
  const [detail, setDetail] = useState(null);
  const [showMobileFlow, setShowMobileFlow] = useState(false);

  // Keep the printed header populated even if the user session has no COMP_NAME.
  useEffect(() => {
    let mounted = true;
    const fromUser = getUserCompanyName(currentUserRow);
    if (fromUser) {
      setCompanyHeader(fromUser);
      return () => { mounted = false; };
    }
    (async () => {
      try {
        const result = await fetchData("company-brand", {});
        const name = extractCompanyBrand(result);
        if (mounted && name) setCompanyHeader(name);
      } catch (error) {
        console.warn("Unable to fetch tenant company name for report header:", error);
      }
    })();
    return () => { mounted = false; };
  }, [currentUserRow?.companyName, currentUserRow?.COMP_NAME, currentUserRow?.COMPANY_NAME, currentUserRow?.compName]);

  const resolveCompanyName = async () => {
    const cached = companyHeader || getUserCompanyName(currentUserRow);
    if (cached) return cached;
    const result = await fetchData("company-brand", {});
    const name = extractCompanyBrand(result);
    if (!name) throw new Error("Company name is blank in the selected tenant's COMPANY master. Please check COMP_NAME.");
    setCompanyHeader(name);
    return name;
  };

  const validRange = Boolean(startPeriod && endPeriod && startPeriod <= endPeriod);
  const validDays = Number.isInteger(Number(targetDays)) && Number(targetDays) >= 1 && Number(targetDays) <= 3650;
  const validPercent = Number.isFinite(Number(targetPercent)) && Number(targetPercent) > 0 && Number(targetPercent) <= 100;
  const canPreview = validRange && validDays && validPercent;
  const dirty = applied && (startPeriod !== applied.startPeriod || endPeriod !== applied.endPeriod || Number(targetDays) !== applied.targetDays || Number(targetPercent) !== applied.targetPercent);

  const rows = useMemo(() => normalizePOs(report.dt1), [report.dt1]);
  const months = useMemo(() => normalizeMonths(report.dt2), [report.dt2]);
  const totals = useMemo(() => {
    const passed = rows.filter((r) => r.remarks === "PASSED").length;
    const failed = rows.filter((r) => r.remarks === "FAILED").length;
    const notEvaluated = rows.filter((r) => r.remarks !== "PASSED" && r.remarks !== "FAILED").length;
    return { total: rows.length, passed, failed, notEvaluated, rate: rows.length ? passed * 100 / rows.length : null };
  }, [rows]);
  // Keep SQL output intact while adding display-only fields for the global table.
  // The original PO object is also what the existing detail modal expects.
  const monitorTableRows = useMemo(() => rows.map((r) => ({
    ...r,
    id: r.key,
    status: r.remarks, // Enables SearchGlobalReportTable's FAILED highlighting.
    targetDaysText: r.targetDays == null ? "" : String(r.targetDays),
    targetPercentText: r.targetPercent == null ? "" : displayPercent(r.targetPercent),
    actualDaysText: r.actualDays == null ? "" : String(r.actualDays),
    actualPercentText: r.actualPercent == null ? "" : displayPercent(r.actualPercent),
  })), [rows]);
  const summaryTableRows = useMemo(() => months.map((m) => ({
    ...m,
    id: m.period,
    status: m.remarks,
    periodLabel: monthName(m.period),
    rateText: m.actualPercent == null ? "" : displayPercent(m.actualPercent),
  })), [months]);
  const rangeLabel = applied ? `${monthName(applied.startPeriod)} – ${monthName(applied.endPeriod)}` : "Choose a reporting period";
  const monthlyRate = safeNumber(totals.rate);

  const preview = async () => {
    if (!canPreview || isLoading) return;
    setIsLoading(true); setNotice(null);
    try {
      const response = await fetchData("getPODeliveryMonitoring", {
        json_data: {
          branchCode: currentUserRow?.branchCode ?? "",
          startingCutoff: startPeriod.replace("-", ""),
          endingCutoff: endPeriod.replace("-", ""),
          targetDays: Number(targetDays), targetPercent: Number(targetPercent),
        },
      });
      const { dt1, dt2 } = unpackReport(response);
      setReport({ dt1, dt2 });
      setApplied({ startPeriod, endPeriod, targetDays: Number(targetDays), targetPercent: Number(targetPercent) });
      setReportVersion((v) => v + 1);
      // Successful loads are displayed directly in the report; no green notification banner.
      // Show an informational message only when no matching POs were returned.
      setNotice(dt1.length ? null : { type: "info", text: "No qualifying purchase orders were found for the selected period and company branch." });
    } catch (error) {
      console.error("PO Delivery Monitoring:", error);
      setNotice({ type: "error", text: `Unable to load delivery monitoring: ${error?.response?.data?.message || error?.message || "Unknown error"}` });
    } finally {
      setIsLoading(false);
    }
  };

  const reset = () => {
    setStartPeriod(DEFAULT_MONTH); setEndPeriod(DEFAULT_MONTH);
    setTargetDays(15); setTargetPercent(80); setApplied(null);
    setReport({ dt1: [], dt2: [] }); setReportVersion((v) => v + 1);
    setDetail(null); setNotice(null);
  };

  const printReport = async () => {
    if (!applied || dirty) {
      setNotice({ type: "info", text: "Click Preview Report before printing the latest parameters." });
      return;
    }
    try {
      await resolveCompanyName();
      // Allow the printable React header to render before opening the print dialog.
      requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
    } catch (error) {
      setNotice({ type: "error", text: `Unable to load the company name for printing: ${error?.message || "Unknown error"}` });
    }
  };

  const openPO = (row) => {
    if (!row.poNo || !row.branchCode) return;
    navigate(`/page/PO?poNo=${encodeURIComponent(row.poNo)}&branchCode=${encodeURIComponent(row.branchCode)}&viewOnly=Y`);
  };

  return <div className="global-ref-main-div-ui min-h-screen min-w-0 overflow-x-hidden bg-[radial-gradient(circle_at_top_left,_#dbeafe_0,_transparent_28%),linear-gradient(180deg,#f8fafc_0%,#eef2ff_45%,#f8fafc_100%)] pb-8 pt-12 font-sans text-slate-900 sm:pt-16 md:pt-20 print:overflow-visible print:bg-white print:p-0">
    <style>{`@media print { @page { size: A4 landscape; margin: 12mm; } body * { visibility: hidden !important; } .pd-print-layout, .pd-print-layout * { visibility: visible !important; } .pd-print-layout { display: block !important; position: absolute !important; inset: 0 auto auto 0; width: 100%; padding: 0 10px; color: #000; print-color-adjust: exact; -webkit-print-color-adjust: exact; } .pd-print-layout tr { break-inside: avoid; } }`}</style>
    <PrintableReport rows={rows} months={months} period={rangeLabel} companyName={companyHeader || getUserCompanyName(currentUserRow)} userCode={currentUserRow?.userCode || currentUserRow?.USER_CODE || ""} targetPercent={applied?.targetPercent} />
    {isLoading && <LoadingSpinner />}
    <div className="mx-auto max-w-[2000px] space-y-3 px-3 sm:space-y-4 md:space-y-5 md:px-6 print:hidden">
      {/* PO Tracker style: gradient hero and embedded KPI cards */}
      <section className="relative overflow-hidden rounded-[23px] border border-white/50 bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700 p-3.5 text-white shadow-lg shadow-blue-950/10 sm:rounded-[32px] sm:p-5 md:p-6">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-36 w-36 rounded-full bg-cyan-300/20 blur-3xl" />
        <div className="relative flex flex-col gap-3 sm:gap-6 xl:flex-row xl:items-start xl:justify-between">
          <div className="max-w-xl">
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-blue-100 sm:mb-3 sm:px-3 sm:text-[11px]"><Sparkles size={13} /> Procurement Performance Analytics</div>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl md:text-4xl">PO Delivery Monitoring</h1>
            <p className="mt-1.5 hidden text-sm leading-relaxed text-blue-100/90 sm:block">Track actual receiving performance, measure delivery timelines and identify purchase orders that require attention.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-blue-100 sm:mt-4 sm:text-[11px]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1"><CalendarDays size={12} />{rangeLabel}</span>
            </div>
          </div>
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4 xl:max-w-[780px]">
            <MetricCard title="Total PO" value={displayNumber(totals.total)} sub="Unique orders" icon={ClipboardList} color="text-blue-600" tint="border-blue-100 bg-blue-50" />
            <MetricCard title="Passed" value={displayNumber(totals.passed)} sub="Meets target" icon={CheckCircle2} color="text-emerald-600" tint="border-emerald-100 bg-emerald-50" />
            <MetricCard title="Failed" value={displayNumber(totals.failed)} sub="Below target" icon={XCircle} color="text-rose-600" tint="border-rose-100 bg-rose-50" />
            <MetricCard title="Pass Rate" value={displayPercent(monthlyRate)} sub="Passed ÷ all POs" icon={TrendingUp} color="text-indigo-600" tint="border-indigo-100 bg-indigo-50" />
          </div>
        </div>
      </section>

      {/* Mirrors the PO Tracker's Procurement Flow + Transaction Monitor layout. */}
      <section className="grid gap-4 xl:grid-cols-[minmax(275px,1.05fr)_minmax(0,2fr)] print:hidden">
        <div className={cl(cardClass, "order-2 p-3.5 sm:p-5 xl:order-1")}>
          <button type="button" onClick={() => setShowMobileFlow((v) => !v)} aria-expanded={showMobileFlow} className="w-full text-left sm:pointer-events-none">
          <div className="flex items-center justify-between sm:mb-4"><div><h2 className="text-sm font-bold text-slate-800">Delivery Evaluation Flow</h2><p className="mt-1 text-[11px] text-slate-500">From Purchase Order to performance rating</p></div><span className="flex items-center gap-1.5 rounded-xl bg-blue-50 px-2 py-2 text-blue-600"><Truck size={17} /><ChevronDown size={13} className={cl("sm:hidden transition-transform", showMobileFlow && "rotate-180")} /></span></div></button>
          <div className={cl("mt-3 sm:mt-0", !showMobileFlow && "hidden sm:block")}>
          <div className="relative space-y-3 before:absolute before:bottom-5 before:left-[19px] before:top-6 before:w-px before:bg-slate-200">
            {[
              { title: "Purchase Order", sub: "PO date starts the delivery clock", icon: FileText, color: "bg-blue-600" },
              { title: "Receiving Report", sub: "Last linked MS / FG receipt date", icon: PackageCheck, color: "bg-blue-600" },
              { title: "Delivery Rating", sub: "Compare actual days with target", icon: Target, color: "bg-emerald-500" },
            ].map((step, index) => <div key={step.title} className="relative flex items-center gap-3">
              <div className={cl("z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-white text-white shadow-sm", step.color)}><step.icon size={16} /></div>
              <div className="flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"><p className="text-[12px] font-semibold text-slate-800">{String(index + 1).padStart(2, "0")} · {step.title}</p><p className="mt-0.5 text-[11px] text-slate-500">{step.sub}</p></div>
            </div>)}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3"><div className="flex items-center gap-2 text-xs font-semibold text-amber-800"><Clock3 size={15} /> Not Evaluated</div><strong className="text-lg text-amber-800 tabular-nums">{displayNumber(totals.notEvaluated)}</strong></div>
          </div>
        </div>
        <div className={cl(cardClass, "order-1 p-3.5 sm:p-5 xl:order-2")}>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-sm font-bold text-slate-800">Report Parameters</h2><p className="mt-1 text-[11px] text-slate-500">Select a PO cut-off period and the delivery performance standard. Use the table Export menu for Excel, CSV, PDF, or image.</p></div><div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[10px] font-semibold text-blue-700"><SlidersHorizontal size={12} /> Report Settings</div></div>
          <div className="grid grid-cols-1 gap-2.5 min-[440px]:grid-cols-2 sm:gap-3 xl:grid-cols-4">
            <Field label="Start Cut-off"><input type="month" value={startPeriod} disabled={isLoading} onChange={(e) => setStartPeriod(e.target.value)} className={inputClass} /></Field>
            <Field label="End Cut-off"><input type="month" value={endPeriod} disabled={isLoading} onChange={(e) => setEndPeriod(e.target.value)} className={inputClass} /></Field>
            <Field label="Target Days"><input type="number" min="1" max="3650" step="1" value={targetDays} disabled={isLoading} onChange={(e) => setTargetDays(e.target.value)} className={inputClass} /></Field>
            <Field label="Passing Target %"><input type="number" min="0.01" max="100" step="0.01" value={targetPercent} disabled={isLoading} onChange={(e) => setTargetPercent(e.target.value)} className={inputClass} /></Field>
          </div>
          {!validRange && <p className="mt-3 flex items-center gap-2 text-xs font-medium text-rose-600"><AlertCircle size={13} /> End cut-off must not be earlier than start cut-off.</p>}
          {(!validDays || !validPercent) && <p className="mt-3 flex items-center gap-2 text-xs font-medium text-rose-600"><AlertCircle size={13} /> Target days must be 1–3650, and passing target must be greater than 0% and no more than 100%.</p>}
          <div className="mt-4 flex flex-col gap-2.5 border-t border-slate-100 pt-3 sm:mt-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:pt-4">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:flex-wrap">
              <button type="button" onClick={preview} disabled={!canPreview || isLoading} className={cl(actionClass, "bg-blue-600 text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700")}><Search size={15} />{isLoading ? "Loading..." : "Preview Report"}</button>
              <button type="button" onClick={reset} disabled={isLoading} className={cl(actionClass, "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50")}><RefreshCw size={15} />Reset</button>
            </div>
            <button type="button" onClick={printReport} disabled={!applied || !!dirty} className={cl(actionClass, "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50")}><Printer size={15} />Print Full Report</button>
          </div>
        </div>
      </section>

      {(dirty || notice) && <div role={notice?.type === "error" ? "alert" : "status"} className={cl("flex items-start gap-2 rounded-2xl border px-4 py-3 text-xs print:hidden", notice?.type === "error" ? "border-rose-200 bg-rose-50 text-rose-700" : dirty ? "border-amber-200 bg-amber-50 text-amber-800" : "border-blue-200 bg-blue-50 text-blue-700")}>
        <Info size={15} className="mt-0.5 shrink-0" /><span>{dirty ? "Report parameters have changed. Click Preview Report to apply the updated values." : notice?.text}</span>
      </div>}

      <section className={cl(cardClass, "overflow-hidden")}>
        <div className="flex flex-col gap-3 border-b border-slate-100 px-3.5 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5 md:px-6">
          <div><h2 className="text-sm font-bold text-slate-900">PO Delivery Performance</h2><p className="mt-1 text-[11px] text-slate-500">{rangeLabel} · Actual receiving report dates</p></div>
          <div className="grid w-full grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 sm:flex sm:w-auto" role="tablist" aria-label="Delivery report views">
            {[{ key: "monitoring", label: "Delivery Monitoring", icon: Truck }, { key: "summary", label: "Delivery Summary", icon: BarChart3 }].map(({ key, label, icon: Icon }) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={cl("inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2 text-[10px] font-semibold transition sm:px-3 sm:text-[11px]", tab === key ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-blue-700")}><Icon size={13} />{label}</button>)}
          </div>
        </div>

        <div className="min-w-0 p-2.5 sm:p-4 md:p-5">
          {tab === "monitoring" ? (
            <SearchGlobalReportTable
              key={`monitoring-${reportVersion}`}
              columns={monitorColumns}
              data={monitorTableRows}
              itemsPerPage={20}
              pagination={true}
              showFilters={true}
              showGlobalSearch={true}
              showGroupBy={true}
              autoFit={false}
              autoFillGrid={false}
              initialState={{ mobileViewMode: "card" }}
              rightActionLabel="View"
              onRowAction={(row) => setDetail(row)}
              onRowDoubleClick={(row) => setDetail(row)}
              onMobileRowOpen={(row) => setDetail(row)}
              exportCompanyName={companyHeader || getUserCompanyName(currentUserRow)}
              docType="PO Delivery Monitoring"
              title="PO Delivery Monitoring"
              totalExemptions={["rate", "percent", "ratio", "id", "code", "target", "days"]}
              className="min-w-0"
            />
          ) : (
            <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_290px]">
              <div className="min-w-0">
                <SearchGlobalReportTable
                  key={`summary-${reportVersion}`}
                  columns={summaryColumns}
                  data={summaryTableRows}
                  itemsPerPage={20}
                  pagination={true}
                  showFilters={true}
                  showGlobalSearch={true}
                  showGroupBy={true}
                  autoFit={false}
                  autoFillGrid={false}
                  initialState={{ mobileViewMode: "card" }}
                  exportCompanyName={companyHeader || getUserCompanyName(currentUserRow)}
                  docType="PO Delivery Summary"
                  title="PO Delivery Summary"
                  totalExemptions={["rate", "percent", "ratio", "id", "code"]}
                  className="min-w-0"
                />
              </div>
              <div className="self-start rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-800"><TrendingUp size={16} className="text-blue-600" /> Monthly Passing Rate</div>
                <p className="text-[11px] text-slate-500">Passed purchase orders ÷ all qualifying purchase orders in the month.</p>
                <div className="mt-5 max-h-80 space-y-4 overflow-auto pr-1">
                  {months.filter((m) => m.totalPO > 0).map((m) => (
                    <div key={m.period}>
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]"><span className="font-medium text-slate-600">{monthName(m.period)}</span><strong className="text-slate-800">{displayPercent(m.actualPercent)}</strong></div>
                      <ProgressBar value={m.actualPercent} status={m.remarks} height="h-2.5" />
                    </div>
                  ))}
                  {!months.some((m) => m.totalPO > 0) && <p className="text-xs text-slate-400">No purchase orders in the selected period.</p>}
                </div>
                {applied && <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] text-blue-700">Minimum passing target: <strong>{displayPercent(applied.targetPercent)}</strong></div>}
              </div>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-2 border-t border-slate-100 bg-slate-50/60 px-3.5 py-3 text-[10px] text-slate-500 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5 md:px-6"><span className="inline-flex items-center gap-1.5"><Info size={12} /> Actual delivery date comes from the latest linked Receiving Report; incomplete POs are not evaluated.</span><span>Actual % = 100 if within target; otherwise (Target Days ÷ Actual Days) × 100.</span></div>
      </section>
    </div>
    <PODetailModal row={detail} onClose={() => setDetail(null)} onOpenPO={openPO} />
  </div>;
}
