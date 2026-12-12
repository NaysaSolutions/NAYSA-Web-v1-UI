import React, { useMemo, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBuilding,
  faBuildingColumns,
  faCalendarDay,
} from "@fortawesome/free-solid-svg-icons";

const FIXED_COLUMNS = [
  {
    key: "fsCode",
    label: "FS Code",
    width: 100,
    minWidth: 70,
    maxWidth: 600,
  },
  {
    key: "fsName",
    label: "Description",
    width: 240,
    minWidth: 120,
    maxWidth: 800,
  },
];

const safeArray = (value) => (Array.isArray(value) ? value : []);

const TOTAL_COLUMN = {
  key: "totalAmount",
  label: "Total",
  renderType: "currency",
  roundingOff: 2,
  minWidth: 145,
  maxWidth: 190,
};

const REPORT_VIEWS = [
  ["perMonth", "Per Month MTD"],
  ["perMonthYTD", "Per Month YTD"],
  ["perRC", "Per RC MTD"],
  ["perRCYTD", "Per RC YTD"],
  ["perBranch", "Per Branch MTD"],
  ["perBranchYTD", "Per Branch YTD"],
];

const VIEW_GROUPS = [
  ["Month", faCalendarDay],
  ["RC", faBuilding],
  ["Branch", faBuildingColumns],
];

const ReportViewTabs = ({ activeView, onChange, views }) => (
  <div className="flex w-max items-center gap-1.5 whitespace-nowrap" role="group" aria-label="Income statement views">
    {VIEW_GROUPS.slice(0, views.length / 2).map(([group, icon], index) => (
      <div key={group} role="group" aria-label={group}
        className="flex items-center gap-0.5 rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
        <span className="flex items-center gap-1 px-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <FontAwesomeIcon icon={icon} className="text-[13px]" aria-hidden="true" />
          {group}
        </span>
        {views.slice(index * 2, index * 2 + 2).map(([key, label], period) => (
          <button key={key} type="button" aria-label={label} title={label}
            aria-pressed={activeView === key} onClick={() => onChange?.(key)}
            className={`h-7 rounded px-1.5 text-xs font-medium transition-colors ${
              activeView === key
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}>
            {period === 0 ? "MTD" : "YTD"}
          </button>
        ))}
      </div>
    ))}
  </div>
);

const parseResultBlock = (response) => {
  const result = response?.data?.[0]?.result;
  if (!result) return {};

  const parsed = typeof result === "string" ? JSON.parse(result) : result;
  return Array.isArray(parsed) ? parsed[0] || {} : parsed || {};
};

const createAmountColumns = (dimensions, type) =>
  safeArray(dimensions).map((dimension) => ({
    key: `amount_${dimension.key}`,
    label:
      type === "rc"
        ? dimension.key
          ? `${dimension.key} - ${dimension.label || dimension.key}`
          : dimension.label || "Unassigned"
        : String(dimension.label || dimension.key || "").toUpperCase(),
    renderType: "currency",
    roundingOff: 2,
    minWidth: 135,
    maxWidth: 190,
  }));

const pivotRows = (sourceRows, dimensions) => {
  const rowsByFsCode = new Map();

  safeArray(sourceRows).forEach((source) => {
    const fsCode = String(source?.fsCode ?? "");
    if (!rowsByFsCode.has(fsCode)) {
      rowsByFsCode.set(fsCode, {
        fsCode,
        fsName: String(source?.fsName ?? "").replace(/\t/g, "    "),
        bottomLine: source?.bottomLine || "",
      });
    }

    rowsByFsCode.get(fsCode)[`amount_${source?.dimensionKey}`] =
      Number(source?.amount) || 0;
  });

  const dimensionKeys = safeArray(dimensions).map(
    (dimension) => `amount_${dimension.key}`,
  );

  return Array.from(rowsByFsCode.values()).map((row) => {
    dimensionKeys.forEach((key) => {
      if (!(key in row)) row[key] = 0;
    });
    row.totalAmount = dimensionKeys.reduce(
      (total, key) => total + (Number(row[key]) || 0),
      0,
    );
    return row;
  });
};

const parseIncomeStatementMTDResponse = (response) => {
  const block = parseResultBlock(response);
  const monthDimensions = safeArray(block.monthColumns);
  const rcDimensions = safeArray(block.rcColumns);
  const branchDimensions = safeArray(block.branchColumns);

  const perMonth = {
    columns: [
      ...FIXED_COLUMNS,
      ...createAmountColumns(monthDimensions, "month"),
      TOTAL_COLUMN,
    ],
    rows: pivotRows(block.perMonth, monthDimensions),
  };
  const perMonthYTD = {
    columns: [...FIXED_COLUMNS, ...createAmountColumns(monthDimensions, "month")],
    rows: pivotRows(block.perMonthYTD, monthDimensions),
  };
  const perRC = {
    columns: [
      ...FIXED_COLUMNS,
      ...createAmountColumns(rcDimensions, "rc"),
      TOTAL_COLUMN,
    ],
    rows: pivotRows(block.perRC, rcDimensions),
  };
  const perRCYTD = {
    columns: [...FIXED_COLUMNS, ...createAmountColumns(rcDimensions, "rc")],
    rows: pivotRows(block.perRCYTD, rcDimensions),
  };
  const perBranch = {
    columns: [...FIXED_COLUMNS, ...createAmountColumns(branchDimensions, "rc"), TOTAL_COLUMN],
    rows: pivotRows(block.perBranch, branchDimensions),
  };
  const perBranchYTD = {
    columns: [...FIXED_COLUMNS, ...createAmountColumns(branchDimensions, "rc")],
    rows: pivotRows(block.perBranchYTD, branchDimensions),
  };

  return {
    cols: perMonth.columns,
    rows: perMonth.rows,
    reportData: { perMonth, perMonthYTD, perRC, perRCYTD, perBranch, perBranchYTD, branchCount: Number(block.branchCount) },
  };
};

function IncomeStatementMTDReport({
  view,
  tabConfig,
  SearchGlobalReportTable,
  NoRecordsState,
  activeView: requestedView = "perMonth",
  onActiveViewChange,
}) {
  const [maximized, setMaximized] = useState(false);
  const tableRef = useRef(null);
  const reportViews = useMemo(
    () =>
      view?.reportData || {
        perMonth: { columns: [], rows: [] },
        perMonthYTD: { columns: [], rows: [] },
        perRC: { columns: [], rows: [] },
        perRCYTD: { columns: [], rows: [] },
      },
    [view?.reportData],
  );
  const views = reportViews.branchCount > 1 ? REPORT_VIEWS : REPORT_VIEWS.slice(0, 4);
  const activeView = views.some(([key]) => key === requestedView) ? requestedView : "perMonth";
  const changeView = (nextView) => {
    if (nextView === activeView) return;
    tableRef.current?.clearAllState({ resetColumnLayout: true });
    onActiveViewChange?.(nextView);
  };

  if (!view.hasLoaded) {
    return (
      <div className="p-8 text-sm text-gray-500 flex items-center gap-2">
        <FontAwesomeIcon icon={faCalendarDay} className="text-blue-300" />
        <span>
          Click <b>Filter</b> then <b>Apply Filters</b> to load <b>{tabConfig.label}</b>.
        </span>
      </div>
    );
  }

  if (view.isEmpty) {
    return (
      <NoRecordsState
        title="No records found"
        subtitle={view.emptyMessage || "Try adjusting your filters."}
        hint={`Report: ${tabConfig.label}`}
      />
    );
  }

  const selectedView = reportViews[activeView] || {
    columns: [],
    rows: [],
  };

  return (
    <div className="income-statement-mtd-scope relative flex min-h-0 flex-1 flex-col">
      <style>{`
        .income-statement-mtd-table {
          background: transparent !important;
          border-radius: 0 !important;
          box-shadow: none !important;
        }

        .income-statement-mtd-table > .global-tran-table-main-sub-div-ui {
          background: white !important;
          border: 1px solid rgb(229 231 235) !important;
          border-radius: 0.5rem !important;
        }

        .income-statement-mtd-table table {
          border-collapse: separate !important;
          border-spacing: 0 !important;
        }

        @media (min-width: 769px) {
          .income-statement-mtd-table .global-tran-table-main-sub-div-ui > div.relative.isolate.flex-1.h-0::before {
            display: none;
          }

          .income-statement-mtd-table table thead {
            position: static !important;
          }

          .income-statement-mtd-table table thead tr:first-child > th {
            position: sticky !important;
            top: 0 !important;
            z-index: 21 !important;
            background: rgb(219 234 254) !important;
            background-clip: padding-box !important;
          }

          .income-statement-mtd-table table thead tr:nth-child(2) > th {
            position: sticky !important;
            top: 31px !important;
            z-index: 20 !important;
            background: rgb(243 244 246) !important;
            background-clip: padding-box !important;
          }

          .income-statement-mtd-table table tbody tr > td {
            border-bottom: 1px solid rgb(229 231 235) !important;
          }

          .income-statement-mtd-table table tbody tr:last-child > td {
            position: sticky !important;
            bottom: 0 !important;
            z-index: 7;
            background: rgb(239 246 255);
            font-weight: 700;
            box-shadow: 0 -3px 6px rgb(15 23 42 / 12%);
          }

          .income-statement-mtd-table table tbody tr:last-child > :nth-child(1) {
            z-index: 20 !important;
            background: rgb(239 246 255);
          }

          .income-statement-mtd-table table tbody tr:last-child > :nth-child(2) {
            z-index: 19 !important;
            background: rgb(239 246 255);
          }
        }
      `}</style>

      {!maximized && selectedView.rows.length === 0 ? (
        <div className="min-w-0 overflow-x-auto">
          <ReportViewTabs activeView={activeView} onChange={changeView} views={views} />
          <NoRecordsState
            title="No records found"
            subtitle="Try adjusting the selected filters."
            hint={`Report: ${tabConfig.label}`}
          />
        </div>
      ) : (
        <div className="min-h-0 flex-1">
          <SearchGlobalReportTable
            ref={tableRef}
            key={`isMTD-${view.loadedAt || "idle"}`}
            columns={selectedView.columns}
            data={selectedView.rows}
            maximized={maximized}
            onMaximizedChange={setMaximized}
            toolbarStart={<ReportViewTabs activeView={activeView} onChange={changeView} views={views} />}
            itemsPerPage={50}
            showGroupBy={false}
            rightActionLabel={null}
            className="income-statement-mtd-table"
            totalExemptions={selectedView.columns
              .filter(
                (column) =>
                  column.renderType === "number" ||
                  column.renderType === "currency",
              )
              .map((column) => String(column.key).toLowerCase())}
            docType={`Income Statement - ${views.find(([key]) => key === activeView)?.[1]}`}
          />
        </div>
      )}
    </div>
  );
}

IncomeStatementMTDReport.meta = {
  key: "isMTD",
  label: "Income Statement (MTD)",
  icon: faCalendarDay,
  filters: [
    "Branch",
    "Start Cut Off",
    "End Cut Off",
    "Starting RC",
    "Ending RC",
    "Currency",
  ],
  endpoint: "getGLINQ_IncomeStmtMTD",
  dynamicColumns: true,
};

IncomeStatementMTDReport.buildPayload = (f) => ({
  branchCode: f.branchCode || "",
  cutoffStart: f.cutoffStartCode || "",
  cutoffEnd: f.cutoffEndCode || "",
  rcCodeStart: f.rcCodeStart || "",
  rcCodeEnd: f.rcCodeEnd || "",
  currCode: f.currCode || "PHP",
});

IncomeStatementMTDReport.buildJsonData = (payload) => ({
  branchCode: payload.branchCode || "",
  cutoffStart: payload.cutoffStart || "",
  cutoffEnd: payload.cutoffEnd || "",
  rcCodeStart: payload.rcCodeStart || "",
  rcCodeEnd: payload.rcCodeEnd || "",
  currCode: payload.currCode || "PHP",
});

IncomeStatementMTDReport.parseResponse = parseIncomeStatementMTDResponse;

export default IncomeStatementMTDReport;
