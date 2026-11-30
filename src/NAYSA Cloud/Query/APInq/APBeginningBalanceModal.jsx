import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Maximize2,
  Minimize2,
  RotateCcw,
  UploadCloud,
  X,
} from "lucide-react";
import { postRequest } from "@/NAYSA Cloud/Configuration/BaseURL.jsx";
import { LoadingSpinner } from "@/NAYSA Cloud/Global/utilities.jsx";
import {
  useSwalErrorAlert,
  useSwalProceedConfirm,
  useSwalSuccessAlert,
} from "@/NAYSA Cloud/Global/behavior.jsx";
import SearchGlobalReportTable from "@/NAYSA Cloud/Lookup/SearchGlobalReportTable.jsx";

const AP_FIELDS = [
  ["Branch Code", "branchCode", "text"], ["Reference Branch", "refBranchCode", "text"],
  ["Cut-off Code", "cutoffCode", "text"], ["AP Control Account", "apAcct", "text"],
  ["Transaction Account", "acctCode", "text"], ["Account Class", "classCode", "text"],
  ["Payee Code", "vendCode", "text"], ["Inventory Type", "invType", "text"],
  ["Document Type", "docCode", "text"], ["Document No.", "docNo", "text"],
  ["Source Document No.", "sourceNo", "text"], ["Document Date", "docDate", "date"],
  ["PO No.", "poNo", "text"], ["RR No.", "rrNo", "text"], ["JO No.", "joNo", "text"],
  ["SVO No.", "svoNo", "text"], ["Supplier Invoice No.", "siNo", "text"], ["Supplier Invoice Date", "siDate", "date"],
  ["Debit Amount", "debit", "number"], ["Credit Amount", "credit", "number"], ["Remarks", "remarks", "text"],
  ["Currency", "currCode", "text"], ["Currency Rate", "currRate", "number"],
  ["Responsibility Center", "rcCode", "text"], ["SL Code", "slCode", "text"],
  ["VAT Code", "vatCode", "text"], ["VAT Amount", "vatAmount", "number"],
  ["ATC Code", "atcCode", "text"], ["EWT Amount", "atcAmount", "number"],
  ["Payment Term", "paytermCode", "text"], ["Control Date", "ctrDate", "date"],
  ["Due Date", "dueDate", "date"], ["Source Line No.", "apdt1LineNo", "text"],
  ["APV Type", "apvType", "text"], ["Reference Document Type", "refDocCode", "text"],
  ["Source Date", "sourceDate", "date"],
];

const ADVANCE_FIELDS = [
  ["Branch Code", "branchCode", "text"], ["Advances Account", "acctCode", "text"],
  ["Payee Code", "vendCode", "text"], ["Document Type", "docCode", "text"],
  ["Reference No.", "docNo", "text"], ["Reference Date", "docDate", "date"],
  ["Advance Amount", "docAmount", "number"], ["Applied Amount", "appliedAmount", "number"],
  ["ATC Amount", "atcAmount", "number"], ["Applied ATC", "appliedAtc", "number"],
  ["VAT Amount", "vatAmount", "number"], ["Applied VAT", "appliedVat", "number"],
  ["Responsibility Center", "rcCode", "text"], ["Currency", "currCode", "text"],
  ["Currency Rate", "currRate", "number"],
];

const AR_FIELDS = [
  ["Branch Code", "branchCode", "text"], ["Reference Branch", "refBranchCode", "text"],
  ["Reference Document Type", "refDocCode", "text"], ["Cut-off Code", "cutoffCode", "text"],
  ["AR Control Account", "acctCode", "text"], ["Sales Account", "salesAcct", "text"],
  ["Account Class", "classCode", "text"], ["Customer Code", "custCode", "text"],
  ["Document Type", "docCode", "text"], ["Document No.", "docNo", "text"],
  ["Document Date", "docDate", "date"], ["Source Document No.", "sourceNo", "text"],
  ["Source Date", "sourceDate", "date"], ["Debit Amount", "debit", "number"],
  ["Credit Amount", "credit", "number"], ["Remarks", "remarks", "text"],
  ["Currency", "currCode", "text"], ["Currency Rate", "currRate", "number"],
  ["Responsibility Center", "rcCode", "text"], ["SL Code", "slCode", "text"],
  ["VAT Code", "vatCode", "text"], ["VAT Amount", "vatAmount", "number"],
  ["ATC Code", "atcCode", "text"], ["ATC Amount", "atcAmount", "number"],
  ["Billing Term", "billtermCode", "text"], ["Received Date", "receivedDate", "date"],
  ["CWT VAT Code", "cwvatCode", "text"], ["CWT VAT Amount", "cwvatAmount", "number"],
];

const AR_ADVANCE_FIELDS = [
  ["Branch Code", "branchCode", "text"], ["Advances Account", "acctCode", "text"],
  ["Customer Code", "custCode", "text"], ["Document Type", "docCode", "text"],
  ["Reference No.", "docNo", "text"], ["Reference Date", "docDate", "date"],
  ["Advance Amount", "docAmount", "number"], ["ATC Amount", "atcAmount", "number"],
  ["Applied Amount", "appliedAmount", "number"], ["Applied ATC", "appliedAtc", "number"],
  ["JV Applied", "jvApplied", "number"], ["In-Transit Applied", "inTransitApplied", "number"],
  ["In-Transit ATC", "inTransitAtc", "number"], ["Responsibility Center", "rcCode", "text"],
  ["Currency", "currCode", "text"], ["Currency Rate", "currRate", "number"],
  ["VAT Code", "vatCode", "text"], ["VAT Amount", "vatAmount", "number"],
];

const normalize = (value) => String(value ?? "").trim();
const excelDate = (value) => {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? normalize(value) : date.toISOString().slice(0, 10);
};

export function downloadBeginningBalanceTemplate({ balanceType = "AP", branchCode = "", ledgerType = "AP" } = {}) {
  const isAR = ledgerType === "AR";
  const isAdvance = balanceType === "ADVANCES";
  const fields = isAR ? (isAdvance ? AR_ADVANCE_FIELDS : AR_FIELDS) : (isAdvance ? ADVANCE_FIELDS : AP_FIELDS);
  const ledgerLabel = `${isAR ? "AR" : "AP"}${isAdvance ? " Advances" : ""}`;
  const headers = fields.map(([header]) => header);

  const sampleRecord = isAR
    ? isAdvance
      ? { branchCode, acctCode: "21001", custCode: "CU000001", docCode: "ARAB", docNo: "ADV-0001", docDate: new Date(), docAmount: 10000, atcAmount: 0, appliedAmount: 0, appliedAtc: 0, jvApplied: 0, inTransitApplied: 0, inTransitAtc: 0, currCode: "PHP", currRate: 1, vatAmount: 0 }
      : { branchCode, refBranchCode: branchCode, refDocCode: "ARBB", cutoffCode: "202610", acctCode: "11001", salesAcct: "40001", classCode: "BB", custCode: "CU000001", docCode: "ARBB", docNo: "OPEN-0001", docDate: new Date(), sourceNo: "OPEN-0001", sourceDate: new Date(), debit: 10000, credit: 0, remarks: "Opening receivable", currCode: "PHP", currRate: 1, slCode: "CU000001" }
    : balanceType === "AP"
      ? { branchCode, refBranchCode: branchCode, cutoffCode: "202610", apAcct: "20001", acctCode: "20001", classCode: "BB", vendCode: "SU000001", docCode: "APBB", docNo: "OPEN-0001", sourceNo: "OPEN-0001", docDate: new Date(), siNo: "OPEN-0001", siDate: new Date(), debit: 0, credit: 10000, remarks: "Opening payable", currCode: "PHP", currRate: 1, slCode: "SU000001", dueDate: new Date(), refDocCode: "APBB", sourceDate: new Date() }
      : { branchCode, acctCode: "12001", vendCode: "SU000001", docCode: "APAB", docNo: "ADV-0001", docDate: new Date(), docAmount: 10000, appliedAmount: 0, atcAmount: 0, appliedAtc: 0, vatAmount: 0, appliedVat: 0, currCode: "PHP", currRate: 1 };

  const sample = fields.map(([, key]) => sampleRecord[key] ?? "");
  const sheet = XLSX.utils.aoa_to_sheet([headers, sample]);
  sheet["!cols"] = headers.map((header) => ({ wch: Math.max(16, header.length + 3) }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, `${ledgerLabel} Beginning Balance`);
  XLSX.writeFile(workbook, `${ledgerLabel.replace(/ /g, "_")}_Beginning_Balance_Template.xlsx`);
}

export default function APBeginningBalanceModal({
  isOpen,
  onClose,
  balanceType,
  branchCode,
  userCode,
  onFinalized,
  ledgerType = "AP",
}) {
  const fileRef = useRef(null);
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [validated, setValidated] = useState(false);
  const [hasValidatedOnce, setHasValidatedOnce] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [rowStatusFilter, setRowStatusFilter] = useState("ALL");

  useEffect(() => {
    if (!isOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busy) onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, busy, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setRows([]);
      setFileName("");
      setValidated(false);
      setHasValidatedOnce(false);
      setIsMaximized(false);
      setRowStatusFilter("ALL");
    }
  }, [isOpen]);

  const isAR = ledgerType === "AR";
  const isAdvance = balanceType === "ADVANCES";
  const fields = isAR ? (isAdvance ? AR_ADVANCE_FIELDS : AR_FIELDS) : (isAdvance ? ADVANCE_FIELDS : AP_FIELDS);
  const ledgerLabel = `${isAR ? "AR" : "AP"}${isAdvance ? " Advances" : ""}`;
  const headers = fields.map(([header]) => header);

  const enrichedRows = useMemo(
    () =>
      rows.map((r) => ({
        ...r,
        __status: r.isValid === true ? "Valid" : r.isValid === false ? "Error" : "Pending",
      })),
    [rows]
  );

  const rowCounts = useMemo(() => {
    let valid = 0;
    let invalid = 0;
    enrichedRows.forEach((r) => {
      if (r.isValid === true) valid += 1;
      else if (r.isValid === false) invalid += 1;
    });
    return { total: enrichedRows.length, valid, invalid };
  }, [enrichedRows]);

  const filteredRows = useMemo(() => {
    if (rowStatusFilter === "VALID") return enrichedRows.filter((r) => r.isValid === true);
    if (rowStatusFilter === "ERROR") return enrichedRows.filter((r) => r.isValid === false);
    return enrichedRows;
  }, [enrichedRows, rowStatusFilter]);

  const reportColumns = useMemo(
    () => [
      { key: "rowNo", label: "Row #", width: 72, classNames: "text-center", total: false },
      { key: "__status", label: "Status", width: 92, classNames: "text-center", total: false },
      { key: "validationMessage", label: "Validation Result", width: 260, classNames: "text-left", total: false },
      ...fields.map(([label, key, type]) => ({
        key,
        label,
        classNames: type === "number" ? "text-right" : "text-left",
        renderType: type === "number" ? "number" : type === "date" ? "date" : "text",
        total: false,
      })),
    ],
    [fields]
  );

  if (!isOpen) return null;

  const downloadTemplate = () => downloadBeginningBalanceTemplate({ balanceType, branchCode, ledgerType });

  const readFile = async (file) => {
    if (!file || !/\.xlsx$/i.test(file.name)) {
      useSwalErrorAlert("Invalid File", "Please upload an .xlsx file generated from the latest template.");
      return;
    }
    try {
      setBusy(true);
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
      const matrix = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: "" });
      const actualHeaders = (matrix[0] || []).map(normalize);
      if (headers.some((header, index) => actualHeaders[index] !== header) || actualHeaders.length !== headers.length) {
        throw new Error("The worksheet columns do not match the latest template.");
      }
      const parsed = matrix
        .slice(1)
        .filter((row) => row.some((value) => normalize(value) !== ""))
        .map((row, index) => {
          const record = { rowNo: index + 2, isValid: null, validationMessage: "Not validated" };
          fields.forEach(([, key, type], columnIndex) => {
            record[key] =
              type === "date"
                ? excelDate(row[columnIndex])
                : type === "number"
                  ? Number(row[columnIndex] || 0)
                  : normalize(row[columnIndex]);
          });
          record.branchCode ||= branchCode;
          return record;
        });
      if (!parsed.length) throw new Error("The uploaded worksheet has no detail rows.");
      setRows(parsed);
      setFileName(file.name);
      setValidated(false);
      setHasValidatedOnce(false);
      setRowStatusFilter("ALL");
    } catch (error) {
      useSwalErrorAlert("Upload Failed", error.message || "Unable to read the Excel file.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const callImport = async (endpoint) => {
    setBusy(true);
    try {
      const response = await postRequest(endpoint, { json_data: { balanceType, userCode, rows } });
      if (response?.success === false) throw new Error(response?.details || response?.message);
      return response?.data ?? response;
    } finally {
      setBusy(false);
    }
  };

  const resetUpload = () => {
    if (busy) return;
    setRows([]);
    setFileName("");
    setValidated(false);
    setHasValidatedOnce(false);
    setRowStatusFilter("ALL");
    if (fileRef.current) fileRef.current.value = "";
  };

  const validate = async () => {
    try {
      const result = await callImport(isAR ? "validateARBeginningBalance" : "validateAPBeginningBalance");
      const parseRows = (value) => {
        if (Array.isArray(value)) return value;
        if (typeof value === "string") {
          try {
            return parseRows(JSON.parse(value));
          } catch {
            return [];
          }
        }
        return parseRows(value?.data ?? value?.result ?? []);
      };
      const validationRows = parseRows(result);
      const validationByRow = new Map(validationRows.map((row) => [Number(row.rowNo ?? row.ROW_NO), row]));
      const mergedRows = rows.map((originalRow) => {
        const validationRow = validationByRow.get(Number(originalRow.rowNo));
        if (!validationRow) {
          return { ...originalRow, isValid: false, validationMessage: "Validation result was not returned for this row." };
        }
        const mergedRow = { ...originalRow, ...validationRow };
        return {
          ...mergedRow,
          validationMessage: mergedRow.isValid ? "Valid" : mergedRow.validationMessage || "Validation failed.",
        };
      });
      setRows(mergedRows);
      setHasValidatedOnce(true);
      const allValid = mergedRows.length > 0 && mergedRows.every((row) => Boolean(row.isValid));
      setValidated(allValid);
      if (!allValid) {
        useSwalErrorAlert("Validation Failed", "Correct the highlighted records, then upload and validate the file again.");
      } else {
        useSwalSuccessAlert("Validation Complete", `${mergedRows.length} record(s) are ready to finalize.`);
      }
    } catch (error) {
      useSwalErrorAlert("Validation Failed", error?.response?.data?.details || error.message);
    }
  };

  const finalize = async () => {
    const confirmed = await useSwalProceedConfirm(
      "Finalize Beginning Balance?",
      `Finalize ${rows.length} ${ledgerLabel} opening record(s)?`
    );
    if (!confirmed?.isConfirmed) return;
    try {
      const result = await callImport(isAR ? "finalizeARBeginningBalance" : "finalizeAPBeginningBalance");
      useSwalSuccessAlert(
        "Beginning Balance Finalized",
        `${result?.finalizedRows || rows.length} record(s) were finalized successfully.`
      );
      onFinalized?.();
      onClose();
    } catch (error) {
      useSwalErrorAlert("Finalization Failed", error?.response?.data?.details || error.message);
    }
  };

  const hasPreview = rows.length > 0;

  return createPortal(
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] transition-all ${
        isMaximized ? "p-1 sm:p-1.5" : "p-3 sm:p-5"
      }`}
      onClick={() => !busy && onClose?.()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`${ledgerLabel} Beginning Balance`}
        onClick={(e) => e.stopPropagation()}
        className={`relative flex min-h-0 flex-col overflow-hidden border border-slate-200 bg-white font-sans shadow-2xl transition-all duration-200 dark:border-slate-700 dark:bg-slate-900 ${
          isMaximized
            ? "h-[98dvh] w-[99vw] max-w-none rounded-lg"
            : hasPreview
              ? "h-[88dvh] w-full max-w-[1320px] rounded-xl"
              : "max-h-[90dvh] w-full max-w-2xl rounded-xl"
        }`}
      >
        {busy && <LoadingSpinner />}

        <input
          ref={fileRef}
          type="file"
          accept=".xlsx"
          className="sr-only"
          disabled={busy}
          onChange={(event) => readFile(event.target.files?.[0])}
        />

        {/* Header */}
        <header
          onDoubleClick={() => hasPreview && setIsMaximized((prev) => !prev)}
          className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-4 py-2.5 select-none dark:border-slate-700 dark:bg-slate-800/90"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
              <FileUp size={16} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[14px] font-semibold text-slate-900 dark:text-slate-100">
                Upload {ledgerLabel} Beginning Balance
              </h2>
              <p className="truncate text-[11.5px] text-slate-500 dark:text-slate-400">
                Upload your completed .xlsx template, validate records, then click Finalize to post opening balances.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {hasPreview && (
              <button
                type="button"
                onClick={() => setIsMaximized((prev) => !prev)}
                aria-label={isMaximized ? "Restore modal size" : "Maximize modal"}
                title={isMaximized ? "Restore" : "Maximize"}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                {isMaximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              aria-label="Close"
              title="Close (Esc)"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <X size={15} />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {!hasPreview ? (
            <div className="space-y-4 overflow-auto p-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (!busy) readFile(e.dataTransfer?.files?.[0]);
                }}
                onClick={() => !busy && fileRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${
                  isDragging
                    ? "border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30"
                    : "border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/30 dark:border-slate-700 dark:bg-slate-800/40"
                }`}
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300">
                  <UploadCloud size={22} />
                </span>
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Drop your {ledgerLabel} Excel template here, or <span className="text-blue-600 underline">browse</span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Accepts <strong className="font-semibold">.xlsx</strong> files generated from the latest {ledgerLabel} Beginning Balance template.
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    downloadTemplate();
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 shadow-2xs transition hover:bg-blue-50 dark:border-blue-800 dark:bg-slate-800 dark:text-blue-300"
                >
                  <Download size={14} />
                  Download Template
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Compact File & Validation Summary Bar */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <FileSpreadsheet size={14} className="shrink-0 text-emerald-600" />
                    <span className="max-w-[260px] truncate" title={fileName}>
                      {fileName}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-300"
                  >
                    <UploadCloud size={13} />
                    Change File
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={resetUpload}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    <RotateCcw size={13} />
                    Reset
                  </button>
                </div>

                {/* Validation Result Pill */}
                <div className="flex flex-wrap items-center gap-2">
                  {validated && (
                    <span role="status" className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
                      <CheckCircle2 size={13} />
                      {rowCounts.valid} record(s) validated — ready to finalize
                    </span>
                  )}
                  {hasValidatedOnce && !validated && rowCounts.invalid > 0 && (
                    <span role="alert" className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-300">
                      <AlertCircle size={13} />
                      {rowCounts.invalid} record(s) with validation errors
                    </span>
                  )}
                </div>
              </div>

              {/* Row Status Segmented Filter */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2 dark:border-slate-700 dark:bg-slate-800/60">
                <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-900">
                  {[
                    { key: "ALL", label: "All Rows", count: rowCounts.total, dot: "bg-blue-500" },
                    { key: "VALID", label: "Valid", count: rowCounts.valid, dot: "bg-emerald-500" },
                    { key: "ERROR", label: "With Errors", count: rowCounts.invalid, dot: "bg-rose-500" },
                  ].map((chip) => {
                    const active = rowStatusFilter === chip.key;
                    return (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={() => setRowStatusFilter(chip.key)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? "bg-white font-semibold text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-slate-100"
                            : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${chip.dot}`} />
                        <span>{chip.label}</span>
                        <span className="rounded-full bg-slate-100 px-1.5 text-[10px] font-semibold tabular-nums text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                          {chip.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="text-[11.5px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                  Showing {filteredRows.length} of {rowCounts.total} row(s)
                </div>
              </div>

              {/* Global Report Table Preview */}
              <div className="min-h-0 flex-1 overflow-hidden p-3">
                <div className="h-full overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                  <SearchGlobalReportTable
                    key={`${ledgerLabel}-${rowStatusFilter}-${fileName}`}
                    className="h-full"
                    columns={reportColumns}
                    data={filteredRows}
                    isLoading={busy}
                    itemsPerPage={100}
                    showFilters
                    showGlobalSearch
                    showGroupBy={false}
                    pagination
                    alwaysShowHorizontalScroll
                    totalExemptions={reportColumns.map((column) => column.key)}
                    docType={`${ledgerLabel} Beginning Balance Preview`}
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/90 px-4 py-2.5 dark:border-slate-700 dark:bg-slate-800/90">
          <div className="text-[11.5px] text-slate-500 dark:text-slate-400">
            {!hasPreview
              ? "Download the template or drop a completed .xlsx file above to begin."
              : validated
                ? "All records passed validation. Click Finalize to post."
                : hasValidatedOnce
                  ? "Fix any errors in Excel, upload again via Change File, then re-validate."
                  : "Click Validate to check all rows before finalizing."}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!rows.length || busy}
              onClick={validate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-300"
            >
              <CheckCircle2 size={14} />
              Validate
            </button>
            <button
              type="button"
              disabled={!validated || busy}
              onClick={finalize}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 size={14} />
              Finalize
            </button>
          </div>
        </footer>
      </section>
    </div>,
    document.body
  );
}
