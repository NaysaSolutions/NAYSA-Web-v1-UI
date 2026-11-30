import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileUp,
  Maximize2,
  Minimize2,
  UploadCloud,
  X,
} from "lucide-react";
import { LoadingSpinner } from "@/NAYSA Cloud/Global/utilities.jsx";
import SearchGlobalReportTable from "@/NAYSA Cloud/Lookup/SearchGlobalReportTable.jsx";

export async function downloadProductionTemplate(filename, sheets, exampleSheets = []) {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();

  for (const { name, columns, data = [] } of sheets) {
    const sheet = XLSX.utils.aoa_to_sheet([
      columns.map(({ label }) => label),
      ...data.map((row) => columns.map(({ key }) => row[key] ?? "")),
    ]);
    sheet["!cols"] = columns.map(({ label }) => ({ wch: Math.max(18, label.length + 3) }));
    XLSX.utils.book_append_sheet(book, sheet, name);
  }

  for (const { name, rows } of exampleSheets) {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    const width = Math.max(...rows.map((row) => row.length));
    sheet["!cols"] = Array.from({ length: width }, (_, index) => ({
      wch: Math.min(85, Math.max(16, ...rows.map((row) => String(row[index] ?? "").length + 2))),
    }));
    XLSX.utils.book_append_sheet(book, sheet, name);
  }

  XLSX.writeFile(book, filename);
}

async function readWorkbook(file, sheets) {
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer(), { cellDates: true });
  const payload = {};

  for (const { name, key, columns, maxRows, optional } of sheets) {
    const sheet = book.Sheets[name];
    if (optional && !sheet?.["!ref"]) continue;
    if (!sheet) throw new Error("Missing worksheet: " + name);

    const [headings = [], ...rows] = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      range: 0,
      blankrows: true,
      defval: "",
    });
    if (
      optional &&
      !headings.some((cell) => String(cell ?? "").trim()) &&
      !rows.some((row) => row.some((cell) => String(cell ?? "").trim()))
    ) {
      continue;
    }
    const expected = columns.map(({ label }) => label);
    if (expected.some((label, index) => String(headings[index] ?? "").trim() !== label)) {
      throw new Error("The columns in " + name + " must match the downloaded template.");
    }
    const populated = rows.flatMap((row, index) => {
      if (!row.some((cell) => String(cell ?? "").trim())) return [];
      const values = columns.map(({ key: field }, column) => {
        const cell = row[column];
        return [field, cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? "").trim()];
      });
      return [{ rowNo: index + 2, ...Object.fromEntries(values) }];
    });
    if (populated.length > maxRows) {
      throw new Error(name + " supports up to " + maxRows + " rows per upload.");
    }
    payload[key] = populated;
  }

  return payload;
}

const normalizeSheetKey = (value) => String(value ?? "").trim().toLowerCase();

export default function ProductionTemplateUpload({
  title,
  instructions,
  sheets = [],
  submit,
  onClose,
  onImported,
  summary,
}) {
  const [filename, setFilename] = useState("");
  const [payload, setPayload] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [activeSheetKey, setActiveSheetKey] = useState(() => sheets?.[0]?.key || "");
  const [rowStatusFilter, setRowStatusFilter] = useState("ALL");
  const processing = useRef(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busy) onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  const run = async (operation, file) => {
    if (processing.current) return;
    processing.current = true;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      let data = payload;
      if (file) {
        setFilename(file.name);
        setPayload(null);
        setRowStatusFilter("ALL");
        if (!file.name.toLowerCase().endsWith(".xlsx") || file.size > 5 * 1024 * 1024) {
          throw new Error("Choose an .xlsx file up to 5 MB.");
        }
        data = await readWorkbook(file, sheets);
        setPayload(data);
        const firstPopulated = sheets.find((s) => (data?.[s.key] || []).length > 0) || sheets[0];
        if (firstPopulated) setActiveSheetKey(firstPopulated.key);
      }
      const response = await submit(operation, data);
      setResult(response);
      if (operation === "commit" && response.valid) await onImported(response);
    } catch (exception) {
      setError(exception?.response?.data?.message || exception.message || "Unable to process the workbook.");
    } finally {
      processing.current = false;
      setBusy(false);
    }
  };

  // Group server validation errors by sheet + rowNo
  const { errorsBySheetRow, sheetErrorCounts, orphanErrors } = useMemo(() => {
    const bySheetRow = new Map();
    const bySheetCount = new Map();
    const orphans = [];
    const errors = Array.isArray(result?.errors) ? result.errors : [];

    // Build set of loaded row keys so sheet-level/empty-sheet errors aren't lost
    const loadedRowKeys = new Set();
    sheets.forEach((s) => {
      const sheetNameNorm = normalizeSheetKey(s.name);
      const rows = payload?.[s.key] || [];
      rows.forEach((r) => loadedRowKeys.add(`${sheetNameNorm}::${Number(r.rowNo)}`));
    });

    errors.forEach((err) => {
      const sheetNorm = normalizeSheetKey(err.sheet);
      const rowNo = Number(err.rowNo);
      const key = `${sheetNorm}::${rowNo}`;
      const formatted = err.field ? `${err.field}: ${err.message}` : String(err.message || "");

      if (!loadedRowKeys.has(key)) {
        orphans.push(err);
      }
      if (!bySheetRow.has(key)) bySheetRow.set(key, []);
      bySheetRow.get(key).push(formatted);
      bySheetCount.set(sheetNorm, (bySheetCount.get(sheetNorm) || 0) + 1);
    });

    return {
      errorsBySheetRow: bySheetRow,
      sheetErrorCounts: bySheetCount,
      orphanErrors: orphans,
    };
  }, [result, payload, sheets]);

  const activeSheet = useMemo(
    () => sheets.find((s) => s.key === activeSheetKey) || sheets[0] || null,
    [sheets, activeSheetKey]
  );

  // Enrich active sheet rows with per-record validation status & error messages
  const activeSheetRows = useMemo(() => {
    if (!activeSheet || !payload) return [];
    const rawRows = payload[activeSheet.key] || [];
    const sheetNorm = normalizeSheetKey(activeSheet.name);

    return rawRows.map((row) => {
      const msgs = errorsBySheetRow.get(`${sheetNorm}::${Number(row.rowNo)}`) || [];
      const hasError = msgs.length > 0;
      const statusLabel = !result ? "Pending" : hasError ? "Error" : "Valid";
      return {
        ...row,
        __status: statusLabel,
        __errorCount: msgs.length,
        __errorMessage: hasError ? msgs.join(" • ") : "",
      };
    });
  }, [activeSheet, payload, errorsBySheetRow, result]);

  const rowCounts = useMemo(() => {
    let valid = 0;
    let invalid = 0;
    activeSheetRows.forEach((r) => {
      if (r.__errorCount > 0) invalid += 1;
      else if (result) valid += 1;
    });
    return { total: activeSheetRows.length, valid, invalid };
  }, [activeSheetRows, result]);

  const filteredTableRows = useMemo(() => {
    if (rowStatusFilter === "VALID") return activeSheetRows.filter((r) => r.__errorCount === 0);
    if (rowStatusFilter === "ERROR") return activeSheetRows.filter((r) => r.__errorCount > 0);
    return activeSheetRows;
  }, [activeSheetRows, rowStatusFilter]);

  const totalUploadedRows = useMemo(
    () => sheets.reduce((sum, s) => sum + ((payload?.[s.key] || []).length), 0),
    [sheets, payload]
  );

  // Build global report table columns dynamically from the active sheet definition
  const tableColumns = useMemo(() => {
    if (!activeSheet) return [];
    return [
      {
        key: "rowNo",
        label: "Row #",
        width: 72,
        className: "text-center font-semibold tabular-nums",
      },
      {
        key: "__status",
        label: "Status",
        width: 96,
        render: (row) => {
          if (row.__status === "Error") {
            return (
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-300">
                <AlertCircle size={11} />
                Error ({row.__errorCount})
              </span>
            );
          }
          if (row.__status === "Valid") {
            return (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
                <CheckCircle2 size={11} />
                Valid
              </span>
            );
          }
          return (
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Pending
            </span>
          );
        },
      },
      {
        key: "__errorMessage",
        label: "Validation Message",
        width: 280,
        render: (row) =>
          row.__errorMessage ? (
            <div className="whitespace-normal text-[11.5px] leading-snug font-medium text-rose-700 dark:text-rose-300">
              {row.__errorMessage}
            </div>
          ) : (
            <span className="text-[11px] text-slate-400">—</span>
          ),
      },
      ...activeSheet.columns.map(({ key, label }) => ({
        key,
        label,
        className: "whitespace-nowrap text-[12px]",
      })),
    ];
  }, [activeSheet]);

  const hasPreview = Boolean(payload && totalUploadedRows > 0);
  const totalErrors = Array.isArray(result?.errors) ? result.errors.length : 0;

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    if (busy) return;
    const file = event.dataTransfer?.files?.[0];
    if (file) run("validate", file);
  };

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
        aria-label={title}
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

        {/* Hidden shared file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx"
          className="sr-only"
          disabled={busy}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) run("validate", file);
          }}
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
              <h2 className="truncate text-[14px] font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
              {instructions && (
                <p className="truncate text-[11.5px] text-slate-500 dark:text-slate-400" title={instructions}>
                  {instructions}
                </p>
              )}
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
            /* Empty / Dropzone state */
            <div className="space-y-4 overflow-auto p-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => !busy && fileInputRef.current?.click()}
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
                  Drop your Excel template here, or <span className="text-blue-600 underline">browse</span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Accepts <strong className="font-semibold">.xlsx</strong> files up to 5 MB • Expected sheet(s):{" "}
                  <strong className="font-medium text-slate-700 dark:text-slate-300">
                    {sheets.map((s) => s.name).join(", ")}
                  </strong>
                </div>
                {filename && (
                  <div className="mt-1 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <FileSpreadsheet size={14} className="text-emerald-600" />
                    {filename}
                  </div>
                )}
              </div>

              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {orphanErrors.length > 0 && (
                <div role="alert" className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                  {orphanErrors.map((err, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <AlertCircle size={14} className="mt-0.5 shrink-0" />
                      <span>
                        <strong>{err.sheet}</strong> (Row {err.rowNo}) — {err.field}: {err.message}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* Loaded Preview Workspace */
            <>
              {/* Compact File & Validation Summary Bar */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <FileSpreadsheet size={14} className="shrink-0 text-emerald-600" />
                    <span className="max-w-[260px] truncate" title={filename}>{filename}</span>
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-300"
                  >
                    <UploadCloud size={13} />
                    Change File
                  </button>
                </div>

                {/* Validation Result Banner */}
                <div className="flex flex-wrap items-center gap-2">
                  {error && (
                    <span role="alert" className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-300">
                      <AlertCircle size={13} />
                      {error}
                    </span>
                  )}
                  {result?.valid && (
                    <span role="status" className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
                      <CheckCircle2 size={13} />
                      {summary(result)}
                    </span>
                  )}
                  {result && !result.valid && totalErrors > 0 && (
                    <span role="alert" className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-300">
                      <AlertCircle size={13} />
                      {totalErrors} validation issue(s) found — review highlighted rows below
                    </span>
                  )}
                </div>
              </div>

              {/* Orphan / Sheet-level errors (if any) */}
              {orphanErrors.length > 0 && (
                <div role="alert" className="shrink-0 space-y-0.5 border-b border-rose-200 bg-rose-50/80 px-4 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
                  {orphanErrors.map((err, idx) => (
                    <div key={idx}>
                      <strong>{err.sheet}</strong> (Row {err.rowNo}) — {err.field}: {err.message}
                    </div>
                  ))}
                </div>
              )}

              {/* Sheet Tabs (when multi-sheet) & Row Status Segmented Filter */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2 dark:border-slate-700 dark:bg-slate-800/60">
                <div className="flex flex-wrap items-center gap-2">
                  {sheets.length > 1 && (
                    <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-900">
                      {sheets.map((s) => {
                        const isActive = activeSheet?.key === s.key;
                        const cnt = (payload?.[s.key] || []).length;
                        const errCnt = sheetErrorCounts.get(normalizeSheetKey(s.name)) || 0;
                        return (
                          <button
                            key={s.key}
                            type="button"
                            onClick={() => {
                              setActiveSheetKey(s.key);
                              setRowStatusFilter("ALL");
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                              isActive
                                ? "bg-white font-semibold text-blue-700 shadow-2xs dark:bg-slate-800 dark:text-blue-300"
                                : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                            }`}
                          >
                            <span>{s.name}</span>
                            <span className="rounded-full bg-slate-100 px-1.5 text-[10px] font-semibold tabular-nums text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                              {cnt}
                            </span>
                            {errCnt > 0 && (
                              <span className="rounded-full bg-rose-100 px-1.5 text-[10px] font-semibold tabular-nums text-rose-700 dark:bg-rose-900/50 dark:text-rose-300">
                                {errCnt} err
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Row Status Filter Chips */}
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
                </div>

                <div className="text-[11.5px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                  Showing {filteredTableRows.length} of {rowCounts.total} row(s)
                </div>
              </div>

              {/* Global Report Table Preview */}
              <div className="min-h-0 flex-1 overflow-hidden p-3">
                <div className="h-full overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                  <SearchGlobalReportTable
                    key={`${activeSheet?.key || "sheet"}-${rowStatusFilter}-${filename}`}
                    docType={`${title} — ${activeSheet?.name || "Preview"}`}
                    columns={tableColumns}
                    data={filteredTableRows}
                    isLoading={busy}
                    itemsPerPage={100}
                    pagination
                    showFilters
                    showGlobalSearch
                    showGroupBy={false}
                    alwaysShowHorizontalScroll
                    tableSize="Full"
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
              ? "Select an .xlsx file to validate and preview records before importing."
              : result?.valid
                ? "All records passed validation. Click Confirm Upload to commit."
                : totalErrors > 0
                  ? "Fix the highlighted errors in Excel, then click Change File to re-validate."
                  : "Review uploaded rows above."}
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
              disabled={busy || !result?.valid}
              onClick={() => run("commit")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 size={14} />
              Confirm Upload
            </button>
          </div>
        </footer>
      </section>
    </div>,
    document.body
  );
}
