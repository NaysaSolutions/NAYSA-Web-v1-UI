import { useEffect, useRef, useState, useMemo } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/NAYSA Cloud/Configuration/BaseURL.jsx";
import { useAuth } from "@/NAYSA Cloud/Authentication/AuthContext.jsx";
import { useSelectedHSColConfig } from "@/NAYSA Cloud/Global/selectedData";
import { LoadingSpinner } from "@/NAYSA Cloud/Global/utilities.jsx";
import { useSwalErrorAlert } from "@/NAYSA Cloud/Global/behavior.jsx";

// Lookup / modal components
import SearchGlobalReportTable from "../../Lookup/SearchGlobalReportTable";
import BranchLookupModal from "@/NAYSA Cloud/Lookup/SearchBranchRef";
import UsersLookupModal from "@/NAYSA Cloud/Lookup/SearchUsers";
import HSDocLookupModal from "@/NAYSA Cloud/Lookup/SearchHSDocRef";

// FontAwesome icons used in this page
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faSearch,
  faUndo,
  faTimes,
  faExchangeAlt,
  faExternalLinkAlt,
  faEye,
  faTable,
  faThLarge,
  faHistory,
} from "@fortawesome/free-solid-svg-icons";

// Reusable UI components
import FieldRenderer from "@/NAYSA Cloud/Global/FieldRenderer";
import ButtonBar from "@/NAYSA Cloud/Global/ButtonBar";

/* =========================================================
   COMPARISON MODAL
========================================================= */
const ComparisonModal = ({ data, onClose }) => {
  if (!data) return null;

  const toProperCase = (str) => {
    return str
      .replace(/([A-Z])/g, " $1")
      .replace(/^./, (s) => s.toUpperCase())
      .trim();
  };

  const parseValue = (val) => {
    try {
      if (!val) return {};
      return typeof val === "string" ? JSON.parse(val) : val;
    } catch (e) {
      return {};
    }
  };

  const before = parseValue(data.beforeVal);
  const after = parseValue(data.afterVal);

  const activityLabel =
    String(data.activity || "").toLowerCase() === "added"
      ? "Added By"
      : String(data.activity || "").toLowerCase() === "deleted"
      ? "Deleted By"
      : String(data.activity || "").toLowerCase() === "edited"
      ? "Edited By"
      : "Modified By / Created By";

  const allKeys = Array.from(
    new Set([...Object.keys(before), ...Object.keys(after)])
  );

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-gray-900 w-full max-w-2xl rounded-xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden border border-gray-200 dark:border-gray-800">
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900">
          <div className="flex justify-between items-start gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center text-blue-600 border border-blue-100 dark:border-blue-800 shrink-0">
                <FontAwesomeIcon icon={faExchangeAlt} />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white tracking-tight truncate">
                  Audit Comparison
                </h2>
                <p className="text-[11px] text-gray-500 mt-0.5 italic truncate">
                  Comparing data snapshots
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="text-gray-400 hover:text-red-500 transition-colors shrink-0"
            >
              <FontAwesomeIcon icon={faTimes} size="lg" />
            </button>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {[
              { label: "Reference File", val: data.tblName },
              { label: activityLabel, val: data.userName },
              { label: "Ref Code", val: data.refCode },
              { label: "Ref Name", val: data.refName },
            ].map((item, idx) => (
              <div
                key={idx}
                className="bg-gray-50 dark:bg-gray-800 px-3 py-1 rounded border border-gray-100 dark:border-gray-700"
              >
                <span className="text-[9px] text-gray-400 font-bold uppercase block leading-none mb-1">
                  {item.label}
                </span>
                <span className="text-[11px] font-semibold text-gray-700 dark:text-gray-200">
                  {item.val || "—"}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-gray-50/30 dark:bg-gray-950/30">
          <table className="w-full text-left text-[12px] border-separate border-spacing-0">
            <thead className="sticky top-0 bg-white dark:bg-gray-900 z-10 shadow-sm">
              <tr className="text-[10px] uppercase font-bold text-gray-400">
                <th className="px-4 sm:px-6 py-3 border-b border-gray-100 dark:border-gray-800">
                  Column Name
                </th>
                <th className="px-4 sm:px-6 py-3 border-b border-gray-100 dark:border-gray-800 bg-red-50/20 text-red-500">
                  Old Value
                </th>
                <th className="px-4 sm:px-6 py-3 border-b border-gray-100 dark:border-gray-800 bg-green-50/20 text-green-600">
                  New Value
                </th>
              </tr>
            </thead>

            <tbody>
              {allKeys.map((key) => {
                const isDiff = String(before[key]) !== String(after[key]);

                return (
                  <tr
                    key={key}
                    className={`hover:bg-gray-100/50 dark:hover:bg-gray-800/50 transition-colors ${
                      isDiff ? "bg-amber-50/30 dark:bg-amber-900/5" : ""
                    }`}
                  >
                    <td className="px-4 sm:px-6 py-3 border-b border-gray-100 dark:border-gray-800 font-medium text-gray-600 dark:text-gray-400">
                      {toProperCase(key)}
                    </td>
                    <td className="px-4 sm:px-6 py-3 border-b border-gray-100 dark:border-gray-800 font-mono text-red-500 italic break-all">
                      {String(before[key] ?? "—")}
                    </td>
                    <td className="px-4 sm:px-6 py-3 border-b border-gray-100 dark:border-gray-800 font-mono text-green-600 font-bold break-all">
                      {String(after[key] ?? "—")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-4 sm:px-6 py-3 bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800 flex justify-end">
          <button
            onClick={onClose}
            className="bg-blue-600 text-white px-4 h-8 rounded-md text-[11px] hover:bg-blue-700 transition-colors shadow-sm flex items-center gap-2"
          >
            <FontAwesomeIcon icon={faTimes} className="text-[10px]" />
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* =========================================================
   TRANSACTION TRACK CHANGES MODAL
========================================================= */
const TrackChangesModal = ({ data, onClose }) => {
  if (!data) return null;

  const displayValue = (value) =>
    value === null || value === undefined || value === "" ? "-" : String(value);

  const displaySection = (section) => {
    const names = { Header: "Header", DT1: "Detail 1", DT2: "Detail 2" };
    return names[section] || displayValue(section);
  };

  const displayField = (field) =>
    String(field || "")
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/_/g, " ")
      .replace(/\bSl\b/g, "SL")
      .replace(/\bId\b/g, "ID")
      .replace(/\bNo\b/g, "No")
      .replace(/\b\w/g, (letter) => letter.toUpperCase()) || "-";

  const changes = Array.isArray(data.changes) ? data.changes : [];
  const versions = [
    { title: "Previous Version", value: data.previousVersion, current: false },
    { title: "Current Version", value: data.currentVersion, current: true },
  ];

  const changeTypeClass = (changeType) => {
    const type = String(changeType || "").toLowerCase();
    if (type === "added") return "border-emerald-200 bg-emerald-50 text-emerald-700";
    if (type === "deleted") return "border-red-200 bg-red-50 text-red-700";
    return "border-blue-200 bg-blue-50 text-blue-700";
  };

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-gray-900 w-full max-w-5xl rounded-xl shadow-2xl flex flex-col max-h-[88vh] overflow-hidden border border-gray-200 dark:border-gray-800">
        <div className="px-4 sm:px-6 py-4 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center text-blue-600 border border-blue-100 dark:border-blue-800 shrink-0">
                <FontAwesomeIcon icon={faHistory} />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">Track Changes</h2>
                <p className="text-[12px] text-gray-500 truncate">
                  Document: <span className="font-semibold text-gray-700 dark:text-gray-200">{displayValue(data.docCode)} {displayValue(data.docNo)}</span>
                </p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="text-gray-400 hover:text-red-500 transition-colors" title="Close">
              <FontAwesomeIcon icon={faTimes} size="lg" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-4 sm:p-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 shrink-0">
            {versions.map(({ title, value, current }) => (
              <div key={title} className={`rounded-lg border p-3 ${current ? "border-blue-200 bg-blue-50/40 dark:border-blue-800 dark:bg-blue-950/20" : "border-gray-200 bg-gray-50/60 dark:border-gray-700 dark:bg-gray-800/60"}`}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wide text-blue-600">{title}</h3>
                  <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${current ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-200"}`}>
                    {current ? "CURRENT" : "BEFORE"}
                  </span>
                </div>
                <div className="grid grid-cols-[80px_minmax(0,1fr)] gap-x-2.5 gap-y-1 text-[11px]">
                  <span className="text-gray-500">Activity</span><span className="font-medium text-gray-800 dark:text-gray-100 break-words">{displayValue(value?.activity)}</span>
                  <span className="text-gray-500">User</span><span className="font-medium text-gray-800 dark:text-gray-100 break-words">{value ? `${displayValue(value.userCode)} - ${displayValue(value.userName)}` : "-"}</span>
                  <span className="text-gray-500">Date/Time</span><span className="text-gray-700 dark:text-gray-200 break-words">{displayValue(value?.dateStamp)}</span>
                  <span className="text-gray-500">IP Address</span><span className="text-gray-700 dark:text-gray-200 break-words">{displayValue(value?.ipAdd)}</span>
                  <span className="text-gray-500">Browser</span><span className="text-gray-700 dark:text-gray-200 break-words">{displayValue(value?.browser)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3.5 flex-1 min-h-0 flex flex-col">
            <div className="mb-1.5 flex items-center gap-2 shrink-0">
              <h3 className="text-xs font-bold text-blue-600">Changes</h3>
              {data.hasPrevious && data.hasChanges && changes.length > 0 && (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                  {changes.length} {changes.length === 1 ? "change" : "changes"}
                </span>
              )}
            </div>
            {!data.hasPrevious ? (
              <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4 text-center text-[11px] text-gray-500">No previous transaction version available.</div>
            ) : !data.hasChanges || changes.length === 0 ? (
              <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4 text-center text-[11px] text-gray-500">No changes were detected between these versions.</div>
            ) : (
              <div className="flex-1 min-h-0 overflow-auto rounded-lg border border-gray-200 dark:border-gray-700">
                <table className="w-full min-w-[820px] text-left text-[11px] font-normal leading-snug table-fixed">
                  <thead className="sticky top-0 z-10 bg-blue-100 dark:bg-gray-800 text-[10px] uppercase font-semibold text-gray-700 dark:text-gray-200">
                    <tr>
                      <th className="px-2.5 py-1.5 w-[96px]">Section</th>
                      <th className="px-2.5 py-1.5 w-[56px] text-center">Line</th>
                      <th className="px-2.5 py-1.5 w-[145px]">Field</th>
                      <th className="px-2.5 py-1.5">Previous Value</th>
                      <th className="px-2.5 py-1.5">New Value</th>
                      <th className="px-2.5 py-1.5 w-[96px] text-center">Change Type</th>
                    </tr>
                  </thead>
                  <tbody className="font-normal text-gray-700 dark:text-gray-200">
                    {changes.map((change, index) => (
                      <tr key={`${change.section}-${change.lineNo}-${change.field}-${index}`} className="border-t border-gray-100 dark:border-gray-800 align-top odd:bg-white even:bg-gray-50/40 hover:bg-blue-50/40 dark:odd:bg-gray-900 dark:even:bg-gray-800/30">
                        <td className="px-2.5 py-1 font-normal break-words">{displaySection(change.section)}</td>
                        <td className="px-2.5 py-1 font-normal text-center">{displayValue(change.lineNo)}</td>
                        <td className="px-2.5 py-1 font-normal break-words">{displayField(change.field)}</td>
                        <td className="px-2.5 py-1 font-normal whitespace-pre-wrap break-words text-red-700 bg-red-50/20 dark:text-red-300">{displayValue(change.beforeValue)}</td>
                        <td className="px-2.5 py-1 font-normal whitespace-pre-wrap break-words text-emerald-700 bg-emerald-50/20 dark:text-emerald-300">{displayValue(change.afterValue)}</td>
                        <td className="px-2.5 py-1 text-center">
                          <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-normal leading-none ${changeTypeClass(change.changeType)}`}>
                            {displayValue(change.changeType)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3 border-t border-gray-100 dark:border-gray-800 flex justify-end">
          <button type="button" onClick={onClose} className="bg-blue-600 text-white px-4 h-8 rounded-md text-[11px] hover:bg-blue-700 transition-colors shadow-sm flex items-center gap-2">
            <FontAwesomeIcon icon={faTimes} className="text-[10px]" /> Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* =========================================================
   DATE HELPERS
========================================================= */
const getInitialDate = (offsetMonth = 0) => {
  const d = new Date();
  d.setMonth(d.getMonth() - offsetMonth);
  return d.toISOString().split("T")[0];
};

const TODAY = getInitialDate(0);
const ONE_MONTH_AGO = getInitialDate(1);

const normalizeCode = (value) => String(value || "").trim().toUpperCase();

const readSessionArray = (key) => {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const getNodeChildren = (node) => [
  ...(Array.isArray(node?.subMenu) ? node.subMenu : []),
  ...(Array.isArray(node?.submenu) ? node.submenu : []),
  ...(Array.isArray(node?.children) ? node.children : []),
  ...(Array.isArray(node?.items) ? node.items : []),
];

const collectAllowedMenuCodes = (nodes = []) => {
  const codes = new Set();

  const visit = (node) => {
    if (!node || typeof node !== "object") return;

    [
      node.componentKey,
      node.component_key,
      node.COMPONENT_KEY,
      node.docCode,
      node.doc_code,
      node.DOC_CODE,
      node.menuCode,
      node.menu_code,
      node.MENU_CODE,
      node.code,
      node.key,
    ].forEach((value) => {
      const code = normalizeCode(value);
      if (code) codes.add(code);
      if (code.startsWith("POST") && code.length > 4) codes.add(code.slice(4));
    });

    [node.path, node.pathUrl, node.route, node.url].forEach((value) => {
      const match = String(value || "").match(/\/page\/([^/?#]+)/i);
      if (!match) return;

      const code = normalizeCode(match[1]);
      if (code) codes.add(code);
      if (code.startsWith("POST") && code.length > 4) codes.add(code.slice(4));
    });

    getNodeChildren(node).forEach(visit);
  };

  nodes.forEach(visit);

  return codes;
};

const getUserType = (user) =>
  normalizeCode(
    user?.USER_TYPE ||
      user?.userType ||
      user?.user_type ||
      user?.type ||
      ""
  );

/* =========================================================
   MAIN PAGE COMPONENT
========================================================= */
const AuditTrail = () => {
  const { currentUserRow, user } = useAuth();
  const queryClient = useQueryClient();

  const tableRefTrans = useRef(null);
  const tableRefRef = useRef(null);

  const tableStateRef = useRef({ transactions: {}, reference: {} });

  const [activeTab, setActiveTab] = useState("transactions");
  const [selectedRowCompare, setSelectedRowCompare] = useState(null);
  const [selectedTrackChanges, setSelectedTrackChanges] = useState(null);
  const [isTrackChangesLoading, setIsTrackChangesLoading] = useState(false);

  // Mobile result view
  const [isMobile, setIsMobile] = useState(false);
  const [mobileView, setMobileView] = useState("card");

  const initialTrans = useMemo(
    () => ({
      branchCode: currentUserRow?.branchCode || "",
      branchName: currentUserRow?.branchName || "",
      docCode: "",
      docName: "",
      docNo: "",
      userCode: "",
      userName: "",
      startDate: ONE_MONTH_AGO,
      endDate: TODAY,
    }),
    [currentUserRow]
  );

  const initialRef = useMemo(
    () => ({
      refFile: "",
      refName: "",
      userCode: "",
      userName: "",
      startDate: ONE_MONTH_AGO,
      endDate: TODAY,
    }),
    []
  );

  const [filterTrans, setFilterTrans] = useState(initialTrans);
  const [filterRef, setFilterRef] = useState(initialRef);

  const [modals, setModals] = useState({
    branch: false,
    user: false,
    docCode: false,
  });

  // Search filters are separated from live filters.
  // This makes the API call happen only when the user clicks Find.
  const [searchFilterTrans, setSearchFilterTrans] = useState(initialTrans);
  const [searchFilterRef, setSearchFilterRef] = useState(initialRef);

  // Prevent initial auto-loading. The tables load only after Find is clicked.
  const [hasSearchedTrans, setHasSearchedTrans] = useState(false);
  const [hasSearchedRef, setHasSearchedRef] = useState(false);

  const [isManualSearch, setIsManualSearch] = useState(false);

  const allowedAuditDocCodes = useMemo(() => {
    const userType = getUserType(user);

    if (userType === "S" || userType === "X") {
      return null;
    }

    const allowedCodes = collectAllowedMenuCodes([
      ...readSessionArray("routeRows"),
      ...readSessionArray("menuItems"),
    ]);

    return Array.from(allowedCodes);
  }, [user]);

  useEffect(() => {
    if (currentUserRow) {
      setFilterTrans((prev) => ({
        ...prev,
        branchCode: prev.branchCode || currentUserRow.branchCode,
        branchName: prev.branchName || currentUserRow.branchName,
      }));
    }
  }, [currentUserRow]);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const fetchCols = (key, config) =>
    useQuery({
      queryKey: ["auditCols", key],
      queryFn: () => useSelectedHSColConfig(config),
      staleTime: Infinity,
    });

  const { data: colsTrans, isLoading: isColsTransLoading } = fetchCols(
    "TRAN",
    "GetDocTrail"
  );
  const { data: colsRef, isLoading: isColsRefLoading } = fetchCols(
    "REF",
    "GetRefTrail"
  );

  const useAuditData = (key, endpoint, filters, enabledCols, shouldFetch) =>
    useQuery({
      // Include filters in the query key to avoid stale Find results.
      queryKey: ["auditData", key, filters],
      queryFn: async () => {
        const { data } = await apiClient.post(endpoint, {
          PARAMS: JSON.stringify(filters),
        });

        const raw = data?.data?.[0]?.result || data?.result || data?.data;

        setIsManualSearch(false);

        return typeof raw === "string" ? JSON.parse(raw) : raw || [];
      },
      // No initial auto-load. Fetch only after the user clicks Find.
      enabled: !!enabledCols && shouldFetch,
      keepPreviousData: true,
    });

  const {
    data: dataTrans,
    isFetching: isFetchTrans,
    dataUpdatedAt: dataTransUpdatedAt,
  } = useAuditData("TRAN", "getDocTrail", searchFilterTrans, colsTrans, hasSearchedTrans);

  const {
    data: dataRef,
    isFetching: isFetchRef,
    dataUpdatedAt: dataRefUpdatedAt,
  } = useAuditData("REF", "getRefTrail", searchFilterRef, colsRef, hasSearchedRef);

  // Keep SearchGlobalReportTable unchanged. Audit payloads can contain very large
  // data:image/...;base64 values (for example VehicleImageBase64). Those long,
  // unbroken strings can disturb the browser's initial table-auto layout before
  // SearchGlobalReportTable finishes measuring its columns.
  //
  // For TABLE DISPLAY only, replace image/base64 payloads with a short marker.
  // The original row is retained so the View/Comparison modal still receives the
  // complete audit record.
  const sanitizeAuditPayloadForTable = (value) => {
    if (value === null || value === undefined || value === "") return value;

    const scrub = (input) => {
      if (typeof input === "string") {
        return /^data:image\/[^;]+;base64,/i.test(input)
          ? "[Image Data]"
          : input;
      }

      if (Array.isArray(input)) return input.map(scrub);

      if (input && typeof input === "object") {
        return Object.fromEntries(
          Object.entries(input).map(([key, item]) => [key, scrub(item)])
        );
      }

      return input;
    };

    if (typeof value !== "string") return scrub(value);

    try {
      return JSON.stringify(scrub(JSON.parse(value)));
    } catch {
      // Fallback for non-JSON strings that still contain an embedded image data URI.
      return value.replace(
        /data:image\/[^;]+;base64,[A-Za-z0-9+/=]+/gi,
        "[Image Data]"
      );
    }
  };

  const prepareAuditRowsForTable = (rows) =>
    (Array.isArray(rows) ? rows : []).map((row) => ({
      ...row,
      beforeVal: sanitizeAuditPayloadForTable(row?.beforeVal),
      afterVal: sanitizeAuditPayloadForTable(row?.afterVal),
      __auditOriginalRow: row,
    }));

  const tableDataTrans = useMemo(
    () => prepareAuditRowsForTable(dataTrans),
    [dataTrans]
  );

  const tableDataRef = useMemo(
    () => prepareAuditRowsForTable(dataRef),
    [dataRef]
  );

  // A desktop table remount after the final search result arrives reproduces the
  // browser reflow that currently happens when switching mobile -> desktop.
  // This is done from AuditTrail only; SearchGlobalReportTable is not modified.
  const transTableKey = useMemo(
    () =>
      `audit-trans-${JSON.stringify(searchFilterTrans)}-${dataTransUpdatedAt || 0}`,
    [searchFilterTrans, dataTransUpdatedAt]
  );

  const refTableKey = useMemo(
    () => `audit-ref-${JSON.stringify(searchFilterRef)}-${dataRefUpdatedAt || 0}`,
    [searchFilterRef, dataRefUpdatedAt]
  );

  const handleSearch = () => {
    setIsManualSearch(true);

    if (activeTab === "transactions") {
      // Copy the current live filters only when Find is clicked.
      setSearchFilterTrans({ ...filterTrans });
      setHasSearchedTrans(true);
    } else {
      setSearchFilterRef({ ...filterRef });
      setHasSearchedRef(true);
    }
  };

  const handleReset = () => {
    if (activeTab === "transactions") {
      setFilterTrans(initialTrans);
      setSearchFilterTrans(initialTrans);
      setHasSearchedTrans(false);
      queryClient.removeQueries({ queryKey: ["auditData", "TRAN"] });
    } else {
      setFilterRef(initialRef);
      setSearchFilterRef(initialRef);
      setHasSearchedRef(false);
      queryClient.removeQueries({ queryKey: ["auditData", "REF"] });
    }

    setIsManualSearch(false);
  };

  const handleViewRow = (row) => {
    const originalRow = row?.__auditOriginalRow || row;

    if (activeTab === "reference") {
      setSelectedRowCompare(originalRow);
    } else {
      originalRow?.pathUrl &&
        window.open(originalRow.pathUrl, "_blank", "noopener,noreferrer");
    }
  };

  const handleTrackChanges = async (row) => {
    const originalRow = row?.__auditOriginalRow || row;
    const trailId = originalRow?.trailId;

    if (!trailId) {
      useSwalErrorAlert(
        "Track Changes",
        "No transaction snapshot is available for this audit event."
      );
      return;
    }

    setIsTrackChangesLoading(true);

    try {
      const { data: response } = await apiClient.post("getDocChanges", {
        PARAMS: JSON.stringify({ trailId }),
      });
      const raw = response?.data?.[0]?.result;
      let parsed = raw;

      if (typeof raw === "string") {
        try {
          parsed = JSON.parse(raw);
        } catch {
          throw new Error("The transaction change history returned an invalid response.");
        }
      }

      if (!parsed || typeof parsed !== "object") {
        throw new Error("No transaction change history was returned.");
      }

      setSelectedTrackChanges(parsed);
    } catch (error) {
      useSwalErrorAlert(
        "Track Changes Failed",
        error?.response?.data?.message ||
          error?.message ||
          "Unable to load transaction changes."
      );
    } finally {
      setIsTrackChangesLoading(false);
    }
  };

  const formatLabel = (key) =>
    String(key || "")
      .replace(/([A-Z])/g, " $1")
      .replace(/_/g, " ")
      .replace(/^./, (s) => s.toUpperCase())
      .trim();

  const renderCardValue = (key, value) => {
    if (value === null || value === undefined || value === "") return "—";

    const text = String(value);

    // Long JSON fields must not break the mobile card layout.
    if (["beforeVal", "afterVal"].includes(key)) {
      return text.length > 90 ? `${text.substring(0, 90)}...` : text;
    }

    return text;
  };

  const CardView = ({ data = [], type = "transactions" }) => {
    if (!data.length) {
      return (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 text-center text-sm text-gray-500">
          No records found.
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 gap-4">
        {data.map((row, index) => {
          const entries = Object.entries(row || {}).filter(
            ([key]) => !["pathUrl"].includes(key)
          );

          return (
            <div
              key={row.id || row.recNo || row.docNo || row.refCode || index}
              className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden min-w-0"
            >
              <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-gray-800 dark:text-gray-100 truncate">
                    {type === "transactions"
                      ? row.docName || row.docCode || row.docNo || "Transaction Record"
                      : row.refName || row.refCode || row.tblName || "Reference Record"}
                  </h3>

                  <p className="text-[11px] text-gray-500 truncate">
                    {type === "transactions"
                      ? row.docNo || row.branchName || "—"
                      : row.tblName || row.userName || "—"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleViewRow(row)}
                  className="ml-3 shrink-0 bg-blue-600 text-white px-3 h-8 rounded-md text-[11px] hover:bg-blue-700 transition-colors flex items-center gap-2"
                >
                  <FontAwesomeIcon
                    icon={type === "transactions" ? faExternalLinkAlt : faEye}
                  />
                  <span>View</span>
                </button>
                {type === "transactions" && (
                  <button
                    type="button"
                    disabled={!row?.trailId}
                    onClick={() => handleTrackChanges(row)}
                    className="shrink-0 bg-gray-500 text-white px-3 h-8 rounded-md text-[11px] hover:bg-gray-600 transition-colors flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Track Changes"
                  >
                    <FontAwesomeIcon icon={faHistory} />
                    <span className="hidden sm:inline">Track Changes</span>
                  </button>
                )}
              </div>

              <div className="px-4">
                <div className="grid grid-cols-1">
                  {entries.slice(0, 8).map(([key, value]) => (
                    <div
                      key={key}
                      className="grid grid-cols-[118px_minmax(0,1fr)] gap-2 items-start border-b border-gray-100 dark:border-gray-700 last:border-b-0 py-1.5 min-w-0"
                    >
                      <div className="text-[11px] text-gray-500 dark:text-gray-400 font-semibold shrink-0 leading-5">
                        {formatLabel(key)}
                      </div>

                      <div className="text-[12px] text-gray-700 dark:text-gray-200 text-right min-w-0 whitespace-pre-wrap break-all overflow-hidden leading-5">
                        {renderCardValue(key, value)}
                      </div>
                    </div>
                  ))}
                </div>

                {entries.length > 8 && (
                  <div className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => handleViewRow(row)}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-700"
                    >
                      See More ({entries.length - 8})
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const ClearButton = ({ onClear }) => (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClear();
      }}
      className="absolute right-8 top-1/2 -translate-y-1/2 text-gray-400 hover:text-red-500 z-10 p-1"
    >
      <FontAwesomeIcon icon={faTimes} className="text-[10px]" />
    </button>
  );

  return (
    <div className="global-ref-main-div-ui relative min-h-screen flex flex-col">
      <ComparisonModal
        data={selectedRowCompare}
        onClose={() => setSelectedRowCompare(null)}
      />
      <TrackChangesModal
        data={selectedTrackChanges}
        onClose={() => setSelectedTrackChanges(null)}
      />

      {((isManualSearch && (isFetchTrans || isFetchRef)) ||
        isTrackChangesLoading) && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-white/40 backdrop-blur-[1px]">
          <div className="flex flex-col items-center gap-2">
            <LoadingSpinner />
            {!isTrackChangesLoading && (
              <span className="text-blue-600 font-semibold text-sm">
                Fetching Audit Data...
              </span>
            )}
          </div>
        </div>
      )}

      <BranchLookupModal
        isOpen={modals.branch}
        onClose={(v) => {
          setModals((prev) => ({ ...prev, branch: false }));
          if (v) {
            setFilterTrans((p) => ({
              ...p,
              branchCode: v.branchCode,
              branchName: v.branchName,
            }));
          }
        }}
      />

      <HSDocLookupModal
        isOpen={modals.docCode}
        allowedDocCodes={allowedAuditDocCodes}
        onClose={(v) => {
          setModals((prev) => ({ ...prev, docCode: false }));
          if (v) {
            setFilterTrans((p) => ({
              ...p,
              docCode: v.docCode,
              docName: v.docName,
            }));
          }
        }}
      />

      <UsersLookupModal
        isOpen={modals.user}
        onClose={(selectedUser) => {
          setModals((prev) => ({ ...prev, user: false }));

          if (selectedUser) {
            if (activeTab === "transactions") {
              setFilterTrans((prev) => ({
                ...prev,
                userCode: selectedUser.userCode,
                userName: selectedUser.userName,
              }));
            } else {
              setFilterRef((prev) => ({
                ...prev,
                userCode: selectedUser.userCode,
                userName: selectedUser.userName,
              }));
            }
          }
        }}
      />

      <div className="global-ref-header-ui flex-none">
        <div className="w-full flex flex-col gap-3 md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center">
          <div className="min-w-0">
            <h1 className="global-ref-headertext-ui truncate">
              Audit Trail -{" "}
              {activeTab === "transactions" ? "Transactions" : "Reference File"}
            </h1>
          </div>

          <div className="flex justify-center">
            <div className="flex border-b border-gray-200 dark:border-gray-700">
              {["transactions", "reference"].map((tab) => (
                <button
                  key={tab}
                  onClick={() => {
                    setActiveTab(tab);
                    setIsManualSearch(false);
                  }}
                  className={`px-4 py-2 text-[12px] font-bold border-b-2 transition-all whitespace-nowrap ${
                    activeTab === tab
                      ? "border-blue-600 text-blue-600 bg-blue-50/50"
                      : "border-transparent text-gray-500"
                  }`}
                >
                  {tab === "transactions" ? "Transactions" : "Reference File"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-center md:justify-end gap-2">
            <ButtonBar
              buttons={[
                {
                  key: "search",
                  label: <span className="hidden sm:inline ml-2">Find</span>,
                  icon: faSearch,
                  onClick: handleSearch,
                  className:
                    "bg-blue-600 text-white w-8 sm:w-auto px-0 sm:px-4 h-8 rounded-md text-[11px] flex items-center justify-center",
                },
                {
                  key: "reset",
                  label: <span className="hidden sm:inline ml-2">Reset</span>,
                  icon: faUndo,
                  onClick: handleReset,
                  className:
                    "bg-blue-600 text-white w-8 sm:w-auto px-0 sm:px-4 h-8 rounded-md text-[11px] flex items-center justify-center",
                },
              ]}
            />
          </div>
        </div>
      </div>

      <div className="flex-none mt-44 sm:mt-24 bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-100 shadow-sm mx-0">
        {activeTab === "transactions" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
            <div className="relative">
              <FieldRenderer
                label="Branch"
                type="lookup"
                value={filterTrans.branchName}
                onLookup={() => setModals((prev) => ({ ...prev, branch: true }))}
              />
              {filterTrans.branchName && (
                <ClearButton
                  onClear={() =>
                    setFilterTrans((p) => ({
                      ...p,
                      branchCode: "",
                      branchName: "",
                    }))
                  }
                />
              )}
            </div>

            <div className="relative">
              <FieldRenderer
                label="Document Code"
                type="lookup"
                value={filterTrans.docName}
                onLookup={() => setModals((prev) => ({ ...prev, docCode: true }))}
              />
              {filterTrans.docName && (
                <ClearButton
                  onClear={() =>
                    setFilterTrans((p) => ({
                      ...p,
                      docCode: "",
                      docName: "",
                    }))
                  }
                />
              )}
            </div>

            <FieldRenderer
              label="Document No"
              type="text"
              value={filterTrans.docNo}
              onChange={(v) => setFilterTrans((p) => ({ ...p, docNo: v }))}
            />

            <div className="relative">
              <FieldRenderer
                label="User"
                type="lookup"
                value={filterTrans.userName}
                onLookup={() => setModals((p) => ({ ...p, user: true }))}
              />
              {filterTrans.userName && (
                <ClearButton
                  onClear={() =>
                    setFilterTrans((p) => ({
                      ...p,
                      userCode: "",
                      userName: "",
                    }))
                  }
                />
              )}
            </div>

            <FieldRenderer
              label="Starting Date"
              type="date"
              value={filterTrans.startDate}
              onChange={(v) => setFilterTrans((p) => ({ ...p, startDate: v }))}
            />

            <FieldRenderer
              label="Ending Date"
              type="date"
              value={filterTrans.endDate}
              onChange={(v) => setFilterTrans((p) => ({ ...p, endDate: v }))}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="relative">
              <FieldRenderer
                label="Reference File"
                type="text"
                value={filterRef.refFile}
                onChange={(v) => setFilterRef((p) => ({ ...p, refFile: v }))}
              />
              {filterRef.refFile && (
                <ClearButton
                  onClear={() =>
                    setFilterRef((p) => ({
                      ...p,
                      refFile: "",
                      refName: "",
                    }))
                  }
                />
              )}
            </div>

            <div className="relative">
              <FieldRenderer
                label="User"
                type="lookup"
                value={filterRef.userName}
                onLookup={() => setModals((p) => ({ ...p, user: true }))}
              />
              {filterRef.userName && (
                <ClearButton
                  onClear={() =>
                    setFilterRef((p) => ({
                      ...p,
                      userCode: "",
                      userName: "",
                    }))
                  }
                />
              )}
            </div>

            <FieldRenderer
              label="Starting Date"
              type="date"
              value={filterRef.startDate}
              onChange={(v) => setFilterRef((p) => ({ ...p, startDate: v }))}
            />

            <FieldRenderer
              label="Ending Date"
              type="date"
              value={filterRef.endDate}
              onChange={(v) => setFilterRef((p) => ({ ...p, endDate: v }))}
            />
          </div>
        )}
      </div>

      {isMobile && (
        <div className="mt-4 px-4 flex justify-end">
          <div className="inline-flex rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden bg-white dark:bg-gray-800 shadow-sm">
            <button
              type="button"
              onClick={() => setMobileView("card")}
              className={`px-3 h-9 text-[11px] font-semibold flex items-center gap-2 ${
                mobileView === "card"
                  ? "bg-blue-600 text-white"
                  : "text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
              }`}
            >
              <FontAwesomeIcon icon={faThLarge} />
              Card
            </button>

            <button
              type="button"
              onClick={() => setMobileView("table")}
              className={`px-3 h-9 text-[11px] font-semibold flex items-center gap-2 ${
                mobileView === "table"
                  ? "bg-blue-600 text-white"
                  : "text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
              }`}
            >
              <FontAwesomeIcon icon={faTable} />
              Table
            </button>
          </div>
        </div>
      )}

      {activeTab === "transactions" && (
      <div className="mt-4 p-4 min-w-0 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
        {isMobile && mobileView === "card" ? (
          <CardView data={dataTrans || []} type="transactions" />
        ) : (
          <SearchGlobalReportTable
            key={transTableKey}
            ref={tableRefTrans}
            isLoading={isColsTransLoading}
            columns={colsTrans}
            data={tableDataTrans}
            initialState={tableStateRef.current.transactions}
            itemsPerPage={50}
            showFilters
            rightActionLabel="View"
            onRowAction={handleViewRow}
            onRowActionsClick={handleTrackChanges}
            actionsIcon={faHistory}
            actionsTitle="Track Changes"
            isRowActionsDisabled={(row) => !row?.trailId}
            onStateChange={(tbl) => {
              tableStateRef.current.transactions = tbl;
            }}
          />
        )}
      </div>
      )}

      {activeTab === "reference" && (
      <div className="mt-4 p-4 min-w-0 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
        {isMobile && mobileView === "card" ? (
          <CardView data={dataRef || []} type="reference" />
        ) : (
          <SearchGlobalReportTable
            key={refTableKey}
            ref={tableRefRef}
            isLoading={isColsRefLoading}
            columns={colsRef}
            data={tableDataRef}
            initialState={tableStateRef.current.reference}
            itemsPerPage={50}
            showFilters
            rightActionLabel="View"
            onRowAction={handleViewRow}
            onStateChange={(tbl) => {
              tableStateRef.current.reference = tbl;
            }}
          />
        )}
      </div>
      )}
    </div>
  );
};

export default AuditTrail;
