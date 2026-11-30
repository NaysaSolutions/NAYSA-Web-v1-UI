import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faDownload,
  faEraser,
  faSearch,
  faSort,
  faTimes,
} from "@fortawesome/free-solid-svg-icons";
import {
  CheckSquare,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Loader2,
} from "lucide-react";
import { useSwalErrorAlert } from "@/NAYSA Cloud/Global/behavior.jsx";

const bomKey = (row) => row.bomId || row.bomCode;
const number = (value) => Number(value || 0);

const sheetDefinitions = [
  ["BOM Details", ["BOM Code", "Item Code", "Item Description", "Work Center Code", "Work Center Name", "Batch Quantity", "UOM", "BOM Date", "Process Effectivity Date", "FOH Effectivity Date", "Setup Status", "WC Runtime", "WC Standard Labor", "WC Standard Overhead", "Components", "Process Steps", "Total Cycle Time", "Head Count", "Total Labor Cost", "Labor Cost per Unit"]],
  ["Materials", ["BOM Code", "Line", "Inventory Type", "Item Code", "Item Description", "Quantity Needed", "UOM"]],
  ["Process Routing", ["BOM Code", "Line", "Process Code", "Process Name", "Cycle Time", "Standard Hourly Rate", "Head Count", "Labor Cost"]],
  ["Labor Details", ["BOM Code", "Process Line", "Process Code", "Process Name", "Line", "Department Code", "Department", "Designation Code", "Designation", "Head Count", "Cycle Time", "Man-hour Rate", "Total Labor Cost"]],
];

export async function buildBOM360ExcelBuffer(ExcelJS, details) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "NAYSA Financials Cloud";
  workbook.created = new Date();

  const thinBorder = {
    top: { style: "thin", color: { argb: "FFE2E8F0" } },
    left: { style: "thin", color: { argb: "FFE2E8F0" } },
    bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
    right: { style: "thin", color: { argb: "FFE2E8F0" } },
  };
  const numFmt2 = "#,##0.00";
  const numFmt4 = "#,##0.0000";
  const numFmt0 = "#,##0";

  /* --------------------------------------------------------------------------
     TAB 1: BOM Summary (Custom Modal-Style Grouped Report — No AutoFilter)
  -------------------------------------------------------------------------- */
  const summaryWs = workbook.addWorksheet("BOM Summary", {
    views: [{ showGridLines: true }],
  });
  summaryWs.columns = [
    { width: 10 }, // A: # / Step
    { width: 20 }, // B: Code / Process Code
    { width: 34 }, // C: Description / Process Name
    { width: 24 }, // D: Inv Type / Department / RC
    { width: 24 }, // E: Position / Qty
    { width: 14 }, // F: UOM / HC
    { width: 16 }, // G: Cycle Hr / Scrap %
    { width: 16 }, // H: Rate / Hr
    { width: 18 }, // I: Labor Cost
    { width: 14 }, // J: Share % / Status
  ];

  // Report title banner
  summaryWs.mergeCells("A1:J1");
  const titleCell = summaryWs.getCell("A1");
  titleCell.value = `BOM 360° SUMMARY REPORT  (${details.length} BOM${details.length === 1 ? "" : "s"})`;
  titleCell.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  summaryWs.getRow(1).height = 28;

  summaryWs.mergeCells("A2:J2");
  const subCell = summaryWs.getCell("A2");
  subCell.value = `Generated: ${new Date().toLocaleString("en-US")}  •  NAYSA Financials Cloud`;
  subCell.font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF475569" } };
  subCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
  subCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  summaryWs.getRow(2).height = 18;

  let r = 4; // Start first BOM group on row 4

  for (const bom of details) {
    const components = Array.isArray(bom.components) ? bom.components : [];
    const processes = Array.isArray(bom.processes) ? bom.processes : [];
    const laborCrew = Array.isArray(bom.laborCrew) ? bom.laborCrew : [];
    const totalLabor = laborCrew.reduce((sum, row) => sum + number(row.totalLaborCost), 0);
    const totalHc = laborCrew.reduce((sum, row) => sum + number(row.headCount), 0);
    const totalCycle = processes.reduce((sum, row) => sum + number(row.cycleTime), 0);
    const maxCycle = processes.reduce((m, row) => Math.max(m, number(row.cycleTime)), 0);
    const quantity = number(bom.quantity);
    const laborPerUnit = quantity > 0 ? totalLabor / quantity : 0;
    const status = !bom.bomProcessId ? "Missing Process" : bom.fohStandardId ? "Complete" : "Missing FOH";

    // BOM Group Header Banner
    summaryWs.mergeCells(`A${r}:H${r}`);
    const bomHdr = summaryWs.getCell(`A${r}`);
    bomHdr.value = `[${bom.bomCode || ""}]  ${bom.itemCode || ""} — ${bom.itemDescription || ""}`;
    bomHdr.font = { name: "Calibri", size: 11.5, bold: true, color: { argb: "FF1E3A8A" } };
    bomHdr.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBEAFE" } };
    bomHdr.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

    summaryWs.mergeCells(`I${r}:J${r}`);
    const stCell = summaryWs.getCell(`I${r}`);
    stCell.value = `Status: ${status}`;
    stCell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: status === "Complete" ? "FF047857" : status === "Missing FOH" ? "FFB45309" : "FFBE123C" },
    };
    stCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: status === "Complete" ? "FFD1FAE5" : status === "Missing FOH" ? "FFFEF3C7" : "FFFFE4E6" },
    };
    stCell.alignment = { vertical: "middle", horizontal: "center" };
    summaryWs.getRow(r).height = 22;
    for (let c = 1; c <= 10; c++) summaryWs.getRow(r).getCell(c).border = thinBorder;
    r++;

    // KPI Labels Row
    const kpiLabels = [
      "Work Center", "BOM Date", "Process Eff.", "FOH Eff.", "Batch Qty",
      "WC Runtime", "WC Std DL / FOH", "Total Cycle", "Total Labor Cost", "Labor / Unit",
    ];
    const kpiVals = [
      `${bom.wcCode || "-"}${bom.wcName ? ` (${bom.wcName})` : ""}`,
      bom.bomDate || "-",
      bom.processDate || "-",
      bom.fohDate || "-",
      `${quantity.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${bom.uom || ""}`,
      `${number(bom.estRuntime).toFixed(2)} min`,
      `${number(bom.stdLabor).toFixed(2)} / ${number(bom.stdOverhead).toFixed(2)}`,
      `${totalCycle.toFixed(2)} hrs`,
      totalLabor,
      laborPerUnit,
    ];

    const lblRow = summaryWs.getRow(r);
    lblRow.height = 16;
    kpiLabels.forEach((lbl, idx) => {
      const cell = lblRow.getCell(idx + 1);
      cell.value = lbl;
      cell.font = { name: "Calibri", size: 8.5, bold: true, color: { argb: "FF64748B" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx >= 7 ? "FFEFF6FF" : "FFF8FAFC" } };
      cell.alignment = { vertical: "middle", horizontal: idx >= 7 ? "right" : "left" };
      cell.border = thinBorder;
    });
    r++;

    const valRow = summaryWs.getRow(r);
    valRow.height = 19;
    kpiVals.forEach((val, idx) => {
      const cell = valRow.getCell(idx + 1);
      cell.value = val;
      cell.font = {
        name: "Calibri",
        size: 10,
        bold: true,
        color: { argb: idx >= 8 ? "FF1D4ED8" : "FF0F172A" },
      };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx >= 7 ? "FFEFF6FF" : "FFFFFFFF" } };
      cell.alignment = { vertical: "middle", horizontal: idx >= 7 ? "right" : "left" };
      if (idx === 8) cell.numFmt = numFmt2;
      if (idx === 9) cell.numFmt = numFmt4;
      cell.border = thinBorder;
    });
    r++;

    // Section 1: Materials
    summaryWs.mergeCells(`A${r}:J${r}`);
    const sec1 = summaryWs.getCell(`A${r}`);
    sec1.value = `1. Materials (${components.length})`;
    sec1.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF1E40AF" } };
    sec1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
    summaryWs.getRow(r).height = 18;
    r++;

    const matHdr = summaryWs.getRow(r);
    matHdr.height = 17;
    ["#", "Item Code", "Item Description", "Inv Type", "Qty Needed", "UOM", "Scrap %"].forEach((h, i) => {
      const cell = matHdr.getCell(i + 1);
      cell.value = h;
      cell.font = { name: "Calibri", size: 9, bold: true, color: { argb: "FF475569" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      cell.alignment = { horizontal: i === 0 || i === 5 ? "center" : i === 4 || i === 6 ? "right" : "left" };
      cell.border = thinBorder;
    });
    r++;

    if (!components.length) {
      summaryWs.mergeCells(`A${r}:G${r}`);
      summaryWs.getCell(`A${r}`).value = "No BOM components recorded.";
      summaryWs.getCell(`A${r}`).font = { name: "Calibri", size: 9, italic: true, color: { argb: "FF94A3B8" } };
      r++;
    } else {
      for (const c of components) {
        const row = summaryWs.getRow(r);
        row.height = 17;
        const vals = [c.lineNo, c.itemCode, c.itemDescription, c.invType, number(c.qtyNeeded), c.uom, number(c.scrapRate)];
        vals.forEach((v, i) => {
          const cell = row.getCell(i + 1);
          cell.value = v;
          cell.font = { name: "Calibri", size: 9.5, bold: i === 2 || i === 4, color: { argb: "FF1E293B" } };
          cell.alignment = { horizontal: i === 0 || i === 5 ? "center" : i === 4 || i === 6 ? "right" : "left" };
          if (i === 4 || i === 6) cell.numFmt = numFmt2;
          cell.border = thinBorder;
        });
        r++;
      }
    }

    // Section 2: Process Flow
    summaryWs.mergeCells(`A${r}:J${r}`);
    const sec2 = summaryWs.getCell(`A${r}`);
    sec2.value = `2. Process Flow (${processes.length})`;
    sec2.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF3730A3" } };
    sec2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
    summaryWs.getRow(r).height = 18;
    r++;

    const procHdr = summaryWs.getRow(r);
    procHdr.height = 17;
    ["Step", "Process Code", "Process Name", "Note", "Cycle Time (Hr)", "Headcount", "Std Hourly Rate", "Step Labor Cost"].forEach((h, i) => {
      const cell = procHdr.getCell(i + 1);
      cell.value = h;
      cell.font = { name: "Calibri", size: 9, bold: true, color: { argb: "FF475569" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      cell.alignment = { horizontal: i === 0 ? "center" : i >= 4 ? "right" : "left" };
      cell.border = thinBorder;
    });
    r++;

    if (!processes.length) {
      summaryWs.mergeCells(`A${r}:H${r}`);
      summaryWs.getCell(`A${r}`).value = "No BOM Process routing configured.";
      summaryWs.getCell(`A${r}`).font = { name: "Calibri", size: 9, italic: true, color: { argb: "FF94A3B8" } };
      r++;
    } else {
      for (const p of processes) {
        const isPeak = maxCycle > 0 && number(p.cycleTime) === maxCycle;
        const row = summaryWs.getRow(r);
        row.height = 17;
        const vals = [
          p.lineNo, p.processCode, p.processName, isPeak ? "Peak" : "",
          number(p.cycleTime), number(p.stepHeadCount), number(p.standardHourlyRate), number(p.stepLaborCost),
        ];
        vals.forEach((v, i) => {
          const cell = row.getCell(i + 1);
          cell.value = v;
          cell.font = {
            name: "Calibri",
            size: 9.5,
            bold: i === 2 || i === 7 || (i === 3 && isPeak),
            color: { argb: i === 7 ? "FF1D4ED8" : i === 3 && isPeak ? "FFB45309" : "FF1E293B" },
          };
          cell.alignment = { horizontal: i === 0 || i === 3 ? "center" : i >= 4 ? "right" : "left" };
          if (i === 4 || i === 6 || i === 7) cell.numFmt = numFmt2;
          if (i === 5) cell.numFmt = numFmt0;
          cell.border = thinBorder;
        });
        r++;
      }
    }

    // Section 3: FOH Labor Crew
    summaryWs.mergeCells(`A${r}:J${r}`);
    const sec3 = summaryWs.getCell(`A${r}`);
    sec3.value = `3. FOH Labor Crew (${laborCrew.length})`;
    sec3.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF047857" } };
    sec3.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFECFDF5" } };
    summaryWs.getRow(r).height = 18;
    r++;

    const crewHdr = summaryWs.getRow(r);
    crewHdr.height = 17;
    ["Step", "Process Code", "Process Name", "Department / RC", "Position", "HC", "Cycle (Hr)", "Man-Hr Rate", "Labor Cost", "Share %"].forEach((h, i) => {
      const cell = crewHdr.getCell(i + 1);
      cell.value = h;
      cell.font = { name: "Calibri", size: 9, bold: true, color: { argb: "FF065F46" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0FDF4" } };
      cell.alignment = { horizontal: i === 0 ? "center" : i >= 5 ? "right" : "left" };
      cell.border = thinBorder;
    });
    r++;

    if (!laborCrew.length) {
      summaryWs.mergeCells(`A${r}:J${r}`);
      summaryWs.getCell(`A${r}`).value = "No FOH Labor Standard crew entries recorded.";
      summaryWs.getCell(`A${r}`).font = { name: "Calibri", size: 9, italic: true, color: { argb: "FF94A3B8" } };
      r++;
    } else {
      for (const l of laborCrew) {
        const share = totalLabor > 0 ? number(l.totalLaborCost) / totalLabor : 0;
        const row = summaryWs.getRow(r);
        row.height = 17;
        const vals = [
          l.processLineNo, l.processCode, l.processName,
          `${l.rcCode || ""}${l.department ? ` - ${l.department}` : ""}`,
          l.designation || l.designationCode,
          number(l.headCount), number(l.cycleTime), number(l.manHourRate), number(l.totalLaborCost), share,
        ];
        vals.forEach((v, i) => {
          const cell = row.getCell(i + 1);
          cell.value = v;
          cell.font = { name: "Calibri", size: 9.5, bold: i === 4 || i === 8, color: { argb: "FF1E293B" } };
          cell.alignment = { horizontal: i === 0 ? "center" : i >= 5 ? "right" : "left" };
          if (i === 5) cell.numFmt = numFmt0;
          if (i === 6 || i === 7 || i === 8) cell.numFmt = numFmt2;
          if (i === 9) cell.numFmt = "0%";
          cell.border = thinBorder;
        });
        r++;
      }

      // BOM Labor Total Footer Row
      const totRow = summaryWs.getRow(r);
      totRow.height = 19;
      summaryWs.mergeCells(`A${r}:E${r}`);
      totRow.getCell(1).value = `BOM TOTAL (${bom.bomCode})  •  Labor / Unit: ${laborPerUnit.toFixed(4)}`;
      totRow.getCell(6).value = totalHc;
      totRow.getCell(7).value = totalCycle;
      totRow.getCell(9).value = totalLabor;
      totRow.getCell(10).value = 1;
      for (let c = 1; c <= 10; c++) {
        const cell = totRow.getCell(c);
        cell.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF1E3A8A" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF6FF" } };
        cell.alignment = { horizontal: c >= 6 ? "right" : "left", vertical: "middle" };
        cell.border = thinBorder;
      }
      totRow.getCell(6).numFmt = numFmt0;
      totRow.getCell(7).numFmt = numFmt2;
      totRow.getCell(9).numFmt = numFmt2;
      totRow.getCell(10).numFmt = "0%";
      r++;
    }

    // 2 blank separator rows before next BOM Group
    r += 2;
  }

  /* --------------------------------------------------------------------------
     TABS 2-5: Filterable Raw Data Sheets (BOM Details, Materials, Routing, Labor)
  -------------------------------------------------------------------------- */
  const rawArrays = sheetDefinitions.map(([, columns]) => [columns]);
  const [headers, materials, routing, labor] = rawArrays;

  for (const bom of details) {
    const components = Array.isArray(bom.components) ? bom.components : [];
    const processes = Array.isArray(bom.processes) ? bom.processes : [];
    const laborCrew = Array.isArray(bom.laborCrew) ? bom.laborCrew : [];
    const cost = laborCrew.reduce((sum, row) => sum + number(row.totalLaborCost), 0);
    const headCount = laborCrew.reduce((sum, row) => sum + number(row.headCount), 0);
    const cycle = processes.reduce((sum, row) => sum + number(row.cycleTime), 0);
    const quantity = number(bom.quantity);
    const status = !bom.bomProcessId ? "Missing Process" : bom.fohStandardId ? "Complete" : "Missing FOH";

    headers.push([
      bom.bomCode, bom.itemCode, bom.itemDescription, bom.wcCode, bom.wcName, quantity,
      bom.uom, bom.bomDate, bom.processDate, bom.fohDate, status, number(bom.estRuntime),
      number(bom.stdLabor), number(bom.stdOverhead), components.length, processes.length,
      cycle, headCount, cost, quantity > 0 ? cost / quantity : 0,
    ]);
    for (const row of components) {
      materials.push([bom.bomCode, row.lineNo, row.invType, row.itemCode, row.itemDescription, number(row.qtyNeeded), row.uom]);
    }
    for (const row of processes) {
      routing.push([
        bom.bomCode, row.lineNo, row.processCode, row.processName, number(row.cycleTime),
        number(row.standardHourlyRate), number(row.stepHeadCount), number(row.stepLaborCost),
      ]);
    }
    for (const row of laborCrew) {
      labor.push([
        bom.bomCode, row.processLineNo, row.processCode, row.processName, row.lineNo,
        row.rcCode, row.department, row.designationCode, row.designation, number(row.headCount),
        number(row.cycleTime), number(row.manHourRate), number(row.totalLaborCost),
      ]);
    }
  }

  rawArrays.forEach((sheetRows, index) => {
    const ws = workbook.addWorksheet(sheetDefinitions[index][0]);
    ws.addRows(sheetRows);
    const hdrRow = ws.getRow(1);
    hdrRow.height = 20;
    hdrRow.eachCell((cell) => {
      cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF1E3A8A" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBEAFE" } };
      cell.border = thinBorder;
    });
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: sheetRows.length, column: sheetRows[0].length },
    };
    ws.columns = sheetRows[0].map((heading, column) => ({
      width: Math.max(
        heading.length + 3,
        ...sheetRows.slice(1, 100).map((row) => Math.min(44, String(row[column] ?? "").length + 3))
      ),
    }));
  });

  return workbook.xlsx.writeBuffer();
}

export function buildBOM360Workbook(XLSX, details) {
  const [headers, materials, routing, labor] = sheetDefinitions.map(([, columns]) => [columns]);
  for (const bom of details) {
    const { bomCode, components, processes, laborCrew } = bom;
    const cost = laborCrew.reduce((sum, row) => sum + number(row.totalLaborCost), 0);
    const headCount = laborCrew.reduce((sum, row) => sum + number(row.headCount), 0);
    const cycle = processes.reduce((sum, row) => sum + number(row.cycleTime), 0);
    const quantity = number(bom.quantity);
    const status = !bom.bomProcessId ? "Missing Process" : bom.fohStandardId ? "Complete" : "Missing FOH";
    headers.push([bomCode, bom.itemCode, bom.itemDescription, bom.wcCode, bom.wcName, quantity,
      bom.uom, bom.bomDate, bom.processDate, bom.fohDate, status, number(bom.estRuntime),
      number(bom.stdLabor), number(bom.stdOverhead), components.length, processes.length,
      cycle, headCount, cost, quantity > 0 ? cost / quantity : 0]);
    for (const row of components) {
      materials.push([bomCode, row.lineNo, row.invType, row.itemCode, row.itemDescription, number(row.qtyNeeded), row.uom]);
    }
    for (const row of processes) {
      routing.push([bomCode, row.lineNo, row.processCode, row.processName, number(row.cycleTime),
        number(row.standardHourlyRate), number(row.stepHeadCount), number(row.stepLaborCost)]);
    }
    for (const row of laborCrew) {
      labor.push([bomCode, row.processLineNo, row.processCode, row.processName, row.lineNo,
        row.rcCode, row.department, row.designationCode, row.designation, number(row.headCount),
        number(row.cycleTime), number(row.manHourRate), number(row.totalLaborCost)]);
    }
  }

  const workbook = XLSX.utils.book_new();
  [headers, materials, routing, labor].forEach((rows, index) => {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet["!autofilter"] = { ref: sheet["!ref"] };
    sheet["!cols"] = rows[0].map((heading, column) => ({
      wch: Math.max(heading.length + 2, ...rows.slice(0, 100).map((row) =>
        Math.min(44, String(row[column] ?? "").length + 2))),
    }));
    XLSX.utils.book_append_sheet(workbook, sheet, sheetDefinitions[index][0]);
  });
  return workbook;
}

const statusDotColor = (status) => {
  if (status === "Complete") return "bg-emerald-500";
  if (status === "Missing FOH") return "bg-amber-500";
  return "bg-rose-500";
};

export default function FOHBOM360Export({ rows, loadDetail, disabled }) {
  const menuRef = useRef(null);
  const running = useRef(false);
  const [showSelection, setShowSelection] = useState(false);
  const [filters, setFilters] = useState({ bomCode: "", itemCode: "", itemDescription: "" });
  const [sortConfig, setSortConfig] = useState({ key: "", direction: "asc" });
  const [selected, setSelected] = useState(new Set());
  const [progress, setProgress] = useState(null);
  const [exportError, setExportError] = useState("");

  const hasActiveFilters = Object.values(filters).some((val) => val !== "");
  const resetFilters = () => setFilters({ bomCode: "", itemCode: "", itemDescription: "" });

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
  };

  useEffect(() => {
    if (!showSelection || progress) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setShowSelection(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showSelection, progress]);

  const visible = useMemo(() => {
    let list = rows.filter(
      (row) =>
        String(row.bomCode ?? "").toLowerCase().includes(filters.bomCode.toLowerCase()) &&
        String(row.itemCode ?? "").toLowerCase().includes(filters.itemCode.toLowerCase()) &&
        String(row.itemDescription ?? "").toLowerCase().includes(filters.itemDescription.toLowerCase())
    );
    if (sortConfig.key) {
      list = [...list].sort((a, b) => {
        const aVal = String(a[sortConfig.key] ?? "");
        const bVal = String(b[sortConfig.key] ?? "");
        return sortConfig.direction === "asc"
          ? aVal.localeCompare(bVal, undefined, { numeric: true })
          : bVal.localeCompare(aVal, undefined, { numeric: true });
      });
    }
    return list;
  }, [rows, filters, sortConfig]);

  const chosen = useMemo(() => rows.filter((row) => selected.has(bomKey(row))), [rows, selected]);
  const allVisible = visible.length > 0 && visible.every((row) => selected.has(bomKey(row)));

  const changeSelection = (targets, checked) =>
    setSelected((previous) => {
      const next = new Set(previous);
      for (const row of targets) {
        if (checked) next.add(bomKey(row));
        else next.delete(bomKey(row));
      }
      return next;
    });

  const exportRows = async (targets) => {
    if (running.current || !targets.length) return;
    running.current = true;
    setExportError("");
    let done = 0;
    setProgress({ done, total: targets.length, currentCode: targets[0]?.bomCode || "" });
    try {
      const ExcelJSModule = await import("exceljs");
      const ExcelJS = ExcelJSModule.default || ExcelJSModule;
      const details = [];
      for (let index = 0; index < targets.length; index += 4) {
        const batch = await Promise.allSettled(
          targets.slice(index, index + 4).map(async (row) => {
            try {
              const detail = await loadDetail(row);
              setProgress({ done: ++done, total: targets.length, currentCode: row.bomCode });
              return detail;
            } catch {
              throw new Error("Could not load details for " + row.bomCode + ". Please retry the export.");
            }
          })
        );
        for (const result of batch) {
          if (result.status === "rejected") throw result.reason;
          details.push(result.value);
        }
      }
      const buffer = await buildBOM360ExcelBuffer(ExcelJS, details);
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "BOM_360_Detail.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setShowSelection(false);
    } catch (error) {
      const message = error.message || "Unable to export BOM details.";
      if (showSelection) setExportError(message);
      else useSwalErrorAlert("BOM 360° Export", message);
    } finally {
      setProgress(null);
      running.current = false;
    }
  };

  const progressPct = progress && progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  return (
    <>
      <details
        ref={menuRef}
        className={"relative " + (disabled || !rows.length || progress ? "pointer-events-none opacity-50" : "")}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }}
      >
        <summary
          tabIndex={disabled || !rows.length || progress ? -1 : 0}
          aria-disabled={Boolean(disabled || !rows.length || progress)}
          onClick={(event) => {
            if (disabled || !rows.length || running.current) event.preventDefault();
          }}
          className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white shadow-2xs transition hover:bg-blue-700"
        >
          <Download size={14} /> Export <ChevronDown size={13} />
        </summary>
        <div className="absolute right-0 top-full z-[60] mt-1.5 w-44 overflow-hidden rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
          <button
            type="button"
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:bg-blue-50 hover:text-blue-700 dark:text-slate-200 dark:hover:bg-slate-700"
            onClick={() => {
              menuRef.current.open = false;
              exportRows(rows);
            }}
          >
            <span className="inline-flex items-center gap-2">
              <FileSpreadsheet size={13} className="text-emerald-600" />
              Export All
            </span>
            <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-semibold tabular-nums text-slate-500 dark:bg-slate-700 dark:text-slate-300">
              {rows.length}
            </span>
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:bg-blue-50 hover:text-blue-700 dark:text-slate-200 dark:hover:bg-slate-700"
            onClick={() => {
              menuRef.current.open = false;
              resetFilters();
              setSortConfig({ key: "", direction: "asc" });
              setExportError("");
              setSelected(new Set());
              setShowSelection(true);
            }}
          >
            <CheckSquare size={13} className="text-blue-600" />
            Export Selected
          </button>
        </div>
      </details>

      {/* Compact Processing Modal (Export All / Exporting Selected) */}
      {progress &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
            <section
              role="dialog"
              aria-modal="true"
              aria-label="Exporting BOM 360° Details"
              className="w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-white font-sans shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            >
              <header className="flex items-center gap-2.5 border-b border-slate-200 bg-slate-50/90 px-4 py-2.5 dark:border-slate-700 dark:bg-slate-800/90">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Loader2 size={14} className="animate-spin" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                    Exporting BOM 360° Details
                  </h2>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {progress.done >= progress.total
                      ? "Building Excel workbook..."
                      : `Loading ${progress.currentCode || "BOM details"}...`}
                  </p>
                </div>
              </header>
              <div className="space-y-2.5 px-4 py-4" role="status">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-medium tabular-nums text-slate-600 dark:text-slate-300">
                    {progress.done} of {progress.total} BOMs
                  </span>
                  <span className="text-[13px] font-bold tabular-nums text-blue-700 dark:text-blue-300">
                    {progressPct}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="text-[10.5px] text-slate-400 dark:text-slate-500">
                  Please wait while materials, routing, and labor sheets are compiled.
                </p>
              </div>
            </section>
          </div>,
          document.body
        )}

      {/* Export Selected Modal (Styled to match SearchBranchRef.jsx Lookup UI) */}
      {showSelection &&
        !progress &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-4 animate-fade-in"
            onClick={() => setShowSelection(false)}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-label="Export Selected BOMs"
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl transform animate-scale-in dark:border-slate-700 dark:bg-slate-900"
            >
              {/* Header Section (matching SearchBranchRef) */}
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                <div className="flex items-center gap-2 pl-2 sm:pl-3">
                  <h2 className="global-lookup-headertext-ui">Export Selected BOMs</h2>
                </div>

                <div className="flex items-center gap-1">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="flex items-center gap-1.5 rounded bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-600 transition-all hover:bg-blue-100"
                    >
                      <FontAwesomeIcon icon={faEraser} />
                      CLEAR
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label="Close"
                    onClick={() => setShowSelection(false)}
                    className="p-2 text-slate-400 transition-colors hover:text-red-600"
                  >
                    <FontAwesomeIcon icon={faTimes} size="lg" />
                  </button>
                </div>
              </div>

              {/* Table Body (matching SearchBranchRef) */}
              <div className="flex-grow overflow-auto custom-scrollbar bg-white dark:bg-slate-900">
                <table className="min-w-full border-separate border-spacing-0 table-fixed">
                  <thead className="sticky top-0 z-10 bg-slate-200 dark:bg-slate-800">
                    <tr>
                      <th scope="col" className="global-lookup-th-ui w-[44px] text-center align-top">
                        <div className="flex h-full items-center justify-center pt-1">
                          <input
                            type="checkbox"
                            aria-label="Select all matching BOMs"
                            checked={allVisible}
                            disabled={!visible.length}
                            onChange={(event) => changeSelection(visible, event.target.checked)}
                            className="h-3.5 w-3.5 cursor-pointer rounded border-slate-300 accent-blue-600"
                          />
                        </div>
                      </th>
                      {[
                        { label: "BOM Code", key: "bomCode", width: "w-[130px]" },
                        { label: "Item Code", key: "itemCode", width: "w-[120px]" },
                        { label: "Item Description", key: "itemDescription", width: "" },
                      ].map((col) => (
                        <th key={col.key} className={`global-lookup-th-ui ${col.width}`}>
                          <div
                            onClick={() => handleSort(col.key)}
                            className="group mb-1 flex cursor-pointer items-center gap-2"
                          >
                            <span className="global-lookup-th-text-ui">{col.label}</span>
                            <FontAwesomeIcon
                              icon={faSort}
                              className={`mb-0.5 text-[10px] ${
                                sortConfig.key === col.key ? "text-gray-600" : "opacity-30 group-hover:opacity-100"
                              }`}
                            />
                          </div>
                          <div className="relative">
                            <input
                              type="text"
                              value={filters[col.key]}
                              onChange={(e) => setFilters((prev) => ({ ...prev, [col.key]: e.target.value }))}
                              placeholder="Filter..."
                              className="global-lookup-filter-text-ui"
                            />
                            <FontAwesomeIcon
                              icon={faSearch}
                              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400"
                            />
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visible.length > 0 ? (
                      visible.map((row) => {
                        const isChecked = selected.has(bomKey(row));
                        return (
                          <tr
                            key={bomKey(row)}
                            onClick={() => changeSelection([row], !isChecked)}
                            className={`group cursor-pointer transition-colors ${
                              isChecked ? "bg-blue-50/80 dark:bg-blue-950/30" : "hover:bg-blue-50 dark:hover:bg-slate-800"
                            }`}
                          >
                            <td className="global-lookup-td-ui text-center" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                aria-label={"Select " + row.bomCode}
                                checked={isChecked}
                                onChange={(event) => changeSelection([row], event.target.checked)}
                                className="h-3.5 w-3.5 cursor-pointer rounded border-slate-300 accent-blue-600"
                              />
                            </td>
                            <td className="global-lookup-td-ui font-bold whitespace-nowrap">{row.bomCode}</td>
                            <td className="global-lookup-td-ui whitespace-nowrap">{row.itemCode}</td>
                            <td className="global-lookup-td-ui truncate">{row.itemDescription}</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={4} className="px-4 py-16 text-center text-sm italic text-slate-400">
                          No matching records found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {exportError && (
                <p role="alert" className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700">
                  {exportError}
                </p>
              )}

              {/* Footer Section (matching SearchBranchRef + Export action) */}
              <div className="global-lookup-footer-records-div-ui">
                <div className="flex items-center gap-3">
                  <span className="global-lookup-footer-records-text-ui">
                    Total Records: {visible.length}
                  </span>
                  <span className="text-[11px] font-bold text-blue-600">
                    Selected: {chosen.length}
                  </span>
                  {chosen.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelected(new Set())}
                      className="text-[10px] font-bold uppercase text-slate-500 hover:text-red-600"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSelection(false)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!chosen.length}
                    onClick={() => exportRows(chosen)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <FontAwesomeIcon icon={faDownload} className="text-[11px]" />
                    Export Excel {chosen.length > 0 ? `(${chosen.length})` : ""}
                  </button>
                </div>
              </div>
            </section>
          </div>,
          document.body
        )}
    </>
  );
}
