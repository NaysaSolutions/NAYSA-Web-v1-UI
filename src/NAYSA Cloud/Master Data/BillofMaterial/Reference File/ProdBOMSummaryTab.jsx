import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBoxesStacked,
  faChevronLeft,
  faChevronRight,
  faIndustry,
  faInfoCircle,
  faMagnifyingGlass,
} from "@fortawesome/free-solid-svg-icons";

import FieldRenderer from "@/NAYSA Cloud/Global/FieldRenderer.jsx";
import { useSwalErrorAlert } from "@/NAYSA Cloud/Global/behavior.jsx";
import { openPdfPreview } from "@/NAYSA Cloud/Global/report.js";

const fmtQty = (value, decimals = 2) => {
  const n = Number(String(value ?? 0).replace(/,/g, ""));
  if (!Number.isFinite(n)) return (0).toFixed(decimals);
  return n.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
};

const invTypeBadge = (type) => {
  const t = String(type || "").toUpperCase();
  if (t === "FG") return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800";
  if (t === "MS") return "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800";
  return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-700/60 dark:text-slate-200 dark:border-slate-600";
};

export default function ProdBOMSummaryTab({
  masterList = [],
  form,
  lines = [],
  isRecordLoading = false,
  onLoadBOM,
  printRef,
}) {
  const [bomSearch, setBomSearch] = useState("");
  const [wcFilter, setWcFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [componentSearch, setComponentSearch] = useState("");
  const pickerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (event) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    setComponentSearch("");
  }, [form?.bomCode]);

  const workCenterOptions = useMemo(() => {
    const map = new Map();
    masterList.forEach((row) => {
      const code = String(row.wcCode || row.workCenter || "").trim();
      if (!code) return;
      if (!map.has(code)) map.set(code, row.wcName || row.workCenterName || code);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [masterList]);

  const filteredBOMs = useMemo(() => {
    const q = bomSearch.trim().toLowerCase();
    return masterList.filter((row) => {
      const wc = String(row.wcCode || row.workCenter || "").trim();
      const active = String(row.active || "Y").toUpperCase();
      if (wcFilter !== "ALL" && wc !== wcFilter) return false;
      if (statusFilter !== "ALL" && active !== statusFilter) return false;
      if (!q) return true;
      return [row.bomCode, row.itemCode, row.itemDescription, wc, row.wcName || row.workCenterName]
        .some((v) => String(v ?? "").toLowerCase().includes(q));
    });
  }, [masterList, bomSearch, wcFilter, statusFilter]);

  const currentIdx = useMemo(
    () => filteredBOMs.findIndex((r) => String(r.bomCode || "").toUpperCase() === String(form?.bomCode || "").toUpperCase()),
    [filteredBOMs, form?.bomCode]
  );

  const validComponents = useMemo(
    () => lines.filter((l) => String(l.itemCode || "").trim() !== ""),
    [lines]
  );

  const visibleComponents = useMemo(() => {
    const q = componentSearch.trim().toLowerCase();
    if (!q) return validComponents;
    return validComponents.filter((l) =>
      [l.itemCode, l.itemDescription, l.invType, l.uom].some((v) =>
        String(v ?? "").toLowerCase().includes(q)
      )
    );
  }, [validComponents, componentSearch]);

  const handleSelectBOM = (bomCode) => {
    if (!bomCode) return;
    setDropdownOpen(false);
    onLoadBOM?.(bomCode);
  };

  const handleStep = (delta) => {
    if (!filteredBOMs.length) return;
    const nextIdx =
      currentIdx === -1
        ? 0
        : (currentIdx + delta + filteredBOMs.length) % filteredBOMs.length;
    handleSelectBOM(filteredBOMs[nextIdx].bomCode);
  };

  const handlePrintPDF = async () => {
    if (!form?.bomCode) return;
    const [{ jsPDF }, autoTableModule] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
    const autoTable = autoTableModule.default || autoTableModule;

    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 12;
    const contentW = pageW - margin * 2;

    const isActive = String(form.active || "Y").toUpperCase() === "Y";
    const statusText = isActive ? "Active" : "Inactive";

    // Header Banner
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, margin, contentW, 20, 2, 2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    const pillW = Math.max(24, doc.getTextWidth(form.bomCode) + 6);
    doc.setFillColor(29, 78, 216);
    doc.roundedRect(margin + 3.5, margin + 3.5, pillW, 5.8, 1.2, 1.2, "F");
    doc.setTextColor(255, 255, 255);
    doc.text(form.bomCode, margin + 3.5 + pillW / 2, margin + 7.5, { align: "center" });

    const titleX = margin + 3.5 + pillW + 3;
    const titleStr = `${form.itemCode || ""} — ${form.itemDescription || ""}`;
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(11);
    doc.text(titleStr, titleX, margin + 7.6, { maxWidth: contentW - pillW - 46 });

    doc.setFontSize(8);
    doc.setTextColor(30, 64, 175);
    doc.text("BILL OF MATERIALS", pageW - margin - 3.5, margin + 7.2, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`Printed: ${new Date().toLocaleString("en-US")}`, pageW - margin - 3.5, margin + 15.2, { align: "right" });

    const wcText = `${form.workCenter || "-"}${form.workCenterName ? ` (${form.workCenterName})` : ""}`;
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Work Center: ${wcText}   •   Status: ${statusText}`, margin + 3.5, margin + 15.2, {
      maxWidth: contentW - 55,
    });

    // Segmented KPI Bar
    const kpiY = margin + 23;
    const kpiH = 13;
    const kpis = [
      { label: "INVENTORY TYPE", value: form.invType || "-" },
      { label: "EFFECTIVITY DATE", value: form.bomDate || "-" },
      { label: "COMPONENTS", value: `${validComponents.length} item(s)` },
      { label: "BATCH QUANTITY", value: `${fmtQty(form.quantity, 2)} ${form.uom || ""}`, accent: true },
    ];
    const cellW = contentW / kpis.length;
    kpis.forEach((k, idx) => {
      const cx = margin + idx * cellW;
      doc.setFillColor(...(k.accent ? [239, 246, 255] : [255, 255, 255]));
      doc.setDrawColor(226, 232, 240);
      doc.rect(cx, kpiY, cellW, kpiH, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.5);
      doc.setTextColor(148, 163, 184);
      doc.text(k.label, cx + 3, kpiY + 4.5);
      doc.setFontSize(9.5);
      doc.setTextColor(...(k.accent ? [29, 78, 216] : [15, 23, 42]));
      doc.text(k.value, cx + 3, kpiY + 10.2, { maxWidth: cellW - 5 });
    });

    let nextY = kpiY + kpiH + 4;
    if (form.remarks) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(`Remarks: ${form.remarks}`, margin, nextY + 2, { maxWidth: contentW });
      nextY += 7;
    }

    // Components Table
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(`Components (${validComponents.length})`, margin, nextY + 3);

    autoTable(doc, {
      startY: nextY + 5.5,
      margin: { left: margin, right: margin },
      tableWidth: contentW,
      theme: "grid",
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [71, 85, 105],
        fontSize: 7.5,
        fontStyle: "bold",
        cellPadding: 2.2,
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      bodyStyles: {
        fontSize: 8,
        textColor: [30, 41, 59],
        cellPadding: 2.2,
        lineColor: [241, 245, 249],
        lineWidth: 0.2,
      },
      alternateRowStyles: { fillColor: [250, 251, 253] },
      columnStyles: {
        0: { cellWidth: 10, halign: "center", textColor: [148, 163, 184] },
        1: { cellWidth: 14, halign: "center", fontStyle: "bold" },
        2: { cellWidth: 26 },
        3: { cellWidth: "auto", fontStyle: "bold" },
        4: { cellWidth: 16, halign: "center" },
        5: { cellWidth: 26, halign: "right", fontStyle: "bold", textColor: [29, 78, 216] },
        6: { cellWidth: 20, halign: "right", textColor: [100, 116, 139] },
      },
      head: [["LN", "Type", "Item Code", "Component Description", "UOM", "Qty Needed", "Scrap %"]],
      body: validComponents.length
        ? validComponents.map((line, idx) => [
            idx + 1,
            line.invType || "",
            line.itemCode || "",
            line.itemDescription || "",
            line.uom || "",
            fmtQty(line.qtyNeeded, 2),
            `${fmtQty(line.scrapRate, 2)}%`,
          ])
        : [["-", "", "", "No components recorded.", "", "", ""]],
    });

    const totalPages = doc.internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i += 1) {
      doc.setPage(i);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.text(`NAYSA Financials Cloud • ${form.bomCode} — ${form.itemDescription || ""}`, margin, pageH - 6);
      doc.text(`Page ${i} of ${totalPages}`, pageW - margin, pageH - 6, { align: "right" });
    }

    openPdfPreview(doc.output("blob"));
  };

  useImperativeHandle(printRef, () => ({
    print: async () => {
      try {
        await handlePrintPDF();
      } catch (error) {
        useSwalErrorAlert("Printing Error", error?.message || "Unable to print the Bill of Materials.");
      }
    },
  }));

  return (
    <div className="space-y-3 p-4 font-sans">
      {/* Smart BOM Filtering & Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {/* Searchable BOM Picker */}
          <div className="relative w-full sm:min-w-[260px] sm:flex-1 sm:max-w-md" ref={pickerRef}
            onFocus={(event) => { if (event.target.tagName === "INPUT") setDropdownOpen(true); }}>
            <FieldRenderer
              type="lookup"
              label="BOM"
              name="summaryBom"
              labelClassName="!-top-2 !translate-y-0 !scale-75"
              editableLookup
              allowLookupInput
              disabled={isRecordLoading}
              value={bomSearch}
              placeholder={form?.bomCode
                ? form.bomCode + " — " + (form.itemDescription || form.itemCode || "")
                : "Search BOM code, item code, or description"}
              onLookup={() => setDropdownOpen(true)}
              onChange={(value) => {
                setBomSearch(value);
                setDropdownOpen(true);
              }}
              onClear={() => setBomSearch("")}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (filteredBOMs.length === 1) handleSelectBOM(filteredBOMs[0].bomCode);
                  else if (bomSearch.trim()) handleSelectBOM(bomSearch.trim().toUpperCase());
                } else if (event.key === "Escape") {
                  setDropdownOpen(false);
                }
              }}
            />

            {dropdownOpen && (
              <div className="absolute left-0 top-full z-40 mt-1.5 max-h-72 w-full min-w-[340px] overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <div className="sticky top-0 flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-800">
                  <span>Matching BOMs ({filteredBOMs.length})</span>
                  <span>Click to load</span>
                </div>
                {filteredBOMs.length === 0 ? (
                  <div className="px-3 py-6 text-center text-xs text-slate-400">
                    No matching BOM found.
                  </div>
                ) : (
                  filteredBOMs.slice(0, 80).map((row) => {
                    const isCurrent =
                      String(row.bomCode || "").toUpperCase() === String(form?.bomCode || "").toUpperCase();
                    return (
                      <button
                        key={row.bomId || row.bomCode}
                        type="button"
                        onClick={() => handleSelectBOM(row.bomCode)}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition ${
                          isCurrent
                            ? "bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900 dark:text-slate-100">{row.bomCode}</span>
                            <span className="text-[11px] text-slate-400">• {row.itemCode}</span>
                          </div>
                          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {row.itemDescription || "-"}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-[11px] font-semibold tabular-nums text-blue-700 dark:text-blue-300">
                            {fmtQty(row.quantity, 0)} {row.uom}
                          </div>
                          <div className="text-[10px] text-slate-400">{row.wcCode || row.workCenter || "-"}</div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          <div className="w-full sm:w-60">
            <FieldRenderer
              type="select"
              label="Work Center"
              name="summaryWorkCenter"
              value={wcFilter}
              onChange={setWcFilter}
              options={[
                { value: "ALL", label: "All Work Centers (" + workCenterOptions.length + ")" },
                ...workCenterOptions.map(([code, name]) => ({ value: code, label: code + " — " + name })),
              ]}
            />
          </div>
          <div className="w-full sm:w-36">
            <FieldRenderer
              type="select"
              label="Status"
              name="summaryStatus"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "ALL", label: "All" },
                { value: "Y", label: "Active Only" },
                { value: "N", label: "Inactive Only" },
              ]}
            />
          </div>

          {/* Prev / Next BOM Stepper */}
          {filteredBOMs.length > 0 && (
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                disabled={isRecordLoading}
                onClick={() => handleStep(-1)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition hover:bg-white hover:text-blue-600 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Previous BOM"
              >
                <FontAwesomeIcon icon={faChevronLeft} className="h-3 w-3" />
              </button>
              <span className="px-2 text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                {currentIdx >= 0 ? `${currentIdx + 1} / ${filteredBOMs.length}` : `${filteredBOMs.length} BOMs`}
              </span>
              <button
                type="button"
                disabled={isRecordLoading}
                onClick={() => handleStep(1)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition hover:bg-white hover:text-blue-600 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Next BOM"
              >
                <FontAwesomeIcon icon={faChevronRight} className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

      </div>

      {/* Empty State */}
      {!form?.bomCode ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-2xs dark:border-slate-700 dark:bg-slate-800">
          <FontAwesomeIcon icon={faInfoCircle} className="mb-3 text-3xl text-slate-300 dark:text-slate-600" />
          <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            No BOM Selected
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Search or pick a BOM from the filter bar above to preview its specification sheet and print to PDF.
          </p>
        </div>
      ) : (
        /* Modern Compact BOM Specification Sheet */
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
          {/* Document Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-3.5 dark:border-slate-700 dark:bg-slate-900/60">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-blue-700 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white">
                  {form.bomCode}
                </span>
                <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">
                  {form.itemCode} — {form.itemDescription || "-"}
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    form.active === "Y"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
                      : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      form.active === "Y" ? "bg-emerald-500" : "bg-slate-400"
                    }`}
                  />
                  {form.active === "Y" ? "Active" : "Inactive"}
                </span>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <FontAwesomeIcon icon={faIndustry} className="h-3 w-3 text-slate-400" />
                  Work Center:{" "}
                  <strong className="font-semibold text-slate-700 dark:text-slate-200">
                    {form.workCenter || "-"}
                  </strong>
                  {form.workCenterName ? <span>({form.workCenterName})</span> : null}
                </span>
                {form.routingCode && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span>
                      Routing:{" "}
                      <strong className="font-medium text-slate-700 dark:text-slate-200">
                        {form.routingCode}
                      </strong>
                    </span>
                  </>
                )}
                {form.remarks && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span>
                      Remarks:{" "}
                      <strong className="font-medium text-slate-700 dark:text-slate-200">
                        {form.remarks}
                      </strong>
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="text-right text-[11px] text-slate-400">
              <div className="font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-300">
                Bill of Materials
              </div>
              {form.registeredBy && <div>Prepared by: {form.registeredBy}</div>}
            </div>
          </div>

          {/* Unified Segmented KPI Bar */}
          <div className="grid grid-cols-2 divide-y divide-slate-200 border-b border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800">
            {[
              { label: "Inventory Type", value: form.invType || "-" },
              { label: "Effectivity Date", value: form.bomDate || "-" },
              { label: "Total Components", value: `${validComponents.length} item${validComponents.length === 1 ? "" : "s"}` },
              { label: "Batch Quantity", value: `${fmtQty(form.quantity, 2)} ${form.uom || ""}`, highlight: true },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className={`px-4 py-2.5 ${
                  kpi.highlight ? "bg-blue-50/60 dark:bg-blue-950/30" : ""
                }`}
              >
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {kpi.label}
                </div>
                <div
                  className={`mt-0.5 text-[14px] font-bold tabular-nums ${
                    kpi.highlight
                      ? "text-blue-700 dark:text-blue-300"
                      : "text-slate-800 dark:text-slate-100"
                  }`}
                >
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          {/* Components Section */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-2.5 dark:border-slate-700 dark:bg-slate-900/40">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                <FontAwesomeIcon icon={faBoxesStacked} className="h-3.5 w-3.5 text-blue-600" />
                <span>Components ({validComponents.length})</span>
              </div>
              <div className="relative w-56">
                <FontAwesomeIcon
                  icon={faMagnifyingGlass}
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={componentSearch}
                  onChange={(e) => setComponentSearch(e.target.value)}
                  placeholder="Filter components..."
                  className="h-7.5 w-full rounded-md border border-slate-200 bg-white pl-7 pr-2.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-200">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
                  <tr>
                    <th className="w-12 px-4 py-2 text-center">#</th>
                    <th className="w-18 px-2 py-2 text-center">Type</th>
                    <th className="w-32 px-3 py-2">Item Code</th>
                    <th className="px-3 py-2">Component Description</th>
                    <th className="w-18 px-3 py-2 text-center">UOM</th>
                    <th className="w-32 px-3 py-2 text-right">Qty Needed</th>
                    <th className="w-24 px-4 py-2 text-right">Scrap %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {visibleComponents.length > 0 ? (
                    visibleComponents.map((line, idx) => (
                      <tr
                        key={`${line.itemCode}-${idx}`}
                        className="transition hover:bg-blue-50/40 dark:hover:bg-slate-700/30"
                      >
                        <td className="px-4 py-2 text-center tabular-nums text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <span
                            className={`inline-flex rounded border px-1.5 py-0.2 text-[10px] font-bold ${invTypeBadge(
                              line.invType
                            )}`}
                          >
                            {line.invType}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-medium tabular-nums text-slate-600 dark:text-slate-300">
                          {line.itemCode}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-100">
                          {line.itemDescription}
                        </td>
                        <td className="px-3 py-2 text-center font-medium text-slate-500 dark:text-slate-400">
                          {line.uom}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-blue-700 dark:text-blue-300">
                          {fmtQty(line.qtyNeeded, 2)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums text-slate-500 dark:text-slate-400">
                          {fmtQty(line.scrapRate, 2)}%
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-400">
                        {validComponents.length === 0
                          ? "No components have been added to this BOM yet."
                          : "No components match your filter."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
