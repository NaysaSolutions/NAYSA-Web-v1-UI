import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBoxesStacked,
  faCheckCircle,
  faChevronDown,
  faClock,
  faCompress,
  faDownload,
  faExclamationTriangle,
  faExpand,
  faEye,
  faFilter,
  faGears,
  faIndustry,
  faLayerGroup,
  faMagnifyingGlass,
  faPrint,
  faRotateLeft,
  faSliders,
  faUsers,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import SearchGlobalReferenceTable from "@/NAYSA Cloud/Lookup/SearchGlobalReferenceTable";
import { LoadingSpinner } from "@/NAYSA Cloud/Global/utilities.jsx";

const fmtNum = (val, decimals = 2) => {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return (0).toFixed(decimals);
  return n.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
};

const statusBadgeClass = (status) => {
  if (status === "Complete") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800";
  }
  if (status === "Missing FOH") {
    return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800";
  }
  return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800";
};

const FOHBOM360Inquiry = ({
  rows = [],
  onInspectBOM,
  detail = null,
  isDetailLoading = false,
  onCloseDetail,
  onOpenFOHStandard,
}) => {
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [wcFilter, setWcFilter] = useState("ALL");
  const [activeFilter, setActiveFilter] = useState("ALL");
  const [selectedStepLine, setSelectedStepLine] = useState(null);
  const [componentSearch, setComponentSearch] = useState("");
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    setSelectedStepLine(null);
    setComponentSearch("");
  }, [detail?.bomId]);

  useEffect(() => {
    if (!detail && !isDetailLoading) setIsMaximized(false);
  }, [detail, isDetailLoading]);

  useEffect(() => {
    if (!detail) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !isDetailLoading) onCloseDetail?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detail, isDetailLoading, onCloseDetail]);

  const counts = useMemo(() => {
    let complete = 0;
    let missingFoh = 0;
    let missingProcess = 0;
    rows.forEach((r) => {
      if (r.setupStatus === "Complete") complete += 1;
      else if (r.setupStatus === "Missing FOH") missingFoh += 1;
      else missingProcess += 1;
    });
    return { total: rows.length, complete, missingFoh, missingProcess };
  }, [rows]);

  const workCenterOptions = useMemo(() => {
    const map = new Map();
    rows.forEach((r) => {
      const code = String(r.wcCode || "").trim();
      if (!code) return;
      if (!map.has(code)) map.set(code, r.wcName || code);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [rows]);

  const filteredRows = useMemo(
    () =>
      rows.filter((r) => {
        if (statusFilter !== "ALL" && r.setupStatus !== statusFilter) return false;
        if (wcFilter !== "ALL" && String(r.wcCode || "").trim() !== wcFilter) return false;
        if (activeFilter !== "ALL" && String(r.active || "Y").toUpperCase() !== activeFilter) return false;
        return true;
      }),
    [rows, statusFilter, wcFilter, activeFilter]
  );

  const columns = useMemo(
    () => [
      {
        key: "__inspect",
        label: "View",
        width: 64,
        pinned: false,
        sortable: false,
        filterable: false,
        className: "w-14 text-center",
        render: (row) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspectBOM?.(row);
            }}
            className="inline-flex items-center justify-center rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-900/40 dark:text-blue-300 dark:hover:bg-blue-900/60"
            title="Open BOM 360° View"
          >
            <FontAwesomeIcon icon={faEye} className="h-3.5 w-3.5" />
          </button>
        ),
      },
      {
        key: "setupStatus",
        label: "Setup Status",
        width: 142,
        pinned: false,
        className: "whitespace-nowrap",
        render: (row) => (
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(
              row.setupStatus
            )}`}
          >
            {row.setupStatus}
          </span>
        ),
      },
      { key: "bomCode", label: "BOM Code", width: 124, pinned: false, className: "whitespace-nowrap font-semibold" },
      { key: "itemCode", label: "Item Code", width: 125, pinned: false, className: "whitespace-nowrap" },
      { key: "itemDescription", label: "Item Description", width: 250, pinned: false },
      {
        key: "wcCode",
        label: "Work Center",
        width: 200,
        pinned: false,
        className: "whitespace-nowrap",
        render: (row) => (
          <span title={row.wcName || ""}>
            {row.wcCode || "-"}
            {row.wcName ? <span className="ml-1 text-[11px] text-slate-400">({row.wcName})</span> : null}
          </span>
        ),
      },
      {
        key: "quantity",
        label: "Batch Qty",
        renderType: "number",
        roundingOff: 2,
        className: "text-right whitespace-nowrap",
      },
      { key: "uom", label: "UOM", className: "text-center whitespace-nowrap" },
      { key: "componentCount", label: "Comps", renderType: "number", roundingOff: 0, className: "text-right" },
      { key: "processStepCount", label: "Steps", renderType: "number", roundingOff: 0, className: "text-right" },
      {
        key: "totalCycleTime",
        label: "Cycle Hrs",
        renderType: "number",
        roundingOff: 2,
        className: "text-right whitespace-nowrap",
      },
      {
        key: "totalHeadCount",
        label: "Headcount",
        renderType: "number",
        roundingOff: 0,
        className: "text-right",
      },
      {
        key: "totalLaborCost",
        label: "Total Labor",
        renderType: "number",
        roundingOff: 2,
        className: "text-right font-semibold whitespace-nowrap",
      },
      {
        key: "laborCostPerUnit",
        label: "Labor / Unit",
        renderType: "number",
        roundingOff: 4,
        className: "text-right whitespace-nowrap",
      },
    ],
    [onInspectBOM]
  );

  const detailComponents = useMemo(() => {
    const list = Array.isArray(detail?.components) ? detail.components : [];
    const q = componentSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        String(c.itemCode || "").toLowerCase().includes(q) ||
        String(c.itemDescription || "").toLowerCase().includes(q) ||
        String(c.invType || "").toLowerCase().includes(q)
    );
  }, [detail, componentSearch]);

  const detailProcesses = useMemo(
    () => (Array.isArray(detail?.processes) ? detail.processes : []),
    [detail]
  );

  const detailCrew = useMemo(() => {
    const list = Array.isArray(detail?.laborCrew) ? detail.laborCrew : [];
    if (selectedStepLine === null) return list;
    return list.filter((c) => Number(c.processLineNo) === Number(selectedStepLine));
  }, [detail, selectedStepLine]);

  const detailTotals = useMemo(() => {
    const totalCycle = detailProcesses.reduce((acc, p) => acc + Number(p.cycleTime || 0), 0);
    const maxCycle = detailProcesses.reduce((acc, p) => Math.max(acc, Number(p.cycleTime || 0)), 0);
    const allCrew = Array.isArray(detail?.laborCrew) ? detail.laborCrew : [];
    const totalHc = allCrew.reduce((acc, c) => acc + Number(c.headCount || 0), 0);
    const totalLabor = allCrew.reduce((acc, c) => acc + Number(c.totalLaborCost || 0), 0);
    const selectedLabor = detailCrew.reduce((acc, c) => acc + Number(c.totalLaborCost || 0), 0);
    const selectedHc = detailCrew.reduce((acc, c) => acc + Number(c.headCount || 0), 0);
    const batchQty = Number(detail?.quantity || 0);
    const laborPerUnit = batchQty > 0 ? totalLabor / batchQty : 0;
    return { totalCycle, maxCycle, totalHc, totalLabor, selectedLabor, selectedHc, laborPerUnit };
  }, [detail, detailProcesses, detailCrew]);

  const handlePrintPDF = async () => {
    if (!detail) return;
    const [{ jsPDF }, autoTableModule] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
    const autoTable = autoTableModule.default || autoTableModule;

    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 10;
    const contentW = pageW - margin * 2;

    const status =
      detail.bomProcessId && detail.fohStandardId
        ? "Complete"
        : !detail.bomProcessId
          ? "Missing Process"
          : "Missing FOH";

    const statusColors =
      status === "Complete"
        ? { bg: [236, 253, 245], fg: [4, 120, 87], border: [167, 243, 208] }
        : status === "Missing FOH"
          ? { bg: [255, 251, 235], fg: [180, 83, 9], border: [253, 230, 138] }
          : { bg: [255, 241, 242], fg: [190, 18, 60], border: [254, 205, 211] };

    // 1. Header Card
    const headerY = margin;
    const headerH = 18;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, headerY, contentW, headerH, 2, 2, "FD");

    // BOM Code blue pill
    const bomCodeText = String(detail.bomCode || "");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    const pillW = Math.max(24, doc.getTextWidth(bomCodeText) + 6);
    doc.setFillColor(29, 78, 216);
    doc.roundedRect(margin + 3.5, headerY + 3, pillW, 5.5, 1.2, 1.2, "F");
    doc.setTextColor(255, 255, 255);
    doc.text(bomCodeText, margin + 3.5 + pillW / 2, headerY + 6.8, { align: "center" });

    // Title
    const titleX = margin + 3.5 + pillW + 3;
    const titleText = `${detail.itemCode || ""} — ${detail.itemDescription || ""}`;
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(11);
    doc.text(titleText, titleX, headerY + 6.9, { maxWidth: contentW - pillW - 72 });

    // Status pill
    const titleW = Math.min(doc.getTextWidth(titleText), contentW - pillW - 72);
    const stX = titleX + titleW + 3;
    doc.setFontSize(7.5);
    const stW = doc.getTextWidth(status) + 5;
    doc.setFillColor(...statusColors.bg);
    doc.setDrawColor(...statusColors.border);
    doc.roundedRect(stX, headerY + 3.3, stW, 4.8, 2.2, 2.2, "FD");
    doc.setTextColor(...statusColors.fg);
    doc.text(status, stX + stW / 2, headerY + 6.5, { align: "center" });

    // Top-right label & timestamp
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(30, 64, 175);
    doc.text("BOM 360° Cost Sheet", pageW - margin - 3.5, headerY + 6.5, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`Printed: ${new Date().toLocaleString("en-US")}`, pageW - margin - 3.5, headerY + 13.5, { align: "right" });

    // Metadata line
    const wcLabel = `${detail.wcCode || "-"}${detail.wcName ? ` (${detail.wcName})` : ""}`;
    const metaText = `Work Center: ${wcLabel}   •   BOM: ${detail.bomDate || "-"}   •   Process: ${detail.processDate || "-"}   •   FOH: ${detail.fohDate || "-"}`;
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(metaText, margin + 3.5, headerY + 13.8, { maxWidth: contentW - 55 });

    // 2. Unified 8-Cell Segmented KPI Bar
    const kpiY = headerY + headerH + 2.5;
    const kpiH = 12.5;
    const kpis = [
      { label: "BATCH QTY", value: `${fmtNum(detail.quantity, 2)} ${detail.uom || ""}` },
      { label: "WC RUNTIME", value: `${fmtNum(detail.estRuntime, 2)} min` },
      { label: "COMPONENTS", value: String((detail.components || []).length) },
      { label: "PROCESS STEPS", value: String(detailProcesses.length) },
      { label: "TOTAL CYCLE", value: `${fmtNum(detailTotals.totalCycle, 2)} hrs` },
      { label: "WC STD DL / FOH", value: `${fmtNum(detail.stdLabor, 2)} / ${fmtNum(detail.stdOverhead, 2)}`, cost: true },
      { label: "TOTAL LABOR COST", value: fmtNum(detailTotals.totalLabor, 2), cost: true, accent: true },
      { label: "LABOR / UNIT", value: fmtNum(detailTotals.laborPerUnit, 4), cost: true, accent: true },
    ];
    const cellW = contentW / kpis.length;

    kpis.forEach((k, idx) => {
      const cx = margin + idx * cellW;
      doc.setFillColor(...(k.cost ? [239, 246, 255] : [255, 255, 255]));
      doc.setDrawColor(226, 232, 240);
      doc.rect(cx, kpiY, cellW, kpiH, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.2);
      doc.setTextColor(148, 163, 184);
      doc.text(k.label, cx + 2.5, kpiY + 4.3);
      doc.setFontSize(8.8);
      doc.setTextColor(...(k.accent ? [29, 78, 216] : [15, 23, 42]));
      doc.text(k.value, cx + 2.5, kpiY + 9.8, { maxWidth: cellW - 4 });
    });

    // 3. Side-by-Side Tables: 1. Materials (Left) & 2. Process Flow (Right)
    const sectionStartY = kpiY + kpiH + 5;
    const gap = 4;
    const leftW = (contentW - gap) * 0.46;
    const rightW = (contentW - gap) * 0.54;
    const rightX = margin + leftW + gap;

    // Section titles
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(`1. Materials (${(detail.components || []).length})`, margin, sectionStartY);
    doc.text(`2. Process Flow (${detailProcesses.length})`, rightX, sectionStartY);

    autoTable(doc, {
      startY: sectionStartY + 2,
      margin: { left: margin, right: pageW - (margin + leftW) },
      tableWidth: leftW,
      theme: "grid",
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [71, 85, 105],
        fontSize: 7,
        fontStyle: "bold",
        cellPadding: 1.8,
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      bodyStyles: {
        fontSize: 7.2,
        textColor: [30, 41, 59],
        cellPadding: 1.8,
        lineColor: [241, 245, 249],
        lineWidth: 0.2,
      },
      alternateRowStyles: { fillColor: [250, 251, 253] },
      columnStyles: {
        0: { cellWidth: 8, halign: "center", textColor: [148, 163, 184] },
        1: { cellWidth: "auto" },
        2: { cellWidth: 20, halign: "right", fontStyle: "bold" },
        3: { cellWidth: 12, halign: "center", textColor: [100, 116, 139] },
      },
      head: [["#", "Material Description / Code", "Qty", "UOM"]],
      body: (detail.components || []).length
        ? (detail.components || []).map((c) => [
            c.lineNo,
            `${c.itemDescription || c.itemCode}\n${c.itemCode || ""}`,
            fmtNum(c.qtyNeeded, 2),
            c.uom || "",
          ])
        : [["-", "No BOM components recorded.", "", ""]],
    });
    const leftEndY = doc.lastAutoTable.finalY;

    autoTable(doc, {
      startY: sectionStartY + 2,
      margin: { left: rightX, right: margin },
      tableWidth: rightW,
      theme: "grid",
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [71, 85, 105],
        fontSize: 7,
        fontStyle: "bold",
        cellPadding: 1.8,
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      bodyStyles: {
        fontSize: 7.2,
        textColor: [30, 41, 59],
        cellPadding: 1.8,
        lineColor: [241, 245, 249],
        lineWidth: 0.2,
      },
      alternateRowStyles: { fillColor: [250, 251, 253] },
      columnStyles: {
        0: { cellWidth: 10, halign: "center", fontStyle: "bold" },
        1: { cellWidth: "auto" },
        2: { cellWidth: 18, halign: "right" },
        3: { cellWidth: 12, halign: "right" },
        4: { cellWidth: 20, halign: "right" },
        5: { cellWidth: 24, halign: "right", fontStyle: "bold", textColor: [29, 78, 216] },
      },
      head: [["Step", "Process", "Cycle Hr", "HC", "Rate/Hr", "Labor Cost"]],
      body: detailProcesses.length
        ? detailProcesses.map((p) => {
            const isPeak = detailTotals.maxCycle > 0 && Number(p.cycleTime || 0) === detailTotals.maxCycle;
            return [
              p.lineNo,
              `${p.processName || p.processCode}${isPeak ? "  [Peak]" : ""}\nCode: ${p.processCode}`,
              fmtNum(p.cycleTime, 2),
              fmtNum(p.stepHeadCount, 0),
              fmtNum(p.standardHourlyRate, 2),
              fmtNum(p.stepLaborCost, 2),
            ];
          })
        : [["-", "No BOM Process routing configured.", "", "", "", ""]],
    });
    const rightEndY = doc.lastAutoTable.finalY;

    // 4. Full-width Section 3: FOH Labor Crew Breakdown
    const allCrew = Array.isArray(detail.laborCrew) ? detail.laborCrew : [];
    const crewRows = selectedStepLine === null ? allCrew : detailCrew;
    const crewSubtotal = selectedStepLine === null ? detailTotals.totalLabor : detailTotals.selectedLabor;
    const crewTotalHc = selectedStepLine === null ? detailTotals.totalHc : detailTotals.selectedHc;

    let crewStartY = Math.max(leftEndY, rightEndY) + 6;
    if (crewStartY > pageH - 35) {
      doc.addPage();
      crewStartY = margin + 4;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    const crewTitle =
      selectedStepLine === null
        ? `3. FOH Labor Crew Breakdown — All Steps (${crewRows.length} entries)`
        : `3. FOH Labor Crew Breakdown — Step #${selectedStepLine} (${crewRows.length} entries)`;
    doc.text(crewTitle, margin, crewStartY);

    autoTable(doc, {
      startY: crewStartY + 2,
      margin: { left: margin, right: margin },
      tableWidth: contentW,
      theme: "grid",
      headStyles: {
        fillColor: [236, 253, 245],
        textColor: [6, 95, 70],
        fontSize: 7.2,
        fontStyle: "bold",
        cellPadding: 2,
        lineColor: [167, 243, 208],
        lineWidth: 0.2,
      },
      bodyStyles: {
        fontSize: 7.4,
        textColor: [30, 41, 59],
        cellPadding: 1.8,
        lineColor: [241, 245, 249],
        lineWidth: 0.2,
      },
      footStyles: {
        fillColor: [239, 246, 255],
        textColor: [29, 78, 216],
        fontSize: 8,
        fontStyle: "bold",
        cellPadding: 2.2,
        lineColor: [191, 219, 254],
        lineWidth: 0.25,
      },
      alternateRowStyles: { fillColor: [250, 251, 253] },
      columnStyles: {
        0: { cellWidth: 14, halign: "center", fontStyle: "bold" },
        1: { cellWidth: 52 },
        2: { cellWidth: 46, fontStyle: "bold" },
        3: { cellWidth: "auto", textColor: [100, 116, 139] },
        4: { cellWidth: 14, halign: "right" },
        5: { cellWidth: 20, halign: "right" },
        6: { cellWidth: 22, halign: "right" },
        7: { cellWidth: 26, halign: "right", fontStyle: "bold" },
        8: { cellWidth: 18, halign: "right", textColor: [6, 95, 70] },
      },
      head: [["Step", "Process", "Position", "RC / Department", "HC", "Cycle Hr", "Rate/Hr", "Labor Cost", "Share"]],
      body: crewRows.length
        ? crewRows.map((l) => {
            const pct =
              crewSubtotal > 0 ? Math.round((Number(l.totalLaborCost || 0) / crewSubtotal) * 100) : 0;
            return [
              `#${l.processLineNo}`,
              l.processName || l.processCode || "",
              l.designation || l.designationCode || "",
              `${l.rcCode || ""}${l.department ? ` • ${l.department}` : ""}`,
              fmtNum(l.headCount, 0),
              fmtNum(l.cycleTime, 2),
              fmtNum(l.manHourRate, 2),
              fmtNum(l.totalLaborCost, 2),
              `${pct}%`,
            ];
          })
        : [["-", "No FOH Labor Standard crew entries recorded.", "", "", "", "", "", "", ""]],
      foot: crewRows.length
        ? [[
            "",
            selectedStepLine === null ? "GRAND TOTAL" : `STEP #${selectedStepLine} SUBTOTAL`,
            "",
            selectedStepLine === null
              ? `Labor / Unit: ${fmtNum(detailTotals.laborPerUnit, 4)}`
              : `All Steps Total: ${fmtNum(detailTotals.totalHc, 0)} HC • ${fmtNum(detailTotals.totalLabor, 2)}`,
            fmtNum(crewTotalHc, 0),
            fmtNum(detailTotals.totalCycle, 2),
            "",
            fmtNum(crewSubtotal, 2),
            "100%",
          ]]
        : undefined,
    });

    // Page numbers
    const totalPages = doc.internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i += 1) {
      doc.setPage(i);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `NAYSA Financials Cloud • ${detail.bomCode || ""} — ${detail.itemDescription || ""}`,
        margin,
        pageH - 5
      );
      doc.text(`Page ${i} of ${totalPages}`, pageW - margin, pageH - 5, { align: "right" });
    }

    const blobUrl = doc.output("bloburl");
    const win = window.open(blobUrl, "_blank");
    if (!win) {
      doc.save(`BOM_360_${detail.bomCode || "CostSheet"}.pdf`);
    }
  };

  return (
    <div className="w-full pb-4">
      <div className="global-tran-tab-div-ui !mt-0">
        <div className="global-tran-tab-nav-ui">
          <h2 className="global-tran-tab-padding-ui global-tran-tab-text_active-ui inline-flex items-center gap-2">
            <FontAwesomeIcon icon={faLayerGroup} /> BOM 360° Inquiry
          </h2>
        </div>

        {/* Segmented Status Tabs & Styled Filter Dropdowns */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-900">
          {/* Segmented Control */}
          <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-slate-100 p-1 ring-1 ring-slate-200/80 dark:bg-slate-800/90 dark:ring-slate-700">
            {[
              { key: "ALL", label: "All BOMs", count: counts.total, dot: "bg-blue-500", activeRing: "text-blue-700 dark:text-blue-300" },
              { key: "Complete", label: "Complete", count: counts.complete, dot: "bg-emerald-500", activeRing: "text-emerald-700 dark:text-emerald-300" },
              { key: "Missing FOH", label: "Missing FOH", count: counts.missingFoh, dot: "bg-amber-500", activeRing: "text-amber-700 dark:text-amber-300" },
              { key: "Missing Process", label: "Missing Process", count: counts.missingProcess, dot: "bg-rose-500", activeRing: "text-rose-700 dark:text-rose-300" },
            ].map((chip) => {
              const active = statusFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setStatusFilter(chip.key)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-all ${
                    active
                      ? `bg-white font-semibold shadow-xs ring-1 ring-slate-200/90 dark:bg-slate-900 dark:ring-slate-700 ${chip.activeRing}`
                      : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${chip.dot}`} />
                  <span>{chip.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10.5px] font-semibold tabular-nums ${
                      active
                        ? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        : "bg-slate-200/70 text-slate-500 dark:bg-slate-700/80 dark:text-slate-400"
                    }`}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Styled Filter Dropdowns */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Work Center Select */}
            <div className="relative">
              <FontAwesomeIcon
                icon={faIndustry}
                className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400"
              />
              <select
                value={wcFilter}
                onChange={(e) => setWcFilter(e.target.value)}
                aria-label="Filter by Work Center"
                className="h-8 max-w-[260px] cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white pl-7 pr-7 text-[12px] font-medium text-slate-700 shadow-2xs transition hover:border-slate-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600"
              >
                <option value="ALL">All Work Centers ({workCenterOptions.length})</option>
                {workCenterOptions.map(([code, name]) => (
                  <option key={code} value={code}>
                    {code} — {name}
                  </option>
                ))}
              </select>
              <FontAwesomeIcon
                icon={faChevronDown}
                className="pointer-events-none absolute right-2.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 text-slate-400"
              />
            </div>

            {/* Active Status Select */}
            <div className="relative">
              <FontAwesomeIcon
                icon={faFilter}
                className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400"
              />
              <select
                value={activeFilter}
                onChange={(e) => setActiveFilter(e.target.value)}
                aria-label="Filter by Active Status"
                className="h-8 cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white pl-7 pr-7 text-[12px] font-medium text-slate-700 shadow-2xs transition hover:border-slate-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600"
              >
                <option value="ALL">Status: All</option>
                <option value="Y">Active Only (Y)</option>
                <option value="N">Inactive Only (N)</option>
              </select>
              <FontAwesomeIcon
                icon={faChevronDown}
                className="pointer-events-none absolute right-2.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 text-slate-400"
              />
            </div>

            {/* Clear Filters button when any filter is active */}
            {(statusFilter !== "ALL" || wcFilter !== "ALL" || activeFilter !== "ALL") && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("ALL");
                  setWcFilter("ALL");
                  setActiveFilter("ALL");
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                title="Reset filters"
              >
                <FontAwesomeIcon icon={faRotateLeft} className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Main Summary Grid */}
        <div className="min-w-0 rounded-b-xl border border-t-0 border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <SearchGlobalReferenceTable
            docType="BOM 360° Inquiry"
            columns={columns}
            data={filteredRows}
            itemsPerPage={100}
            showFilters
            showEmptyPagination
            adaptiveHeight
            autoFillGrid={false}
            className="[&_.global-tran-table-main-sub-div-ui]:!max-h-none [&_.global-tran-table-main-sub-div-ui]:!overflow-visible"
            onRowDoubleClick={(row) => onInspectBOM?.(row)}
          />
        </div>
      </div>

      
      {(detail || isDetailLoading) &&
        createPortal(
          <div
            className={`fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] transition-all ${
              isMaximized ? "p-1 sm:p-1.5" : "p-3 sm:p-5"
            }`}
            onClick={() => !isDetailLoading && onCloseDetail?.()}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="BOM 360° Details"
              className={`flex min-h-0 flex-col overflow-hidden border border-slate-200/90 bg-white font-sans shadow-2xl transition-all duration-200 dark:border-slate-700 dark:bg-slate-900 ${
                isMaximized
                  ? "h-[98dvh] w-[99vw] max-w-none rounded-lg"
                  : "h-[88dvh] w-full max-w-[1320px] rounded-xl"
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Compact 2-Row Modal Header (double-click to maximize/restore) */}
              <div
                onDoubleClick={() => setIsMaximized((prev) => !prev)}
                className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-4 py-2.5 select-none dark:border-slate-700 dark:bg-slate-800/90"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-blue-700 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white">
                      {detail?.bomCode || "Loading..."}
                    </span>
                    <h2 className="truncate text-[14px] font-semibold text-slate-900 dark:text-slate-100">
                      {detail ? `${detail.itemCode} — ${detail.itemDescription}` : "Loading BOM 360° Details..."}
                    </h2>
                    {detail && (() => {
                      const st =
                        detail.bomProcessId && detail.fohStandardId
                          ? "Complete"
                          : !detail.bomProcessId
                            ? "Missing Process"
                            : "Missing FOH";
                      const dotColor =
                        st === "Complete"
                          ? "bg-emerald-500"
                          : st === "Missing FOH"
                            ? "bg-amber-500"
                            : "bg-rose-500";
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(
                            st
                          )}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                          {st}
                        </span>
                      );
                    })()}
                  </div>
                  {detail && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <FontAwesomeIcon icon={faIndustry} className="h-3 w-3 text-slate-400" />
                        <strong className="font-medium text-slate-700 dark:text-slate-200">
                          {detail.wcCode || "-"}
                        </strong>
                        {detail.wcName ? <span>({detail.wcName})</span> : null}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600">•</span>
                      <span>BOM: <strong className="font-medium text-slate-700 dark:text-slate-300">{detail.bomDate || "-"}</strong></span>
                      <span className="text-slate-300 dark:text-slate-600">•</span>
                      <span>Process: <strong className="font-medium text-slate-700 dark:text-slate-300">{detail.processDate || "-"}</strong></span>
                      <span className="text-slate-300 dark:text-slate-600">•</span>
                      <span>FOH: <strong className="font-medium text-slate-700 dark:text-slate-300">{detail.fohDate || "-"}</strong></span>
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsMaximized((prev) => !prev)}
                    aria-label={isMaximized ? "Restore modal size" : "Maximize modal"}
                    title={isMaximized ? "Restore" : "Maximize"}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <FontAwesomeIcon icon={isMaximized ? faCompress : faExpand} className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isDetailLoading}
                    onClick={() => onCloseDetail?.()}
                    aria-label="Close"
                    title="Close (Esc)"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <FontAwesomeIcon icon={faXmark} className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {isDetailLoading ? (
                <div className="flex min-h-48 flex-1 items-center justify-center">
                  <LoadingSpinner />
                </div>
              ) : (
                <>
                  {/* Unified Segmented KPI Strip */}
                  <div className="grid shrink-0 grid-cols-2 divide-y divide-slate-200 border-b border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0 xl:grid-cols-8 dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-900">
                    {[
                      { label: "Batch Qty", value: `${fmtNum(detail?.quantity, 2)} ${detail?.uom || ""}` },
                      { label: "WC Runtime", value: `${fmtNum(detail?.estRuntime, 2)} min` },
                      { label: "Components", value: String((detail?.components || []).length) },
                      { label: "Process Steps", value: String(detailProcesses.length) },
                      { label: "Total Cycle", value: `${fmtNum(detailTotals.totalCycle, 2)} hrs` },
                      { label: "WC Std DL / FOH", value: `${fmtNum(detail?.stdLabor, 2)} / ${fmtNum(detail?.stdOverhead, 2)}`, costTone: true },
                      { label: "Total Labor Cost", value: fmtNum(detailTotals.totalLabor, 2), costTone: true, highlight: true },
                      { label: "Labor / Unit", value: fmtNum(detailTotals.laborPerUnit, 4), costTone: true, highlight: true },
                    ].map((kpi) => (
                      <div
                        key={kpi.label}
                        className={`px-3 py-2 ${
                          kpi.costTone
                            ? "bg-blue-50/50 dark:bg-blue-950/25"
                            : "bg-white dark:bg-slate-900"
                        }`}
                      >
                        <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          {kpi.label}
                        </div>
                        <div
                          className={`mt-0.5 text-[13px] font-semibold tabular-nums ${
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

                  {/* 3-Column Synced Flow Body (independent internal scroll per panel) */}
                  <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto bg-slate-50/70 p-3 xl:grid-cols-12 xl:overflow-hidden dark:bg-slate-950/40">
                    {/* Column 1: 1. Materials */}
                    <section className="flex min-h-[280px] min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs xl:col-span-4 xl:min-h-0 dark:border-slate-700 dark:bg-slate-900">
                      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-3 dark:border-slate-700 dark:bg-slate-800/70">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                          <FontAwesomeIcon icon={faBoxesStacked} className="h-3.5 w-3.5 text-blue-600" />
                          <span>1. Materials ({(detail?.components || []).length})</span>
                        </div>
                        <div className="relative w-36">
                          <FontAwesomeIcon
                            icon={faMagnifyingGlass}
                            className="pointer-events-none absolute left-2 top-1/2 h-2.5 w-2.5 -translate-y-1/2 text-slate-400"
                          />
                          <input
                            type="text"
                            value={componentSearch}
                            onChange={(e) => setComponentSearch(e.target.value)}
                            placeholder="Filter..."
                            className="w-full rounded-md border border-slate-200 bg-white py-0.5 pl-6 pr-2 text-[11.5px] text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          />
                        </div>
                      </div>
                      <div className="min-h-0 flex-1 overflow-y-auto">
                        {detailComponents.length === 0 ? (
                          <div className="flex h-full items-center justify-center p-6 text-xs text-slate-400">
                            No BOM components recorded.
                          </div>
                        ) : (
                          <table className="w-full text-left text-xs">
                            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                              <tr>
                                <th className="w-8 px-2.5 py-1.5">#</th>
                                <th className="px-2 py-1.5">Item</th>
                                <th className="px-2 py-1.5 text-right">Qty</th>
                                <th className="w-12 px-2.5 py-1.5">UOM</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {detailComponents.map((c) => (
                                <tr key={`${c.lineNo}-${c.itemCode}`} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                                  <td className="px-2.5 py-1.5 text-[11px] tabular-nums text-slate-400">{c.lineNo}</td>
                                  <td className="px-2 py-1.5">
                                    <div className="text-[12px] font-semibold leading-tight text-slate-800 dark:text-slate-100">
                                      {c.itemDescription || c.itemCode}
                                    </div>
                                    <div className="text-[10.5px] leading-tight text-slate-400 dark:text-slate-500">
                                      {c.itemCode}
                                    </div>
                                  </td>
                                  <td className="px-2 py-1.5 text-right text-[12px] font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                                    {fmtNum(c.qtyNeeded, 2)}
                                  </td>
                                  <td className="px-2.5 py-1.5 text-[11px] font-medium text-slate-500">{c.uom}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </section>

                    {/* Column 2: 2. Process Flow */}
                    <section className="flex min-h-[280px] min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs xl:col-span-4 xl:min-h-0 dark:border-slate-700 dark:bg-slate-900">
                      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-3 dark:border-slate-700 dark:bg-slate-800/70">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                          <FontAwesomeIcon icon={faGears} className="h-3.5 w-3.5 text-indigo-600" />
                          <span>2. Process Flow ({detailProcesses.length})</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedStepLine(null)}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                            selectedStepLine === null
                              ? "bg-blue-600 text-white"
                              : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
                          }`}
                        >
                          All Steps
                        </button>
                      </div>
                      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2.5">
                        {detailProcesses.length === 0 ? (
                          <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-amber-300 bg-amber-50/50 p-6 text-center text-xs text-amber-700 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
                            <FontAwesomeIcon icon={faExclamationTriangle} className="h-5 w-5" />
                            <span>No BOM Process routing configured for this BOM yet.</span>
                          </div>
                        ) : (
                          detailProcesses.map((p) => {
                            const isSelected = Number(selectedStepLine) === Number(p.lineNo);
                            const isBottleneck =
                              detailTotals.maxCycle > 0 && Number(p.cycleTime || 0) === detailTotals.maxCycle;
                            return (
                              <button
                                key={`${p.lineNo}-${p.processCode}`}
                                type="button"
                                onClick={() => setSelectedStepLine(isSelected ? null : p.lineNo)}
                                className={`w-full rounded-md border px-2.5 py-2 text-left transition ${
                                  isSelected
                                    ? "border-blue-300 border-l-4 border-l-blue-600 bg-blue-50/60 dark:border-blue-700 dark:border-l-blue-400 dark:bg-blue-950/35"
                                    : "border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/80 dark:border-slate-700/80 dark:bg-slate-900 dark:hover:bg-slate-800/60"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex min-w-0 items-center gap-2">
                                    <span
                                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums ${
                                        isSelected
                                          ? "bg-blue-600 text-white"
                                          : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                                      }`}
                                    >
                                      {p.lineNo}
                                    </span>
                                    <span className="truncate text-[12px] font-semibold text-slate-800 dark:text-slate-100">
                                      {p.processName || p.processCode}
                                    </span>
                                    {isBottleneck && (
                                      <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.2 text-[9.5px] font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                        Peak
                                      </span>
                                    )}
                                  </div>
                                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                    <FontAwesomeIcon icon={faClock} className="h-2.5 w-2.5 text-slate-400" />
                                    {fmtNum(p.cycleTime, 2)} hr
                                  </span>
                                </div>
                                <div className="mt-1 flex items-center justify-between gap-2 pl-7 text-[11px] text-slate-500 dark:text-slate-400">
                                  <span className="truncate tabular-nums">
                                    {p.processCode} • {fmtNum(p.stepHeadCount, 0)} HC • {fmtNum(p.standardHourlyRate, 2)}/hr
                                  </span>
                                  <span className="shrink-0 font-semibold tabular-nums text-blue-700 dark:text-blue-300">
                                    {fmtNum(p.stepLaborCost, 2)}
                                  </span>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </section>

                    {/* Column 3: 3. FOH Labor Crew */}
                    <section className="flex min-h-[280px] min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs xl:col-span-4 xl:min-h-0 dark:border-slate-700 dark:bg-slate-900">
                      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-3 dark:border-slate-700 dark:bg-slate-800/70">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                          <FontAwesomeIcon icon={faUsers} className="h-3.5 w-3.5 text-emerald-600" />
                          <span>3. FOH Labor Crew</span>
                        </div>
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-900/30 dark:text-emerald-300 dark:ring-emerald-800">
                          {selectedStepLine === null ? "All Steps" : `Step #${selectedStepLine}`}
                        </span>
                      </div>
                      <div className="min-h-0 flex-1 overflow-y-auto">
                        {detailCrew.length === 0 ? (
                          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-slate-400">
                            <FontAwesomeIcon icon={faCheckCircle} className="h-5 w-5 text-slate-300" />
                            <span>
                              {detail?.fohStandardId
                                ? "No labor crew entries for the selected step."
                                : "No FOH Labor Standard setup configured for this BOM yet."}
                            </span>
                          </div>
                        ) : (
                          <table className="w-full text-left text-xs">
                            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                              <tr>
                                {selectedStepLine === null && <th className="w-10 px-2 py-1.5">Step</th>}
                                <th className="px-2.5 py-1.5">Position / RC</th>
                                <th className="w-10 px-1.5 py-1.5 text-right">HC</th>
                                <th className="w-16 px-1.5 py-1.5 text-right">Rate</th>
                                <th className="w-20 px-2.5 py-1.5 text-right">Cost</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {detailCrew.map((l) => {
                                const sharePct =
                                  detailTotals.selectedLabor > 0
                                    ? Math.min(100, Math.round((Number(l.totalLaborCost || 0) / detailTotals.selectedLabor) * 100))
                                    : 0;
                                return (
                                  <tr
                                    key={`${l.processLineNo}-${l.lineNo}-${l.designationCode}`}
                                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                                  >
                                    {selectedStepLine === null && (
                                      <td className="px-2 py-2 text-[11px] font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                                        #{l.processLineNo}
                                      </td>
                                    )}
                                    <td className="px-2.5 py-1.5">
                                      <div className="text-[12px] font-medium leading-tight text-slate-800 dark:text-slate-100">
                                        {l.designation || l.designationCode}
                                      </div>
                                      <div className="mt-0.5 flex items-center gap-2 text-[10.5px] leading-tight text-slate-400">
                                        <span className="truncate">
                                          {l.rcCode} {l.department ? `• ${l.department}` : ""}
                                        </span>
                                      </div>
                                      <div
                                        className="mt-0.5 flex items-center gap-1.5 leading-none"
                                        title={`${sharePct}% of ${selectedStepLine === null ? "total" : `Step #${selectedStepLine}`} labor cost`}
                                      >
                                        <div className="h-1 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                          <div
                                            className="h-full rounded-full bg-emerald-500/80"
                                            style={{ width: `${sharePct}%` }}
                                          />
                                        </div>
                                        <span className="text-[10px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
                                          {sharePct}%
                                        </span>
                                      </div>
                                    </td>
                                    <td className="px-1.5 py-1.5 text-right text-[12px] tabular-nums text-slate-700 dark:text-slate-200">
                                      {fmtNum(l.headCount, 0)}
                                    </td>
                                    <td className="px-1.5 py-1.5 text-right text-[12px] tabular-nums text-slate-600 dark:text-slate-300">
                                      {fmtNum(l.manHourRate, 2)}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-right text-[12px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                                      {fmtNum(l.totalLaborCost, 2)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        )}
                      </div>
                      {/* Anchored Totals Bar */}
                      <div className="mt-auto shrink-0 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/80">
                        <div className="flex items-center justify-between">
                          <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
                            {selectedStepLine === null ? "Total Crew / Labor" : `Step #${selectedStepLine} Subtotal`}
                          </span>
                          <span className="text-[12.5px] font-bold tabular-nums text-slate-900 dark:text-slate-100">
                            {fmtNum(detailTotals.selectedHc, 0)} HC • {fmtNum(detailTotals.selectedLabor, 2)}
                          </span>
                        </div>
                        {selectedStepLine !== null && (
                          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>All Steps Grand Total</span>
                            <span className="font-semibold tabular-nums text-blue-700 dark:text-blue-300">
                              {fmtNum(detailTotals.totalHc, 0)} HC • {fmtNum(detailTotals.totalLabor, 2)}
                            </span>
                          </div>
                        )}
                      </div>
                    </section>
                  </div>

                  {/* Compact Modal Footer */}
                  <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-2.5 dark:border-slate-700 dark:bg-slate-900">
                    <div className="text-[11.5px] text-slate-500 dark:text-slate-400">
                      {(detail?.components || []).length} materials • {detailProcesses.length} process steps •{" "}
                      {selectedStepLine === null ? "Viewing all steps" : `Filtered to Step #${selectedStepLine}`}
                    </div>
                    <div className="flex items-center gap-2">
                      {detail?.fohStandardId && onOpenFOHStandard && (
                        <button
                          type="button"
                          onClick={() => onOpenFOHStandard(detail)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                        >
                          <FontAwesomeIcon icon={faSliders} className="h-3.5 w-3.5" />
                          Open in FOH Standard
                        </button>
                      )}
                      {detail && (
                        <button
                          type="button"
                          onClick={handlePrintPDF}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <FontAwesomeIcon icon={faPrint} className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                          Print PDF
                        </button>
                      )}
                    </div>
                  </footer>
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default FOHBOM360Inquiry;
