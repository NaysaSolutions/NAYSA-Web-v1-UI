import DocumentStatusTrigger from "@/NAYSA Cloud/Approval/DocumentStatusTrigger.jsx";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Swal from "sweetalert2";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/NAYSA Cloud/Authentication/AuthContext.jsx";

// UI
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faMagnifyingGlass,
  faPlus,
  faSearch,
  faTrashAlt,
} from "@fortawesome/free-solid-svg-icons";

// Lookup/Modal
import BranchLookupModal from "../../../Lookup/SearchBranchRef.jsx";
import CurrLookupModal from "../../../Lookup/SearchCurrRef.jsx";
import CustomerMastLookupModal from "../../../Lookup/SearchCustMast.jsx";
import BillTermLookupModal from "../../../Lookup/SearchBillTermRef.jsx";
import CancelTranModal from "../../../Lookup/SearchCancelRef.jsx";
import PostTranModal from "../../../Lookup/SearchPostRef.jsx";
import AttachDocumentModal from "../../../Lookup/SearchAttachment.jsx";
import DocumentSignatories from "../../../Lookup/SearchSignatory.jsx";
import AllTranHistory from "../../../Lookup/SearchGlobalTranHistory.jsx";
import AllTranDocNo from "../../../Lookup/SearchDocNo.jsx";
import RCLookupModal from "../../../Lookup/SearchRCMast.jsx";
import SLMastLookupModal from "../../../Lookup/SearchSLMast.jsx";
import WarehouseLookupModal from "../../../Lookup/SearchWareMast.jsx";
import LocationLookupModal from "../../../Lookup/SearchLocation.jsx";
import COAMastLookupModal from "../../../Lookup/SearchCOAMast.jsx";
import WOLookupModal from "../../../Lookup/SearchWOIS.jsx";
import GlobalLookupModalv1 from "../../../Lookup/SearchGlobalLookupv1.jsx";
import { LoadingSpinner } from "@/NAYSA Cloud/Global/utilities.jsx";
import FieldRenderer from "@/NAYSA Cloud/Global/FieldRenderer.jsx";
import ItemBrandMatrixLookupModal from "../../../Lookup/SearchItemBrandMatrix.jsx";

// Configuration
import { postRequest, fetchDataJson, apiClient } from "../../../Configuration/BaseURL.jsx";
import { useReset } from "../../../Components/ResetContext.jsx";

import {
  docTypeNames,
  docTypes,
  docTypeVideoGuide,
  docTypePDFGuide,
} from "@/NAYSA Cloud/Global/doctype";

import {
  useTopBillTermRow,
  useTopRCRow,
  useTopForexRate,
  useTopCurrencyRow,
  useTopDocControlRow,
  useTopDocDropDown,
} from "@/NAYSA Cloud/Global/top1RefTable";

import {
  useTransactionUpsert,
  useGenerateGLEntries,
  useUpdateRowGLEntries,
  useUpdateRowEditEntries,
  useFetchTranData,
  useHandleCancel,
  useHandlePost,
} from "@/NAYSA Cloud/Global/procedure";

import { useHandlePrint } from "@/NAYSA Cloud/Global/report";

import {
  formatNumber,
  parseFormattedNumber,
  useSwalErrorAlert,
  useSwalshowSaveSuccessDialog,
} from "@/NAYSA Cloud/Global/behavior.jsx";

import {
  useSelectedHSColConfig,
} from "@/NAYSA Cloud/Global/selectedData";

// Header
import Header from "@/NAYSA Cloud/Components/Header";
import {
  transactionActionsCellStyle,
  transactionActionsHeaderStyle,
  useResizableTableColumns,
} from "@/NAYSA Cloud/Global/datatable.jsx";

// Keep the selected stock-layer identities; scale only their picked quantities.
const syncWOIssueQuantity = (row, quantity, parseNumber) => {
  const allocations = Array.isArray(row.quantityEditAllocations) ? row.quantityEditAllocations
    : Array.isArray(row.pickingAllocations) ? row.pickingAllocations : [];
  const originalTotal = allocations.reduce((sum, allocation) => sum + (parseNumber(allocation.pickQty || 0) || 0), 0);
  if (!allocations.length || originalTotal <= 0) return row;
  let originalRunning = 0;
  let allocatedRunning = 0;
  const updatedAllocations = allocations.map((allocation, index) => {
    originalRunning += parseNumber(allocation.pickQty || 0) || 0;
    const cumulativeQty = index === allocations.length - 1 ? quantity
      : Math.round(quantity * originalRunning / originalTotal * 1000000) / 1000000;
    const pickQty = Math.round((cumulativeQty - allocatedRunning) * 1000000) / 1000000;
    allocatedRunning = cumulativeQty;
    return { ...allocation, pickQty };
  });
  return { ...row, quantityEditAllocations: allocations, pickingAllocations: updatedAllocations, qtyPicked: quantity, quantityPicked: quantity,
    ...(Array.isArray(row.woIssueItems) && row.woIssueItems.length === 1 ? {
      woIssueItems: [{ ...row.woIssueItems[0], pickingAllocations: updatedAllocations, qtyPicked: quantity, quantityPicked: quantity }],
    } : {}),
  };
};

const getWOIssueHeaderValues = (workOrder = {}, pickedStock = {}, current = {}) => {
  const value = (row, ...keys) => keys.map((key) => row?.[key]).find((v) => v !== undefined && v !== null && String(v).trim() !== "") || "";
  const woRC = value(workOrder, "pickRcCode", "PICK_RC_CODE", "rcCode", "RC_CODE");
  const rcCode = woRC || value(current, "rcCode") || value(pickedStock, "rcCode", "RC_CODE");
  const rcName = woRC ? value(workOrder, "pickRcName", "PICK_RC_NAME", "rcName", "RC_NAME") || woRC
    : rcCode === current.rcCode ? current.rcName || rcCode : value(pickedStock, "rcName", "RC_NAME") || rcCode;
  const defaultWH = value(workOrder, "pickWhouseCode", "PICK_WHOUSE_CODE");
  const whCode = value(pickedStock, "warehouseCode", "whouseCode", "whCode", "WHOUSE_CODE") || defaultWH || current.WHcode || "";
  const whName = value(pickedStock, "warehouseName", "whouseName", "whName", "WHOUSE_NAME") ||
    (whCode === defaultWH ? value(workOrder, "pickWhouseName", "PICK_WHOUSE_NAME") : "") ||
    (whCode === current.WHcode ? current.WHname : "") || whCode;
  const locCode = value(pickedStock, "locationCode", "locCode", "LOC_CODE") ||
    (whCode === defaultWH ? value(workOrder, "pickLocCode", "PICK_LOC_CODE") : "") ||
    (whCode === current.WHcode ? current.locCode : "") || "";
  const locName = value(pickedStock, "locationName", "locName", "LOC_NAME") ||
    (whCode === defaultWH && locCode === value(workOrder, "pickLocCode", "PICK_LOC_CODE") ? value(workOrder, "pickLocName", "PICK_LOC_NAME") : "") ||
    (whCode === current.WHcode && locCode === current.locCode ? current.locName : "") || locCode;
  const reqRcCode = value(workOrder, "reqRcCode", "REQ_RC_CODE") || (woRC ? rcCode : current.reqRcCode || rcCode);
  const reqRcName = value(workOrder, "reqRcName", "REQ_RC_NAME") ||
    (reqRcCode === rcCode ? rcName : reqRcCode === current.reqRcCode ? current.reqRcName || reqRcCode : reqRcCode);
  return { rcCode, rcName, reqRcCode, reqRcName, WHcode: whCode, WHname: whName, locCode, locName,
    remarks: value(workOrder, "remarks", "REMARKS", "particular", "PARTICULAR") || current.remarks || "" };
};

/* =========================================================
   WORK ORDER PICKING — DELETE AND RE-PICK HELPERS

   handleDeleteRow uses these helpers to return a deleted WO item
   to the picking list. Keep sourceWOLineNo as the original WO line;
   lnNo is only the displayed transaction row number.

   Retain allocations belonging to undeleted stock rows and remove
   the deleted row's picks. Do not identify requirements by item code
   alone: the same item may appear on different WO lines.
   Re-picking replaces the matching WO requirement instead of
   appending it again, including retrieved rows without UI identities.
   These helpers update local form data only. Persistence continues
   through the existing transaction Save flow.
   ========================================================= */
const numberOf = value => Number(String(value ?? 0).replace(/,/g, "")) || 0;
const sourceLineOf = row => {
  const nested = row?.woIssueItems?.[0];
  const explicit = row?.sourceWOLineNo ?? row?.sourceLineNo ?? nested?.sourceWOLineNo;
  const group = String(row?.groupId || row?.group_id || "");
  const parsed = group.match(/^WO_LINE:(\d+)(?::|$)/i);
  const line = numberOf(explicit || parsed?.[1] || (/^\d+$/.test(group) ? group : 0));
  return line > 0 ? line : null;
};
const requirementKey = row => {
  const line = sourceLineOf(row);
  const code = String(row?.itemCode || row?.item_code || "").trim().toUpperCase();
  return line && code ? `${line}:${code}` : "";
};

// Restore the WO requirement, retaining picks from any undeleted stock layers.
const restoreDeletedWORequirement = ({ deletedRow, remainingRows = [], lookupItems = [], sourceItems = [], inventoryType }) => {
  const key = requirementKey(deletedRow);
  if (!key) return lookupItems;
  const source = sourceItems.find(row => requirementKey(row) === key)
    || lookupItems.find(row => requirementKey(row) === key)
    || deletedRow.woIssueItems?.find(row => requirementKey(row) === key)
    || deletedRow;
  const retained = remainingRows.filter(row => requirementKey(row) === key);
  const allocations = retained.flatMap(row => row.pickingAllocations || []);
  const retainedQty = retained.reduce((sum, row) => sum + numberOf(row.quantity ?? row.qtyNeeded), 0);
  const originalRemaining = source.unservedQty ?? source.remainingQty
    ?? (source.requiredQty != null ? Math.max(numberOf(source.requiredQty) - numberOf(source.issuedQty), 0) : null)
    ?? (numberOf(deletedRow.quantity ?? deletedRow.qtyNeeded) + retainedQty);
  const quantity = Math.max(numberOf(originalRemaining), retainedQty);
  const line = sourceLineOf(deletedRow);
  const restored = {
    ...source,
    invType: source.invType || inventoryType,
    sourceWOLineNo: line,
    lnNo: line,
    groupId: `WO_LINE:${line}`,
    requiredQty: source.requiredQty ?? quantity,
    unservedQty: quantity,
    quantity,
    qtyPicked: retainedQty,
    quantityPicked: retainedQty,
    balance: Math.max(quantity - retainedQty, 0),
    pickingAllocations: allocations,
    quantityEditAllocations: undefined,
  };
  return [...lookupItems.filter(row => requirementKey(row) !== key), restored]
    .sort((a, b) => (sourceLineOf(a) || 0) - (sourceLineOf(b) || 0));
};
// Re-picking replaces the original requirement, including retrieved rows without UI-only identities.
const mergeWOIssueDetailRows = (rows, replacement) => {
  const key = requirementKey(replacement);
  const matches = row => Boolean(replacement.sourceWOIssueIdentity && row.sourceWOIssueIdentity === replacement.sourceWOIssueIdentity)
    || Boolean(key && requirementKey(row) === key);
  const firstIndex = rows.findIndex(matches);
  const next = rows.filter(row => !matches(row));
  next.splice(firstIndex < 0 ? next.length : Math.min(firstIndex, next.length), 0, replacement);
  return next;
};

const FGIS = () => {
  const loadedFromUrlRef = useRef(false);
  const detailRowsGLRef = useRef([]);
  
  const { companyInfo, user, currentUserRow, getAllDropDown, refsLoaded, getAllTopHSDocRow } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();

  const [isViewDocument, setIsViewDocument] = useState(false);

useEffect(() => {
  const p = new URLSearchParams(location.search);
  setIsViewDocument(p.get("viewDocument") === "true");
}, [location.search]);

  const isViewDocumentUrl = isViewDocument;
  

  const { resetFlag } = useReset();

  const [topTab, setTopTab] = useState("details"); // "details" | "history"

  const [state, setState] = useState({
    // HS Option / Currency
    glCurrMode: "M",
    glCurrDefault: "PHP",
    withCurr2: false,
    withCurr3: false,
    glCurrGlobal1: "",
    glCurrGlobal2: "",
    glCurrGlobal3: "",

    // Document information
    documentName: "",
    documentSeries: "Auto",
    documentDocLen: 8,
    documentID: null,
    documentNo: "",
    documentStatus: "",
    status: "OPEN",

    // UI state
    activeTab: "basic",
    isLoading: false,
    showSpinner: false,
    isDocNoDisabled: true,
    isSaveDisabled: false,
    isResetDisabled: false,
    isFetchDisabled: true,

    // Header information
    header: {
      rr_date: new Date().toISOString().split("T")[0], // PR Date
    },

    branchCode: currentUserRow?.branchCode||"",
    branchName: currentUserRow?.branchName||"",

    tranType: "REG",

    // Responsibility Center / Requesting Dept
    // Responsibility Center / Requesting Dept
    reqRcCode: "",
    reqRcName: "",
    attention: "",
    vendCOde: "",
    vendName: "",

    // Currency information (not used by sproc_PHP_PR but kept for UI consistency)
    currCode: "",
    currName: "",
    currRate: "",
    defaultCurrRate: "1.000000",

    // Other Header Info (aligned to PR header fields)
    poTranTypes: [],
    fgisTranTypes: [],
    fgisCjoOption: "E",
    poTypes: [],
    selectedPoTranType: "",
    selectedPoType: "",
    cutoffCode: "",
    rcCode: "",
    rcName: "", // responsibility center name for display
    requestDept: "",
    vendCode: "",
    refPoNo1: "",
    refPrNo2: "",
    woNo: "",
    cjoId: "",
    cjoNo: "",
    cjoCustCode: "",
    cjoCustName: "",
    cjoPlateNo: "",
    isOpenReferenceCJO: false,
    bomCode: "",
    bomItemCode: "",
    bomItemName: "",
    bomUomCode: "",
    isOpenReferenceWO: false,
    remarks: "",
    billtermCode: "",
    billtermName: "",
    noReprints: "0",
    poCancelled: "",
    poNo: "",
    payTerm: "",
    userCode: user?.USER_CODE || user?.userCode,
    selectedPOStatus: "",
    // Warehouse / Location header values
    WHcode: "",
    WHname: "",
    locCode: "",
    locName: "",

    // Detail lines (PR dt1)
    detailRows: [],
    detailRowsGL: [],
    totalDebit: "0.00",
    totalCredit: "0.00",
    totalDebitFx1: "0.00",
    totalCreditFx1: "0.00",
    totalDebitFx2: "0.00",
    totalCreditFx2: "0.00",

    // Modal states
    modalContext: "",
    selectionContext: "",
    selectedRowIndex: null,
    currencyModalOpen: false,
    branchModalOpen: false,
    custModalOpen: false,
    billtermModalOpen: false,
    showCancelModal: false,
    showAttachModal: false,
    showSignatoryModal: false,
    showPostModal: false,
    showAllTranDocNo: false,
    showAccountModal: false,
    showRcModal: false,
    showSlModal: false,
    showWOLookup: false,
    showCJOLookup: false,
    cjoLookupRows: [],
    accountModalSource: null,
    // Modal flags
    warehouseLookupOpen: false,
    locationLookupOpen: false,
    drAcctLookupOpen: false,
    drAcctRowIndex: null,
    brandLookupOpen: false,

    // RC Lookup modal (table)
    rcLookupModalOpen: false,
    rcLookupContext: "", // "rc" or "reqDept"

    msLookupModalOpen: false,
    globalLookupRow: [],
    globalLookupHeader: [],
  });
  const [woLookupIssueItems, setWOLookupIssueItems] = useState([]);
  // Preserve original WO requirements for restoring items after deletion.
  const woRequirementSourceRef = useRef({ woNo: "", rows: [] });
  const [woLookupInventoryRows, setWOLookupInventoryRows] = useState([]);
  const [woLookupLoading, setWOLookupLoading] = useState(false);

  const updateState = (updates) => {
    setState((prev) => ({ ...prev, ...updates }));
  };

  const {
    documentName,
    documentSeries,
    documentDocLen,
    documentID,
    documentStatus,
    documentNo,
    status,

    activeTab,
    isLoading,
    showSpinner,

    isDocNoDisabled,
    isSaveDisabled,
    isResetDisabled,
    isFetchDisabled,
    poNo,
    selectedPOType,
    selectedRowIndex,

    glCurrMode,
    glCurrDefault,
    withCurr2,
    withCurr3,
    glCurrGlobal1,
    glCurrGlobal2,
    glCurrGlobal3,
    defaultCurrRate,
    poStatus,
    RRDate,

    // Header
    branchCode,
    branchName,
    payTerm,
    WHcode,

    // Responsibility Center
    rcCode,
    rcName,

    // Requesting Dept
    reqRcCode,
    reqRcName,
    vendCOde,

    currCode,
    currName,
    attention,
    poDate,
    cutoffFrom,
    cutoffTo,

    vendCode,
    vendName,

    poTranTypes,
    poTypes,
    selectedPoTranType,
    selectedPoType,
    cutoffCode,
    requestDept,
    dateNeeded,
    refPoNo1,
    refPrNo2,
    woNo,
    cjoId,
    cjoNo,
    cjoCustCode,
    cjoCustName,
    cjoPlateNo,
    isOpenReferenceCJO,
    remarks,
    billtermCode,
    billtermName,
    noReprints,
    poCancelled,
    userCode,
    currRate,
    drno,

    detailRows,
    detailRowsGL,
    totalDebit,
    totalCredit,
    totalDebitFx1,
    totalCreditFx1,
    totalDebitFx2,
    totalCreditFx2,

    // Modals
    currencyModalOpen,
    branchModalOpen,
    custModalOpen,
    billtermModalOpen,
    showCancelModal,
    showAttachModal,
    showSignatoryModal,
    showPostModal,
    showAllTranDocNo,
    showAccountModal,
    showRcModal,
    showSlModal,
    showWOLookup,
    showCJOLookup,
    cjoLookupRows,
    accountModalSource,
    brandLookupOpen,

    // RC Lookup
    rcLookupModalOpen,
    rcLookupContext,

    msLookupModalOpen,
    globalLookupRow,
    globalLookupHeader,
  } = state;

  const [header, setHeader] = useState({
    rr_date: new Date().toISOString().split("T")[0],
  });

  const [showTypeDropdown, setShowTypeDropdown] = useState(false);

  const [totals, setTotals] = useState({
    totalQtyNeeded: "",
  });

  // FGIS.jsx
  const docType = docTypes?.FGIS || "FGIS";

  const pdfLink = docTypePDFGuide[docType];
  const videoLink = docTypeVideoGuide[docType];
  const documentTitle =
    docTypeNames[docType] || "Finished Goods Issuance Slip";

  const displayStatus = status || "OPEN";
  const statusMap = {
    OPEN: "global-tran-stat-text-open-ui",
    FINALIZED: "global-tran-stat-text-finalized-ui",
    CANCELLED: "global-tran-stat-text-closed-ui",
    CLOSED: "global-tran-stat-text-finalized-ui",
  };
  const statusColor = statusMap[String(displayStatus).trim().toUpperCase()] || "";
  const isFormDisabled = isViewDocumentUrl || [displayStatus, documentStatus].some(value =>
    ["F", "FINALIZED", "POSTED", "X", "CANCELLED", "CLOSED", "C"].includes(String(value || "").trim().toUpperCase())
  );
  const isProductionTranType = String(state.tranType || "").trim().toUpperCase() === "PROD";
  const isCJOTranType = String(state.tranType || "").trim().toUpperCase() === "CJO";
  const isFgisCjoEnabled =
    String(state.fgisCjoOption || "D").trim().toUpperCase() === "E";

  const fgisTranTypeOptions = (state.fgisTranTypes || []).map((type) => ({
    value: String(type?.DROPDOWN_CODE || "").trim(),
    label: String(type?.DROPDOWN_NAME || type?.DROPDOWN_CODE || "").trim(),
  }));
  const preferWipDrAccount = true;
  const isOpenDocumentStatus = (value) =>
    ["", "O", "OPEN"].includes(String(value ?? "").trim().toUpperCase());

  const updateTotalsDisplay = (qtyNeeded) => {
    setTotals({
      totalQtyNeeded: formatNumber(qtyNeeded, 6),
    });
  };

  const getGLTotalsState = (rows) => {
    const sourceRows = Array.isArray(rows) ? rows : [];
    const debitSum = sourceRows.reduce((acc, row) => acc + (parseFormattedNumber(row.debit) || 0), 0);
    const creditSum = sourceRows.reduce((acc, row) => acc + (parseFormattedNumber(row.credit) || 0), 0);
    const debitFx1Sum = sourceRows.reduce((acc, row) => acc + (parseFormattedNumber(row.debitFx1) || 0), 0);
    const creditFx1Sum = sourceRows.reduce((acc, row) => acc + (parseFormattedNumber(row.creditFx1) || 0), 0);
    const debitFx2Sum = sourceRows.reduce((acc, row) => acc + (parseFormattedNumber(row.debitFx2) || 0), 0);
    const creditFx2Sum = sourceRows.reduce((acc, row) => acc + (parseFormattedNumber(row.creditFx2) || 0), 0);
    return {
      totalDebit: formatNumber(debitSum),
      totalCredit: formatNumber(creditSum),
      totalDebitFx1: formatNumber(debitFx1Sum),
      totalCreditFx1: formatNumber(creditFx1Sum),
      totalDebitFx2: formatNumber(debitFx2Sum),
      totalCreditFx2: formatNumber(creditFx2Sum),
    };
  };

  // ==========================
  // EFFECTS
  // ==========================

  useEffect(() => {
    if (resetFlag) {
      handleReset();
    }
    let timer;
    if (isLoading) {
      timer = setTimeout(() => updateState({ showSpinner: true }), 200);
    } else {
      updateState({ showSpinner: false });
    }
    return () => clearTimeout(timer);
  }, [resetFlag, isLoading]);

  useEffect(() => {
    updateState({ isDocNoDisabled: !!state.documentID });
  }, [state.documentID]);

  useEffect(() => {
    detailRowsGLRef.current = detailRowsGL || [];
    updateState(getGLTotalsState(detailRowsGL));
  }, [detailRowsGL]);

  useEffect(() => {
    handleReset();
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "F1") {
        e.preventDefault();
        updateState({ showAllTranDocNo: true });
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (glCurrMode && glCurrDefault && currCode) {
      loadCurrencyMode(glCurrMode, glCurrDefault, currCode);
    }
  }, [glCurrMode, glCurrDefault, currCode]);



  // ==========================
  // HEARTSTRONG - FGIS CJO OPTION
  // Same pattern used by SVI
  // ==========================
  useEffect(() => {
    let isMounted = true;

    const loadFgisCjoOption = async () => {
      try {
        const response = await apiClient.get("/getHSOption", { timeout: 3000 });

        let raw =
          response?.data?.data?.[0]?.result ??
          response?.data?.data?.[0] ??
          response?.data?.result ??
          response?.data?.data ??
          response?.data;

        if (typeof raw === "string") {
          try {
            raw = JSON.parse(raw);
          } catch {
            raw = {};
          }
        }

        if (Array.isArray(raw)) {
          raw = raw[0] || {};
        }

        if (raw?.result !== undefined) {
          let nested = raw.result;

          if (typeof nested === "string") {
            try {
              nested = JSON.parse(nested);
            } catch {
              nested = {};
            }
          }

          if (Array.isArray(nested)) {
            nested = nested[0] || {};
          }

          if (nested && typeof nested === "object") {
            raw = nested;
          }
        }

        const optionValue = String(
          raw?.FGIS_CJO ??
          raw?.fgisCjo ??
          raw?.fgis_cjo ??
          "D"
        )
          .trim()
          .toUpperCase();

        if (isMounted) {
          updateState({
            fgisCjoOption: optionValue === "E" ? "E" : "D",
          });
        }

        console.log("HS_OPTION FGIS_CJO:", optionValue, raw);
      } catch (error) {
        console.warn("Unable to load HS_OPTION.FGIS_CJO. Temporary fallback = E:", error);

        if (isMounted) {
          updateState({ fgisCjoOption: "E" });
        }
      }
    };

    loadFgisCjoOption();

    return () => {
      isMounted = false;
    };
  }, []);


  // ==========================
  // HEARTSTRONG - FGIS TRAN TYPES
  // Source is HS_DROPDOWN, same pattern used by SVI
  // ==========================
  useEffect(() => {
    let isMounted = true;

    const loadFGISTypes = async () => {
      try {
        const payload = {
          json_data: {
            dropdownColumn: "FGISTRAN_TYPE",
            docCode: docType,
          },
        };

        const response = await postRequest(
          "getHSDropdown",
          JSON.stringify(payload)
        );

        let raw =
          response?.data?.[0]?.result ??
          response?.data?.data?.[0]?.result ??
          response?.data?.result ??
          response?.data ??
          [];

        if (typeof raw === "string") {
          try {
            raw = JSON.parse(raw);
          } catch {
            raw = [];
          }
        }

        const sourceTypes = Array.isArray(raw) ? raw : [];

        const visibleTypes = isFgisCjoEnabled
          ? sourceTypes
          : sourceTypes.filter(
              (type) =>
                String(type?.DROPDOWN_CODE || "")
                  .trim()
                  .toUpperCase() !== "CJO"
            );

        if (!isMounted) return;

        const cjoAvailable = visibleTypes.some(
          (type) =>
            String(type?.DROPDOWN_CODE || "")
              .trim()
              .toUpperCase() === "CJO"
        );

        updateState({
          fgisTranTypes: visibleTypes,

          ...(String(state.tranType || "").trim().toUpperCase() === "CJO" &&
          !cjoAvailable &&
          !state.documentID
            ? {
                tranType: "REG",
                cjoId: "",
                cjoNo: "",
                isOpenReferenceCJO: false,
              }
            : {}),
        });

        console.log("FGIS Types:", visibleTypes);
      } catch (error) {
        console.error("Unable to load FGIS Types:", error);

        if (isMounted) {
          updateState({
            fgisTranTypes: [],
          });
        }
      }
    };

    loadFGISTypes();

    return () => {
      isMounted = false;
    };
  }, [docType, isFgisCjoEnabled]);

  // ==========================
  // INITIAL LOAD / RESET
  // ==========================

  const handleReset = () => {
    woRequirementSourceRef.current = { woNo: "", rows: [] };
    loadCompanyData();

    const today = new Date().toISOString().split("T")[0];

    updateState({
      header: { rr_date: today },
      branchCode: currentUserRow?.branchCode||"",
      branchName: currentUserRow?.branchName||"",
      cutoffCode: "",
      rcCode: "",
      rcName: "",
      reqRcCode: "",
      reqRcName: "",
      vendCode: "",
      vendName: "",
      dateNeeded: today, // <-- DEFAULT TO TODAY
      refPoNo1: "",
      refPrNo2: "",
      woNo: "",
      cjoId: "",
      cjoNo: "",
      cjoCustCode: "",
      cjoCustName: "",
      cjoPlateNo: "",
      isOpenReferenceCJO: false,
      bomCode: "",
      bomItemCode: "",
      bomItemName: "",
      bomUomCode: "",
      isOpenReferenceWO: false,
      remarks: "",
      documentNo: "",
      documentID: "",
      documentStatus: "",
      activeTab: "basic",
      isLoading: false,
      showSpinner: false,
      isDocNoDisabled: false,
      isSaveDisabled: false,
      isResetDisabled: false,
      isFetchDisabled: false,
      status: "OPEN",
      noReprints: "0",
      poCancelled: "",
      detailRows: [],
      detailRowsGL: [],
      totalDebit: "0.00",
      totalCredit: "0.00",
      totalDebitFx1: "0.00",
      totalCreditFx1: "0.00",
      totalDebitFx2: "0.00",
      totalCreditFx2: "0.00",
      rcLookupModalOpen: false,
      rcLookupContext: "",
      showAccountModal: false,
      showRcModal: false,
      showSlModal: false,
      showWOLookup: false,
      showCJOLookup: false,
      cjoLookupRows: [],
      showAllTranDocNo: false,
      accountModalSource: null,
      msLookupModalOpen: false,
      globalLookupRow: [],
      globalLookupHeader: [],
      tranType: "REG",
      WHcode: "",
      WHname: "",
      locCode: "",
      locName: "",
      warehouseLookupOpen: false,
      locationLookupOpen: false,
      drAcctCode: "",
      drAcctName: "",
    });

    updateTotalsDisplay(0);
  };

  const handleCloseWarehouseLookup = (row) => {
    if (!row) {
      updateState({ warehouseLookupOpen: false });
      return;
    }

    updateState({
      warehouseLookupOpen: false,
      WHcode: row?.whCode ?? "",
      WHname: row?.whName ?? "",
      locCode: "",
      locName: "",
    });
  };

  const handleCloseLocationLookup = (row) => {
    if (!row) {
      updateState({ locationLookupOpen: false });
      return;
    }

    updateState({
      locationLookupOpen: false,
      locCode: row?.locCode ?? "",
      locName: row?.locName ?? "",
      // optional: WHcode: row?.whCode ?? state.WHcode,
    });
  };

  const handleTranTypeChange = (value) => {
    const nextTranType = String(value || "REG").trim().toUpperCase();
    const currentTranType = String(state.tranType || "REG").trim().toUpperCase();

    if (nextTranType === currentTranType) return;

    setWOLookupIssueItems([]);
    setWOLookupInventoryRows([]);
    setShowTypeDropdown(false);

    updateState({
      tranType: nextTranType,
      woNo: "",
      cjoId: "",
      cjoNo: "",
      cjoCustCode: "",
      cjoCustName: "",
      cjoPlateNo: "",
      isOpenReferenceWO: false,
      isOpenReferenceCJO: false,
      showWOLookup: false,
      showCJOLookup: false,
      cjoLookupRows: [],
      bomCode: "",
      bomItemCode: "",
      bomItemName: "",
      bomUomCode: "",
      detailRows: [],
      detailRowsGL: [],
      custCode: nextTranType === "CJO" ? "" : state.custCode,
      custName: nextTranType === "CJO" ? "" : state.custName,
    });

    updateTotalsDisplay(0);
  };

  const replicateFirstRowValueToBlankRows = async (
    rows,
    index,
    field,
    value,
    extraData = {},
  ) => {
    if (index !== 0) return rows;

    const hasBlanks = rows.some(
      (row, rowIndex) =>
        rowIndex !== 0 &&
        (!row[field] || row[field].toString().trim() === ""),
    );

    if (!hasBlanks) return rows;

    const fieldLabels = {
      drAcctCode: "DR Account",
      rcCode: "RC Code",
      slCode: "SL Code",
      whouseCode: "Warehouse",
      locCode: "Location",
      itemStat: "Quality Status",
      lotNo: "Lot No.",
      bbDate: "BB Date",
      mrsNo: "MRS No.",
    };

    const result = await Swal.fire({
      title: "Replicate Data?",
      text: `Do you want to copy this ${fieldLabels[field] || field} to all blank rows?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, copy it!",
      cancelButtonText: "No",
    });

    if (!result.isConfirmed) return rows;

    return rows.map((row, rowIndex) => {
      if (
        rowIndex !== 0 &&
        (!row[field] || row[field].toString().trim() === "")
      ) {
        return { ...row, [field]: value, ...extraData };
      }
      return row;
    });
  };

  const handleCloseAccountModal = async (selectedAccount) => {
    console.log("🟦 COA MODAL CLOSED");
    console.log(
      "🟦 source:",
      accountModalSource,
      " rowIndex:",
      selectedRowIndex,
    );
    console.log("🟦 selectedAccount:", selectedAccount);

    // always close modal
    if (
      !selectedAccount ||
      selectedRowIndex === null ||
      selectedRowIndex === undefined
    ) {
      updateState({
        showAccountModal: false,
        selectedRowIndex: null,
        accountModalSource: null,
      });
      return;
    }

    const acctCode = selectedAccount?.acctCode ?? "";
    const acctName = selectedAccount?.acctName ?? "";

    if (accountModalSource === "drAcct") {
      console.log("✅ DR ACCT SELECTED:", { acctCode, acctName });

      const rows = [...(state.detailRows || [])];
      const row = { ...(rows[selectedRowIndex] || {}) };

      row.drAcctCode = acctCode;
      row.drAcctName = acctName;

      rows[selectedRowIndex] = row;

      const updatedRows = await replicateFirstRowValueToBlankRows(
        rows,
        selectedRowIndex,
        "drAcctCode",
        acctCode,
        { drAcctName: acctName },
      );

      updateState({
        detailRows: updatedRows,
        detailRowsGL: [],
        showAccountModal: false,
        selectedRowIndex: null,
        accountModalSource: null,
      });

      return; // prevent the updateState below from re-closing again
    }

    if (accountModalSource === "acctCode") {
      handleDetailChangeGL(selectedRowIndex, "acctCode", selectedAccount);
    }

    updateState({
      showAccountModal: false,
      selectedRowIndex: null,
      accountModalSource: null,
    });
  };

  const loadCompanyData = async () => {
    updateState({ isLoading: true });

    try {
      const poTypeDrop = await useTopDocDropDown(docType, "PO_TYPE");

      if (poTypeDrop) {
        updateState({
          poTypes: poTypeDrop,
          selectedPoType: poTypeDrop[0]?.DROPDOWN_CODE ?? "",
        });
      }

      // Keep currency defaults from the already-loaded company context.
      updateState({
        glCurrMode: state.glCurrMode || "M",
        glCurrDefault: companyInfo?.currCode || state.glCurrDefault || "PHP",
        currCode: companyInfo?.currCode || state.currCode || "PHP",
        currName: companyInfo?.currName || state.currName || "",
        currRate: formatNumber(companyInfo?.currRate || 1, 6),
      });
    } catch (err) {
      console.error("Error fetching FGIS company data:", err);
    } finally {
      updateState({ isLoading: false });
    }
  };

  const loadCurrencyMode = (
    mode = glCurrMode,
    defaultCurr = glCurrDefault,
    curr = currCode,
  ) => {
    const calcWithCurr3 = mode === "T";
    const calcWithCurr2 =
      (mode === "M" && defaultCurr !== curr) || mode === "D" || calcWithCurr3;

    updateState({
      glCurrMode: mode,
      withCurr2: calcWithCurr2,
      withCurr3: calcWithCurr3,
    });
  };

  const loadDocControl = async () => {
    const data = await useTopDocControlRow(docType);
    if (data) {
      updateState({
        documentName: data.docName,
        documentSeries: data.docName,
        documentDocLen: data.docName,
      });
    }
  };

  const loadDocDropDown = async () => {
    try {
      const payload = {
        json_data: {
          dropdownColumn: "FGISTRAN_TYPE",
          docCode: docType,
        },
      };

      const response = await postRequest(
        "getHSDropdown",
        JSON.stringify(payload)
      );

      let raw =
        response?.data?.[0]?.result ??
        response?.data?.data?.[0]?.result ??
        response?.data?.result ??
        response?.data ??
        [];

      if (typeof raw === "string") {
        try {
          raw = JSON.parse(raw);
        } catch {
          raw = [];
        }
      }

      const sourceTypes = Array.isArray(raw) ? raw : [];

      const visibleTypes = isFgisCjoEnabled
        ? sourceTypes
        : sourceTypes.filter(
            (type) =>
              String(type?.DROPDOWN_CODE || "")
                .trim()
                .toUpperCase() !== "CJO"
          );

      updateState({
        fgisTranTypes: visibleTypes,
      });
    } catch (error) {
      console.error("Unable to load FGIS Types:", error);
      updateState({ fgisTranTypes: [] });
    }
  };

  // ==========================
  // FETCH (GET) – FGIS HEADER + DT1 + DT2
  // ==========================

  const formatDateOnly = (value) => {
    if (!value) return "";
    const text = String(value);
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.substring(0, 10);

    const dateValue = new Date(value);
    return Number.isNaN(dateValue.getTime())
      ? text.substring(0, 10)
      : dateValue.toISOString().split("T")[0];
  };

  const parseRetrievedArray = (value) => {
    if (Array.isArray(value)) return value;
    if (!value) return [];

    if (typeof value === "string") {
      try {
        const parsedValue = JSON.parse(value);
        return parseRetrievedArray(parsedValue);
      } catch {
        return [];
      }
    }

    if (Array.isArray(value?.data)) return value.data;
    if (Array.isArray(value?.result)) return value.result;
    if (typeof value?.result === "string") return parseRetrievedArray(value.result);

    return [];
  };

  const normalizeFetchedTransaction = (value) => {
    if (!value) return {};

    if (typeof value === "string") {
      try {
        return normalizeFetchedTransaction(JSON.parse(value));
      } catch {
        return {};
      }
    }

    if (Array.isArray(value)) {
      return normalizeFetchedTransaction(value[0]);
    }

    if (typeof value?.result === "string") {
      return normalizeFetchedTransaction(value.result);
    }

    if (Array.isArray(value?.result)) {
      return normalizeFetchedTransaction(value.result[0]);
    }

    if (Array.isArray(value?.data)) {
      return normalizeFetchedTransaction(value.data[0]);
    }

    return value;
  };

  const getFirstValue = (...values) => {
    for (const value of values) {
      if (value !== undefined && value !== null && String(value).trim() !== "") {
        return value;
      }
    }
    return "";
  };

  const fetchTranData = async (fgisNo, branchCode, direction = "") => {
    woRequirementSourceRef.current = { woNo: "", rows: [] };
    setWOLookupIssueItems([]);
    const resetState = () => {
      updateState({
        documentNo: "",
        documentID: "",
        documentStatus: "",
        status: "OPEN",
        tranType: getFirstValue(
    data.tranType,
    data.tran_type,
    data.TRANTYPE,
    data.TRAN_TYPE,
    "REG"
),
        isDocNoDisabled: false,
        isFetchDisabled: false,
        WHcode: "",
        WHname: "",
        locCode: "",
        locName: "",
        woNo: "",
        isOpenReferenceWO: false,
        detailRows: [],
        detailRowsGL: [],
      });
      updateTotalsDisplay(0);
    };

    updateState({ isLoading: true });

    try {
      const rawData = await useFetchTranData(fgisNo, branchCode, docType, "fgisNo", direction);
      const data = normalizeFetchedTransaction(rawData);

      console.log("✅ FGIS Retrieved Data:", data);
      console.log("✅ FGIS Retrieved DT1:", parseRetrievedArray(data.dt1));
      console.log("✅ FGIS Retrieved DT2:", parseRetrievedArray(data.dt2));

      if (!data?.fgisId && !data?.fgisNo) {
        Swal.fire({
          icon: "info",
          title: "No Records Found",
          text: "Transaction does not exist.",
        });
        return resetState();
      }

      const fgisDateForHeader = formatDateOnly(data.fgisDate || data.fgis_date || data.documentDate) || new Date().toISOString().split("T")[0];
      const dt1 = parseRetrievedArray(data.dt1);
      const dt2 = parseRetrievedArray(data.dt2);

      const retrievedDetailRows = dt1.map((item, index) => {
        const itemAmountValue = item.itemAmount ?? item.item_amount ?? item.amount ?? 0;
        const qtyValue = item.quantity ?? item.qtyIssued ?? 0;
        const qtyHandValue = item.qtyHand ?? item.qty_hand ?? item.qtyOnHand ?? qtyValue ?? 0;

        return {
          ...item,
          lnNo: item.lnNo ?? item.lineNo ?? item.line_no ?? index + 1,
          itemCode: item.itemCode || item.item_code || "",
          itemName: item.itemName || item.itemDesc || item.item_name || "",
          brandCode: item.brandCode || item.brand_code || "",
          brandName: item.brandName || item.brand_name || "",
          categCode: item.categCode || item.categ_code || "",
          uomCode: item.uomCode || item.uom_code || "",
          quantity: formatNumber(qtyValue, 6),
          unitCost: formatNumber(item.unitCost ?? item.unit_cost ?? 0, 6),
          amount: formatNumber(itemAmountValue, 2),
          itemAmount: formatNumber(itemAmountValue, 2),
          lotNo: item.lotNo || item.lot_no || "",
          qstatCode: item.qstatCode || item.qsCode || item.qstat_code || item.itemStat || "",
          itemStat: item.itemStat || item.qstatCode || item.qsCode || item.qstat_code || "",
          bbDate: formatDateOnly(item.bbDate || item.bb_date),
          qtyHand: formatNumber(qtyHandValue, 6),
          qtyOnHand: formatNumber(qtyHandValue, 6),
          ...getDetailStockLocation(item),
          acctCode: getFirstValue(item.acctCode, item.acct_code, item.drAcctCode),
          drAcctCode: getFirstValue(item.drAcctCode, item.acctCode, item.acct_code),
          drAcctName: getFirstValue(item.drAcctName, item.acctName, item.acct_name),
          rcCode: getFirstValue(item.rcCode, item.rc_code, data.rcCode, data.reqRcCode),
          slTypeCode: item.slTypeCode || item.sltypeCode || item.sltype_code || "",
          sltypeCode: item.sltypeCode || item.slTypeCode || item.sltype_code || "",
          slCode: item.slCode || item.sl_code || "",
          groupId: item.groupId || item.group_id || "",
          uniqueKey: item.uniqueKey || item.unique_key || "",
          operation: item.operation || "S",
          oldValue: item.oldValue || item.old_value || "",
          cjoId: getFirstValue(item.cjoId, item.cjo_id),
          cjoLineNo: getFirstValue(item.cjoLineNo, item.cjo_line_no),
          cjoRemainingQty: formatNumber(getFirstValue(item.cjoRemainingQty, item.cjo_remaining_qty, 0), 6),
        };
      });

      const formattedGLRows = dt2.map((glRow, index) => ({
        ...glRow,
        id: glRow.id || index + 1,
        recNo: glRow.recNo || glRow.rec_no || String(index + 1),
        acctCode: glRow.acctCode || glRow.acct_code || "",
        acctName: glRow.acctName || glRow.acct_name || "",
        rcCode: glRow.rcCode || glRow.rc_code || "",
        rcName: glRow.rcName || glRow.rc_name || "",
        sltypeCode: glRow.sltypeCode || glRow.slTypeCode || glRow.sltype_code || "",
        slTypeCode: glRow.slTypeCode || glRow.sltypeCode || glRow.sltype_code || "",
        slCode: glRow.slCode || glRow.sl_code || "",
        slName: glRow.slName || glRow.sl_name || "",
        particular: glRow.particular || glRow.particulars || "",
        vatCode: glRow.vatCode || glRow.vat_code || "",
        vatName: glRow.vatName || glRow.vat_name || "",
        atcCode: glRow.atcCode || glRow.atc_code || "",
        atcName: glRow.atcName || glRow.atc_name || "",
        debit: formatNumber(glRow.debit ?? 0),
        credit: formatNumber(glRow.credit ?? 0),
        debitFx1: formatNumber(glRow.debitFx1 ?? glRow.debit_fx1 ?? 0),
        creditFx1: formatNumber(glRow.creditFx1 ?? glRow.credit_fx1 ?? 0),
        debitFx2: formatNumber(glRow.debitFx2 ?? glRow.debit_fx2 ?? 0),
        creditFx2: formatNumber(glRow.creditFx2 ?? glRow.credit_fx2 ?? 0),
        slRefNo: glRow.slRefNo || glRow.slref_no || "",
        slRefDate: formatDateOnly(glRow.slRefDate || glRow.slref_date),
        remarks: glRow.remarks || "",
        dt1Lineno: glRow.dt1Lineno || glRow.dt1LineNo || "",
      }));

      const totalQty = retrievedDetailRows.reduce(
        (acc, r) => acc + (parseFormattedNumber(r.quantity ?? 0) || 0),
        0,
      );
      updateTotalsDisplay(totalQty);

      const retrievedRcCode = getFirstValue(
        data.rcCode,
        data.rc_code,
        data.reqRcCode,
        data.req_rc_code,
        retrievedDetailRows.find((row) => row.rcCode)?.rcCode,
      );

      const retrievedReqRcCode = getFirstValue(
        data.reqRcCode,
        data.req_rc_code,
        data.requestDeptCode,
        retrievedRcCode,
      );

      let retrievedRcName = getFirstValue(data.rcName, data.rc_name);
      let retrievedReqRcName = getFirstValue(data.reqRcName, data.req_rc_name, data.requestDeptName);

      if (retrievedRcCode && !retrievedRcName) {
        try {
          const rcRow = await useTopRCRow(retrievedRcCode);
          retrievedRcName = getFirstValue(rcRow?.rcName, rcRow?.RC_NAME, rcRow?.rc_name, retrievedRcCode);
        } catch (rcError) {
          console.warn("Unable to fetch FGIS RC name:", rcError);
          retrievedRcName = retrievedRcCode;
        }
      }

      if (retrievedReqRcCode && !retrievedReqRcName) {
        if (retrievedReqRcCode === retrievedRcCode && retrievedRcName) {
          retrievedReqRcName = retrievedRcName;
        } else {
          try {
            const reqRcRow = await useTopRCRow(retrievedReqRcCode);
            retrievedReqRcName = getFirstValue(reqRcRow?.rcName, reqRcRow?.RC_NAME, reqRcRow?.rc_name, retrievedReqRcCode);
          } catch (reqRcError) {
            console.warn("Unable to fetch FGIS Requesting Dept name:", reqRcError);
            retrievedReqRcName = retrievedReqRcCode;
          }
        }
      }

      const retrievedWhCode = getFirstValue(data.whCode, data.whouseCode, data.WHCode, data.whouse_code);
      const retrievedWhName = getFirstValue(data.whName, data.whouseName, data.WHName, data.whouse_name, retrievedWhCode);
      const retrievedLocCode = getFirstValue(data.locCode, data.LocCode, data.locationCode, data.loc_code);
      const retrievedLocName = getFirstValue(data.locName, data.LocName, data.locationName, data.loc_name, retrievedLocCode);

      setHeader((prev) => ({ ...prev, rr_date: fgisDateForHeader }));
      updateState({
        documentStatus: getFirstValue(data.fgisStatus, data.fgis_status),
        status: getFirstValue(data.docStatus, data.fgisStatus, data.status, "OPEN"),
        documentID: getFirstValue(data.fgisId, data.fgis_id),
        documentNo: getFirstValue(data.fgisNo, data.fgis_no, fgisNo),
        branchCode: getFirstValue(data.branchCode, data.branch_code, branchCode),
        header: { rr_date: fgisDateForHeader },
        rcCode: retrievedRcCode || "",
        rcName: retrievedRcName || retrievedRcCode || "",
        reqRcCode: retrievedReqRcCode || "",
        reqRcName: retrievedReqRcName || retrievedReqRcCode || "",
        refPoNo1: getFirstValue(data.refDocNo1, data.refNo1),
        refPrNo2: getFirstValue(data.refDocNo2, data.refNo2),
        tranType: getFirstValue(data.tranType, data.tran_type, data.TRANTYPE, data.TRAN_TYPE, "REG"),
        woNo: getFirstValue(data.woNo, data.wo_no, data.WO_NO),
        cjoId: getFirstValue(data.cjoId, data.cjo_id, data.CJO_ID),
        cjoNo: getFirstValue(data.cjoNo, data.cjo_no, data.CJO_NO),
        cjoCustCode: getFirstValue(data.cjoCustCode, data.custCode, data.cust_code),
        cjoCustName: getFirstValue(data.cjoCustName, data.custName, data.cust_name),
        cjoPlateNo: getFirstValue(data.cjoPlateNo, data.plateNo, data.plate_no),
        bomCode: getFirstValue(data.bomCode, data.bom_code, data.BOM_CODE),
        bomItemCode: getFirstValue(data.bomItemCode, data.bom_item_code, data.itemCode, data.item_code, data.ITEM_CODE),
        bomItemName: getFirstValue(data.bomItemName, data.bom_item_name, data.itemName, data.itemDesc, data.item_name, data.ITEM_NAME),
        bomUomCode: getFirstValue(data.bomUomCode, data.bom_uom_code, data.uomCode, data.uom_code, data.UOM_CODE),
        isOpenReferenceWO: Boolean(getFirstValue(data.woNo, data.wo_no, data.WO_NO)),
        isOpenReferenceCJO: Boolean(getFirstValue(data.cjoId, data.cjo_id, data.CJO_ID)),
        custCode: getFirstValue(data.cjoCustCode, data.custCode, data.cust_code, state.custCode),
        custName: getFirstValue(data.cjoCustName, data.custName, data.cust_name, state.custName),
        remarks: data.remarks || "",
        WHcode: retrievedWhCode || "",
        WHname: retrievedWhName || retrievedWhCode || "",
        locCode: retrievedLocCode || "",
        locName: retrievedLocName || retrievedLocCode || "",
        noReprints: data.noReprints ?? "0",
        poCancelled: data.fgisCancelled || "",
        detailRows: retrievedDetailRows,
        detailRowsGL: formattedGLRows,
        isDocNoDisabled: true,
        isFetchDisabled: true,
      });
    } catch (error) {
      console.error("Error fetching FGIS transaction data:", error);
      Swal.fire({
        icon: "error",
        title: "Fetch Error",
        text: error?.response?.data?.message || error?.message || "Unable to fetch transaction.",
      });
      resetState();
    } finally {
      updateState({ isLoading: false });
    }
  };

  const pickFirstValue = (...values) => {
    for (const value of values) {
      if (value !== undefined && value !== null && String(value).trim() !== "") {
        return String(value).trim();
      }
    }
    return "";
  };

  const parseLookupResultRows = (response) => {
    const unwrap = (value) => {
      if (value?.data?.data !== undefined) return unwrap(value.data.data);
      if (value?.data !== undefined) return unwrap(value.data);
      if (Array.isArray(value) && value[0]?.result !== undefined) return unwrap(value[0].result);
      if (value?.result !== undefined) return unwrap(value.result);

      if (typeof value === "string" && value.trim() !== "") {
        try {
          return unwrap(JSON.parse(value));
        } catch {
          return value;
        }
      }

      return value;
    };

    const parsed = unwrap(response);

    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === "object") return [parsed];
    return [];
  };

  const getApiErrorMessage = (error) =>
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    "Unknown server error";

  const getWOIssueInventoryType = (issueItem = {}) => {
    const itemCode = String(
      getFirstValue(
        issueItem.itemCode,
        issueItem.ITEM_CODE,
        issueItem.item_code,
        issueItem.rmCode,
        issueItem.RM_CODE,
        issueItem.msCode,
        issueItem.MS_CODE,
        issueItem.fgCode,
        issueItem.FG_CODE,
      )
    ).trim().toUpperCase();
    const rawType = String(
      getFirstValue(
        issueItem.invType,
        issueItem.INV_TYPE,
        issueItem.type,
        issueItem.TYPE,
        issueItem.inventoryType,
        issueItem.INVENTORY_TYPE,
      )
    ).trim().toUpperCase();

    if (rawType.includes("RM") || rawType.includes("RAW")) return "RM";
    if (rawType.includes("MS") || rawType.includes("MATERIAL") || rawType.includes("SUPPL")) return "MS";
    if (rawType.includes("VE") || rawType.includes("VEHICLE")) return "VE";
    if (itemCode.startsWith("RM")) return "RM";
    if (itemCode.startsWith("MS")) return "MS";
    if (itemCode.startsWith("VE")) return "VE";
    return "FG";
  };

  const getWOIssueInventoryLookupEndpoint = (issueItem = {}) => {
    const invType = getWOIssueInventoryType(issueItem);

    return {
      FG: "getInvLookupFG",
      RM: "getInvLookupRM",
      MS: "getInvLookupMS",
      VE: "getInvLookupVE",
    }[invType] || "getInvLookupFG";
  };

  const getDetailStockLocation = (row = {}) => ({
    whouseCode: getFirstValue(row.whouseCode, row.whCode, row.warehouseCode, row.whouse_code, row.WHCode, row.WH_CODE, row.WHOUSE_CODE),
    whouseName: getFirstValue(row.whouseName, row.whName, row.warehouseName, row.whouse_name, row.WHName, row.WH_NAME, row.WHOUSE_NAME),
    locCode: getFirstValue(row.locCode, row.locationCode, row.LocCode, row.loc_code, row.LOC_CODE),
    locName: getFirstValue(row.locName, row.locationName, row.LocName, row.loc_name, row.LOC_NAME),
  });

  const normalizeWOInventoryRow = (row = {}, index = 0, issueItem = {}) => {
    const stockLocation = getDetailStockLocation(row);
    const qtyHandValue = getFirstValue(row.qtyHand, row.QTY_HAND, row.qtyOnHand, row.QTY_ON_HAND, row.onHandQty, row.ON_HAND_QTY, 0);
    const qtyAllocatedValue = getFirstValue(row.qtyAllocated, row.QTY_ALLOCATED, row.qtyAlloc, row.allocatedQty, row.ALLOCATED_QTY, 0);
    const qtyAvailableValue = getFirstValue(row.qtyAvailable, row.QTY_AVAILABLE, row.remainingAvailable, row.REMAINING_AVAILABLE, qtyHandValue);
    const qtyPickedValue = getFirstValue(row.qtyPicked, row.QTY_PICKED, row.pickQty, row.PICK_QTY, 0);

    return {
      ...row,
      lnNo: getFirstValue(row.lnNo, row.lineNo, row.line_no, row.priorityNo, index + 1),
      itemCode: getFirstValue(row.itemCode, row.item_code, row.ITEM_CODE, issueItem.itemCode),
      whCode: stockLocation.whouseCode,
      ...stockLocation,
      lotNo: getFirstValue(row.lotNo, row.LOT_NO),
      controlNo: getFirstValue(row.controlNo, row.CONTROL_NO, row.uniqueKey, row.unique_key),
      bbDate: formatDateOnly(getFirstValue(row.bbDate, row.BB_DATE, row.bestBeforeDate)),
      qcStatus: getFirstValue(row.qcStatus, row.QC_STATUS, row.qualityStatus, row.qstatCode, row.QSTAT_CODE),
      qtyHand: formatNumber(qtyHandValue, 6),
      qtyOnHand: formatNumber(qtyHandValue, 6),
      onHandQty: formatNumber(qtyHandValue, 6),
      qtyAllocated: formatNumber(qtyAllocatedValue, 6),
      allocatedQty: formatNumber(qtyAllocatedValue, 6),
      qtyAvailable: formatNumber(qtyAvailableValue, 6),
      remainingAvailable: formatNumber(qtyAvailableValue, 6),
      qtyPicked: formatNumber(qtyPickedValue, 6),
      pickQty: formatNumber(qtyPickedValue, 6),
      balance: formatNumber(
        getFirstValue(
          row.balance,
          row.BALANCE,
          (parseFormattedNumber(qtyAvailableValue) || 0) - (parseFormattedNumber(qtyPickedValue) || 0),
        ),
        6,
      ),
    };
  };

  const getWOIssueStockRows = async (issueItem = {}, index = 0) => {
    const endpoint = getWOIssueInventoryLookupEndpoint(issueItem);
    const issueItemCode = String(issueItem.itemCode || "").trim();

    const response = await fetchDataJson(endpoint, {
      userCode: state.userCode || user?.USER_CODE || user?.userCode || "",
      branchCode: state.branchCode || "",
      whouseCode: state.WHcode || "",
      locCode: state.locCode || "",
      itemCode: issueItemCode,
      docType: "FGIS",
      tranType: "IL",
    });

    return parseLookupResultRows(response)
      .filter((row) => {
        const rowItemCode = String(
          getFirstValue(row.itemCode, row.item_code, row.ITEM_CODE)
        ).trim();
        const qtyHand = parseFormattedNumber(
          getFirstValue(row.qtyHand, row.QTY_HAND, row.qtyOnHand, row.QTY_ON_HAND, row.onHandQty, row.ON_HAND_QTY, 0)
        ) || 0;

        return (!issueItemCode || rowItemCode === issueItemCode) && qtyHand > 0;
      })
      .map((row, rowIndex) => normalizeWOInventoryRow(row, rowIndex, issueItem));
  };

  const getItemCategoryCode = (item) =>
    pickFirstValue(
      item?.categCode,
      item?.categ_code,
      item?.CATEG_CODE,
      item?.categoryCode,
      item?.CATEGORY_CODE,
      item?.itemCategCode,
      item?.ITEM_CATEG_CODE,
      item?.fgCategCode,
      item?.fgcategCode,
      item?.FGCATEG_CODE,
      item?.rmCategCode,
      item?.rmcategCode,
      item?.rm_categ_code,
      item?.rmcateg_code,
      item?.RMCATEG_CODE,
      item?.msCategCode,
      item?.mscategCode,
      item?.ms_categ_code,
      item?.mscateg_code,
      item?.MSCATEG_CODE,
    );

  const getDefaultDrAccountFromItem = (item, preferWipAccount = preferWipDrAccount) => ({
    // Production issue rows debit WIP. Regular issue rows keep the inventory-account default.
    // The field remains editable in Item Detail after defaulting.
    code: pickFirstValue(
      ...(preferWipAccount
        ? [
            item?.wipAcct,
            item?.wip_acct,
            item?.WIP_ACCT,
            item?.wipAcctCode,
            item?.wipacctCode,
            item?.wipacct_code,
            item?.WIPACCT_CODE,
            item?.wipAccount,
            item?.wipAccountCode,
            item?.WIP_ACCOUNT,
            item?.WIP_ACCOUNT_CODE,
          ]
        : []),
      item?.drAcctCode,
      item?.DRACCT_CODE,
      item?.defaultDrAcctCode,
      item?.DEFAULT_DRACCT_CODE,
      item?.invAcct,
      item?.inv_acct,
      item?.INV_ACCT,
      item?.invAcctCode,
      item?.invacctCode,
      item?.invacct_code,
      item?.inv_acct_code,
      item?.INVACCT_CODE,
      item?.INV_ACCT_CODE,
      item?.inventoryAcct,
      item?.inventoryAcctCode,
      item?.INVENTORY_ACCT,
      item?.INVENTORY_ACCT_CODE,
      item?.expAcctCode,
      item?.expacctCode,
      item?.EXPACCT_CODE,
      item?.expacct_code,
      item?.ExpAcctCode,
      item?.EXP_ACCT_CODE,
      item?.expenseAcctCode,
      item?.EXPENSE_ACCT_CODE,
      item?.categExpAcctCode,
      item?.CATEG_EXPACCT_CODE,
      item?.acctCode,
      item?.acct_code,
      item?.ACCT_CODE,
    ),
    name: pickFirstValue(
      ...(preferWipAccount
        ? [
            item?.wipAcctName,
            item?.wipacctName,
            item?.wip_acct_name,
            item?.WIPACCT_NAME,
            item?.WIP_ACCT_NAME,
            item?.wipAccountName,
            item?.WIP_ACCOUNT_NAME,
          ]
        : []),
      item?.drAcctName,
      item?.DRACCT_NAME,
      item?.defaultDrAcctName,
      item?.DEFAULT_DRACCT_NAME,
      item?.invAcctName,
      item?.invacctName,
      item?.invacct_name,
      item?.inv_acct_name,
      item?.INVACCT_NAME,
      item?.INV_ACCT_NAME,
      item?.inventoryAcctName,
      item?.INVENTORY_ACCT_NAME,
      item?.expAcctName,
      item?.expacctName,
      item?.EXPACCT_NAME,
      item?.expacct_name,
      item?.ExpAcctName,
      item?.EXP_ACCT_NAME,
      item?.expenseAcctName,
      item?.EXPENSE_ACCT_NAME,
      item?.categExpAcctName,
      item?.CATEG_EXPACCT_NAME,
      item?.acctName,
      item?.acct_name,
      item?.ACCT_NAME,
    ),
  });

  const resolveDefaultDrAccount = (item, options = {}) =>
    getDefaultDrAccountFromItem(item, options.preferWipAccount ?? preferWipDrAccount);

  const fetchInventoryLookupRowForItem = async (item = {}) => {
    const itemCode = String(getFirstValue(item.itemCode, item.ITEM_CODE, item.item_code, item.rmCode, item.RM_CODE, item.msCode, item.MS_CODE, item.fgCode, item.FG_CODE)).trim();
    if (!itemCode) return {};

    const endpoint = getWOIssueInventoryLookupEndpoint(item);

    try {
      const response = await fetchDataJson(endpoint, {
        userCode: state.userCode || user?.USER_CODE || user?.userCode || "",
        branchCode: state.branchCode || "",
        whouseCode: item.whouseCode || item.whCode || "",
        whCode: item.whouseCode || item.whCode || "",
        locCode: item.locCode || "",
        itemCode,
        search: itemCode,
        docType: "FGIS",
        tranType: "IL",
      });

      const rows = parseLookupResultRows(response);

      const targetUniqueKey = String(
        getFirstValue(item.stockUniqueKey, item.uniqueKey, item.unique_key, item.STOCK_UNIQUE_KEY)
      ).trim();
      const targetWhouse = String(
        getFirstValue(item.whouseCode, item.whCode, item.WH_CODE, item.WHOUSE_CODE)
      ).trim();
      const targetLoc = String(
        getFirstValue(item.locCode, item.locationCode, item.LOC_CODE)
      ).trim();
      const targetLot = String(getFirstValue(item.lotNo, item.LOT_NO)).trim();
      const targetQstat = String(
        getFirstValue(item.qstatCode, item.itemStat, item.QSTAT_CODE)
      ).trim();
      const targetBbDate = formatDateOnly(
        getFirstValue(item.bbDate, item.BB_DATE)
      );

      const getRowItemCode = (row) =>
        String(
          getFirstValue(
            row.itemCode, row.ITEM_CODE, row.item_code,
            row.rmCode, row.RM_CODE, row.msCode, row.MS_CODE, row.fgCode, row.FG_CODE
          )
        ).trim();

      const exactUniqueKeyRow = targetUniqueKey
        ? rows.find((row) =>
            String(
              getFirstValue(row.uniqueKey, row.unique_key, row.STOCK_UNIQUE_KEY, row.controlNo)
            ).trim() === targetUniqueKey
          )
        : null;

      const exactLayerRow = rows.find((row) => {
        if (getRowItemCode(row) !== itemCode) return false;

        const rowWhouse = String(
          getFirstValue(row.whouseCode, row.whCode, row.WH_CODE, row.WHOUSE_CODE)
        ).trim();
        const rowLoc = String(
          getFirstValue(row.locCode, row.locationCode, row.LOC_CODE)
        ).trim();
        const rowLot = String(getFirstValue(row.lotNo, row.LOT_NO)).trim();
        const rowQstat = String(
          getFirstValue(row.qstatCode, row.itemStat, row.QSTAT_CODE, row.qualityStatus)
        ).trim();
        const rowBbDate = formatDateOnly(getFirstValue(row.bbDate, row.BB_DATE));

        return (
          (!targetWhouse || rowWhouse === targetWhouse) &&
          (!targetLoc || rowLoc === targetLoc) &&
          (!targetLot || rowLot === targetLot) &&
          (!targetQstat || rowQstat === targetQstat) &&
          (!targetBbDate || rowBbDate === targetBbDate)
        );
      });

      return (
        exactUniqueKeyRow ||
        exactLayerRow ||
        rows.find((row) => getRowItemCode(row) === itemCode) ||
        rows[0] ||
        {}
      );
    } catch (error) {
      console.warn(`Unable to fetch inventory lookup row for ${itemCode}:`, error);
      return {};
    }
  };

  const getItemMasterLookupDocType = (item = {}) => {
    const invType = getWOIssueInventoryType(item);
    return {
      FG: "PRFG",
      RM: "PRRM",
      MS: "PRMS",
    }[invType] || "PRFG";
  };

  const fetchItemMasterLookupRowForItem = async (item = {}) => {
    const itemCode = String(getFirstValue(item.itemCode, item.ITEM_CODE, item.item_code, item.rmCode, item.RM_CODE, item.msCode, item.MS_CODE, item.fgCode, item.FG_CODE)).trim();
    if (!itemCode) return {};

    const endpoint = getWOIssueInventoryLookupEndpoint(item);

    try {
      const response = await fetchDataJson(endpoint, {
        userCode: state.userCode || user?.USER_CODE || user?.userCode || "",
        search: itemCode,
        filter: "ActiveAll",
        docType: getItemMasterLookupDocType(item),
        searchMode: "part",
        itemCode,
      });

      const rows = parseLookupResultRows(response);
      return (
        rows.find((row) =>
          String(getFirstValue(row.itemCode, row.ITEM_CODE, row.item_code, row.rmCode, row.RM_CODE, row.msCode, row.MS_CODE, row.fgCode, row.FG_CODE)).trim() === itemCode
        ) ||
        rows[0] ||
        {}
      );
    } catch (error) {
      console.warn(`Unable to fetch item master lookup row for ${itemCode}:`, error);
      return {};
    }
  };

  const mergeBlankInventoryFields = (row = {}, lookupRow = {}) => {
    const categoryCode = getItemCategoryCode(row) || getItemCategoryCode(lookupRow);
    const lookupAccount = getDefaultDrAccountFromItem(lookupRow, preferWipDrAccount);
    const preferLookupAccount = preferWipDrAccount && !!lookupAccount.code;

    return {
      ...row,
      categCode: categoryCode,
      invType: row.invType || row.inventoryType || getWOIssueInventoryType(row),
      invAcct: row.invAcct || lookupRow.invAcct || lookupRow.inv_acct || lookupRow.INV_ACCT || lookupRow.INVACCT_CODE || lookupRow.invAcctCode || lookupRow.invacctCode || "",
      invAcctCode: row.invAcctCode || row.invacctCode || lookupRow.invAcctCode || lookupRow.invacctCode || lookupRow.invacct_code || lookupRow.INVACCT_CODE || lookupRow.invAcct || lookupRow.inv_acct || "",
      invAcctName: row.invAcctName || row.invacctName || lookupRow.invAcctName || lookupRow.invacctName || lookupRow.invacct_name || lookupRow.INVACCT_NAME || "",
      wipAcct: row.wipAcct || lookupRow.wipAcct || lookupRow.wip_acct || lookupRow.WIP_ACCT || lookupRow.wipAcctCode || lookupRow.wipacctCode || lookupRow.wipacct_code || lookupRow.WIPACCT_CODE || "",
      wipAcctName: row.wipAcctName || lookupRow.wipAcctName || lookupRow.wip_acct_name || lookupRow.WIP_ACCT_NAME || lookupRow.wipacctName || lookupRow.WIPACCT_NAME || "",
      acctCode: preferLookupAccount ? lookupAccount.code : row.acctCode || row.drAcctCode || lookupAccount.code || "",
      drAcctCode: preferLookupAccount ? lookupAccount.code : row.drAcctCode || row.acctCode || lookupAccount.code || "",
      drAcctName: preferLookupAccount ? lookupAccount.name : row.drAcctName || lookupAccount.name || "",
    };
  };

  const enrichInventoryDetailRow = async (row = {}) => {
    const hasCategory = !!getItemCategoryCode(row);
    const hasInventoryAccount = !!resolveDefaultDrAccount(row).code;
    let enrichedRow = row;

    if (!hasCategory || !hasInventoryAccount) {
      const lookupRow = await fetchInventoryLookupRowForItem(row);
      enrichedRow = mergeBlankInventoryFields(row, lookupRow);
    }

    if (!getItemCategoryCode(enrichedRow)) {
      const masterLookupRow = await fetchItemMasterLookupRowForItem(enrichedRow);
      enrichedRow = mergeBlankInventoryFields(enrichedRow, masterLookupRow);
    }

    const defaultDrAccount = resolveDefaultDrAccount(enrichedRow);
    const preferDefaultAccount = preferWipDrAccount && !!defaultDrAccount.code;
    return {
      ...enrichedRow,
      acctCode: preferDefaultAccount ? defaultDrAccount.code : enrichedRow.acctCode || enrichedRow.drAcctCode || defaultDrAccount.code || "",
      drAcctCode: preferDefaultAccount ? defaultDrAccount.code : enrichedRow.drAcctCode || enrichedRow.acctCode || defaultDrAccount.code || "",
      drAcctName: preferDefaultAccount ? defaultDrAccount.name : enrichedRow.drAcctName || defaultDrAccount.name || "",
    };
  };

  const handleCloseFGLookup = async (selectedItems) => {
    updateState({ msLookupModalOpen: false });

    if (!selectedItems) return;

    const rawRecords = Array.isArray(selectedItems?.records)
      ? selectedItems.records
      : selectedItems?.records
        ? [selectedItems.records]
        : Array.isArray(selectedItems)
          ? selectedItems
          : [selectedItems];

    const itemsArray = rawRecords.filter(
      (item) => (parseFormattedNumber(item?.qtyHand ?? item?.qtyOnHand ?? 0) || 0) > 0
    );

    if (itemsArray.length === 0) {
      Swal.fire({
        icon: "info",
        title: "No Stock Selected",
        text: "Only items with Quantity on Hand can be selected.",
        timer: 2500,
        showConfirmButton: false,
      });
      return;
    }

    const newRows = await Promise.all(
      itemsArray.map(async (item) => {
        const rawQtyHand = parseFormattedNumber(item?.qtyHand ?? item?.qtyOnHand ?? 0) || 0;
        const rawUnitCost = parseFormattedNumber(item?.unitCost ?? 0) || 0;
        const defaultDrAccount = resolveDefaultDrAccount(item);

        return {
          itemCode: item?.itemCode ?? "",
          itemName: item?.itemName ?? "",
          brandCode: "",
          brandName: "",
          categCode: getItemCategoryCode(item),
          uomCode: item?.uomCode ?? item?.uom ?? "",

          quantity: formatNumber(0, 6),
          unitCost: formatNumber(rawUnitCost, 6),
          amount: formatNumber(0, 2),

          lotNo: item?.lotNo ?? "",
          bbDate: item?.bbDate ? new Date(item.bbDate).toISOString().split("T")[0] : "",
          itemStat: item?.qstatCode ?? item?.itemStat ?? "",

          ...getDetailStockLocation(item),

          qtyOnHand: formatNumber(rawQtyHand, 6),
          uniqueKey: item?.uniqueKey ?? "",

          // Defaulted from ms_categ.expacct_code, but still editable through the DR Acct lookup cell.
          drAcctCode: defaultDrAccount.code || "",
          drAcctName: defaultDrAccount.name || "",
          rcCode: state.rcCode || "",
          slCode: "",
          mrsNo: "",
          mrsQty: formatNumber(0, 6),
          remarks: "",
        };
      })
    );

    setShowTypeDropdown(false);
    setState((prev) => {
      const updated = [...(prev.detailRows || []), ...newRows];
      const totalQty = updated.reduce(
        (acc, r) => acc + (parseFormattedNumber(r.quantity ?? r.qtyNeeded ?? 0) || 0),
        0
      );
      updateTotalsDisplay(totalQty);
      return { ...prev, detailRows: updated };
    });
  };

  const handlePrNoBlur = () => {
    if (!state.documentID && state.documentNo && state.branchCode) {
      fetchTranData(state.documentNo, state.branchCode);
    }
  };

  const handleOpenDrAcctLookup = (rowIndex) => {
    if (isFormDisabled) return;
    updateState({ drAcctLookupOpen: true, drAcctRowIndex: rowIndex });
  };

  const handleCloseDrAcctLookup = (acct) => {
    console.log("🔍 DR ACCT SELECTED FROM MODAL:", acct);

    const rowIndex = state.drAcctRowIndex;
    console.log("➡️ Target Row Index:", rowIndex);

    updateState({
      drAcctLookupOpen: false,
      drAcctRowIndex: null,
    });

    if (!acct || rowIndex === null || rowIndex === undefined) return;

    const updatedRows = [...state.detailRows];
    const row = { ...updatedRows[rowIndex] };

    // TEMPORARY: log row before update
    console.log("📌 Row BEFORE update:", row);

    row.drAcctCode = acct?.acctCode ?? acct?.GL_CODE ?? acct?.glCode ?? "";
    row.drAcctName = acct?.acctName ?? acct?.GL_NAME ?? acct?.glName ?? "";

    // TEMPORARY: log row after update
    console.log("✅ Row AFTER update:", row);

    updatedRows[rowIndex] = row;
    updateState({ detailRows: updatedRows, detailRowsGL: [] });
  };

  // ==========================
  // HEADER EVENTS
  // ==========================

  const handleCurrRateNoBlur = (e) => {
    const num = formatNumber(e.target.value, 6);
    updateState({
      currRate: isNaN(num) ? "0.000000" : num,
      withCurr2:
        (glCurrMode === "M" && glCurrDefault !== currCode) ||
        glCurrMode === "D",
      withCurr3: glCurrMode === "T",
    });
  };

  const handlePrTranTypeChange = (e) => {
    updateState({ selectedPoTranType: e.target.value });
  };

  const handlePrTypeChange = (e) => {
    updateState({ selectedPoType: e.target.value });
  };

  // ==========================
  // DETAIL (PR_DT1) HANDLERS
  // ==========================

  // DR Account double-click handler
  const handleAccountDoubleDtl1Click = (index) => {
    const updatedRows = [...detailRows];
    updatedRows[index] = {
      ...updatedRows[index],
      debitAcct: "",
      debitAcctName: "",
    };
    updateState({ detailRows: updatedRows, detailRowsGL: [] });
  };

  // When user clicks the "Add Line" button
  const canAddFromWorkOrder = state.tranType === "PROD" && detailRows.length === 0;

  const handleAddRowClick = () => {
    if (isFormDisabled || state.isOpenReferenceWO || state.isOpenReferenceCJO) return;

    // Block if RC or Requesting Dept is blank
    if (!isProductionTranType && (!rcCode || !reqRcCode)) {
      Swal.fire({
        icon: "warning",
        title: "Required Header Fields",
        text: "Please select both Responsibility Center and Requesting Dept before adding PR lines.",
        timer: 2500,
        showConfirmButton: false,
      });
      return;
    }

    if (isCJOTranType) {
      void handleOpenCJOLookup();
      return;
    }

    if (!canAddFromWorkOrder) {
      void handleOpenFGLookup();
      return;
    }

    setShowTypeDropdown((prev) => !prev);
  };

  // When user adds FG row
  const handleSelectTypeAndAddRow = () => {
    const today = header.rr_date || new Date().toISOString().split("T")[0];

    const newRow = {
      invType: "FG",
      groupId: "",
      poStatus: status || "",
      itemCode: "",
      itemName: "",
      brandCode: "",
      brandName: "",
      uomCode: "",
      qtyOnHand: "0.000000",
      qtyAlloc: "0.000000",
      qtyNeeded: "0.000000",
      uomCode2: "",
      uomQty2: "0.000000",
      dateNeeded: today,
      itemSpecs: "",
      serviceCode: "",
      serviceName: "",
      poQty: "0.000000",
      rrQty: "0.000000",

      // ✅ add these
      drAcctCode: "",
      drAcctName: "",
    };

    const updatedRows = [...detailRows, newRow];
    updateState({ detailRows: updatedRows });

    const totalQty = updatedRows.reduce(
      (acc, r) => acc + (parseFormattedNumber(r.quantity ?? r.qtyNeeded ?? 0) || 0),
      0,
    );
    updateTotalsDisplay(totalQty);

    setShowTypeDropdown(false);
  };

  const handleOpenFGLookup = async () => {
    if (isFormDisabled || state.isOpenReferenceWO) return;
    setShowTypeDropdown(false);

    if (!state.WHcode) {
      Swal.fire({
        icon: "warning",
        title: "Required Header Field",
        text: "Please select Warehouse before adding items.",
        timer: 2500,
        showConfirmButton: false,
      });
      return;
    }

    updateState({ isLoading: true });

    try {
      const response = await fetchDataJson("getInvLookupFG", {
        userCode: state.userCode,
        branchCode: state.branchCode || "",
        whouseCode: state.WHcode || "",
        locCode: "",
        docType: "FGIS",
        tranType: "IL",
      });

      const rawData = response?.data?.[0]?.result
        ? JSON.parse(response.data[0].result)
        : response?.data || [];

      const balanceRows = (Array.isArray(rawData) ? rawData : []).filter(
        (item) => (parseFormattedNumber(item?.qtyHand ?? item?.qtyOnHand ?? 0) || 0) > 0
      );

      if (balanceRows.length === 0) {
        Swal.fire({
          icon: "info",
          title: "FG Location Balance",
          text: "No items with Quantity on Hand were found for the selected warehouse.",
          timer: 3000,
          showConfirmButton: false,
        });
        updateState({
          globalLookupRow: [],
          globalLookupHeader: [],
          msLookupModalOpen: false,
        });
        return;
      }

      const colConfig = await useSelectedHSColConfig("getInvLookupFG", state.userCode || "NSI");

      updateState({
        globalLookupRow: balanceRows,
        globalLookupHeader: colConfig || [],
        msLookupModalOpen: true,
      });
    } catch (error) {
      console.error("FGIS item lookup error:", error);
      Swal.fire({
        icon: "error",
        title: "FG Location Balance",
        text: error?.response?.data?.message || error?.message || "No records found.",
      });
      updateState({
        globalLookupRow: [],
        globalLookupHeader: [],
        msLookupModalOpen: false,
      });
    } finally {
      updateState({ isLoading: false });
    }
  };


  const handleDeleteRow = (index) => {
    if (isFormDisabled || !detailRows[index]) return;
    const deletedRow = detailRows[index];
    const updatedRows = detailRows.filter((_, rowIndex) => rowIndex !== index);
    if (isProductionTranType || String(state.woNo || "").trim()) {
      setWOLookupIssueItems(current => restoreDeletedWORequirement({
        deletedRow, remainingRows: updatedRows,
        lookupItems: !woRequirementSourceRef.current.woNo || woRequirementSourceRef.current.woNo === state.woNo ? current : [],
        sourceItems: woRequirementSourceRef.current.woNo === state.woNo ? woRequirementSourceRef.current.rows : [],
        inventoryType: "FG",
      }));
    }
    updateState({ detailRows: updatedRows, detailRowsGL: [] });
    const totalQty = updatedRows.reduce(
      (acc, row) => acc + (parseFormattedNumber(row.quantity ?? row.qtyNeeded ?? 0) || 0), 0,
    );
    updateTotalsDisplay(totalQty);
  };

  const createEmptyGlRow = () => ({
    acctCode: "",
    rcCode: rcCode || "",
    sltypeCode: "",
    slCode: "",
    particular: "",
    vatCode: "",
    vatName: "",
    atcCode: "",
    atcName: "",
    debit: "0.00",
    credit: "0.00",
    debitFx1: "0.00",
    creditFx1: "0.00",
    debitFx2: "0.00",
    creditFx2: "0.00",
    slRefNo: "",
    slRefDate: "",
    remarks: "",
  });

  const handleAddRowGL = (index = null) => {
    if (isFormDisabled) return;
    const updatedRows = [...(detailRowsGL || [])];
    if (index !== null && index !== undefined) {
      updatedRows.splice(index + 1, 0, createEmptyGlRow());
    } else {
      updatedRows.push(createEmptyGlRow());
    }
    updateState({ detailRowsGL: updatedRows, ...getGLTotalsState(updatedRows) });
  };

  const handleDeleteRowGL = (index) => {
    if (isFormDisabled) return;
    const updatedRows = [...(detailRowsGL || [])];
    updatedRows.splice(index, 1);
    updateState({ detailRowsGL: updatedRows, ...getGLTotalsState(updatedRows) });
  };

  const handleDetailChangeGL = async (index, field, value) => {
    if (isFormDisabled) return;
    const updatedRowsGL = [...(detailRowsGLRef.current || [])];
    let row = { ...(updatedRowsGL[index] || createEmptyGlRow()) };

    if (["acctCode", "slCode", "rcCode", "sltypeCode", "vatCode", "atcCode"].includes(field)) {
      const data = await useUpdateRowGLEntries(row, field, value, "", docType);
      if (data) {
        row = {
          ...row,
          acctCode: data.acctCode,
          sltypeCode: data.sltypeCode,
          slCode: data.slCode,
          rcCode: data.rcCode,
          vatCode: data.vatCode,
          vatName: data.vatName,
          atcCode: data.atcCode,
          atcName: data.atcName,
          particular: data.particular,
        };
      }
    } else {
      row[field] = value;
    }

    if (["debit", "credit", "debitFx1", "creditFx1", "debitFx2", "creditFx2"].includes(field)) {
      row[field] = value;
      const parsedValue = parseFormattedNumber(value);
      const pairs = {
        debit: "credit",
        credit: "debit",
        debitFx1: "creditFx1",
        creditFx1: "debitFx1",
        debitFx2: "creditFx2",
        creditFx2: "debitFx2",
      };
      if (parsedValue > 0 && pairs[field]) row[pairs[field]] = "0.00";
    }

    updatedRowsGL[index] = row;
    updateState({ detailRowsGL: updatedRowsGL, ...getGLTotalsState(updatedRowsGL) });
  };

  const handleBlurGL = async (index, field, value, autoCompute = false) => {
    const updatedRowsGL = [...(detailRowsGLRef.current || [])];
    const row = { ...(updatedRowsGL[index] || createEmptyGlRow()) };
    const parsedValue = parseFormattedNumber(value);
    row[field] = formatNumber(parsedValue);

    if (autoCompute && ((withCurr2 && currCode !== glCurrDefault) || withCurr3)) {
      const data = await useUpdateRowEditEntries(row, field, value, currCode, currRate, header?.rr_date);
      if (data) {
        row.debit = formatNumber(data.debit);
        row.credit = formatNumber(data.credit);
        row.debitFx1 = formatNumber(data.debitFx1);
        row.creditFx1 = formatNumber(data.creditFx1);
        row.debitFx2 = formatNumber(data.debitFx2);
        row.creditFx2 = formatNumber(data.creditFx2);
      }
    } else {
      const pairs = [["debit", "credit"], ["debitFx1", "creditFx1"], ["debitFx2", "creditFx2"]];
      pairs.forEach(([a, b]) => {
        if (field === a && parsedValue > 0) row[b] = formatNumber(0);
        if (field === b && parsedValue > 0) row[a] = formatNumber(0);
      });
    }

    updatedRowsGL[index] = row;
    updateState({ detailRowsGL: updatedRowsGL, ...getGLTotalsState(updatedRowsGL) });
  };

  const getFGISDetailNumericDecimals = (field) => {
    if (["quantity", "qtyOnHand", "mrsQty", "unitCost"].includes(field)) return 6;
    if (field === "amount") return 2;
    return 6;
  };

  const getAvailableQty = (row) =>
    parseFormattedNumber(row?.qtyOnHand ?? row?.qtyHand ?? 0) || 0;

  const validateDetailQuantities = (rows) => {
    const sourceRows = rows || [];

    const cjoInvalidIndex = sourceRows.findIndex((row) => {
      if (!row?.cjoId) return false;
      const quantity = parseFormattedNumber(row?.quantity ?? row?.qtyNeeded ?? 0) || 0;
      const remaining = parseFormattedNumber(row?.cjoRemainingQty ?? 0) || 0;
      return quantity > remaining;
    });

    if (cjoInvalidIndex >= 0) {
      const invalidRow = sourceRows[cjoInvalidIndex];
      const quantity = parseFormattedNumber(invalidRow?.quantity ?? 0) || 0;
      const remaining = parseFormattedNumber(invalidRow?.cjoRemainingQty ?? 0) || 0;
      useSwalErrorAlert(
        "Exceeds CJO Remaining Qty",
        `Line ${cjoInvalidIndex + 1}: Quantity (${formatNumber(quantity, 6)}) exceeds CJO Remaining Qty (${formatNumber(remaining, 6)}).`,
      );
      return false;
    }

    const invalidRowIndex = sourceRows.findIndex((row) => {
      const quantity = parseFormattedNumber(row?.quantity ?? row?.qtyNeeded ?? 0) || 0;
      return quantity > getAvailableQty(row);
    });

    if (invalidRowIndex >= 0) {
      const invalidRow = sourceRows[invalidRowIndex];
      const quantity = parseFormattedNumber(invalidRow?.quantity ?? invalidRow?.qtyNeeded ?? 0) || 0;
      const availableQty = getAvailableQty(invalidRow);

      useSwalErrorAlert(
        "Exceeds Stock",
        `Line ${invalidRowIndex + 1}: Quantity (${formatNumber(quantity, 6)}) exceeds Quantity on Hand (${formatNumber(availableQty, 6)}).`,
      );
      return false;
    }

    return true;
  };

  const handleDetailChange = async (index, field, value, commit = false) => {
    if (isFormDisabled) return;
    const updatedRows = [...detailRows];
    const row = { ...updatedRows[index] };

    // Stock-layer values come from the selected inventory balance row.
    // Once an item is retrieved, these fields must not be manually changed.
    const stockLayerLockedFields = [
      "unitCost",
      "whouseCode",
      "locCode",
      "lotNo",
      "bbDate",
      "itemStat",
      "qstatCode",
    ];

    if (
      stockLayerLockedFields.includes(field) &&
      String(row.itemCode || "").trim() !== ""
    ) {
      return;
    }

    // sanitize numeric
    const isNumeric = [
      "qtyOnHand",
      "quantity",
      "unitCost",
      "amount",
      "mrsQty",
    ].includes(field);
    if (isNumeric) {
      const sanitized = String(value ?? "").replace(/[^0-9.]/g, "");
      row[field] = commit
        ? formatNumber(
            parseFormattedNumber(sanitized || 0),
            getFGISDetailNumericDecimals(field),
          )
        : sanitized;
    } else {
      row[field] = value;
    }

    // ✅ auto compute amount when quantity or unitCost changes
    if (field === "quantity" && commit) {
      const quantity = parseFormattedNumber(row.quantity || 0) || 0;
      const availableQty = getAvailableQty(row);

      if (quantity > availableQty) {
        useSwalErrorAlert(
          "Exceeds Stock",
          `Quantity (${formatNumber(quantity, 6)}) exceeds Quantity on Hand (${formatNumber(availableQty, 6)}). Value has been adjusted.`,
        );
        row.quantity = formatNumber(availableQty, 6);
      }
    }

    if (field === "quantity" || field === "unitCost") {
      const qty = parseFormattedNumber(row.quantity || 0) || 0;
      const cost = parseFormattedNumber(row.unitCost || 0) || 0;

      // store formatted result (2 decimals for amount)
      const computedAmount = formatNumber(qty * cost, 2);
      row.amount = computedAmount;
      row.itemAmount = computedAmount;
    }

    updatedRows[index] = field === "quantity" && state.woNo
      ? syncWOIssueQuantity(row, parseFormattedNumber(row.quantity || 0) || 0, parseFormattedNumber)
      : row;

    const replicateFields = [
      "itemStat",
      "whouseCode",
      "locCode",
      "drAcctCode",
      "rcCode",
      "slCode",
      "lotNo",
      "bbDate",
      "mrsNo",
    ];
    const finalRows = replicateFields.includes(field)
      ? await replicateFirstRowValueToBlankRows(updatedRows, index, field, row[field])
      : updatedRows;

    updateState({ detailRows: finalRows, detailRowsGL: [] });

    const totalQty = finalRows.reduce(
      (acc, r) => acc + (parseFormattedNumber(r.quantity ?? r.qtyNeeded ?? 0) || 0),
      0,
    );
    updateTotalsDisplay(totalQty);
  };

  // ==========================
  // SAVE / UPSERT (PR + DT1)
  // ==========================
  const handleActivityOption = async (action) => {
    if (isFormDisabled) return;
    if (!["Upsert", "GenerateGL"].includes(action)) return;
    if (action === "Upsert" && !String(state.rcCode || "").trim()) {
      useSwalErrorAlert("Required Field", "Responsibility Center is required.");
      return;
    }

    const preparedDetailRows = state.detailRows || [];

    const formatDateForSql = (value) => {
      if (!value) return null;
      const dateValue = new Date(value);
      return Number.isNaN(dateValue.getTime())
        ? value
        : dateValue.toISOString().split("T")[0];
    };

    const formatGeneratedGLRows = (rows) =>
      (rows || []).map((glRow, index) => ({
        ...glRow,
        id: glRow.id || index + 1,
        recNo: glRow.recNo || glRow.rec_no || String(index + 1),

        acctCode: glRow.acctCode || glRow.acct_code || "",
        acctName: glRow.acctName || glRow.acct_name || "",

        rcCode: glRow.rcCode || glRow.rc_code || "",
        rcName: glRow.rcName || glRow.rc_name || "",

        sltypeCode: glRow.sltypeCode || glRow.slTypeCode || glRow.sltype_code || "",
        slTypeCode: glRow.slTypeCode || glRow.sltypeCode || glRow.sltype_code || "",

        slCode: glRow.slCode || glRow.sl_code || "",
        slName: glRow.slName || glRow.sl_name || "",

        particular: glRow.particular || glRow.particulars || "",

        vatCode: glRow.vatCode || glRow.vat_code || "",
        vatName: glRow.vatName || glRow.vat_name || "",

        atcCode: glRow.atcCode || glRow.atc_code || "",
        atcName: glRow.atcName || glRow.atc_name || "",

        debit: formatNumber(parseFormattedNumber(glRow.debit ?? 0), 2),
        credit: formatNumber(parseFormattedNumber(glRow.credit ?? 0), 2),
        debitFx1: formatNumber(parseFormattedNumber(glRow.debitFx1 ?? glRow.debit_fx1 ?? 0), 2),
        creditFx1: formatNumber(parseFormattedNumber(glRow.creditFx1 ?? glRow.credit_fx1 ?? 0), 2),
        debitFx2: formatNumber(parseFormattedNumber(glRow.debitFx2 ?? glRow.debit_fx2 ?? 0), 2),
        creditFx2: formatNumber(parseFormattedNumber(glRow.creditFx2 ?? glRow.credit_fx2 ?? 0), 2),

        slRefNo: glRow.slRefNo || glRow.slref_no || "",
        slRefDate: formatDateForSql(glRow.slRefDate || glRow.slref_date),
        remarks: glRow.remarks || "",
        dt1Lineno: glRow.dt1Lineno || glRow.dt1LineNo || glRow.dt1_lineno || "",
      }));

    // Same flow as MSRTV:
    // 1. Build one payload formatter.
    // 2. Generate GL first when saving with empty GL.
    // 3. Save using the current/generated GL rows.
    const getFormattedPayload = (targetGLRows) => {
      const {
        branchCode,
        documentNo,
        documentID,
        header,


        cutoffCode,
        rcCode,
        reqRcCode,
        reqRcName,

        WHcode,
        WHname,
        locCode,
        locName,

        attention,
        vendCode,
        vendName,

        woNo,
        tranType,
        bomCode,
        bomItemCode,
        bomItemName,
        bomUomCode,

        remarks,
        noReprints,
        status,
        userCode,

      } = state;

      return {
        branchCode: branchCode || "",
        fgisNo: documentID ? documentNo || "" : "",
        fgisId: documentID || "",
        fgisDate: header?.rr_date || new Date().toISOString().split("T")[0],
        cutoffCode: cutoffCode || "",

        refNo: attention || "",
        rcCode: rcCode || "",
        reqRcCode: reqRcCode || "",
        reqRcName: reqRcName || "",

        woNo: woNo || "",
        cjoId: state.cjoId || "",
        cjoNo: state.cjoNo || "",
        tranType: tranType || "REG",
        bomCode: bomCode || "",
        bomItemCode: bomItemCode || "",
        bomItemName: bomItemName || "",
        bomUomCode: bomUomCode || "",

        whouseCode: WHcode || "",
        whouseName: WHname || "",
        whCode: WHcode || "",
        locCode: locCode || "",
        locName: locName || "",

        empCode: vendCode || "",
        empName: vendName || "",

        remarks: remarks || "",
        status: status || "OPEN",
        noReprints: parseInt(noReprints || 0, 10),
        userCode: userCode || "NSI",

        dt1: (preparedDetailRows || []).map((row, index) => {
          const quantityValue = parseFormattedNumber(row.quantity || 0);
          const unitCostValue = parseFormattedNumber(row.unitCost || 0);
          const parsedItemAmount = parseFormattedNumber(row.itemAmount ?? row.amount ?? 0);
          const itemAmountValue = parsedItemAmount || Number((quantityValue * unitCostValue).toFixed(2));
          const sourceWOLineNo = row.sourceWOLineNo || "";
          const woLineGroupId =
            row.groupId ||
            row.group_id ||
            (sourceWOLineNo ? `WO_LINE:${sourceWOLineNo}` : "");
          const wipDrAcctCode = getFirstValue(
            row.wipAcct,
            row.wip_acct,
            row.WIP_ACCT,
            row.wipAcctCode,
            row.wipacctCode,
            row.wipacct_code,
            row.WIPACCT_CODE,
            row.drAcctCode,
            row.acctCode,
            row.acct_code,
          );
          const detailAcctCode = wipDrAcctCode;

          return {
            lnNo: String(index + 1),
            lineNo: String(index + 1),

            itemCode: row.itemCode || "",
            itemName: row.itemName || "",
            brandCode: row.brandCode || "",
            brand_code: row.brandCode || "",
            brandName: row.brandName || "",
            brand_name: row.brandName || "",
            categCode: row.categCode || "",
            uomCode: row.uomCode || "",

            quantity: quantityValue,
            unitCost: unitCostValue,
            itemAmount: itemAmountValue,
            amount: itemAmountValue,

            lotNo: row.lotNo || "",
            qstatCode: row.qstatCode || row.itemStat || "",
            bbDate: formatDateForSql(row.bbDate),

            // FGIS sproc/table uses qty_hand as quantity.
            qtyHand: quantityValue,

            whouseCode: row.whouseCode || "",
            locCode: row.locCode || "",

            acctCode: detailAcctCode || "",
            drAcctCode: wipDrAcctCode || "",
            rcCode: row.rcCode || rcCode || "",
            slTypeCode: row.slTypeCode || row.sltypeCode || "",
            sltypeCode: row.sltypeCode || row.slTypeCode || "",
            slCode: row.slCode || vendCode || "",

            groupId: woLineGroupId,
            group_id: woLineGroupId,
            sourceWOLineNo,
            sourceWOIssueIdentity: row.sourceWOIssueIdentity || "",
            sourceWOIssueItemCode: row.sourceWOIssueItemCode || row.itemCode || "",
            sourceWOIssueQty: parseFormattedNumber(row.sourceWOIssueQty || row.quantity || 0) || 0,
            cjoId: row.cjoId || state.cjoId || "",
            cjoLineNo: row.cjoLineNo || "",
            cjoRemainingQty: parseFormattedNumber(row.cjoRemainingQty || 0) || 0,
            uniqueKey: row.uniqueKey || row.sourceWOIssueIdentity || woLineGroupId || "",
            woIssueItems: row.woIssueItems || [],
            pickingAllocations: row.pickingAllocations || [],
            operation: row.operation || "S",
          };
        }),

        dt2: (targetGLRows || []).map((entry, index) => ({
          recNo: String(index + 1),
          acctCode: entry.acctCode || "",
          rcCode: entry.rcCode || "",
          sltypeCode: entry.sltypeCode || entry.slTypeCode || "",
          slTypeCode: entry.slTypeCode || entry.sltypeCode || "",
          slCode: entry.slCode || "",
          particular: entry.particular || entry.particulars || "",
          particulars: entry.particulars || entry.particular || "",
          vatCode: entry.vatCode || "",
          vatName: entry.vatName || "",
          atcCode: entry.atcCode || "",
          atcName: entry.atcName || "",
          debit: parseFormattedNumber(entry.debit || 0),
          credit: parseFormattedNumber(entry.credit || 0),
          debitFx1: parseFormattedNumber(entry.debitFx1 || 0),
          creditFx1: parseFormattedNumber(entry.creditFx1 || 0),
          debitFx2: parseFormattedNumber(entry.debitFx2 || 0),
          creditFx2: parseFormattedNumber(entry.creditFx2 || 0),
          slRefNo: entry.slRefNo || "",
          slRefDate: formatDateForSql(entry.slRefDate),
          remarks: entry.remarks || "",
          dt1LineNo: entry.dt1LineNo || entry.dt1Lineno || entry.dt1_lineno || "",
          dt1Lineno: entry.dt1Lineno || entry.dt1LineNo || entry.dt1_lineno || "",
        })),
      };
    };

    updateState({ isLoading: true });

    try {
      if (!validateDetailQuantities(state.detailRows || [])) return;

      let currentGL = [...(state.detailRowsGL || [])];

      // Auto-generate GL before saving when GL table is empty, same as MSRTV.
      if (action === "Upsert" && currentGL.length === 0) {
        const genPayload = getFormattedPayload([]);
        const newGlEntries = await useGenerateGLEntries(docType, genPayload);

        if (newGlEntries && newGlEntries.length > 0) {
          currentGL = formatGeneratedGLRows(newGlEntries);
          updateState({ detailRowsGL: currentGL });
        } else {
          console.warn("FGIS GL generation failed. Upsert cancelled.");
          return;
        }
      }

      // Manual Generate GL button.
      if (action === "GenerateGL") {
        const genPayload = getFormattedPayload(currentGL);
        const newGlEntries = await useGenerateGLEntries(docType, genPayload);

        if (newGlEntries) {
          updateState({ detailRowsGL: formatGeneratedGLRows(newGlEntries) });
        }
        return;
      }

      // Save / upsert.
      if (action === "Upsert") {
        const fgisData = getFormattedPayload(currentGL);
        console.log("✅ FGIS Payload", fgisData);

        const response = await useTransactionUpsert(
          docType,
          fgisData,
          updateState,
          "fgisId",
          "fgisNo",
        );

        if (response) {
          const savedFgisId = response?.data?.[0]?.fgisId || response?.data?.[0]?.poId || documentID;
          const isZero = Number(noReprints) === 0;
          const onSaveAndPrint = isZero
            ? () => updateState({ showSignatoryModal: true, documentID: savedFgisId })
            : () => handleSaveAndPrint(savedFgisId);

          useSwalshowSaveSuccessDialog(handleReset, onSaveAndPrint);
          updateState({ isDocNoDisabled: true, isFetchDisabled: true });
        }
      }
    } catch (error) {
      console.error("Error in FGIS transaction flow:", error);
    } finally {
      updateState({ isLoading: false });
    }
  };

  // ==========================
  // PRINT / CANCEL / POST / ATTACH
  // ==========================

  const handlePrint = async () => {
    if (!documentID) return;
    updateState({ showSignatoryModal: true });
  };

  const handleCancel = async () => {
    if (documentID && isOpenDocumentStatus(documentStatus)) {
      updateState({ showCancelModal: true });
    }
  };

  const handlePost = async () => {
    if (documentID && isOpenDocumentStatus(documentStatus)) {
      updateState({ showPostModal: true });
    }
  };

  const handleAttach = async () => {
    updateState({ showAttachModal: true });
  };

  const handleCopy = async () => {
    if (detailRows.length === 0) return;

    if (documentID) {
      updateState({
        documentNo: "",
        documentID: "",
        documentStatus: "",
        status: "Open",
      });
    }
  };

  // ==========================
  // HISTORY – URL PARAM HANDLING
  // ==========================

  const cleanUrl = useCallback(() => {
    navigate(location.pathname, { replace: true });
  }, [navigate, location.pathname]);

  const handleHistoryRowPick = useCallback((row) => {
    const docNo = row?.docNo || row?.fgis_no || row?.fgisNo;
    const branchCode = row?.branchCode;
    if (!docNo || !branchCode) return;
    fetchTranData(docNo, branchCode);
    setTopTab("details");
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const docNo = params.get("fgisNo");
    const brCode = params.get("branchCode");

    if (!loadedFromUrlRef.current && docNo && brCode) {
      loadedFromUrlRef.current = true;
      handleHistoryRowPick({ docNo, branchCode: brCode });
      cleanUrl();
    }
  }, [location.search, handleHistoryRowPick, cleanUrl]);

  const printData = {
    fgis_no: documentNo,
    branch: branchCode,
    doc_id: docType,
  };

  // ==========================
  // MODAL CLOSE HANDLERS
  // ==========================

  const handleTranDocNoRetrieval = async (data) => {
    await fetchTranData(data.docNo, branchCode, data.key);
    updateState({ showAllTranDocNo: data.modalClose });
  };

  const handleTranDocNoSelection = async (data) => {
    handleReset();
    updateState({ showAllTranDocNo: false, documentNo: data.docNo });
  };

  const handleCloseCancel = async (confirmation) => {
  if (confirmation && isOpenDocumentStatus(documentStatus) && documentID) {
    const currentUserCode =
      user?.USER_CODE ||
      user?.userCode ||
      state.userCode ||
      "NSI";

    console.log("FGIS Cancel Payload:", {
      docType,
      documentID,
      userCode: currentUserCode,
      password: confirmation?.password,
      reason: confirmation?.reason,
    });

    const result = await useHandleCancel(
      docType,
      documentID,
      currentUserCode,
      confirmation.password,
      confirmation.reason,
      updateState,
    );

    if (result?.success) {
      Swal.fire({
        icon: "success",
        title: "Success",
        text: "Cancelled successfully.",
      });

      await fetchTranData(documentNo, branchCode);
    }
  }

  updateState({ showCancelModal: false });
};

  const handleClosePost = async () => {
    if (documentStatus !== "OPEN" && documentID !== null) {
      const result = await useHandlePost(
        docType,
        documentID,
        userCode,
        updateState,
      );
      if (result.success) {
        Swal.fire({
          icon: "success",
          title: "Success",
          text: result.message,
        });
      }
      await fetchTranData(documentNo, branchCode);
    }
    updateState({ showPostModal: false });
  };

  const handleCloseSignatory = async (mode) => {
    updateState({
      showSpinner: true,
      showSignatoryModal: false,
      noReprints: mode === "Final" ? 1 : 0,
    });
    await useHandlePrint(documentID, docType, mode);
    updateState({
      showSpinner: false,
    });
  };

  const handleSaveAndPrint = async (poId) => {
    updateState({ showSpinner: true });
    await useHandlePrint(poId, docType);
    updateState({ showSpinner: false });
  };

  const handleCloseBranchModal = (selectedBranch) => {
    if (selectedBranch) {
      updateState({
        branchCode: selectedBranch.branchCode,
        branchName: selectedBranch.branchName,
      });
    }
    updateState({ branchModalOpen: false });
  };

  const handleCloseRCModal = (selectedRC) => {
    // Just closing
    if (!selectedRC) {
      updateState({
        rcLookupModalOpen: false,
        rcLookupContext: "",
      });
      return;
    }

    // Common mapping from modal row
    const { rcCode: selectedCode, rcName: selectedName } = selectedRC;

    if (rcLookupContext === "rc") {
      // Selecting Responsibility Center:
      //  - RC changes
      //  - Requesting Dept follows by default
      updateState({
        rcCode: selectedCode,
        rcName: selectedName,
        reqRcCode: selectedCode,
        reqRcName: selectedName,
        detailRows: (state.detailRows || []).map((detail) => ({ ...detail, rcCode: selectedCode, rcName: selectedName })),
        detailRowsGL: [],
        rcLookupModalOpen: false,
        rcLookupContext: "",
      });
    } else if (rcLookupContext === "reqDept") {
      // Selecting Requesting Dept:
      //  - Only Requesting Dept changes
      //  - Responsibility Center stays as-is
      updateState({
        reqRcCode: selectedCode,
        reqRcName: selectedName,
        rcLookupModalOpen: false,
        rcLookupContext: "",
      });
    } else {
      updateState({
        rcLookupModalOpen: false,
        rcLookupContext: "",
      });
    }
  };

  const handleCloseRcModalGL = (selectedRC) => {
    if (selectedRC && selectedRowIndex !== null) {
      handleDetailChangeGL(selectedRowIndex, "rcCode", selectedRC);
    }
    updateState({ showRcModal: false, selectedRowIndex: null, accountModalSource: null });
  };

  const handleCloseSlModalGL = (selectedSL) => {
    if (selectedSL && selectedRowIndex !== null) {
      handleDetailChangeGL(selectedRowIndex, "slCode", selectedSL);
    }
    updateState({ showSlModal: false, selectedRowIndex: null, accountModalSource: null });
  };

  const handlePOStatChange = (e) => {
    const selectedType = e.target.value;
    updateState({ selectedJVType: selectedType });
  };

  const handleCloseCustModal = (selectedCustomer) => {
    if (selectedCustomer) {
      updateState({
        custCode: selectedCustomer.custCode || selectedCustomer.customerCode || "",
        custName: selectedCustomer.custName || selectedCustomer.customerName || "",
      });
    }
    updateState({ custModalOpen: false });
  };

  const handleCloseCurrencyModal = async (selectedCurrency) => {
    if (selectedCurrency) {
      await handleSelectCurrency(selectedCurrency.currCode);
    }
    updateState({ currencyModalOpen: false });
  };

  const handleSelectCurrency = async (code) => {
    if (code) {
      const result = await useTopCurrencyRow(code);
      if (result) {
        const rate =
          code === glCurrDefault
            ? defaultCurrRate
            : await useTopForexRate(code, header.rr_date);

        updateState({
          currCode: result.currCode,
          currName: result.currName,
          currRate: formatNumber(parseFormattedNumber(rate), 6),
        });
      }
    }
  };

  const handleCloseBillTermModal = async (selectedBillTerm) => {
    if (selectedBillTerm) {
      await handleSelectBillTerm(selectedBillTerm.billtermCode);
    }
    updateState({ billtermModalOpen: false });
  };

  const handleSelectBillTerm = async (billtermCode) => {
    if (billtermCode) {
      const result = await useTopBillTermRow(billtermCode);
      if (result) {
        updateState({
          billtermCode: result.billtermCode,
          billtermName: result.billtermName,
          daysDue: result.daysDue,
        });
      }
    }
  };

  const parseWOResponse = (response) => {
    const unwrap = (value) => {
      if (value?.data?.data) return unwrap(value.data.data);
      if (value?.data) return unwrap(value.data);
      if (Array.isArray(value) && value[0]?.result !== undefined) return unwrap(value[0].result);
      if (value?.result !== undefined) return unwrap(value.result);

      if (typeof value === "string") {
        try {
          return JSON.parse(value);
        } catch {
          return [];
        }
      }

      return value;
    };

    const parsed = unwrap(response);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === "object") return [parsed];
    return [];
  };

  const parseWOGetResponse = (response) => {
    const unwrap = (value) => {
      if (value?.data?.data !== undefined) return unwrap(value.data.data);
      if (value?.data !== undefined) return unwrap(value.data);
      if (Array.isArray(value) && value[0]?.result !== undefined) return unwrap(value[0].result);
      if (value?.result !== undefined) return unwrap(value.result);

      if (typeof value === "string") {
        try {
          return unwrap(JSON.parse(value));
        } catch {
          return {};
        }
      }

      return value || {};
    };

    const parsed = unwrap(response);
    const rawHeader = parsed?.hd || parsed?.header || parsed;
    const header = Array.isArray(rawHeader) ? rawHeader[0] || {} : rawHeader || {};
    const details =
      parsed?.dt1 ||
      parsed?.detail ||
      parsed?.details ||
      header?.dt1 ||
      header?.detail ||
      header?.details ||
      [];

    return {
      header: {
        ...header,
        branchCode: getFirstValue(header.branchCode, header.BRANCH_CODE),
        woNo: getFirstValue(header.woNo, header.WO_NO),
        woId: getFirstValue(header.woId, header.WO_ID),
        invType: getFirstValue(header.invType, header.INV_TYPE),
        itemCode: getFirstValue(header.itemCode, header.ITEM_CODE),
        itemName: getFirstValue(header.itemName, header.ITEM_NAME),
        uomCode: getFirstValue(header.uomCode, header.UOM_CODE),
        bomCode: getFirstValue(header.bomCode, header.BOM_CODE),
        bomDate: getFirstValue(header.bomDate, header.BOM_DATE),
      },
      details: Array.isArray(details) ? details : [],
    };
  };

  const getWOIssueItemCode = (row = {}) =>
    getFirstValue(
      row.itemCode,
      row.item_code,
      row.ITEM_CODE,
      row.itemNo,
      row.ITEM_NO,
      row.fgCode,
      row.FG_CODE,
      row.rmCode,
      row.RM_CODE,
      row.msCode,
      row.MS_CODE,
    );

  const getWOIssueItemName = (row = {}) =>
    getFirstValue(
      row.itemName,
      row.itemDesc,
      row.item_name,
      row.ITEM_NAME,
      row.ITEM_DESC,
      row.fgName,
      row.FG_NAME,
      row.rmName,
      row.RM_NAME,
      row.msName,
      row.MS_NAME,
    );

  const normalizeWODetailRow = (row = {}, index = 0) => {
    const requiredQtyValue = getFirstValue(
      row.requiredQty,
      row.REQUIRED_QTY,
      row.quantity,
      row.QUANTITY,
      row.qty,
      row.QTY,
      row.qtyNeeded,
      row.QTY_NEEDED,
      0,
    );
    const issuedQtyValue = getFirstValue(row.issuedQty, row.ISSUED_QTY, row.qtyIssued, row.QTY_ISSUED, 0);
    const explicitRemainingQty = getFirstValue(
      row.unservedQty,
      row.UNSERVED_QTY,
      row.remainingQty,
      row.REMAINING_QTY,
      row.worQty,
      row.WOR_QTY,
      null,
    );
    const requiredQtyNum = parseFormattedNumber(requiredQtyValue) || 0;
    const issuedQtyNum = parseFormattedNumber(issuedQtyValue) || 0;
    const computedRemainingQty = Math.max(requiredQtyNum - issuedQtyNum, 0);
    const hasExplicitRemainingQty =
      explicitRemainingQty !== null && explicitRemainingQty !== undefined && explicitRemainingQty !== "";
    const explicitRemainingQtyNum = hasExplicitRemainingQty ? parseFormattedNumber(explicitRemainingQty) || 0 : null;
    const quantityValue =
      hasExplicitRemainingQty && explicitRemainingQtyNum > 0
        ? explicitRemainingQtyNum
        : hasExplicitRemainingQty && issuedQtyNum >= requiredQtyNum
          ? explicitRemainingQtyNum
          : computedRemainingQty;
    const unitCostValue = getFirstValue(row.unitCost, row.unit_cost, row.UNIT_COST, row.woUnitCost, row.WO_UNITCOST) || 0;
    const itemAmountValue =
      getFirstValue(row.itemAmount, row.item_amount, row.ITEM_AMOUNT, row.amount, row.AMOUNT) ||
      (parseFormattedNumber(quantityValue || 0) || 0) * (parseFormattedNumber(unitCostValue || 0) || 0);

    return {
      ...row,
      lnNo: getFirstValue(row.lnNo, row.lineNo, row.line_no, index + 1),
      itemCode: getWOIssueItemCode(row),
      itemName: getWOIssueItemName(row),
      brandCode: getFirstValue(row.brandCode, row.brand_code, row.BRAND_CODE),
      brandName: getFirstValue(row.brandName, row.brand_name, row.BRAND_NAME),
      categCode: getItemCategoryCode(row),
      uomCode: getFirstValue(row.uomCode, row.uom_code, row.UOM_CODE),
      quantity: formatNumber(quantityValue, 6),
      requiredQty: formatNumber(quantityValue, 6),
      originalRequiredQty: formatNumber(requiredQtyValue, 6),
      issuedQty: formatNumber(issuedQtyValue, 6),
      unservedQty: formatNumber(quantityValue, 6),
      unitCost: formatNumber(unitCostValue, 6),
      amount: formatNumber(itemAmountValue, 2),
      itemAmount: formatNumber(itemAmountValue, 2),
      lotNo: getFirstValue(row.lotNo, row.lot_no, row.LOT_NO),
      qstatCode: getFirstValue(row.qstatCode, row.qsCode, row.qstat_code, row.QSTAT_CODE),
      itemStat: getFirstValue(row.itemStat, row.qstatCode, row.qsCode, row.qstat_code, row.QSTAT_CODE),
      bbDate: formatDateOnly(getFirstValue(row.bbDate, row.bb_date, row.BB_DATE)),
      qtyHand: formatNumber(getFirstValue(row.qtyHand, row.qty_hand, row.qtyOnHand, row.onHandQty, row.qtyAvailable, row.remainingAvailable, row.QTY_HAND, quantityValue), 6),
      qtyOnHand: formatNumber(getFirstValue(row.qtyOnHand, row.qtyHand, row.onHandQty, row.qtyAvailable, row.remainingAvailable, row.qty_hand, row.QTY_ON_HAND, quantityValue), 6),
      qtyPicked: formatNumber(getFirstValue(row.qtyPicked, row.quantityPicked, row.qty_picked, row.QTY_PICKED, 0), 6),
      quantityPicked: formatNumber(getFirstValue(row.quantityPicked, row.qtyPicked, row.qty_picked, row.QTY_PICKED, 0), 6),
      balance: formatNumber(getFirstValue(row.balance, row.BALANCE, Math.max((parseFormattedNumber(quantityValue) || 0) - (parseFormattedNumber(getFirstValue(row.qtyPicked, row.quantityPicked, 0)) || 0), 0)), 6),
      pickingAllocations: Array.isArray(row.pickingAllocations) ? row.pickingAllocations : [],
      ...getDetailStockLocation(row),
      acctCode: getFirstValue(
        row.wipAcct,
        row.wip_acct,
        row.WIP_ACCT,
        row.wipAcctCode,
        row.wipacctCode,
        row.wipacct_code,
        row.WIPACCT_CODE,
        row.drAcctCode,
        row.acctCode,
        row.acct_code,
        row.invAcctCode,
        row.invacctCode,
        row.invacct_code,
        row.INVACCT_CODE,
        row.invAcct,
        row.inv_acct,
      ),
      drAcctCode: getFirstValue(
        row.wipAcct,
        row.wip_acct,
        row.WIP_ACCT,
        row.wipAcctCode,
        row.wipacctCode,
        row.wipacct_code,
        row.WIPACCT_CODE,
        row.drAcctCode,
        row.acctCode,
        row.acct_code,
        row.invAcctCode,
        row.invacctCode,
        row.invacct_code,
        row.INVACCT_CODE,
        row.invAcct,
        row.inv_acct,
      ),
      drAcctName: getFirstValue(
        row.wipAcctName,
        row.wip_acct_name,
        row.WIP_ACCT_NAME,
        row.wipacctName,
        row.WIPACCT_NAME,
        row.drAcctName,
        row.acctName,
        row.acct_name,
        row.invAcctName,
        row.invacctName,
        row.invacct_name,
        row.INVACCT_NAME,
      ),
      invAcct: getFirstValue(row.invAcct, row.inv_acct, row.INV_ACCT, row.invAcctCode, row.invacctCode, row.invacct_code, row.INVACCT_CODE),
      invAcctCode: getFirstValue(row.invAcctCode, row.invacctCode, row.invacct_code, row.INVACCT_CODE, row.invAcct, row.inv_acct),
      invAcctName: getFirstValue(row.invAcctName, row.invacctName, row.invacct_name, row.INVACCT_NAME),
      wipAcct: getFirstValue(row.wipAcct, row.wip_acct, row.WIP_ACCT, row.wipAcctCode, row.wipacctCode, row.wipacct_code, row.WIPACCT_CODE),
      wipAcctName: getFirstValue(row.wipAcctName, row.wip_acct_name, row.WIP_ACCT_NAME, row.wipacctName, row.WIPACCT_NAME),
      rcCode: getFirstValue(row.rcCode, row.rc_code, state.rcCode),
      slTypeCode: getFirstValue(row.slTypeCode, row.sltypeCode, row.sltype_code),
      sltypeCode: getFirstValue(row.sltypeCode, row.slTypeCode, row.sltype_code),
      slCode: getFirstValue(row.slCode, row.sl_code),
      groupId: getFirstValue(row.groupId, row.group_id),
      uniqueKey: getFirstValue(row.uniqueKey, row.unique_key),
      operation: row.operation || "S",
    };
  };

  const cjoLookupColumns = useMemo(() => [
    { key: "cjoNo", label: "CJO No.", hidden: false, renderType: "text", roundingOff: 0 },
    { key: "cjoDate", label: "CJO Date", hidden: false, renderType: "date", roundingOff: 0 },
    { key: "custCode", label: "Customer Code", hidden: false, renderType: "text", roundingOff: 0 },
    { key: "custName", label: "Customer Name", hidden: false, renderType: "text", roundingOff: 0 },
    { key: "plateNo", label: "Plate No.", hidden: false, renderType: "text", roundingOff: 0 },
    { key: "partCount", label: "FG Parts", hidden: false, renderType: "number", roundingOff: 0 },
    { key: "remainingQty", label: "Remaining Qty", hidden: false, renderType: "number", roundingOff: 6 },
  ], []);

  const parseCJOReference = (response) => {
    const parsed = parseWOGetResponse(response);
    return {
      header: parsed?.header || {},
      details: Array.isArray(parsed?.details) ? parsed.details : [],
    };
  };

  const handleOpenCJOLookup = async () => {
    if (isFormDisabled || state.isOpenReferenceCJO) return;

    if (!state.branchCode) {
      Swal.fire({ icon: "info", title: "Branch Required", text: "Please select a branch first." });
      return;
    }

    updateState({ isLoading: true });
    try {
      const response = await postRequest("getFGISCJO", {
        branchCode: state.branchCode,
        whouseCode: state.WHcode,
        locCode: state.locCode,
      });
      const rows = parseLookupResultRows(response).map((row) => ({
        ...row,
        groupId: getFirstValue(row.groupId, row.cjoId, row.CJO_ID, row.cjoNo),
      }));

      updateState({
        cjoLookupRows: rows,
        showCJOLookup: true,
      });
    } catch (error) {
      console.error("FGIS CJO lookup error:", error);
      Swal.fire({ icon: "error", title: "CJO Lookup Failed", text: getApiErrorMessage(error) });
    } finally {
      updateState({ isLoading: false });
    }
  };

  const handleCloseCJOLookup = async (selection) => {
    updateState({ showCJOLookup: false });
    const selected = selection?.records?.[0] || (Array.isArray(selection) ? selection[0] : selection);
    if (!selected) return;

    updateState({ isLoading: true });
    try {
      const response = await postRequest("getFGISCJODetail", {
        branchCode: state.branchCode,
        cjoId: getFirstValue(selected.cjoId, selected.CJO_ID, selected.groupId),
        cjoNo: getFirstValue(selected.cjoNo, selected.CJO_NO),
        whouseCode: state.WHcode,
        locCode: state.locCode,
        rcCode: state.rcCode,
      });

      const reference = parseCJOReference(response);
      const cjoHeader = reference.header || {};
      const sourceDetails = reference.details || [];

      if (!sourceDetails.length) {
        Swal.fire({
          icon: "info",
          title: "No Remaining FG Parts",
          text: "This CJO has no FG PART lines available for issuance.",
        });
        return;
      }

      const rows = await Promise.all(sourceDetails.map(async (part, index) => {
        const remainingQty = parseFormattedNumber(
          getFirstValue(part.remainingQty, part.cjoRemainingQty, part.REMAINING_QTY, 0)
        ) || 0;

        const inventoryRow = await fetchInventoryLookupRowForItem({
          ...part,
          itemCode: getFirstValue(part.itemCode, part.itemNo, part.ITEM_CODE, part.ITEM_NO),
          invType: "FG",
          whouseCode: getFirstValue(part.whouseCode, part.whCode, state.WHcode),
          locCode: getFirstValue(part.locCode, part.locationCode, state.locCode),
          lotNo: getFirstValue(part.lotNo, part.LOT_NO),
          bbDate: getFirstValue(part.bbDate, part.BB_DATE),
          qstatCode: getFirstValue(part.qstatCode, part.itemStat, part.QSTAT_CODE),
          stockUniqueKey: getFirstValue(part.stockUniqueKey, part.uniqueKey, part.STOCK_UNIQUE_KEY),
        });

        const stockQty = parseFormattedNumber(
          getFirstValue(
            inventoryRow.qtyHand, inventoryRow.qtyOnHand, inventoryRow.QTY_HAND, inventoryRow.QTY_ON_HAND,
            part.cjoQtyOnHand, part.qtyOnHand, part.QTY_ONHAND,
            0
          )
        ) || 0;
        const issueQty = Math.min(remainingQty, stockQty);
        const inventoryUnitCost =
          parseFormattedNumber(getFirstValue(inventoryRow.unitCost, inventoryRow.UNIT_COST, 0)) || 0;
        const cjoUnitCost =
          parseFormattedNumber(getFirstValue(part.unitCost, part.unit_cost, part.UNIT_COST, 0)) || 0;
        const unitCost = inventoryUnitCost > 0 ? inventoryUnitCost : cjoUnitCost;

        const baseRow = {
          ...part,
          ...inventoryRow,
          lnNo: index + 1,
          itemCode: getFirstValue(part.itemCode, part.itemNo, part.ITEM_CODE, part.ITEM_NO),
          itemName: getFirstValue(part.itemName, part.itemDesc, part.ITEM_NAME, part.ITEM_DESC),
          categCode: getFirstValue(part.categCode, inventoryRow.categCode, inventoryRow.CATEG_CODE),
          uomCode: getFirstValue(part.uomCode, part.UOM_CODE, inventoryRow.uomCode),
          quantity: formatNumber(issueQty, 6),
          unitCost: formatNumber(unitCost, 6),
          amount: formatNumber(issueQty * unitCost, 2),
          itemAmount: formatNumber(issueQty * unitCost, 2),
          qtyHand: formatNumber(stockQty, 6),
          qtyOnHand: formatNumber(stockQty, 6),
          whouseCode: getFirstValue(part.whouseCode, part.whCode, inventoryRow.whouseCode, inventoryRow.whCode, state.WHcode),
          whouseName: getFirstValue(part.whouseName, inventoryRow.whouseName, inventoryRow.whName, state.WHname),
          locCode: getFirstValue(part.locCode, part.locationCode, inventoryRow.locCode, state.locCode),
          locName: getFirstValue(part.locName, inventoryRow.locName, inventoryRow.locationName, state.locName),
          lotNo: getFirstValue(part.lotNo, inventoryRow.lotNo, inventoryRow.LOT_NO),
          bbDate: formatDateOnly(getFirstValue(part.bbDate, inventoryRow.bbDate, inventoryRow.BB_DATE)),
          qstatCode: getFirstValue(part.qstatCode, part.itemStat, inventoryRow.qstatCode, inventoryRow.itemStat, inventoryRow.QSTAT_CODE),
          itemStat: getFirstValue(part.qstatCode, part.itemStat, inventoryRow.qstatCode, inventoryRow.itemStat, inventoryRow.QSTAT_CODE),
          uniqueKey: getFirstValue(part.stockUniqueKey, part.uniqueKey, inventoryRow.uniqueKey, inventoryRow.unique_key),
          rcCode: state.rcCode || "",
          cjoId: getFirstValue(part.cjoId, cjoHeader.cjoId, selected.cjoId),
          cjoLineNo: getFirstValue(part.cjoLineNo, part.lnNo, part.lineNo),
          cjoRemainingQty: formatNumber(remainingQty, 6),
          groupId: `CJO_LINE:${getFirstValue(part.cjoLineNo, part.lnNo, part.lineNo, index + 1)}`,
          operation: "S",
        };

        return await enrichInventoryDetailRow(baseRow);
      }));

      const usableRows = rows.filter((row) =>
        (parseFormattedNumber(row.cjoRemainingQty || 0) || 0) > 0
      );

      const totalQty = usableRows.reduce(
        (sum, row) => sum + (parseFormattedNumber(row.quantity || 0) || 0),
        0,
      );

      updateTotalsDisplay(totalQty);

      const firstStockRow = usableRows[0] || {};
      updateState({
        cjoId: getFirstValue(cjoHeader.cjoId, selected.cjoId, selected.groupId),
        cjoNo: getFirstValue(cjoHeader.cjoNo, selected.cjoNo),
        cjoCustCode: getFirstValue(cjoHeader.custCode, selected.custCode),
        cjoCustName: getFirstValue(cjoHeader.custName, selected.custName),
        cjoPlateNo: getFirstValue(cjoHeader.plateNo, selected.plateNo),
        WHcode: getFirstValue(firstStockRow.whouseCode, state.WHcode),
        WHname: getFirstValue(firstStockRow.whouseName, firstStockRow.whouseCode, state.WHname),
        locCode: getFirstValue(firstStockRow.locCode, state.locCode),
        locName: getFirstValue(firstStockRow.locName, firstStockRow.locCode, state.locName),
        custCode: getFirstValue(cjoHeader.custCode, selected.custCode),
        custName: getFirstValue(cjoHeader.custName, selected.custName),
        isOpenReferenceCJO: true,
        detailRows: usableRows,
        detailRowsGL: [],
        cjoLookupRows: [],
      });
    } catch (error) {
      console.error("FGIS CJO load error:", error);
      Swal.fire({ icon: "error", title: "CJO Load Failed", text: getApiErrorMessage(error) });
    } finally {
      updateState({ isLoading: false });
    }
  };

  const normalizeFGWOLookupIssueRows = (rows = []) =>
    (Array.isArray(rows) ? rows : [])
      .map((row, index) => {
        const originalLineNo = getFirstValue(row.lnNo, row.lineNo, row.line_no, row.LINE_NO, index + 1);
        const normalizedRow = normalizeWODetailRow(row, index);

        return {
          ...normalizedRow,
          groupId: normalizedRow.groupId || `WO_LINE:${originalLineNo}`,
          sourceWOLineNo: originalLineNo,
        };
      })
      .filter((row) => getWOIssueInventoryType(row) === "FG")
      .filter((row) => (parseFormattedNumber(row.unservedQty ?? row.requiredQty ?? row.quantity ?? 0) || 0) > 0)
      .map((row, index) => ({ ...row, lnNo: index + 1 }));

  const applyWOReference = async (header, detailRowsFromResponse = null) => {
    if (!header) return;

    const rows = Array.isArray(detailRowsFromResponse)
      ? detailRowsFromResponse
      : header?.dt1 || header?.details || header?.detailRows || [];
    const woStatus = String(getFirstValue(header.woStatus, header.WO_STATUS)).toUpperCase();

    if (woStatus && !["O", "R"].includes(woStatus)) {
      Swal.fire({
        icon: "warning",
        title: "Invalid WO Status",
        text: "Only open or released Work Orders are allowed for FGIS.",
      });
      return;
    }

    const selectedWoNo = getFirstValue(header.woNo, header.WO_NO, header.WoNo, header.WONo, header.wo_no, header.worNo, header.WOR_NO) || state.woNo;
    const normalizedRowsBase = Array.isArray(rows)
      ? rows.map((row, index) => normalizeWODetailRow(row, index))
      : state.detailRows;

    const normalizedRows = await Promise.all(
      normalizedRowsBase.map(async (row) => {
        if (!preferWipDrAccount && row.drAcctCode) return row;

        const defaultDrAccount = resolveDefaultDrAccount(row);
        const preferDefaultAccount = preferWipDrAccount && !!defaultDrAccount.code;
        return {
          ...row,
          drAcctCode: preferDefaultAccount ? defaultDrAccount.code : row.drAcctCode || defaultDrAccount.code || "",
          drAcctName: preferDefaultAccount ? defaultDrAccount.name : row.drAcctName || defaultDrAccount.name || "",
          acctCode: preferDefaultAccount ? defaultDrAccount.code : row.acctCode || row.drAcctCode || defaultDrAccount.code || "",
        };
      })
    );
    const totalQty = normalizedRows.reduce(
      (acc, row) => acc + (parseFormattedNumber(row.quantity ?? row.qtyNeeded ?? 0) || 0),
      0,
    );

    updateTotalsDisplay(totalQty);
    updateState({
      woNo: selectedWoNo,
      bomCode: getFirstValue(header.bomCode, header.BOM_CODE),
      bomItemCode: getFirstValue(header.bomItemCode, header.BOM_ITEM_CODE, header.itemCode, header.ITEM_CODE),
      bomItemName: getFirstValue(header.bomItemName, header.BOM_ITEM_NAME, header.itemName, header.itemDesc, header.ITEM_NAME, header.ITEM_DESC),
      bomUomCode: getFirstValue(header.bomUomCode, header.BOM_UOM_CODE, header.uomCode, header.UOM_CODE),
      isOpenReferenceWO: true,
      remarks: getFirstValue(header.remarks, header.particular, header.PARTICULAR) || state.remarks,
      detailRows: normalizedRows.map((row, index) => ({ ...row, lnNo: index + 1 })),
      detailRowsGL: [],
      showWOLookup: false,
    });
    setShowTypeDropdown(false);
  };

  const getWODetailIdentity = (row = {}, index = 0) => {
    const groupId = getFirstValue(row.groupId, row.group_id, row.GROUP_ID);
    if (groupId) return `group:${groupId}`;

    const uniqueKey = getFirstValue(row.uniqueKey, row.unique_key, row.UNIQUE_KEY);
    if (uniqueKey) return `key:${uniqueKey}`;

    const lineNo = getFirstValue(row.lnNo, row.lineNo, row.line_no, row.LINE_NO, index + 1);
    const itemCode = getFirstValue(row.itemCode, row.item_code, row.ITEM_CODE);
    return `line:${lineNo}|item:${itemCode}`;
  };

  const resolveDetailRowAccount = async (row) => {
    const enrichedRow = await enrichInventoryDetailRow(row);
    if (!preferWipDrAccount && enrichedRow.drAcctCode) return enrichedRow;

    const defaultDrAccount = resolveDefaultDrAccount(enrichedRow);
    const preferDefaultAccount = preferWipDrAccount && !!defaultDrAccount.code;
    return {
      ...enrichedRow,
      drAcctCode: preferDefaultAccount ? defaultDrAccount.code : enrichedRow.drAcctCode || defaultDrAccount.code || "",
      drAcctName: preferDefaultAccount ? defaultDrAccount.name : enrichedRow.drAcctName || defaultDrAccount.name || "",
      acctCode: preferDefaultAccount ? defaultDrAccount.code : enrichedRow.acctCode || enrichedRow.drAcctCode || defaultDrAccount.code || "",
    };
  };

  const getPickedWOIssueItems = (issueItems = []) =>
    (Array.isArray(issueItems) ? issueItems : []).filter((row) =>
      (parseFormattedNumber(row?.qtyPicked ?? row?.quantityPicked ?? 0) || 0) > 0
    );

  const buildWOReferenceFGRow = async (header = {}, issueItems = []) => {
    const quantityValue = getFirstValue(
      header.quantity,
      header.QUANTITY,
      header.woQty,
      header.WO_QTY,
      header.remainingQty,
      header.REMAINING_QTY,
      0,
    );
    const unitCostValue = getFirstValue(header.unitCost, header.UNIT_COST, header.woUnitCost, header.WO_UNITCOST, 0);
    const pickedIssueItems = getPickedWOIssueItems(issueItems);
    const pickingAllocations = pickedIssueItems.flatMap((row) =>
      Array.isArray(row.pickingAllocations) ? row.pickingAllocations : []
    );
    const baseRow = {
      woNo: getFirstValue(header.woNo, header.WO_NO, header.WoNo, header.WONo, header.wo_no, header.worNo, header.WOR_NO),
      itemCode: getFirstValue(header.itemCode, header.item_code, header.ITEM_CODE, header.fgCode, header.FG_CODE),
      itemName: getFirstValue(header.itemName, header.itemDesc, header.item_name, header.ITEM_NAME, header.ITEM_DESC, header.fgName, header.FG_NAME),
      brandCode: getFirstValue(header.brandCode, header.brand_code, header.BRAND_CODE),
      brandName: getFirstValue(header.brandName, header.brand_name, header.BRAND_NAME),
      categCode: getItemCategoryCode(header),
      uomCode: getFirstValue(header.uomCode, header.uom_code, header.UOM_CODE),
      quantity: formatNumber(quantityValue, 6),
      unitCost: formatNumber(unitCostValue, 6),
      amount: formatNumber((parseFormattedNumber(quantityValue) || 0) * (parseFormattedNumber(unitCostValue) || 0), 2),
      itemAmount: formatNumber((parseFormattedNumber(quantityValue) || 0) * (parseFormattedNumber(unitCostValue) || 0), 2),
      qtyOnHand: formatNumber(getFirstValue(header.qtyOnHand, header.qtyHand, header.QTY_ON_HAND, header.QTY_HAND, quantityValue), 6),
      qtyHand: formatNumber(getFirstValue(header.qtyHand, header.qtyOnHand, header.QTY_HAND, header.QTY_ON_HAND, quantityValue), 6),
      whouseCode: getFirstValue(header.whouseCode, header.whCode, header.WH_CODE, state.WHcode),
      whouseName: getFirstValue(header.whouseName, header.whName, state.WHname),
      locCode: getFirstValue(header.locCode, header.LOC_CODE, state.locCode),
      locName: getFirstValue(header.locName, header.LOC_NAME, state.locName),
      rcCode: state.rcCode || "",
      slCode: "",
      groupId: getFirstValue(header.groupId, header.group_id, header.woId, header.WO_ID),
      uniqueKey: getFirstValue(header.uniqueKey, header.unique_key),
      woIssueItems: pickedIssueItems,
      pickingAllocations,
      operation: "S",
    };
    return baseRow;
  };

  const getWOIssuePickedQty = (item = {}, allocations = []) => {
    const pickedFromItem =
      parseFormattedNumber(getFirstValue(item.qtyPicked, item.quantityPicked, item.qty_picked, item.QTY_PICKED, 0)) || 0;

    if (pickedFromItem > 0) return pickedFromItem;

    return (Array.isArray(allocations) ? allocations : []).reduce(
      (sum, row) => sum + (parseFormattedNumber(getFirstValue(row.pickQty, row.qtyPicked, row.QTY_PICKED, 0)) || 0),
      0,
    );
  };

  const getWOIssueApplyIdentity = (item = {}, index = 0) => {
    const groupId = getFirstValue(item.groupId, item.group_id, item.GROUP_ID);
    if (groupId) return `woissue:group:${groupId}`;

    const uniqueKey = getFirstValue(item.uniqueKey, item.unique_key, item.UNIQUE_KEY);
    if (uniqueKey) return `woissue:key:${uniqueKey}`;

    const sourceLineNo = getFirstValue(
      item.sourceWOLineNo,
      item.sourceLineNo,
      item.woLineNo,
      item.originalLineNo,
      item.lnNo,
      item.lineNo,
      item.line_no,
      index + 1,
    );
    return `woissue:line:${sourceLineNo}|item:${getWOIssueItemCode(item)}`;
  };

  const getWOIssueAllocationAmount = (allocations = []) =>
    (Array.isArray(allocations) ? allocations : []).reduce((total, allocation) => {
      const pickedQty =
        parseFormattedNumber(
          getFirstValue(
            allocation.pickQty,
            allocation.pickedQty,
            allocation.quantityPicked,
            allocation.qtyPicked,
            allocation.qty,
            0,
          ),
        ) || 0;
      const unitCost =
        parseFormattedNumber(
          getFirstValue(
            allocation.unitCost,
            allocation.unit_cost,
            allocation.UNIT_COST,
            allocation.wac,
            allocation.WAC,
            allocation.cost,
            allocation.itemCost,
            allocation.unitPrice,
            0,
          ),
        ) || 0;

      return total + pickedQty * unitCost;
    }, 0);

  const buildWOReferenceIssueDetailRow = async (header = {}, item = {}, selectedIndex = 0, inventoryRows = []) => {
    const allocations = Array.isArray(item.pickingAllocations) && item.pickingAllocations.length
      ? item.pickingAllocations
      : (Array.isArray(inventoryRows) ? inventoryRows : []).filter((row) =>
          (parseFormattedNumber(getFirstValue(row.pickQty, row.qtyPicked, row.QTY_PICKED, 0)) || 0) > 0
        );
    const pickedQty = getWOIssuePickedQty(item, allocations);
    const allocationAmount = getWOIssueAllocationAmount(allocations);
    const itemUnitCostValue = getFirstValue(item.unitCost, item.unit_cost, item.UNIT_COST, item.woUnitCost, item.WO_UNITCOST, 0);
    const unitCostValue =
      pickedQty > 0 && allocationAmount > 0
        ? allocationAmount / pickedQty
        : parseFormattedNumber(itemUnitCostValue) || 0;
    const firstAllocation = allocations[0] || {};
    const allocationLocation = getDetailStockLocation(firstAllocation);
    const itemLocation = getDetailStockLocation(item);
    const normalizedItem = normalizeWODetailRow(
      {
        ...item,
        itemCode: getWOIssueItemCode(item) || getWOIssueItemCode(firstAllocation),
        itemName: getWOIssueItemName(item) || getWOIssueItemName(firstAllocation),
        quantity: pickedQty,
        qtyPicked: pickedQty,
        quantityPicked: pickedQty,
        qtyHand: getFirstValue(item.qtyHand, item.qtyOnHand, item.onHandQty, item.QTY_HAND, item.QTY_ON_HAND, pickedQty),
        qtyOnHand: getFirstValue(item.qtyOnHand, item.qtyHand, item.onHandQty, item.QTY_ON_HAND, item.QTY_HAND, pickedQty),
        unitCost: unitCostValue,
        unit_cost: unitCostValue,
        amount: allocationAmount || pickedQty * (parseFormattedNumber(unitCostValue) || 0),
        itemAmount: allocationAmount || pickedQty * (parseFormattedNumber(unitCostValue) || 0),
        lotNo: getFirstValue(firstAllocation.lotNo, firstAllocation.LOT_NO, item.lotNo, item.LOT_NO),
        qstatCode: getFirstValue(firstAllocation.qualityStatus, firstAllocation.qstatCode, firstAllocation.qcStatus, item.qstatCode, item.itemStat),
        itemStat: getFirstValue(firstAllocation.qualityStatus, firstAllocation.qstatCode, firstAllocation.qcStatus, item.itemStat, item.qstatCode),
        bbDate: getFirstValue(firstAllocation.bestBeforeDate, firstAllocation.bbDate, firstAllocation.BB_DATE, item.bbDate, item.BB_DATE),
        ...(allocationLocation.whouseCode || allocationLocation.locCode ? allocationLocation : itemLocation),
      },
      selectedIndex,
    );
    const enrichedRow = await resolveDetailRowAccount({
      ...normalizedItem,
      woNo: getFirstValue(header.woNo, header.WO_NO, header.WoNo, header.WONo, header.wo_no, header.worNo, header.WOR_NO),
      sourceWOLineNo: getFirstValue(item.sourceWOLineNo, item.sourceLineNo, item.woLineNo, item.lnNo, item.lineNo, selectedIndex + 1),
      sourceWOIssueIdentity: getWOIssueApplyIdentity(item, selectedIndex),
      sourceWOIssueItemCode: getWOIssueItemCode(item),
      sourceWOIssueQty: pickedQty,
      woIssueItems: [{ ...item, pickingAllocations: allocations }],
      pickingAllocations: allocations,
      operation: "S",
    });

    return enrichedRow;
  };

  const removeWOIssueItemFromLookup = (rows = [], item = {}, selectedIndex = null) => {
    const selectedIdentity = getWOIssueApplyIdentity(item, selectedIndex ?? 0);

    return (Array.isArray(rows) ? rows : [])
      .filter((row, index) => {
        if (selectedIndex !== null && selectedIndex !== undefined) {
          return index !== selectedIndex;
        }

        return getWOIssueApplyIdentity(row, index) !== selectedIdentity;
      })
      .map((row, index) => ({ ...row, lnNo: index + 1 }));
  };

  const applyPickedWOIssueItem = async (header, item, selectedIndex = 0, inventoryRows = [], issueItems = []) => {
    if (!header || !item) return false;

    const pickedQty = getWOIssuePickedQty(item, item.pickingAllocations || inventoryRows);
    if (pickedQty <= 0) return false;

    const selectedWoNo =
      getFirstValue(header.woNo, header.WO_NO, header.WoNo, header.WONo, header.wo_no, header.worNo, header.WOR_NO) ||
      state.woNo;
    const pickedRow = await buildWOReferenceIssueDetailRow(header, item, selectedIndex, inventoryRows);
    const headerValues = getWOIssueHeaderValues(header, pickedRow, state);
    const currentRows = Array.isArray(state.detailRows) ? state.detailRows : [];
    const mergedRows = mergeWOIssueDetailRows(currentRows, pickedRow);

    const numberedRows = mergedRows.map((row, index) => ({ ...row, lnNo: index + 1,
      ...(headerValues.rcCode ? { rcCode: headerValues.rcCode, rcName: headerValues.rcName } : {}) }));
    const totalQty = numberedRows.reduce(
      (acc, row) => acc + (parseFormattedNumber(row.quantity ?? row.qtyNeeded ?? 0) || 0),
      0,
    );
    const remainingIssueItems = removeWOIssueItemFromLookup(issueItems, item, selectedIndex);

    updateTotalsDisplay(totalQty);
    updateState({
      ...headerValues,
      woNo: selectedWoNo,
      bomCode: getFirstValue(header.bomCode, header.BOM_CODE),
      bomItemCode: getFirstValue(header.bomItemCode, header.BOM_ITEM_CODE, header.itemCode, header.ITEM_CODE),
      bomItemName: getFirstValue(header.bomItemName, header.BOM_ITEM_NAME, header.itemName, header.itemDesc, header.ITEM_NAME, header.ITEM_DESC),
      bomUomCode: getFirstValue(header.bomUomCode, header.BOM_UOM_CODE, header.uomCode, header.UOM_CODE),
      isOpenReferenceWO: true,
      remarks: getFirstValue(header.remarks, header.particular, header.PARTICULAR) || state.remarks,
      detailRows: numberedRows,
      detailRowsGL: [],
      showWOLookup: remainingIssueItems.length > 0,
    });
    setWOLookupIssueItems(remainingIssueItems);
    setWOLookupInventoryRows([]);
    setShowTypeDropdown(false);
    return true;
  };

  const applyPickedWOReferenceItem = async (header, issueItems = []) => {
    if (!header) return;

    const woStatus = String(getFirstValue(header.woStatus, header.WO_STATUS)).toUpperCase();
    if (woStatus && !["O", "R"].includes(woStatus)) {
      Swal.fire({
        icon: "warning",
        title: "Invalid WO Status",
        text: "Only open or released Work Orders are allowed for FGIS.",
      });
      return;
    }

    const selectedWoNo =
      getFirstValue(header.woNo, header.WO_NO, header.WoNo, header.WONo, header.wo_no, header.worNo, header.WOR_NO) ||
      state.woNo;
    const pickedRow = await buildWOReferenceFGRow(header, issueItems);
    const headerValues = getWOIssueHeaderValues(header, pickedRow, state);
    const pickedIdentity = `wo:${selectedWoNo}`;
    const currentRows = Array.isArray(state.detailRows) ? state.detailRows : [];
    let didReplace = false;

    const mergedRows = currentRows.map((row, index) => {
      const rowWoNo = getFirstValue(row.woNo, row.WO_NO, row.wo_no);
      if ((rowWoNo ? `wo:${rowWoNo}` : getWODetailIdentity(row, index)) !== pickedIdentity) return row;
      didReplace = true;
      return {
        ...row,
        ...pickedRow,
        lnNo: row.lnNo || pickedRow.lnNo,
      };
    });

    if (!didReplace) {
      mergedRows.push(pickedRow);
    }

    const numberedRows = mergedRows.map((row, index) => ({ ...row, lnNo: index + 1,
      ...(headerValues.rcCode ? { rcCode: headerValues.rcCode, rcName: headerValues.rcName } : {}) }));
    const totalQty = numberedRows.reduce(
      (acc, row) => acc + (parseFormattedNumber(row.quantity ?? row.qtyNeeded ?? 0) || 0),
      0,
    );

    updateTotalsDisplay(totalQty);
    updateState({
      ...headerValues,
      woNo: selectedWoNo,
      bomCode: getFirstValue(header.bomCode, header.BOM_CODE),
      bomItemCode: getFirstValue(header.bomItemCode, header.BOM_ITEM_CODE, header.itemCode, header.ITEM_CODE),
      bomItemName: getFirstValue(header.bomItemName, header.BOM_ITEM_NAME, header.itemName, header.itemDesc, header.ITEM_NAME, header.ITEM_DESC),
      bomUomCode: getFirstValue(header.bomUomCode, header.BOM_UOM_CODE, header.uomCode, header.UOM_CODE),
      isOpenReferenceWO: true,
      remarks: getFirstValue(header.remarks, header.particular, header.PARTICULAR) || state.remarks,
      detailRows: numberedRows,
      detailRowsGL: [],
    });
    setShowTypeDropdown(false);
  };

  const fetchWOReference = async (selectedWO = null) => {
    const selectedWoNo =
      typeof selectedWO === "string"
        ? selectedWO
        : getFirstValue(selectedWO?.woNo, selectedWO?.WO_NO, selectedWO?.WoNo, selectedWO?.WONo, selectedWO?.wo_no, selectedWO?.worNo, selectedWO?.WOR_NO);
    const selectedBranchCode = getFirstValue(selectedWO?.branchCode, selectedWO?.BRANCH_CODE) || state.branchCode;

    if (!selectedBranchCode) {
      Swal.fire({ icon: "info", title: "Branch Required", text: "Please select a branch first before opening Reference WO." });
      return;
    }

    const woNoToLoad = selectedWoNo || state.woNo;

    if (!woNoToLoad) {
      updateState({ showWOLookup: true });
      return null;
    }

    const response = await postRequest("getWO", {
      branchCode: selectedBranchCode,
      woNo: woNoToLoad,
      woId: getFirstValue(selectedWO?.woId, selectedWO?.WO_ID),
      whouseCode: state.WHcode,
      locCode: state.locCode,
    });

    const { header, details } = parseWOGetResponse(response);

    if (!header || response?.success === false) {
      Swal.fire({
        icon: "info",
        title: "No Records",
        text: response?.message || "Work Order was not found.",
      });
      return null;
    }

    return {
      header: {
        ...selectedWO,
        ...header,
        woNo: getFirstValue(header.woNo, header.WO_NO, header.WoNo, header.WONo, header.wo_no, header.worNo, header.WOR_NO) || woNoToLoad,
        branchCode: selectedBranchCode,
      },
      details,
    };
  };

  const loadWOReference = async (selectedWO = null) => {
    updateState({ isLoading: true });

    try {
      const reference = await fetchWOReference(selectedWO);
      if (!reference) return;

      await applyPickedWOReferenceItem(
        reference.header,
        reference.details,
      );
    } catch (error) {
      console.error("FGIS WO load error:", error);
      Swal.fire({ icon: "error", title: "WO Load Failed", text: error?.message || "Unable to load Work Order." });
    } finally {
      updateState({ isLoading: false });
    }
  };

  const handleOpenWOReferenceLookup = () => {
    if (isFormDisabled) return;

    if (state.tranType !== "PROD") {
        Swal.fire({
            icon: "info",
            title: "Production Only",
            text: "Open Reference Work Order is only available for Production transactions.",
        });
        return;
    }

    if (!state.branchCode) {
        Swal.fire({
            icon: "info",
            title: "Branch Required",
            text: "Please select a branch first before opening Reference WO.",
        });
        return;
    }

    setWOLookupInventoryRows([]);
    updateState({ showWOLookup: true });
    setShowTypeDropdown(false);
};

  const handleSelectWOLookupPreview = async (row) => {
    if (!row || isFormDisabled) return;
    updateState({ remarks: getFirstValue(row.remarks, row.REMARKS, row.particular, row.PARTICULAR, state.remarks) });

    if (row?.dt1 || row?.details || row?.detailRows) {
      const rows = row?.dt1 || row?.details || row?.detailRows || [];
      const normalized = normalizeFGWOLookupIssueRows(rows);
      woRequirementSourceRef.current = { woNo: getFirstValue(row.woNo, row.WO_NO), rows: normalized };
      setWOLookupIssueItems(normalized);
      setWOLookupInventoryRows([]);
      return;
    }

    setWOLookupLoading(true);

    try {
      const reference = await fetchWOReference(row);
      const rows = Array.isArray(reference?.details)
        ? reference.details
        : reference?.header?.dt1 || reference?.header?.details || reference?.header?.detailRows || [];

      updateState({ remarks: getFirstValue(reference?.header?.remarks, reference?.header?.REMARKS, reference?.header?.particular, row.remarks, row.particular, state.remarks) });
      const normalized = normalizeFGWOLookupIssueRows(rows);
      woRequirementSourceRef.current = { woNo: getFirstValue(reference?.header?.woNo, row.woNo, row.WO_NO), rows: normalized };
      setWOLookupIssueItems(normalized);
      setWOLookupInventoryRows([]);
    } catch (error) {
      console.error("FGIS WO preview error:", error);
      setWOLookupIssueItems([]);
      setWOLookupInventoryRows([]);
      Swal.fire({ icon: "error", title: "WO Preview Failed", text: error?.message || "Unable to load Work Order issue items." });
    } finally {
      setWOLookupLoading(false);
    }
  };

  const filterWOLookupRowsWithFGIssueItems = async (rows = []) => {
    const sourceRows = Array.isArray(rows) ? rows : [];
    const filterResults = await Promise.all(
      sourceRows.map(async (row) => {
        try {
          const inlineDetails = row?.dt1 || row?.details || row?.detailRows;
          const details = inlineDetails
            ? inlineDetails
            : (await fetchWOReference(row))?.details || [];

          return normalizeFGWOLookupIssueRows(details).length > 0;
        } catch (error) {
          console.warn("Unable to check WO issue items for FG inventory:", error);
          return false;
        }
      })
    );

    return sourceRows.filter((_, index) => filterResults[index]);
  };

  const handleSelectWOIssueItemPreview = async (item, index = 0) => {
    if (!item?.itemCode) {
      setWOLookupInventoryRows([]);
      return;
    }

    if (getWOIssueInventoryType(item) !== "FG") {
      setWOLookupInventoryRows([]);
      setWOLookupIssueItems((prevRows) =>
        prevRows.map((row, rowIndex) => {
          const sameRow =
            rowIndex === index ||
            String(row.itemCode || "") === String(item.itemCode || "");

          if (!sameRow) return row;

          return {
            ...row,
            qtyHand: formatNumber(0, 6),
            qtyOnHand: formatNumber(0, 6),
          };
        })
      );
      return;
    }

    setWOLookupLoading(true);

    try {
      const normalizedRows = await getWOIssueStockRows(item, index);
      const totalQtyOnHand = normalizedRows.reduce(
        (sum, row) => sum + (parseFormattedNumber(row.qtyHand) || 0),
        0,
      );

      setWOLookupInventoryRows(normalizedRows);
      setWOLookupIssueItems((prevRows) =>
        prevRows.map((row, rowIndex) => {
          const sameRow =
            rowIndex === index ||
            String(row.itemCode || "") === String(item.itemCode || "");

          if (!sameRow) return row;

          return {
            ...row,
            qtyHand: formatNumber(totalQtyOnHand, 6),
            qtyOnHand: formatNumber(totalQtyOnHand, 6),
          };
        })
      );
    } catch (error) {
      console.error("FGIS WO item availability error:", error);
      setWOLookupInventoryRows([]);
      Swal.fire({
        icon: "error",
        title: `${getWOIssueInventoryType(item)} Location Balance`,
        text: getApiErrorMessage(error),
      });
    } finally {
      setWOLookupLoading(false);
    }
  };

  const handleApplyWOLookup = async ({ action, workOrder, item, selectedItemIndex, issueItems, inventory, picks = [] } = {}) => {
    if (isFormDisabled) return false;
    if (action === "auto-pick-all") {
      if (!workOrder || !picks.length) return false;
      const selectedWoNo = getFirstValue(workOrder.woNo, workOrder.WO_NO);
      let currentRows = Array.isArray(state.detailRows) ? [...state.detailRows] : [];
      if (state.woNo && state.woNo !== selectedWoNo && currentRows.length) {
        const result = await Swal.fire({ title: "Change Work Order?", text: "Existing item details will be replaced.", icon: "warning", showCancelButton: true });
        if (!result.isConfirmed) return false;
        currentRows = [];
      }
      let headerValues;
      for (const job of picks) {
        const row = await buildWOReferenceIssueDetailRow(workOrder, job.item, job.selectedItemIndex, job.inventory);
        headerValues ||= getWOIssueHeaderValues(workOrder, row, state);
        currentRows = mergeWOIssueDetailRows(currentRows, row);
      }
      const numberedRows = currentRows.map((row, index) => ({ ...row, lnNo: index + 1,
        ...(headerValues.rcCode ? { rcCode: headerValues.rcCode, rcName: headerValues.rcName } : {}) }));
      const appliedIndices = new Set(picks.map(job => job.selectedItemIndex));
      const remaining = (issueItems || woLookupIssueItems).filter((_, index) => !appliedIndices.has(index));
      updateState({ ...headerValues, woNo: selectedWoNo,
        bomCode: getFirstValue(workOrder.bomCode, workOrder.BOM_CODE),
        bomItemCode: getFirstValue(workOrder.bomItemCode, workOrder.itemCode, workOrder.ITEM_CODE),
        bomItemName: getFirstValue(workOrder.bomItemName, workOrder.itemName, workOrder.ITEM_NAME),
        bomUomCode: getFirstValue(workOrder.bomUomCode, workOrder.uomCode, workOrder.UOM_CODE),
        isOpenReferenceWO: true, detailRows: numberedRows, detailRowsGL: [], showWOLookup: remaining.length > 0 });
      updateTotalsDisplay(numberedRows.reduce((sum, row) => sum + (parseFormattedNumber(row.quantity) || 0), 0));
      setWOLookupIssueItems(remaining);
      setWOLookupInventoryRows([]);
      setShowTypeDropdown(false);
      return true;
    }
    if (action === "reset") {
      setWOLookupIssueItems([]);
      setWOLookupInventoryRows([]);
      return;
    }

    if (action === "auto-pick" || action === "manual-pick") {
      if (!workOrder || !item) return false;
      const pickedIssueItems = Array.isArray(issueItems) ? issueItems : woLookupIssueItems;

      return await applyPickedWOIssueItem(
        workOrder,
        item,
        selectedItemIndex,
        inventory,
        pickedIssueItems,
      );
    }

    if (action === "load-all") {
      if (!workOrder) return;
      const pickedIssueItems = Array.isArray(issueItems) ? issueItems : woLookupIssueItems;

      setWOLookupIssueItems(pickedIssueItems);
      await applyPickedWOReferenceItem(workOrder, pickedIssueItems);
      return;
    }

    if (!workOrder) return;
    await applyPickedWOReferenceItem(workOrder, woLookupIssueItems);
  };


  const fgisDetailColumnDefs = useMemo(() => [
    { key: "ln", label: "LN", width: 56 },
    ...(isCJOTranType ? [
      { key: "cjoLineNo", label: "CJO Line", width: 90 },
      { key: "cjoRemainingQty", label: "CJO Remaining", width: 130 },
    ] : []),
    { key: "itemCode", label: "Item Code", width: 130 },
    { key: "itemName", label: "Item Description", width: 300 },
    { key: "brandCode", label: "Brand", width: 150 },
    { key: "uomCode", label: "UOM", width: 90 },
    { key: "quantity", label: "Quantity", width: 130 },
    { key: "unitCost", label: "Unit Cost", width: 130 },
    { key: "amount", label: "Amount", width: 140 },
    { key: "lotNo", label: "Lot No", width: 130 },
    { key: "bbDate", label: "BB Date", width: 140 },
    { key: "itemStat", label: "Item Stat", width: 120 },
    { key: "whouseCode", label: "Warehouse", width: 160 },
    { key: "locCode", label: "Location", width: 160 },
    { key: "drAcctCode", label: "DR Acct", width: 130 },
    { key: "rcCode", label: "RC Code", width: 120 },
    { key: "slCode", label: "SL Code", width: 120 },
    { key: "qtyOnHand", label: "Qty on Hand", width: 130 },
    // { key: "mrsNo", label: "MRS No.", width: 130 },
    // { key: "mrsQty", label: "MRS Qty", width: 130 },
  ], [isCJOTranType]);

  const {
    getColumnStyle: getFGISDetailColumnStyle,
    getFrozenColumnStyle: getFGISDetailFrozenStyle,
    getOrderedColumns: getOrderedFGISDetailColumns,
    getSortedRows: getSortedFGISDetailRows,
    renderHeaderContextMenu: renderFGISDetailHeaderContextMenu,
    renderResizableHeader: renderFGISDetailHeader,
  } = useResizableTableColumns(fgisDetailColumnDefs);

  const orderedFGISDetailColumns = useMemo(
    () => getOrderedFGISDetailColumns(fgisDetailColumnDefs),
    [getOrderedFGISDetailColumns, fgisDetailColumnDefs]
  );

  const getFGISDetailFallbackWidth = useCallback(
    (key) => fgisDetailColumnDefs.find((column) => column.key === key)?.width || 120,
    [fgisDetailColumnDefs]
  );

  const getFGISDetailCellStyle = useCallback(
    (key, fallbackWidth) => ({
      ...getFGISDetailColumnStyle(key, fallbackWidth),
      ...getFGISDetailFrozenStyle(key, orderedFGISDetailColumns, fallbackWidth, { isHeader: false }),
    }),
    [getFGISDetailColumnStyle, getFGISDetailFrozenStyle, orderedFGISDetailColumns]
  );

  const fgisDetailSortRows = useMemo(
    () => detailRows.map((row, originalIndex) => ({ row, originalIndex })),
    [detailRows]
  );

  const sortedFGISDetailRows = useMemo(
    () => getSortedFGISDetailRows(
      fgisDetailSortRows,
      (entry, sortKey) => (sortKey === "ln" ? entry.originalIndex + 1 : entry.row?.[sortKey] ?? "")
    ),
    [getSortedFGISDetailRows, fgisDetailSortRows]
  );

  const fgisEnterNextRowZeroClearFields = ["quantity", "unitCost", "mrsQty"];

  const fgisGlColumnDefs = [
    { key: "ln", label: "LN", width: 56 },
    { key: "acctCode", label: "Account Code", width: 120 },
    { key: "rcCode", label: "RC Code", width: 120 },
    { key: "sltypeCode", label: "SL Type", width: 120 },
    { key: "slCode", label: "SL Code", width: 120 },
    { key: "particular", label: "Particulars", width: 320 },
    // { key: "vatCode", label: "VAT Code", width: 120 },
    // { key: "vatName", label: "VAT Name", width: 220 },
    // { key: "atcCode", label: "ATC Code", width: 120 },
    // { key: "atcName", label: "ATC Name", width: 220 },
    { key: "debit", label: `Debit (${glCurrDefault})`, width: 140 },
    { key: "credit", label: `Credit (${glCurrDefault})`, width: 140 },
    ...(withCurr2 ? [
      { key: "debitFx1", label: `Debit (${withCurr3 ? glCurrGlobal2 : currCode})`, width: 140 },
      { key: "creditFx1", label: `Credit (${withCurr3 ? glCurrGlobal2 : currCode})`, width: 140 },
    ] : []),
    ...(withCurr3 ? [
      { key: "debitFx2", label: `Debit (${glCurrGlobal3})`, width: 140 },
      { key: "creditFx2", label: `Credit (${glCurrGlobal3})`, width: 140 },
    ] : []),
    { key: "slRefNo", label: "SL Ref. No.", width: 120 },
    { key: "slRefDate", label: "SL Ref. Date", width: 130 },
    { key: "remarks", label: "Remarks", width: 160 },
  ];

  const {
    getColumnStyle: getFGISGlColumnStyle,
    getFrozenColumnStyle: getFGISGlFrozenStyle,
    getOrderedColumns: getOrderedFGISGlColumns,
    getSortedRows: getSortedFGISGlRows,
    clearZeroValueOnFocus: clearFGISGlZeroOnFocus,
    focusNextRowInput: focusNextFGISGlRowInput,
    renderHeaderContextMenu: renderFGISGlHeaderContextMenu,
    renderResizableHeader: renderFGISGlHeader,
  } = useResizableTableColumns(fgisGlColumnDefs);

  const orderedFGISGlColumns = useMemo(
    () => getOrderedFGISGlColumns(fgisGlColumnDefs),
    [getOrderedFGISGlColumns, fgisGlColumnDefs]
  );

  const getFGISGlFallbackWidth = useCallback(
    (key) => fgisGlColumnDefs.find((column) => column.key === key)?.width || 120,
    [fgisGlColumnDefs]
  );

  const getFGISGlCellStyle = useCallback(
    (key, fallbackWidth) => ({
      ...getFGISGlColumnStyle(key, fallbackWidth),
      ...getFGISGlFrozenStyle(key, orderedFGISGlColumns, fallbackWidth, { isHeader: false }),
    }),
    [getFGISGlColumnStyle, getFGISGlFrozenStyle, orderedFGISGlColumns]
  );

  const sortedFGISGlRows = useMemo(
    () => getSortedFGISGlRows(
      (detailRowsGL || []).map((row, originalIndex) => ({ row, originalIndex })),
      (entry, sortKey) => (sortKey === "ln" ? entry.originalIndex + 1 : entry.row?.[sortKey] ?? "")
    ),
    [getSortedFGISGlRows, detailRowsGL]
  );

  const fgisGlEnterNextRowZeroClearFields = ["debit", "credit", "debitFx1", "creditFx1", "debitFx2", "creditFx2"];

  const handleAddBlankRow = (index) => {
    if (isFormDisabled || isProductionTranType || String(state.woNo || detailRows[index]?.woNo || "").trim()) return;

    const blankRow = {
      itemCode: "",
      itemName: "",
      brandCode: "",
      brandName: "",
      uomCode: "",
      quantity: formatNumber(0, 6),
      unitCost: formatNumber(0, 6),
      amount: formatNumber(0, 2),
      lotNo: "",
      bbDate: "",
      itemStat: "",
      ...getDetailStockLocation(),
      drAcctCode: "",
      drAcctName: "",
      rcCode: rcCode || "",
      slCode: "",
      qtyOnHand: formatNumber(0, 6),
      mrsNo: "",
      mrsQty: formatNumber(0, 6),
      remarks: "",
    };

    const updatedRows = [...detailRows];
    updatedRows.splice(index + 1, 0, blankRow);
    updateState({ detailRows: updatedRows });
    const totalQty = updatedRows.reduce(
      (acc, r) => acc + (parseFormattedNumber(r.quantity ?? r.qtyNeeded ?? 0) || 0),
      0
    );
    updateTotalsDisplay(totalQty);
  };

  const handleCloseBrandLookup = (selectedBrand) => {
    const rowIndex = selectedRowIndex;
    updateState({ brandLookupOpen: false, selectedRowIndex: null });

    if (!selectedBrand || rowIndex === null || rowIndex === undefined) return;

    const rows = [...(detailRows || [])];
    if (!rows[rowIndex]) return;

    rows[rowIndex] = {
      ...rows[rowIndex],
      brandCode: selectedBrand.brandCode || "",
      brandName: selectedBrand.brandName || "",
    };

    updateState({ detailRows: rows, detailRowsGL: [] });
  };

  const renderFGISDetailCell = (columnKey, row, index) => {
    const columnWidth = getFGISDetailFallbackWidth(columnKey);
    const style = getFGISDetailCellStyle(columnKey, columnWidth);
    const rowLocked = isFormDisabled;

    const focusDetailCell = (field, nextIndex) => {
      const nextEl = document.getElementById(`${field}-${nextIndex}`);
      if (nextEl) {
        nextEl.focus();
        if (typeof nextEl.select === "function") nextEl.select();
      }
    };

    const focusNextDetailCell = (field) => {
      const maxRowIndex = Math.max((detailRows || []).length - 1, 0);
      const nextRowIndex = Math.min(maxRowIndex, index + 1);
      focusDetailCell(field, nextRowIndex);
    };

    const handleGridKeyDown = (e, field, options = {}) => {
      if (options.readOnly || options.disabled || rowLocked) return;

      if (e.key === "Enter") {
        e.preventDefault();
        if (options.commitOnEnter) {
          const formattedValue = formatNumber(
            parseFormattedNumber(e.target.value || 0),
            getFGISDetailNumericDecimals(field),
          );
          e.target.value = formattedValue;
          handleDetailChange(index, field, formattedValue, true);
        }
        focusNextDetailCell(field);
        return;
      }

      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;

      e.preventDefault();
      if (e.key === "ArrowUp") focusDetailCell(field, Math.max(0, index - 1));
      if (e.key === "ArrowDown") focusDetailCell(field, Math.min((detailRows || []).length - 1, index + 1));
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const editableColumns = orderedFGISDetailColumns
          .map((column) => column.key)
          .filter((key) => !["ln", "itemName", "uomCode", "amount", "qtyOnHand"].includes(key));
        const currentColIndex = editableColumns.indexOf(field);
        const nextColIndex = e.key === "ArrowLeft"
          ? Math.max(0, currentColIndex - 1)
          : Math.min(editableColumns.length - 1, currentColIndex + 1);
        if (nextColIndex >= 0) focusDetailCell(editableColumns[nextColIndex], index);
      }
    };

    const textInput = (field, options = {}) => (
      <input
        type="text"
        id={`${field}-${index}`}
        className={`w-full global-tran-td-inputclass-ui ${options.className || ""}`.trim()}
        value={options.value ?? row[field] ?? ""}
        readOnly={rowLocked || (options.readOnly ?? false)}
        disabled={rowLocked || (options.disabled ?? false)}
        onChange={(e) => handleDetailChange(index, field, e.target.value)}
        onKeyDown={(e) => handleGridKeyDown(e, field, options)}
      />
    );

    const numericInput = (field, options = {}) => (
      <input
        type="text"
        id={`${field}-${index}`}
        className="w-full h-7 text-xs bg-transparent text-right focus:outline-none focus:ring-0"
        value={options.value ?? row[field] ?? ""}
        readOnly={rowLocked || (options.readOnly ?? false)}
        disabled={rowLocked || (options.disabled ?? false)}
        onChange={(e) => {
          const sanitizedValue = e.target.value.replace(/[^0-9.]/g, "");
          if (/^\d*\.?\d*$/.test(sanitizedValue) || sanitizedValue === "") {
            handleDetailChange(index, field, sanitizedValue);
          }
        }}
        onFocus={(e) => {
          if ((options.readOnly ?? rowLocked) || (options.disabled ?? false)) return;
          if (fgisEnterNextRowZeroClearFields.includes(field) && parseFormattedNumber(e.target.value || 0) === 0) {
            handleDetailChange(index, field, "");
          }
        }}
        onBlur={(e) => {
          if ((options.readOnly ?? rowLocked) || (options.disabled ?? false)) return;
          handleDetailChange(index, field, e.target.value, true);
        }}
        onKeyDown={(e) => handleGridKeyDown(e, field, { ...options, commitOnEnter: true })}
      />
    );

    const lookupCell = (field, displayValue, onLookup, options = {}) => (
      <td key={columnKey} className="global-tran-td-ui relative" style={style}>
        <div className="flex items-center">
          <input
            type="text"
            id={`${field}-${index}`}
            className="w-full global-tran-td-inputclass-ui pr-6"
            value={displayValue || ""}
            readOnly
            disabled={rowLocked || (options.disabled ?? false)}
            onClick={() => !rowLocked && onLookup?.()}
            onKeyDown={(e) => handleGridKeyDown(e, field, { readOnly: true })}
          />
          {!rowLocked && (
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              className="absolute right-2 text-blue-600 cursor-pointer hover:text-blue-900"
              onClick={onLookup}
            />
          )}
        </div>
      </td>
    );

    const detailColumnRenderers = {
      ln: () => <td key={columnKey} className="global-tran-td-ui text-center" style={style}>{index + 1}</td>,
      cjoLineNo: () => <td key={columnKey} className="global-tran-td-ui text-center" style={style}>{textInput("cjoLineNo", { readOnly: true })}</td>,
      cjoRemainingQty: () => <td key={columnKey} className="global-tran-td-ui text-right" style={style}>{numericInput("cjoRemainingQty", { readOnly: true })}</td>,
      itemCode: () => lookupCell("itemCode", row.itemCode || "", () => handleOpenFGLookup(), { disabled: !!row.cjoId }),
      itemName: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{textInput("itemName", { readOnly: true })}</td>,
      brandCode: () => lookupCell("brandCode", row.brandCode || "", () => {
        if (!row.itemCode) {
          Swal.fire({ icon: "info", title: "Brand", text: "Select an FG item first." });
          return;
        }
        updateState({ selectedRowIndex: index, brandLookupOpen: true });
      }),
      uomCode: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{textInput("uomCode", { readOnly: true })}</td>,
      quantity: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{numericInput("quantity", { value: row.quantity ?? row.qtyNeeded ?? "0.000000" })}</td>,
      unitCost: () => (
        <td key={columnKey} className="global-tran-td-ui" style={style}>
          {numericInput("unitCost", {
            value: row.unitCost ?? "0.000000",
            readOnly: rowLocked || Boolean(String(row.itemCode || "").trim()),
          })}
        </td>
      ),
      amount: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{numericInput("amount", { readOnly: true, value: row.amount ?? "0.00" })}</td>,
      lotNo: () => (
        <td key={columnKey} className="global-tran-td-ui" style={style}>
          {textInput("lotNo", {
            readOnly: rowLocked || Boolean(String(row.itemCode || "").trim()),
          })}
        </td>
      ),
      bbDate: () => {
        const stockLayerReadOnly =
          rowLocked || Boolean(String(row.itemCode || "").trim());

        return (
          <td key={columnKey} className="global-tran-td-ui" style={style}>
            <input
              type="date"
              id={`bbDate-${index}`}
              className="w-full global-tran-td-inputclass-ui text-center"
              value={row.bbDate || ""}
              readOnly={stockLayerReadOnly}
              disabled={rowLocked}
              onChange={(e) => handleDetailChange(index, "bbDate", e.target.value)}
              onKeyDown={(e) =>
                handleGridKeyDown(e, "bbDate", {
                  readOnly: stockLayerReadOnly,
                })
              }
            />
          </td>
        );
      },
      itemStat: () => (
        <td key={columnKey} className="global-tran-td-ui" style={style}>
          {textInput("itemStat", {
            readOnly: rowLocked || Boolean(String(row.itemCode || "").trim()),
          })}
        </td>
      ),
      whouseCode: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{textInput("whouseCode", { readOnly: true, value: getFirstValue(row.whouseName, row.whName, row.whouseCode) })}</td>,
      locCode: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{textInput("locCode", { readOnly: true, value: getFirstValue(row.locName, row.locCode) })}</td>,
      drAcctCode: () => lookupCell("drAcctCode", row.drAcctCode || "", () => updateState({ selectedRowIndex: index, showAccountModal: true, accountModalSource: "drAcct" })),
      rcCode: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{textInput("rcCode", { readOnly: rowLocked, value: row.rcCode || rcCode || "" })}</td>,
      slCode: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{textInput("slCode", { readOnly: rowLocked })}</td>,
      qtyOnHand: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{numericInput("qtyOnHand", { readOnly: true, value: row.qtyOnHand || "0.000000" })}</td>,
      mrsNo: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{textInput("mrsNo", { readOnly: rowLocked })}</td>,
      mrsQty: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{numericInput("mrsQty", { value: row.mrsQty || "0.000000" })}</td>,
    };

    return detailColumnRenderers[columnKey]?.() ?? (
      <td key={columnKey} className="global-tran-td-ui" style={style}>{String(row[columnKey] ?? "")}</td>
    );
  };

  const renderFGISGlCell = (columnKey, row, index) => {
    const columnWidth = getFGISGlFallbackWidth(columnKey);
    const style = getFGISGlCellStyle(columnKey, columnWidth);

    const focusNextGlCell = (field) => {
      focusNextFGISGlRowInput(index, field, {
        rows: detailRowsGL,
        zeroClearFields: fgisGlEnterNextRowZeroClearFields,
        parseValue: parseFormattedNumber,
        onClearNextValue: (nextIndex, nextField, value) => handleDetailChangeGL(nextIndex, nextField, value),
      });
    };

    const modalHandlers = {
      acctCode: () => updateState({ selectedRowIndex: index, showAccountModal: true, accountModalSource: "acctCode" }),
      rcCode: () => updateState({ selectedRowIndex: index, showRcModal: true }),
      slCode: () => updateState({ selectedRowIndex: index, showSlModal: true }),
    };

    const textInput = (field, options = {}) => (
      <input
        type="text"
        id={`${field}-${index}`}
        className={`w-full global-tran-td-inputclass-ui ${options.className || ""}`.trim()}
        value={row[field] || ""}
        readOnly={isFormDisabled || (options.readOnly ?? false)}
        onChange={(e) => handleDetailChangeGL(index, field, e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || options.readOnly || isFormDisabled) return;
          e.preventDefault();
          focusNextGlCell(field);
        }}
      />
    );

    const lookupCell = (field, options = {}) => (
      <td key={columnKey} className="global-tran-td-ui" style={style}>
        <div className="relative w-full">
          <input
            type="text"
            id={`${field}-${index}`}
            className={`w-full pr-6 global-tran-td-inputclass-ui cursor-pointer ${options.className || ""}`.trim()}
            value={row[field] || ""}
            readOnly={isFormDisabled || (options.readOnly ?? true)}
            onChange={(e) => handleDetailChangeGL(index, field, e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || isFormDisabled) return;
              e.preventDefault();
              focusNextGlCell(field);
            }}
          />
          {!isFormDisabled && (options.alwaysShowIcon || String(row[field] || "").trim()) && (
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              className="absolute top-1/2 right-2 -translate-y-1/2 text-blue-600 text-lg cursor-pointer hover:text-blue-900"
              onClick={modalHandlers[field]}
            />
          )}
        </div>
      </td>
    );

    const amountInput = (field) => (
      <input
        type="text"
        id={`${field}-${index}`}
        className="w-full global-tran-td-inputclass-ui text-right"
        value={row[field] || ""}
        readOnly={isFormDisabled}
        onChange={(e) => {
          const sanitizedValue = e.target.value.replace(/[^0-9.]/g, "");
          if (/^\d*\.?\d{0,2}$/.test(sanitizedValue) || sanitizedValue === "") {
            handleDetailChangeGL(index, field, sanitizedValue);
          }
        }}
        onFocus={(e) => clearFGISGlZeroOnFocus(e, {
          isEditable: !isFormDisabled,
          onClear: (value) => handleDetailChangeGL(index, field, value),
        })}
        onBlur={(e) => {
          if (isFormDisabled) return;
          handleBlurGL(index, field, e.target.value);
        }}
        onKeyDown={async (e) => {
          if (e.key !== "Enter" || isFormDisabled) return;
          e.preventDefault();
          await handleBlurGL(index, field, e.target.value, true);
          focusNextGlCell(field);
        }}
      />
    );

    const glColumnRenderers = {
      ln: () => <td key={columnKey} className="global-tran-td-ui text-center" style={style}>{index + 1}</td>,
      acctCode: () => lookupCell("acctCode", { alwaysShowIcon: true, readOnly: false }),
      rcCode: () => lookupCell("rcCode"),
      sltypeCode: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{textInput("sltypeCode")}</td>,
      slCode: () => lookupCell("slCode"),
      particular: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{textInput("particular")}</td>,
      vatCode: () => lookupCell("vatCode"),
      vatName: () => <td key={columnKey} className="global-tran-td-ui" style={style}><input type="text" className="w-full global-tran-td-inputclass-ui" value={row.vatName || ""} readOnly /></td>,
      atcCode: () => lookupCell("atcCode"),
      atcName: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{textInput("atcName")}</td>,
      debit: () => <td key={columnKey} className="global-tran-td-ui text-right" style={style}>{amountInput("debit")}</td>,
      credit: () => <td key={columnKey} className="global-tran-td-ui text-right" style={style}>{amountInput("credit")}</td>,
      debitFx1: () => <td key={columnKey} className="global-tran-td-ui text-right" style={style}>{amountInput("debitFx1")}</td>,
      creditFx1: () => <td key={columnKey} className="global-tran-td-ui text-right" style={style}>{amountInput("creditFx1")}</td>,
      debitFx2: () => <td key={columnKey} className="global-tran-td-ui text-right" style={style}>{amountInput("debitFx2")}</td>,
      creditFx2: () => <td key={columnKey} className="global-tran-td-ui text-right" style={style}>{amountInput("creditFx2")}</td>,
      slRefNo: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{textInput("slRefNo")}</td>,
      slRefDate: () => <td key={columnKey} className="global-tran-td-ui" style={style}><input type="date" id={`slRefDate-${index}`} className="w-full global-tran-td-inputclass-ui text-center" value={row.slRefDate || ""} readOnly={isFormDisabled} onChange={(e) => handleDetailChangeGL(index, "slRefDate", e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); focusNextGlCell("slRefDate"); } }} /></td>,
      remarks: () => <td key={columnKey} className="global-tran-td-ui" style={style}>{textInput("remarks")}</td>,
    };

    return glColumnRenderers[columnKey]?.() ?? (
      <td key={columnKey} className="global-tran-td-ui" style={style}>{String(row[columnKey] ?? "")}</td>
    );
  };

  // ==========================
  // RENDER
  // ==========================

  return (
    <div className="global-tran-main-div-ui">

      <div className="global-tran-headerToolbar-ui">
        <Header
          activeTopTab={topTab}
          docType={docType}
          pdfLink={pdfLink}
          videoLink={videoLink}
          onPrint={handlePrint}
          printData={printData}
          onReset={handleReset}
          onSave={() => handleActivityOption("Upsert")}
          onPost={handlePost}
          onCancel={handleCancel}
          onCopy={handleCopy}
          onAttach={handleAttach}
          onDetails={() => setTopTab("details")}
          onHistory={() => setTopTab("history")}
          detailsRoute="/page/FGIS"
          showActions={topTab === "details"}
          showBIRForm={false}
          showCopyForm={false}
          isSaveDisabled={
            isSaveDisabled ||
            isFormDisabled ||
            ((detailRows?.length || 0) + (detailRowsGL?.length || 0) === 0)
          }
          isResetDisabled={isResetDisabled}
          isAttachDisabled={!documentID}
          isPrintDisabled={!documentID || displayStatus === "Cancelled"}
          isCopyDisabled={!documentID || displayStatus === "Cancelled"}
          isCancelDisabled={!documentID || isFormDisabled}
          // isCancelDisabled={
          //   !documentID ||
          //   displayStatus === "Cancelled" ||
          //   displayStatus === "Finalized" ||
          //   displayStatus === "Closed"
          // }
          isViewDocument={isViewDocument}
        />
      </div>

      <div className={topTab === "details" ? "" : "hidden"}>



      {/* Page title and subheading */} 
      <div className={`global-tran-header-ui ${isViewDocument ? "max-md:!mt-12 max-md:!pt-2 max-md:!pb-2" : ""}`}>
        <div className={`global-tran-headertext-div-ui ${isViewDocument ? "max-md:!mb-1" : ""}`}>
          <h1 className="global-tran-headertext-ui">{documentTitle}</h1>
        </div>
        <div className={`global-tran-headerstat-div-ui ${isViewDocument ? "max-md:!mt-0" : ""}`}>
          <div>
            <DocumentStatusTrigger docType={docType} tranId={state.documentID} docNo={state.documentNo} docDate={header.rr_date} status={displayStatus} branchCode={state.branchCode} />
            <h1 className={`global-tran-stat-text-ui uppercase ${statusColor}`}>{displayStatus}</h1>
          </div>
        </div>
      </div>

      {/* Form Layout with Tabs */}
      <div className={`global-tran-header-div-ui ${isViewDocument ? "max-md:!mt-10 max-md:!pt-0 max-md:!pb-0" : ""}`}>
        {/* Tab Navigation */}
        <div className={`global-tran-header-tab-div-ui ${isViewDocument ? "max-md:!mt-0 max-md:!pt-0 max-md:!pb-4 max-md:!mb-4 max-md:!justify-start max-md:!text-left" : ""}`}>
          <button
            className={`global-tran-tab-padding-ui ${
              activeTab === "basic"
                ? "global-tran-tab-text_active-ui"
                : "global-tran-tab-text_inactive-ui"
            }`}
            onClick={() => updateState({ activeTab: "basic" })}
          >
            Basic Information
          </button>
          {/* Provision for Other Tabs */}
        </div>

          {/* FGIS Header Form Section */}
          <div
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 rounded-lg relative"
            id="fgis_hd"
          >
            <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Column 1 */}
              <div className="global-tran-textbox-group-div-ui">
                <FieldRenderer
                  id="branchName"
                  label="Branch"
                  type="lookup"
                  value={branchName || ""}
                  readOnly
                  disabled={state.isFetchDisabled || state.isDocNoDisabled || isFormDisabled}
                  lookupDisabled={state.isFetchDisabled || state.isDocNoDisabled || isFormDisabled}
                  onLookup={() =>
                    !(state.isFetchDisabled || state.isDocNoDisabled || isFormDisabled) &&
                    updateState({ branchModalOpen: true })
                  }
                />

                <FieldRenderer
                  id="fgisNo"
                  label="FGIS No."
                  type="lookup"
                  value={state.documentNo || ""}
                  disabled={state.isDocNoDisabled || isFormDisabled}
                  lookupDisabled={isFormDisabled}
                  onLookup={() => updateState({ showAllTranDocNo: true })}
                  onChange={(val) => updateState({ documentNo: val })}
                  onBlur={handlePrNoBlur}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (!state.isDocNoDisabled && !isFormDisabled) handlePrNoBlur();
                      document.getElementById("rr_date")?.focus();
                    }
                  }}
                />

                <FieldRenderer
                  id="rr_date"
                  label="FGIS Date"
                  type="date"
                  value={state.header?.rr_date || header.rr_date || ""}
                  disabled={isFormDisabled}
                  onChange={(val) => {
                    setHeader((prev) => ({ ...prev, rr_date: val }));
                    updateState({ header: { ...(state.header || {}), rr_date: val } });
                  }}
                />

                <FieldRenderer
                  id="fgisRefNo"
                  label="FGIS Ref No."
                  type="text"
                  value={attention || ""}
                  disabled={isFormDisabled}
                  onChange={(val) => updateState({ attention: val })}
                />

                {state.tranType === "PROD" ? (
                  <FieldRenderer
                    id="tranType"
                    label="Tran Type"
                    type="select"
                    required
                    value={state.tranType || "REG"}
                    disabled={isFormDisabled || state.isOpenReferenceWO || state.isOpenReferenceCJO}
                    options={fgisTranTypeOptions}
                    onChange={handleTranTypeChange}
                  />
                ) : state.tranType === "CJO" ? (
                  <FieldRenderer
                    id="cjoNo"
                    label="CJO No."
                    type="lookup"
                    value={state.cjoNo || ""}
                    readOnly
                    disabled={isFormDisabled || state.isOpenReferenceCJO}
                    lookupDisabled={isFormDisabled || state.isOpenReferenceCJO}
                    onLookup={handleOpenCJOLookup}
                  />
                ) : (
                  <FieldRenderer
                    id="woNo"
                    label="Work Order No."
                    type="text"
                    value={woNo || ""}
                    readOnly
                    disabled
                  />
                )}
              </div>

              {/* Column 2 */}
              <div className="global-tran-textbox-group-div-ui">

                {state.tranType !== "PROD" && (
                  <FieldRenderer
                    id="tranType"
                    label="Tran Type"
                    type="select"
                    required
                    value={state.tranType || "REG"}
                    disabled={isFormDisabled || state.isOpenReferenceWO || state.isOpenReferenceCJO}
                    options={fgisTranTypeOptions}
                    onChange={handleTranTypeChange}
                  />
                )}
                <FieldRenderer
                  id="rcName"
                  label="Responsibility Center"
                  type="lookup"
                  value={rcName || ""}
                  required
                  readOnly
                  disabled={isFormDisabled}
                  lookupDisabled={isFormDisabled}
                  onLookup={() =>
                    !isFormDisabled &&
                    updateState({
                      rcLookupModalOpen: true,
                      rcLookupContext: "rc",
                    })
                  }
                />

                

                <FieldRenderer
                  id="reqRcName"
                  label="Requesting Dept."
                  type="lookup"
                  value={reqRcName || ""}
                  required
                  readOnly
                  disabled={isFormDisabled}
                  lookupDisabled={isFormDisabled}
                  onLookup={() =>
                    !isFormDisabled &&
                    updateState({
                      rcLookupModalOpen: true,
                      rcLookupContext: "reqDept",
                    })
                  }
                />

                <FieldRenderer
                  id="WHcode"
                  label="Warehouse"
                  type="lookup"
                  value={state.WHcode && state.WHname && state.WHcode !== state.WHname ? `${state.WHcode} - ${state.WHname}` : state.WHname || state.WHcode || ""}
                  required={!isProductionTranType}
                  readOnly
                  disabled={isFormDisabled}
                  lookupDisabled={isFormDisabled}
                  onLookup={() => !isFormDisabled && updateState({ warehouseLookupOpen: true })}
                />

                <FieldRenderer
                  id="locName"
                  label="Location"
                  type="lookup"
                  value={state.locCode && state.locName && state.locCode !== state.locName ? `${state.locCode} - ${state.locName}` : state.locName || state.locCode || ""}
                  required={!isProductionTranType}
                  readOnly
                  disabled={isFormDisabled}
                  lookupDisabled={isFormDisabled}
                  onLookup={() => !isFormDisabled && updateState({ locationLookupOpen: true })}
                />

                {state.tranType === "PROD" && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FieldRenderer
                      id="vendCode"
                      label="Employee Code"
                      type="lookup"
                      value={vendCode || vendCOde || ""}
                      readOnly
                      disabled={isFormDisabled}
                      lookupDisabled={isFormDisabled}
                      onLookup={() =>
                        !isFormDisabled &&
                        updateState({
                          rcLookupModalOpen: true,
                          rcLookupContext: "payeeCode",
                        })
                      }
                    />

                    <FieldRenderer
                      id="vendName"
                      label="Employee Name"
                      type="text"
                      value={vendName || ""}
                      disabled={isFormDisabled}
                      onChange={(val) => updateState({ vendName: val })}
                    />
                  </div>
                )}
              </div>

              {/* Column 3 */}
              <div className="global-tran-textbox-group-div-ui">
                {state.tranType === "PROD" ? (
                  <>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <FieldRenderer
                        id="custCode"
                        label="Customer Code"
                        type="lookup"
                        value={state.custCode || ""}
                        readOnly
                        disabled={isFormDisabled}
                        lookupDisabled={isFormDisabled}
                        onLookup={() => !isFormDisabled && updateState({ custModalOpen: true })}
                      />

                      <FieldRenderer
                        id="custName"
                        label="Customer Name"
                        type="text"
                        value={state.custName || ""}
                        disabled={isFormDisabled}
                        onChange={(val) => updateState({ custName: val })}
                      />
                    </div>

                    <FieldRenderer
                      id="woNo"
                      label="Work Order No."
                      type="lookup"
                      value={woNo || ""}
                      required
                      readOnly
                      disabled={isFormDisabled}
                      lookupDisabled={isFormDisabled}
                      onLookup={handleOpenWOReferenceLookup}
                    />

                    <FieldRenderer
                      id="bomCode"
                      label="BOM Code"
                      type="text"
                      value={state.bomCode || ""}
                      readOnly
                      disabled
                    />

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <FieldRenderer
                        id="bomItemCode"
                        label="BOM Item Code"
                        type="text"
                        value={state.bomItemCode || ""}
                        readOnly
                        disabled
                      />

                      <FieldRenderer
                        id="bomUomCode"
                        label="BOM UOM Code"
                        type="text"
                        value={state.bomUomCode || ""}
                        readOnly
                        disabled
                      />
                    </div>

                    <FieldRenderer
                      id="bomItemName"
                      label="BOM Item Name"
                      type="text"
                      value={state.bomItemName || ""}
                      readOnly
                      disabled
                    />
                  </>
                ) : (
                  <>
                    <FieldRenderer
                      id="vendCode"
                      label="Employee Code"
                      type="lookup"
                      value={vendCode || vendCOde || ""}
                      readOnly
                      disabled={isFormDisabled}
                      lookupDisabled={isFormDisabled}
                      onLookup={() =>
                        !isFormDisabled &&
                        updateState({
                          rcLookupModalOpen: true,
                          rcLookupContext: "payeeCode",
                        })
                      }
                    />

                    <FieldRenderer
                      id="vendName"
                      label="Employee Name"
                      type="text"
                      value={vendName || ""}
                      disabled={isFormDisabled}
                      onChange={(val) => updateState({ vendName: val })}
                    />

                    <FieldRenderer
                      id="custCode"
                      label="Customer Code"
                      type="lookup"
                      value={state.custCode || ""}
                      readOnly
                      disabled={isFormDisabled || isCJOTranType}
                      lookupDisabled={isFormDisabled || isCJOTranType}
                      onLookup={() => !isFormDisabled && !isCJOTranType && updateState({ custModalOpen: true })}
                    />

                    <FieldRenderer
                      id="custName"
                      label="Customer Name"
                      type="text"
                      value={state.custName || ""}
                      disabled={isFormDisabled || isCJOTranType}
                      onChange={(val) => updateState({ custName: val })}
                    />

                    {isCJOTranType && (
                      <FieldRenderer
                        id="cjoPlateNo"
                        label="Plate No."
                        type="text"
                        value={state.cjoPlateNo || ""}
                        readOnly
                        disabled
                      />
                    )}
                  </>
                )}
              </div>

              {state.tranType !== "PROD" && (
              <div className="col-span-full">
                <div className="relative p-2">
                  <textarea
                    id="remarks"
                    placeholder=""
                    rows={4}
                    className="peer global-tran-textbox-remarks-ui pt-2"
                    value={remarks}
                    onChange={(e) => updateState({ remarks: e.target.value })}
                    disabled={isFormDisabled}
                  />
                  <label htmlFor="remarks" className="global-tran-floating-label-remarks">
                    Remarks
                  </label>
                </div>
              </div>
              )}
            </div>
          </div>
        </div>

        {/* =====================
            FGIS DETAIL TABLE (DT1)
           ===================== */}
        <div className="global-tran-tab-div-ui">
          <div className="global-tran-tab-nav-ui">
            <div className="flex flex-row sm:flex-row">
              <span className="global-tran-tab-padding-ui global-tran-tab-text_active-ui">
                Item Detail
              </span>
            </div>
          </div>

          <div className="global-tran-table-main-div-ui">
            <div className="global-tran-table-main-sub-div-ui">
              <table className="min-w-full border-separate border-spacing-0 [&_th]:border-b [&_th]:border-slate-200 [&_td]:border-t-0 [&_td]:border-l-0 [&_td]:border-r [&_td]:border-b [&_td]:border-slate-200 [&_tr>td:first-child]:border-l">
                <thead className="global-tran-thead-div-ui">
                  <tr>
                    {orderedFGISDetailColumns.map((column) =>
                      renderFGISDetailHeader(column.label, column.key, column.width, {
                        orderedColumns: orderedFGISDetailColumns,
                      })
                    )}
                    {!isFormDisabled && (
                      <th
                        className="global-tran-th-ui sticky top-0 right-0 bg-blue-100 dark:bg-blue-900"
                        style={transactionActionsHeaderStyle}
                      >
                        Actions
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="relative">
                  {sortedFGISDetailRows.map(({ row, originalIndex }) => (
                    <tr key={originalIndex} className="global-tran-tr-ui">
                      {orderedFGISDetailColumns.map((column) =>
                        renderFGISDetailCell(column.key, row, originalIndex)
                      )}
                      {!isFormDisabled && (
                        <td
                          className="global-tran-td-ui text-center sticky right-0 bg-white dark:bg-black"
                          style={transactionActionsCellStyle}
                        >
                          <div className="flex items-center justify-center gap-1">
                            {!state.isOpenReferenceWO && !state.isOpenReferenceCJO && !isProductionTranType && !String(state.woNo || row.woNo || "").trim() && (
                              <button
                                type="button"
                                className="global-tran-td-button-add-ui"
                                onClick={() => handleAddBlankRow(originalIndex)}
                                disabled={state.isOpenReferenceWO || state.isOpenReferenceCJO}
                              >
                                <FontAwesomeIcon icon={faPlus} />
                              </button>
                            )}
                            <button
                              type="button"
                              className="global-tran-td-button-delete-ui"
                              onClick={() => handleDeleteRow(originalIndex)}
                            >
                              <FontAwesomeIcon icon={faTrashAlt} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {renderFGISDetailHeaderContextMenu?.()}
            </div>
          </div>

          {/* Detail Footer: Add Button + Total */}
          <div className="global-tran-tab-footer-main-div-ui">
            <div className="global-tran-tab-footer-button-div-ui">
              <div className="relative inline-block">
                {showTypeDropdown && canAddFromWorkOrder && !state.isOpenReferenceWO && (
                  <div className="absolute bottom-[110%] left-0 z-[9999] mb-2 w-[220px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_10px_24px_rgba(15,23,42,0.16)] dark:border-slate-700 dark:bg-slate-800">
                    <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-700">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                        Add Item
                      </div>
                    </div>

                    <div className="p-1.5">
                      <button
                        type="button"
                        className="mt-1 flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-all duration-150 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-100 dark:hover:bg-slate-700"
                        onClick={handleOpenFGLookup}
                      >
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                            <FontAwesomeIcon icon={faPlus} />
                          </span>
                          <div className="flex flex-col items-start">
                            <span>Finished Goods</span>
                            <span className="text-[10px] font-normal text-slate-400 dark:text-slate-500">
                              Add FG item
                            </span>
                          </div>
                        </div>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                          FG
                        </span>
                      </button>

                      {canAddFromWorkOrder && (
    <>
        <div className="my-1.5 border-t border-slate-100 dark:border-slate-700" />

        <button
            type="button"
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium text-blue-700 transition-all duration-150 hover:bg-blue-50 hover:text-blue-900 dark:text-blue-300 dark:hover:bg-slate-700"
            onClick={handleOpenWOReferenceLookup}
        >
            <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-slate-700 dark:text-blue-300">
                    <FontAwesomeIcon icon={faSearch} />
                </span>

                <div className="flex flex-col items-start">
                    <span>Open Reference WO</span>
                    <span className="text-[10px] font-normal text-slate-400 dark:text-slate-500">
                        Pull items from WO
                    </span>
                </div>
            </div>

            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-600 dark:bg-slate-700 dark:text-blue-300">
                WO
            </span>
        </button>
    </>
)}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddRowClick}
                  disabled={isFormDisabled || state.isOpenReferenceWO || state.isOpenReferenceCJO || (isProductionTranType ? !state.branchCode : !rcCode || !reqRcCode)}
                  className={`global-tran-tab-footer-button-add-ui ${
                    isFormDisabled || state.isOpenReferenceWO || state.isOpenReferenceCJO || (isProductionTranType ? !state.branchCode : !rcCode || !reqRcCode)
                      ? "opacity-50 cursor-not-allowed"
                      : ""
                  }`}
                  style={{ visibility: (isFormDisabled || state.isOpenReferenceWO || state.isOpenReferenceCJO) ? "hidden" : "visible" }}
                >
                  <FontAwesomeIcon icon={faPlus} className="mr-2" />
                  Add
                </button>
              </div>
            </div>

            <div className="global-tran-tab-footer-total-main-div-ui">
              <div className="global-tran-tab-footer-total-div-ui">
                <label htmlFor="TotalQty" className="global-tran-tab-footer-total-label-ui">
                  Total Quantity:
                </label>
                <label htmlFor="TotalQty" className="global-tran-tab-footer-total-value-ui">
                  {totals.totalQtyNeeded}
                </label>
              </div>
            </div>
          </div>
        </div>

        <div className="global-tran-tab-div-ui">
          <div className="global-tran-tab-nav-ui">
            <div className="flex flex-row sm:flex-row">
              <button
                className="global-tran-tab-padding-ui global-tran-tab-text_active-ui"
                onClick={() => updateState({ activeTab: "basic" })}
              >
                General Ledger
              </button>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => handleActivityOption("GenerateGL")}
                className="global-tran-button-generateGL"
                disabled={isLoading || detailRows.length === 0}
                style={{ visibility: isFormDisabled ? "hidden" : "visible" }}
              >
                {isLoading ? "Generating..." : "Generate GL Entries"}
              </button>
            </div>
          </div>

          <div className="global-tran-table-main-div-ui">
            <div className="global-tran-table-main-sub-div-ui">
              <table className="min-w-full border-separate border-spacing-0 [&_th]:border-b [&_th]:border-slate-200 [&_td]:border-t-0 [&_td]:border-l-0 [&_td]:border-r [&_td]:border-b [&_td]:border-slate-200 [&_tr>td:first-child]:border-l">
                <thead className="global-tran-thead-div-ui">
                  <tr>
                    {orderedFGISGlColumns.map((column) =>
                      renderFGISGlHeader(column.label, column.key, column.width, {
                        orderedColumns: orderedFGISGlColumns,
                      })
                    )}
                    {!isFormDisabled && (
                      <th
                        className="global-tran-th-ui sticky top-0 right-0 bg-blue-100 dark:bg-blue-900"
                        style={transactionActionsHeaderStyle}
                      >
                        Actions
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="relative">
                  {sortedFGISGlRows.map(({ row, originalIndex }) => (
                    <tr key={`${row.acctCode || "gl"}-${originalIndex}`} className="global-tran-tr-ui">
                      {orderedFGISGlColumns.map((column) =>
                        renderFGISGlCell(column.key, row, originalIndex)
                      )}
                      {!isFormDisabled && (
                        <td
                          className="global-tran-td-ui text-center sticky right-0 bg-white dark:bg-black"
                          style={transactionActionsCellStyle}
                        >
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              className="global-tran-td-button-add-ui"
                              onClick={() => handleAddRowGL(originalIndex)}
                            >
                              <FontAwesomeIcon icon={faPlus} />
                            </button>
                            <button
                              type="button"
                              className="global-tran-td-button-delete-ui"
                              onClick={() => handleDeleteRowGL(originalIndex)}
                            >
                              <FontAwesomeIcon icon={faTrashAlt} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {renderFGISGlHeaderContextMenu?.()}
            </div>
          </div>

          <div className="global-tran-tab-footer-main-div-ui">
            <div className="global-tran-tab-footer-button-div-ui">
              <button
                onClick={() => handleAddRowGL()}
                className="global-tran-tab-footer-button-add-ui"
                style={{ visibility: isFormDisabled ? "hidden" : "visible" }}
              >
                <FontAwesomeIcon icon={faPlus} className="mr-2" />
                Add
              </button>
            </div>

            <div className="global-tran-tab-footer-total-main-div-ui">
              <div className="global-tran-tab-footer-total-div-ui">
                <label htmlFor="TotalDebit" className="global-tran-tab-footer-total-label-ui">
                  Total Debit ({glCurrDefault}):
                </label>
                <label htmlFor="TotalDebit" className="global-tran-tab-footer-total-value-ui">
                  {totalDebit}
                </label>
              </div>

              <div className="global-tran-tab-footer-total-div-ui">
                <label htmlFor="TotalCredit" className="global-tran-tab-footer-total-label-ui">
                  Total Credit ({glCurrDefault}):
                </label>
                <label htmlFor="TotalCredit" className="global-tran-tab-footer-total-value-ui">
                  {totalCredit}
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* HISTORY TAB */}
      <div className={topTab === "history" ? "" : "hidden"}>
        <AllTranHistory
          showHeader={false}
          endpoint="/getFGISHistory"
          cacheKey={`FGIS:${state.branchCode || ""}:${state.documentNo || ""}`}
          activeTabKey="FGIS_Summary"
          branchCode={state.branchCode}
          startDate={null}
          endDate={null}
          status={(() => {
            const s = (state.status || "").toUpperCase();
            if (s === "Finalized") return "F";
            if (s === "Cancelled") return "X";
            if (s === "Closed") return "C";
            if (s === "Open") return "";
            return "All";
          })()}
          onRowDoubleClick={handleHistoryRowPick}
          historyExportName={`${documentTitle} History`}
        />
      </div>

      {/* MODALS */}
      {branchModalOpen && (
        <BranchLookupModal
          isOpen={branchModalOpen}
          onClose={handleCloseBranchModal}
        />
      )}

      {rcLookupModalOpen && (
        <RCLookupModal
          isOpen={rcLookupModalOpen}
          onClose={handleCloseRCModal}
          customParam="ActiveDept"
        />
      )}

      {currencyModalOpen && (
        <CurrLookupModal
          isOpen={currencyModalOpen}
          onClose={handleCloseCurrencyModal}
        />
      )}

      {billtermModalOpen && (
        <BillTermLookupModal
          isOpen={billtermModalOpen}
          onClose={handleCloseBillTermModal}
        />
      )}

      {custModalOpen && (
        <CustomerMastLookupModal
          isOpen={custModalOpen}
          onClose={handleCloseCustModal}
        />
      )}

      {showCancelModal && (
        <CancelTranModal isOpen={showCancelModal} onClose={handleCloseCancel} />
      )}

      {showPostModal && (
        <PostTranModal isOpen={showPostModal} onClose={handleClosePost} />
      )}

      {showAttachModal && (
        <AttachDocumentModal
          isOpen={showAttachModal}
          params={{
            DocumentID: documentID,
            DocumentName: documentName,
            BranchName: branchName,
            DocumentNo: documentNo,
          }}
          onClose={() => updateState({ showAttachModal: false })}
        />
      )}

      {showSignatoryModal && (
        <DocumentSignatories
          isOpen={showSignatoryModal}
        params={{ noReprints, documentID, docType, docNo: documentNo }}
          onClose={handleCloseSignatory}
          onCancel={() => updateState({ showSignatoryModal: false })}
        />
      )}

      {showAllTranDocNo && (
        <AllTranDocNo
          isOpen={showAllTranDocNo}
          params={{ branchCode, branchName, docType, documentTitle, fieldNo: "fgisNo" }}
          onRetrieve={handleTranDocNoRetrieval}
          onResponse={{ documentNo }}
          onSelected={handleTranDocNoSelection}
          onClose={() => updateState({ showAllTranDocNo: false })}
        />
      )}

      {showCJOLookup && (
        <GlobalLookupModalv1
          isOpen={showCJOLookup}
          data={cjoLookupRows}
          endpoint={cjoLookupColumns}
          btnCaption="Select CJO"
          title="Open Vehicle Job Orders"
          onClose={handleCloseCJOLookup}
          onCancel={() => updateState({ showCJOLookup: false, cjoLookupRows: [] })}
          singleSelect
          preferenceKey="FGIS_CJO_Lookup"
          exportFileName="FGIS CJO Lookup"
        />
      )}

      {showWOLookup && (
        <WOLookupModal
          isOpen={showWOLookup}
          stagedIssueRows={detailRows} stagedWorkOrderNo={state.woNo || ""}
          branchCode={state.branchCode || ""}
          whouseCode={state.WHcode || ""}
          locCode={state.locCode || ""}
          endpoint="getFGISWO"
          requestMethod="post"
          docType="FGIS"
          moduleLabel="FGIS"
          documentID={documentID || ""}
          documentNo={documentNo || ""}
          userCode={state.userCode || user?.USER_CODE || user?.userCode || ""}
          title="Search Work Order"
          subtitle="Open or released Work Orders with remaining quantity"
          noRecordMessage="No Work Order available for FGIS."
          tipMessage="Tip: click a Work Order to preview its issue-slip item details."
          issueItems={woLookupIssueItems}
          inventoryRows={woLookupInventoryRows}
          loading={woLookupLoading}
          filterWorkOrders={filterWOLookupRowsWithFGIssueItems}
          onSelectWorkOrder={handleSelectWOLookupPreview}
          onSelectIssueItem={handleSelectWOIssueItemPreview}
          onApply={handleApplyWOLookup}
          onClose={() => {
            setWOLookupIssueItems([]);
            setWOLookupInventoryRows([]);
            updateState({ showWOLookup: false });
          }}
          onCancel={() => {
            setWOLookupIssueItems([]);
            setWOLookupInventoryRows([]);
            updateState({ showWOLookup: false });
          }}
        />
      )}

      {msLookupModalOpen && (
        <GlobalLookupModalv1
          isOpen={msLookupModalOpen}
          data={globalLookupRow}
          btnCaption="Get Selected Items"
          title="FG Location Balance"
          stockLayers="FG"
          endpoint={globalLookupHeader}
          onClose={handleCloseFGLookup}
          onCancel={() => updateState({ msLookupModalOpen: false })}
          singleSelect={false}
        />
      )}
      {brandLookupOpen && (
        <ItemBrandMatrixLookupModal
          isOpen={brandLookupOpen}
          itemCode={detailRows?.[selectedRowIndex]?.itemCode || ""}
          onClose={handleCloseBrandLookup}
        />
      )}


      {state.warehouseLookupOpen && (
        <WarehouseLookupModal
          isOpen={state.warehouseLookupOpen}
          onClose={handleCloseWarehouseLookup}
          filter={`InventoryByBranch|${branchCode || ""}|FG`}
          branchCode={branchCode || ""}
        invType="FG"
        />
      )}

      {/* COA Account Modal */}
      {showAccountModal && (
        <COAMastLookupModal
          isOpen={showAccountModal}
          onClose={handleCloseAccountModal}
          source={accountModalSource}
        />
      )}

      {showRcModal && (
        <RCLookupModal
          isOpen={showRcModal}
          onClose={handleCloseRcModalGL}
          source={accountModalSource}
        />
      )}

      {showSlModal && (
        <SLMastLookupModal
          isOpen={showSlModal}
          onClose={handleCloseSlModalGL}
        />
      )}

      {state.locationLookupOpen && (
        <LocationLookupModal
          isOpen={state.locationLookupOpen}
          onClose={handleCloseLocationLookup}
          filter="ActiveAll"
          whCode={state.WHcode || ""}
        />
      )}

      {showSpinner && <LoadingSpinner />}
    </div>
  );
};

export default FGIS;
