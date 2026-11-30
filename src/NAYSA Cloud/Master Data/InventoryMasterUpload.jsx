import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, FileUp, UploadCloud, X } from "lucide-react";
import * as XLSX from "xlsx";
import { apiClient } from "@/NAYSA Cloud/Configuration/BaseURL.jsx";
import SearchGlobalReportTable from "@/NAYSA Cloud/Lookup/SearchGlobalReportTable.jsx";
import { LoadingSpinner } from "@/NAYSA Cloud/Global/utilities.jsx";

const buttonClass = "rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50";

export default function InventoryMasterUpload({ inventoryType, onClose, onUploaded }) {
  const fileInput = useRef(null);
  const [includeSetupFields, setIncludeSetupFields] = useState(true);
  const [activeSheet, setActiveSheet] = useState("master");
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState("add");
  const [errors, setErrors] = useState([]);
  const [validated, setValidated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploaded, setUploaded] = useState(false);

  const [template, setTemplate] = useState({ sheets: [], error: "", loading: true });
  const [templateAttempt, setTemplateAttempt] = useState(0);
  const { sheets, error: templateError, loading: templateLoading } = template;

  useEffect(() => {
    const controller = new AbortController();
    setTemplate({ sheets: [], error: "", loading: true });

    async function loadTemplate() {
      try {
        const { data } = await apiClient.post(
          `/upsert${inventoryType}Mast`,
          { uploadOperation: "template" },
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        const columns = data?.columns;
        if (!Array.isArray(columns) || !columns.some((column) => column?.sheetKey === "master")) {
          throw new Error("The upload template is unavailable.");
        }

        const grouped = new Map();
        for (const column of columns) {
          if (!column?.sheetKey || !column.sheetName || typeof column.header !== "string" || !column.header) {
            throw new Error("The upload template returned an invalid column.");
          }
          if (!grouped.has(column.sheetKey)) {
            grouped.set(column.sheetKey, {
              key: column.sheetKey,
              name: column.sheetName,
              required: Number(column.sheetRequired) === 1,
              columns: [],
            });
          }
          grouped.get(column.sheetKey).columns.push({
            header: column.header,
            required: Number(column.headerRequired) === 1,
            dataType: column.dataType,
          });
        }

        setTemplate({ sheets: [...grouped.values()], error: "", loading: false });
      } catch (error) {
        if (controller.signal.aborted) return;
        setTemplate({
          sheets: [],
          error: error.response?.data?.message || error.message,
          loading: false,
        });
      }
    }

    loadTemplate();
    return () => controller.abort();
  }, [inventoryType, templateAttempt]);

  const previewSheet = sheets.find(({ key }) => key === activeSheet);
  const previewErrors = new Map();
  for (const error of errors) {
    if (error.sheet !== previewSheet?.name || !error.row) continue;
    const previous = previewErrors.get(error.row);
    previewErrors.set(error.row, previous ? `${previous} ${error.message}` : error.message);
  }
  const previewColumns = [
    { key: "row", label: "Excel Row", width: 96, total: false },
    { key: "validation", label: "Validation Result", width: 300, total: false },
    ...(file?.headers[activeSheet] ?? []).map((header) => ({ key: header, label: header, total: false })),
  ];
  const previewRows = file?.rows[activeSheet].map((row) => ({
    ...row,
    validation: previewErrors.get(row.row) || (validated || uploaded ? "Valid" : ""),
  })) || [];

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [busy, onClose]);

  function downloadTemplate() {
    const workbook = XLSX.utils.book_new();
    for (const { name, columns } of sheets) {
      const headers = columns.filter((column) => column.required || includeSetupFields).map(({ header }) => header);
      const sheet = XLSX.utils.aoa_to_sheet([headers]);
      sheet["!cols"] = headers.map((header) => ({ wch: Math.max(16, header.length + 3) }));
      XLSX.utils.book_append_sheet(workbook, sheet, name);
    }
    XLSX.writeFile(workbook, `${inventoryType}_Master_Data_Template.xlsx`);
  }

  async function readFile(selected) {
    if (!selected || !sheets.length) return;
    setActiveSheet("master");
    setFile(null);
    setValidated(false);
    setErrors([]);
    setBusy(true);
    try {
      if (!/\.xlsx$/i.test(selected.name)) throw new Error("Choose an .xlsx workbook.");
      const workbook = XLSX.read(await selected.arrayBuffer());
      const rows = {};
      const workbookHeaders = {};
      for (const { key, name, required, columns } of sheets) {
        const sheet = workbook.Sheets[name];
        rows[key] = [];
        if (!sheet?.["!ref"]) {
          if (required) throw new Error(`The ${name} sheet is required.`);
          continue;
        }
        const range = XLSX.utils.decode_range(sheet["!ref"]);
        const values = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "", blankrows: true });
        if (!required && !values.some((row) => row.some((cell) => String(cell).trim()))) continue;
        const headings = values[0].map((cell) => String(cell).trim());
        const workbookColumns = columns
          .map((column) => ({ ...column, index: headings.indexOf(column.header) }))
          .filter((column) => column.required || column.index !== -1);
        workbookHeaders[key] = workbookColumns.map(({ header }) => header);
        if (workbookColumns.some(({ header, index }) => index === -1 || headings.lastIndexOf(header) !== index)) {
          throw new Error(`Check the column headers in ${name} against the latest template.`);
        }
        rows[key] = values.slice(1).flatMap((row, index) => {
          if (!row.some((cell) => String(cell).trim())) return [];
          return [{
            row: range.s.r + index + 2,
            ...Object.fromEntries(workbookColumns.map(({ header, dataType, index: column }) => {
              const cell = sheet[XLSX.utils.encode_cell({ r: range.s.r + index + 1, c: range.s.c + column })];
              const value = dataType === "number" && cell?.t === "n" ? cell.v : row[column];
              return [header, String(value ?? "").trim()];
            })),
          }];
        });
      }
      if (!rows.master.length) throw new Error("Enter at least one item in Master Data.");
      setFile({ name: selected.name, rows, headers: workbookHeaders });
    } catch (error) {
      setErrors([{ message: error.message }]);
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function submit(operation) {
    setBusy(true);
    setErrors([]);
    setValidated(false);
    try {
      const { data } = await apiClient.post(`/upsert${inventoryType}Mast`, {
        uploadOperation: operation,
        uploadMode: mode,
        ...file.rows,
      });
      if (!Array.isArray(data?.errors)) throw new Error("Unexpected upload response.");
      setErrors(data.errors);
      if (data.errors.length === 0) {
        if (operation === "validate") setValidated(true);
        else {
          setUploaded(true);
          await onUploaded();
        }
      }
    } catch (error) {
      setErrors([{ message: error.response?.data?.message || error.message }]);
    } finally {
      setBusy(false);
    }
  }

  const formatCount = (count, singular, plural) => `${count} ${count === 1 ? singular : plural}`;

  return createPortal(
    <div className={`fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] ${file ? "p-2 sm:p-3" : "p-3 sm:p-5"}`}
      onClick={() => !busy && onClose()}>
      <section role="dialog" aria-modal="true" aria-labelledby="inventory-upload-title"
        className={`relative flex w-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white font-sans shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${
          file ? "h-[94dvh] max-w-[96vw] 2xl:max-w-[1600px]" : "max-h-[90dvh] max-w-2xl"
        }`}
        onClick={(event) => event.stopPropagation()}>
        {(busy || templateLoading) && <LoadingSpinner />}
        <header className="flex shrink-0 items-center gap-2.5 border-b border-slate-200 bg-slate-50/90 px-4 py-2 dark:border-slate-700 dark:bg-slate-800">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
            <FileUp size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="inventory-upload-title" className="text-sm font-semibold leading-tight">Upload {inventoryType} Master Data</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Validate your Excel workbook before uploading.</p>
          </div>
          <button type="button" aria-label="Close" disabled={busy} onClick={onClose} className={buttonClass}><X size={16} /></button>
        </header>
        <div className={`shrink-0 ${file ? "space-y-2 border-b border-slate-200/80 px-4 py-2.5 dark:border-slate-700/80" : "space-y-3 overflow-auto p-5"}`}>
          <input ref={fileInput} type="file" accept=".xlsx" className="hidden" disabled={busy || uploaded || !sheets.length}
            onChange={(event) => readFile(event.target.files?.[0])} />
          {file ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                <button type="button" disabled={busy || uploaded || !sheets.length} onClick={() => fileInput.current?.click()}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (!busy && !uploaded) readFile(event.dataTransfer.files?.[0]);
                  }}
                  className="inline-flex max-w-full items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold hover:border-blue-500 dark:border-slate-700 dark:bg-slate-800">
                  <UploadCloud size={16} className="shrink-0 text-blue-600" />
                  <span className="truncate">{file.name}{uploaded ? "" : " (Change File)"}</span>
                </button>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {formatCount(file.rows.master.length, "item", "items")}
                  {" \u00B7 "}
                  {formatCount(file.rows.category.length, "category", "categories")}
                  {" \u00B7 "}
                  {formatCount(file.rows.classification.length, "classification", "classifications")}
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                <span>Upload mode</span>
                <select value={mode} disabled={busy || uploaded} className="rounded-md border border-slate-300 bg-transparent px-2 py-1 text-xs dark:border-slate-600"
                  onChange={(event) => { setMode(event.target.value); setValidated(false); setErrors([]); }}>
                  <option value="add">Add to Existing</option>
                  <option value="overwrite">Overwrite Existing</option>
                </select>
              </label>
            </div>
          ) : (
            <>
              <button type="button" disabled={busy || uploaded || !sheets.length} onClick={() => fileInput.current?.click()}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  if (!busy && !uploaded) readFile(event.dataTransfer.files?.[0]);
                }}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-sm font-semibold hover:border-blue-500 dark:border-slate-700 dark:bg-slate-800">
                <UploadCloud size={24} className="text-blue-600" />
                Drop your Excel template here or browse
              </button>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Category Code is required for every item. Class Code and the Category and Classification sheets are optional.
                Optional setup fields can be left blank. Blank optional setup fields keep existing values on overwrite.
                Format codes with leading zeros as text in Excel.
              </p>
              <label className="flex flex-wrap items-center gap-3 text-sm">
                Upload mode
                <select value={mode} disabled={busy || uploaded} className="rounded-md border border-slate-300 bg-transparent px-2 py-1.5 dark:border-slate-600"
                  onChange={(event) => { setMode(event.target.value); setValidated(false); setErrors([]); }}>
                  <option value="add">Add to Existing</option>
                  <option value="overwrite">Overwrite Existing</option>
                </select>
              </label>
            </>
          )}
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {mode === "add"
              ? "Upload new codes. Existing codes in the workbook will be flagged."
              : "Update matching codes and add new codes. A blank Class Code clears the item classification."}
            {file && " Category Code is required; optional setup fields can be left blank."}
          </p>
          {(templateError || uploaded || validated || errors.length > 0) && (
            <div aria-live="polite" className="text-xs">
              {templateError && (
                <div className="flex flex-wrap items-center gap-2 text-rose-700 dark:text-rose-300">
                  <p>{templateError}</p>
                  <button type="button" className="font-semibold underline"
                    onClick={() => setTemplateAttempt((attempt) => attempt + 1)}>
                    Retry template
                  </button>
                </div>
              )}
              {uploaded && <p className="font-medium text-emerald-700 dark:text-emerald-300">Upload complete.</p>}
              {validated && <p className="font-medium text-emerald-700 dark:text-emerald-300">Validation passed. Click Upload to save the workbook.</p>}
              {errors.length > 0 && (
                <ul className={`${file ? "max-h-24" : "max-h-48"} list-disc overflow-auto rounded-md bg-rose-50 py-1.5 pl-6 pr-3 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200`}>
                  {errors.map(({ sheet, row, message }, index) =>
                    <li key={index}>{sheet && `${sheet}${row ? ` row ${row}` : ""} \u00B7 `}{message}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
        {file && (
          <div className="flex min-h-0 flex-1 flex-col gap-2 px-4 py-2.5">
            <div aria-label="Workbook sheets" className="flex shrink-0 flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {sheets.map(({ key, name }) => (
                <button key={key} type="button" disabled={busy} aria-pressed={key === activeSheet}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${key === activeSheet ? "bg-white text-blue-700 shadow-sm dark:bg-slate-700 dark:text-blue-200" : ""}`}
                  onClick={() => setActiveSheet(key)}>
                  {name} ({file.rows[key].length})
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 [&_.global-tran-table-main-sub-div-ui]:!h-auto [&_.global-tran-table-main-sub-div-ui]:!min-h-0 [&_.global-tran-table-main-sub-div-ui]:!max-h-none">
              <SearchGlobalReportTable key={`${inventoryType}-${activeSheet}-${file.name}`}
                className="h-full" tableSize="Half" columns={previewColumns} data={previewRows} isLoading={false}
                itemsPerPage={50} showFilters showGlobalSearch showGroupBy={false} pagination
                alwaysShowHorizontalScroll totalExemptions={previewColumns.map(({ key }) => key)}
                docType={`${inventoryType} Upload ${previewSheet.name}`} />
            </div>
          </div>
        )}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-700 dark:bg-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy || !sheets.length} onClick={downloadTemplate} className={`${buttonClass} inline-flex items-center gap-2 text-blue-600`}>
              <Download size={16} /> Download Template
            </button>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={includeSetupFields} disabled={busy}
                onChange={(event) => setIncludeSetupFields(event.target.checked)} />
              Include GL accounts and setup fields
            </label>
          </div>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={onClose} className={buttonClass}>{uploaded ? "Close" : "Cancel"}</button>
            {!uploaded && <>
              <button type="button" disabled={busy || !file} onClick={() => submit("validate")}
                className={`${buttonClass} border border-slate-300`}>Validate</button>
              <button type="button" disabled={busy || !validated} onClick={() => submit("upload")}
                className={`${buttonClass} bg-blue-600 text-white`}>Upload</button>
            </>}
          </div>
        </footer>
      </section>
    </div>, document.body,
  );
}
