import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faMagnifyingGlass,
  faPenToSquare,
  faPlus,
  faChevronDown,
  faDownload,
  faFileArrowUp,
  faRotateLeft,
  faSave,
  faTrashAlt,
} from "@fortawesome/free-solid-svg-icons";

import { useAuth } from "@/NAYSA Cloud/Authentication/AuthContext.jsx";
import { apiClient } from "@/NAYSA Cloud/Configuration/BaseURL.jsx";
import ButtonBar from "@/NAYSA Cloud/Global/ButtonBar";
import ProductionTemplateUpload, { downloadProductionTemplate } from "../ProductionTemplateUpload.jsx";
import FieldRenderer from "@/NAYSA Cloud/Global/FieldRenderer";
import RegistrationInfo from "@/NAYSA Cloud/Global/RegistrationInfo.jsx";
import { LoadingSpinner } from "@/NAYSA Cloud/Global/utilities.jsx";
import DateFormatInput from "@/NAYSA Cloud/Global/DateFormatInput.jsx";
import {
  useSwalDeleteConfirm,
  useSwalDeleteRecord,
  useSwalErrorAlert,
  useSwalErrorAlertAPI,
  useSwalSuccessAlert,
} from "@/NAYSA Cloud/Global/behavior.jsx";
import {
  useFieldLenghtCheck,
  useGetFieldLength,
} from "@/NAYSA Cloud/Global/procedure";
import SearchGlobalReferenceTable from "@/NAYSA Cloud/Lookup/SearchGlobalReferenceTable";
import BOMReferenceLookupModal from "@/NAYSA Cloud/Lookup/SearchBOMRef.jsx";
import SearchBOMProcessRef from "@/NAYSA Cloud/Lookup/SearchBOMProcessRef.jsx";

const processUploadSheets = [
  {
    name: "BOM Process", key: "routings", maxRows: 5000, optional: true,
    columns: [
      { label: "BOM Code", key: "bomCode" },
      { label: "Process Effectivity Date", key: "dateText" },
      { label: "Remarks", key: "remarks" },
      { label: "Process Code", key: "processCode" },
      { label: "Cycle Time", key: "cycleText" },
    ],
  },
  {
    name: "Process Reference", key: "processReferences", maxRows: 1000, optional: true,
    columns: [
      { label: "Process Code", key: "processCode" },
      { label: "Process Name", key: "processName" },
      { label: "Active", key: "active" },
    ],
  },
];

const initialForm = {
  processCode: "",
  processName: "",
  active: "Y",
};

const initialRegistration = {
  registeredBy: "",
  registeredDate: "",
  lastUpdatedBy: "",
  lastUpdatedDate: "",
};

const initialBOMProcessForm = {
  bomProcessId: "",
  bomId: "",
  processEffectivityDate: "",
  bomCode: "",
  bomEffectivityDate: "",
  itemType: "",
  itemCode: "",
  itemDescription: "",
  uom: "",
  quantity: "0.000000",
  remarks: "",
};

const emptyProcessLine = (lineNo = 1) => ({
  lineNo,
  processCode: "",
  processName: "",
  cycleTime: "0.00",
});

const parseResult = (response) => {
  const raw = response?.data?.data?.[0]?.result ?? response?.data?.result;
  if (Array.isArray(raw)) return raw;
  if (!raw) return [];

  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
};

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
  }).format(date);
};

const formatQuantity = (value) =>
  Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 6,
    maximumFractionDigits: 6,
  });

const ProdBOMProcess = () => {
  const [isDownloadingProcess, setIsDownloadingProcess] = useState(false);
  const [showProcessUpload, setShowProcessUpload] = useState(false);
  const addMenuRef = useRef(null);
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const formTopRef = useRef(null);
  const cycleTimeRefs = useRef([]);

  const [activeTab, setActiveTab] = useState("list");
  const [formData, setFormData] = useState(initialForm);
  const [registrationInfo, setRegistrationInfo] = useState(initialRegistration);
  const [selectedProcessCode, setSelectedProcessCode] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [tableFields, setTableFields] = useState([]);
  const [bomProcessForm, setBOMProcessForm] = useState(initialBOMProcessForm);
  const [bomProcessRows, setBOMProcessRows] = useState(() => [
    emptyProcessLine(1),
    emptyProcessLine(2),
    emptyProcessLine(3),
  ]);
  const [isBOMProcessEditing, setIsBOMProcessEditing] = useState(false);
  const [showBOMLookup, setShowBOMLookup] = useState(false);
  const [showProcessLookup, setShowProcessLookup] = useState(false);
  const [processLookupRowIndex, setProcessLookupRowIndex] = useState(null);

  const userCode = user?.USER_CODE || user?.userCode || "ADMIN";

  const { data: processList = [], isLoading: isListLoading } = useQuery({
    queryKey: ["prodBOMProcessList"],
    queryFn: async () => parseResult(await apiClient.get("/prodBOMProcess/load")),
  });

  const {
    data: bomProcessSummary = [],
    isFetching: isSummaryLoading,
    refetch: findBOMProcessSummary,
  } = useQuery({
    queryKey: ["prodBOMProcessSummary"],
    queryFn: async () =>
      parseResult(await apiClient.get("/prodBOMProcess/loadBOMProcess")),
    enabled: false,
  });

  const resetBOMProcessSummary = () => {
    queryClient.setQueryData(["prodBOMProcessSummary"], []);
  };

  const resetForm = () => {
    setFormData(initialForm);
    setRegistrationInfo(initialRegistration);
    setSelectedProcessCode("");
    setIsEditing(false);
  };

  const saveMutation = useMutation({
    mutationFn: (payload) => apiClient.post("/prodBOMProcess/upsert", payload),
    onSuccess: (response) => {
      const result = response?.data?.data?.[0];
      if (Number(result?.errorcount || 0) > 0) {
        useSwalErrorAlert("Save Failed", result?.errormsg || "Unable to save the BOM Process.");
        return;
      }

      queryClient.invalidateQueries({ queryKey: ["prodBOMProcessList"] });
      useSwalSuccessAlert("Saved", "BOM Process saved successfully.");
      resetForm();
    },
    onError: (error) => useSwalErrorAlertAPI("Save Failed", error),
  });

  const deleteMutation = useMutation({
    mutationFn: (payload) => apiClient.post("/prodBOMProcess/delete", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["prodBOMProcessList"] });
      useSwalDeleteRecord("Deleted", "BOM Process deleted successfully.");
      resetForm();
    },
    onError: (error) => useSwalErrorAlertAPI("Delete Failed", error),
  });

  const saveBOMProcessMutation = useMutation({
    mutationFn: (payload) =>
      apiClient.post("/prodBOMProcess/upsertBOMProcess", payload),
    onSuccess: (response) => {
      const result = response?.data?.data?.[0];
      if (Number(result?.errorcount || 0) > 0) {
        useSwalErrorAlert(
          "Save Failed",
          result?.errormsg || "Unable to save the BOM Process routing.",
        );
        return;
      }

      queryClient.invalidateQueries({ queryKey: ["prodBOMProcessSummary"] });
      if (result?.bomProcessId) {
        setBOMProcessForm((previous) => ({
          ...previous,
          bomProcessId: result.bomProcessId,
        }));
      }
      useSwalSuccessAlert("Saved", "BOM Process routing saved successfully.");
    },
    onError: (error) => useSwalErrorAlertAPI("Save Failed", error),
  });

  const getMax = (columnName) =>
    useGetFieldLength(tableFields, columnName) || (columnName === "PROCESS_CODE" ? 20 : 100);

  const updateForm = (updates) => {
    setFormData((previous) => ({ ...previous, ...updates }));
  };

  const handleEdit = (row) => {
    setFormData({
      processCode: row?.processCode || "",
      processName: row?.processName || "",
      active: row?.active || "Y",
    });
    setRegistrationInfo({
      registeredBy: row?.registeredBy || "",
      registeredDate: row?.registeredDate || "",
      lastUpdatedBy: row?.lastUpdatedBy || "",
      lastUpdatedDate: row?.lastUpdatedDate || "",
    });
    setSelectedProcessCode(row?.processCode || "");
    setIsEditing(true);
    formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const checkDuplicate = async (processCode) => {
    const cleanCode = String(processCode || "").trim().toUpperCase();
    if (!cleanCode || selectedProcessCode) return false;

    try {
      setIsChecking(true);
      const response = await apiClient.post("/prodBOMProcess/checkDuplicate", {
        json_data: { processCode: cleanCode },
      });
      const raw = response?.data?.data?.[0]?.result;
      const result = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (String(result?.result) === "1") {
        updateForm({ processCode: "" });
        useSwalErrorAlert("Duplicate Process Code", `${cleanCode} is already registered.`);
        return true;
      }
    } catch (error) {
      useSwalErrorAlertAPI("Validation Failed", error);
      return true;
    } finally {
      setIsChecking(false);
    }

    return false;
  };

  const handleSave = async () => {
    const processCode = formData.processCode.trim().toUpperCase();
    const processName = formData.processName.trim();

    if (!processCode || !processName) {
      useSwalErrorAlert(
        "Required Fields",
        "Process Code and Process Name are required.",
      );
      return;
    }

    if (processCode.length > getMax("PROCESS_CODE")) {
      useSwalErrorAlert(
        "Invalid Process Code",
        `Process Code cannot exceed ${getMax("PROCESS_CODE")} characters.`,
      );
      return;
    }

    if (processName.length > getMax("PROCESS_NAME")) {
      useSwalErrorAlert(
        "Invalid Process Name",
        `Process Name cannot exceed ${getMax("PROCESS_NAME")} characters.`,
      );
      return;
    }

    if (!selectedProcessCode && (await checkDuplicate(processCode))) return;

    saveMutation.mutate({
      json_data: {
        processCode,
        processName,
        active: formData.active || "Y",
        userCode,
      },
    });
  };

  const handleDelete = async (row = null) => {
    const processCode = row?.processCode || selectedProcessCode;
    const processName = row?.processName || formData.processName;
    if (!processCode) return;

    try {
      setIsChecking(true);
      const usageResponse = await apiClient.post("/prodBOMProcess/checkInUsed", {
        json_data: { processCode },
      });
      const raw = usageResponse?.data?.data?.[0]?.result;
      const usage = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (String(usage?.result) === "1") {
        useSwalErrorAlert("Cannot Delete", "This BOM Process is already in use.");
        return;
      }

      const confirmation = await useSwalDeleteConfirm(
        "Delete BOM Process?",
        `Delete ${processCode} - ${processName}?`,
      );
      if (!confirmation?.isConfirmed) return;

      deleteMutation.mutate({
        json_data: { processCode, userCode },
      });
    } catch (error) {
      useSwalErrorAlertAPI("Delete Validation Failed", error);
    } finally {
      setIsChecking(false);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: "__actions",
        label: "Actions",
        width: 90,
        minWidth: 90,
        maxWidth: 90,
        sortable: false,
        filterable: false,
        requiredVisible: true,
        render: (row) => (
          <div className="flex w-full items-center justify-center gap-1">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                handleEdit(row);
              }}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-blue-100 bg-blue-50 text-xs text-blue-600 transition-colors hover:border-blue-600 hover:bg-blue-600 hover:text-white"
              title="Edit BOM Process"
            >
              <FontAwesomeIcon icon={faPenToSquare} />
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                handleDelete(row);
              }}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-red-100 bg-red-50 text-xs text-red-600 transition-colors hover:border-red-600 hover:bg-red-600 hover:text-white"
              title="Delete BOM Process"
            >
              <FontAwesomeIcon icon={faTrashAlt} />
            </button>
          </div>
        ),
      },
      {
        key: "processCode",
        label: "Process Code",
        sortable: true,
        width: 180,
        requiredVisible: true,
      },
      {
        key: "processName",
        label: "Process Name",
        sortable: true,
        width: 520,
        requiredVisible: true,
      },
      {
        key: "active",
        label: "Active",
        sortable: true,
        width: 130,
        requiredVisible: true,
        render: (row) => (row?.active === "Y" ? "Yes" : "No"),
      },
    ],
    [],
  );

  const updateBOMProcessForm = (updates) => {
    setBOMProcessForm((previous) => ({ ...previous, ...updates }));
  };

  const handleBOMSelect = (bom) => {
    setShowBOMLookup(false);
    if (!bom) return;

    setBOMProcessForm((previous) => ({
      ...previous,
      bomId: bom.bomId || bom.BOM_ID || bom.groupId || bom.GROUP_ID || "",
      bomCode: bom.bomCode || bom.BOM_CODE || "",
      bomEffectivityDate: formatDate(
        bom.bomDate || bom.BOM_DATE || bom.bomEffectivityDate,
      ),
      itemType: bom.invType || bom.INV_TYPE || bom.itemType || "",
      itemCode: bom.itemCode || bom.ITEM_CODE || "",
      itemDescription:
        bom.itemName || bom.ITEM_NAME || bom.itemDescription || "",
      uom: bom.uomCode || bom.UOM_CODE || bom.uom || "",
      quantity: Number(
        bom.bomQty ?? bom.BOM_QTY ?? bom.quantity ?? 0,
      ).toFixed(6),
    }));
  };

  const openProcessLookup = (rowIndex = null) => {
    if (!isBOMProcessEditing) return;
    setProcessLookupRowIndex(rowIndex);
    setShowProcessLookup(true);
  };

  const handleProcessSelect = (selection) => {
    setShowProcessLookup(false);
    if (!selection) {
      setProcessLookupRowIndex(null);
      return;
    }

    const selectedProcesses = Array.isArray(selection) ? selection : [selection];
    const normalizedSelections = selectedProcesses.map((process) => ({
      processCode: String(process?.processCode || process?.PROCESS_CODE || "")
        .trim()
        .toUpperCase(),
      processName: process?.processName || process?.PROCESS_NAME || "",
    }));

    const existingCodes = new Set(
      bomProcessRows
        .filter((_, index) => index !== processLookupRowIndex)
        .map((row) => String(row.processCode || "").trim().toUpperCase())
        .filter(Boolean),
    );
    const duplicateCodes = normalizedSelections
      .map((process) => process.processCode)
      .filter((code) => code && existingCodes.has(code));

    if (duplicateCodes.length) {
      useSwalErrorAlert(
        "Duplicate Process Code",
        `${[...new Set(duplicateCodes)].join(", ")} already exists in Process Details.`,
      );
      setProcessLookupRowIndex(null);
      return;
    }

    if (processLookupRowIndex !== null) {
      const selectedProcess = normalizedSelections[0];
      setBOMProcessRows((previous) =>
        previous.map((row, index) =>
          index === processLookupRowIndex
            ? {
                ...row,
                processCode: selectedProcess.processCode,
                processName: selectedProcess.processName,
              }
            : row,
        ),
      );
    } else {
      setBOMProcessRows((previous) => {
        const populatedRows = previous.filter(
          (row) => String(row.processCode || "").trim() !== "",
        );
        return renumberProcessLines([
          ...populatedRows,
          ...normalizedSelections.map((process) => ({
            ...emptyProcessLine(),
            processCode: process.processCode,
            processName: process.processName,
          })),
        ]);
      });
    }

    setProcessLookupRowIndex(null);
  };

  const updateProcessLine = (rowIndex, field, value) => {
    setBOMProcessRows((previous) =>
      previous.map((row, index) =>
        index === rowIndex ? { ...row, [field]: value } : row,
      ),
    );
  };

  const renumberProcessLines = (rows) =>
    rows.map((row, index) => ({ ...row, lineNo: index + 1 }));

  const addProcessLine = (rowIndex = bomProcessRows.length - 1) => {
    setBOMProcessRows((previous) => {
      const next = [...previous];
      next.splice(rowIndex + 1, 0, emptyProcessLine(rowIndex + 2));
      return renumberProcessLines(next);
    });
  };

  const removeProcessLine = (rowIndex) => {
    setBOMProcessRows((previous) => {
      const next = previous.filter((_, index) => index !== rowIndex);
      return next.length
        ? renumberProcessLines(next)
        : [emptyProcessLine(1)];
    });
  };

  const resetBOMProcess = () => {
    setShowBOMLookup(false);
    setShowProcessLookup(false);
    setProcessLookupRowIndex(null);
    setBOMProcessForm(initialBOMProcessForm);
    setBOMProcessRows([
      emptyProcessLine(1),
      emptyProcessLine(2),
      emptyProcessLine(3),
    ]);
    setIsBOMProcessEditing(false);
  };

  const handleEditBOMProcess = async (row) => {
    const bomProcessId = row?.bomProcessId || "";
    const bomId = row?.bomId || "";
    if (!bomProcessId && !bomId) {
      useSwalErrorAlert(
        "Unable to Edit",
        "The selected BOM Process does not have a valid reference.",
      );
      return;
    }

    try {
      setIsChecking(true);
      const response = await apiClient.post("/prodBOMProcess/getBOMProcess", {
        json_data: { bomProcessId, bomId },
      });
      const records = parseResult(response);
      const record = records?.[0];

      if (!record) {
        useSwalErrorAlert(
          "Record Not Found",
          "The selected BOM Process could not be retrieved.",
        );
        return;
      }

      const detailRows = Array.isArray(record.dt1)
        ? record.dt1
        : record.dt1
          ? JSON.parse(record.dt1)
          : [];

      setBOMProcessForm({
        bomProcessId: record.bomProcessId || "",
        bomId: record.bomId || "",
        processEffectivityDate: formatDate(record.processEffectivityDate),
        bomCode: record.bomCode || "",
        bomEffectivityDate: formatDate(record.bomEffectivityDate),
        itemType: record.itemType || "",
        itemCode: record.itemCode || "",
        itemDescription: record.itemDescription || "",
        uom: record.uom || "",
        quantity: Number(record.quantity || 0).toFixed(6),
        remarks: record.remarks || "",
      });
      setRegistrationInfo({
        registeredBy: record.registeredBy || "",
        registeredDate: record.registeredDate || "",
        lastUpdatedBy: record.lastUpdatedBy || "",
        lastUpdatedDate: record.lastUpdatedDate || "",
      });
      setBOMProcessRows(
        detailRows.length
          ? renumberProcessLines(
              detailRows.map((detail) => ({
                lineNo: detail.lineNo,
                processCode: detail.processCode || "",
                processName: detail.processName || "",
                cycleTime: Number(detail.cycleTime || 0).toFixed(2),
              })),
            )
          : [emptyProcessLine(1)],
      );
      setIsBOMProcessEditing(true);
      setActiveTab("process");
      requestAnimationFrame(() =>
        formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    } catch (error) {
      useSwalErrorAlertAPI("Unable to Edit BOM Process", error);
    } finally {
      setIsChecking(false);
    }
  };

  const handleSaveBOMProcess = () => {
    if (!bomProcessForm.bomId || !bomProcessForm.processEffectivityDate) {
      useSwalErrorAlert(
        "Required Fields",
        "BOM Code and Process Effectivity Date are required.",
      );
      return;
    }

    const incompleteRows = bomProcessRows.filter((row) => {
      const processCode = String(row.processCode || "").trim();
      const cycleTime = Number(row.cycleTime || 0);
      return (processCode && cycleTime <= 0) || (!processCode && cycleTime > 0);
    });
    const detailRows = bomProcessRows.filter(
      (row) => String(row.processCode || "").trim() !== "",
    );

    if (!detailRows.length || incompleteRows.length) {
      useSwalErrorAlert(
        "Incomplete Process Details",
        "Every Process Detail must have a Process Code and a Cycle Time greater than zero.",
      );
      return;
    }

    const processCodes = detailRows.map((row) =>
      String(row.processCode || "").trim().toUpperCase(),
    );
    const duplicateCode = processCodes.find(
      (code, index) => processCodes.indexOf(code) !== index,
    );
    if (duplicateCode) {
      useSwalErrorAlert(
        "Duplicate Process Code",
        `${duplicateCode} already exists in Process Details.`,
      );
      return;
    }

    saveBOMProcessMutation.mutate({
      json_data: {
        bomProcessId: bomProcessForm.bomProcessId || "",
        bomId: bomProcessForm.bomId,
        bomCode: bomProcessForm.bomCode,
        processEffectivityDate: bomProcessForm.processEffectivityDate,
        remarks: bomProcessForm.remarks || "",
        userCode,
        dt1: detailRows.map((row, index) => ({
          lineNo: index + 1,
          processCode: String(row.processCode || "").trim().toUpperCase(),
          cycleTime: Number(row.cycleTime || 0),
        })),
      },
    });
  };

  const bomProcessDetailRows = useMemo(
    () =>
      bomProcessRows.map((row, rowIndex) => ({
        ...row,
        rowIndex,
        key: `bom-process-line-${rowIndex}`,
      })),
    [bomProcessRows],
  );

  const bomProcessColumns = useMemo(
    () => [
      {
        key: "__actions",
        label: "Actions",
        width: 84,
        minWidth: 84,
        maxWidth: 84,
        sortable: false,
        filterable: false,
        requiredVisible: true,
        render: (row) => (
          <div className="flex w-full items-center justify-center gap-1">
            <button
              type="button"
              disabled={!isBOMProcessEditing}
              onClick={() => addProcessLine(row.rowIndex)}
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-blue-100 bg-blue-50 text-[10px] text-blue-600 transition-colors hover:border-blue-600 hover:bg-blue-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              title="Add process line"
            >
              <FontAwesomeIcon icon={faPlus} />
            </button>
            <button
              type="button"
              disabled={!isBOMProcessEditing}
              onClick={() => removeProcessLine(row.rowIndex)}
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-red-100 bg-red-50 text-[10px] text-red-600 transition-colors hover:border-red-600 hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              title="Delete process line"
            >
              <FontAwesomeIcon icon={faTrashAlt} />
            </button>
          </div>
        ),
      },
      {
        key: "lineNo",
        label: "LN",
        width: 55,
        minWidth: 55,
        maxWidth: 55,
        sortable: false,
        requiredVisible: true,
        render: (row) => <div className="text-center">{row.lineNo}</div>,
      },
      {
        key: "processCode",
        label: "Process Code",
        width: 190,
        minWidth: 170,
        requiredVisible: true,
        render: (row) => (
          <div className="relative flex items-center">
            <input
              value={row.processCode || ""}
              readOnly
              disabled={!isBOMProcessEditing}
              className="global-tran-td-inputclass-ui !h-7 w-full pr-7 text-[11px]"
            />
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              onClick={() => openProcessLookup(row.rowIndex)}
              className={`absolute right-2 text-xs ${
                isBOMProcessEditing
                  ? "cursor-pointer text-blue-600 hover:text-blue-900"
                  : "cursor-not-allowed text-slate-300"
              }`}
              title="Select BOM Process Code"
            />
          </div>
        ),
      },
      {
        key: "processName",
        label: "Process Description",
        width: 520,
        minWidth: 320,
        requiredVisible: true,
        render: (row) => (
          <input
            value={row.processName || ""}
            disabled
            className="global-tran-td-inputclass-ui !h-7 w-full text-[11px]"
          />
        ),
      },
      {
        key: "cycleTime",
        label: "Cycle Time",
        width: 160,
        minWidth: 140,
        requiredVisible: true,
        renderType: "number",
        roundingOff: 2,
        render: (row) => (
          <input
            ref={(element) => {
              cycleTimeRefs.current[row.rowIndex] = element;
            }}
            value={row.cycleTime || ""}
            disabled={!isBOMProcessEditing}
            inputMode="decimal"
            min="0"
            onFocus={(event) => {
              if (Number(event.target.value || 0) === 0) {
                updateProcessLine(row.rowIndex, "cycleTime", "");
              }
              requestAnimationFrame(() => event.target.select());
            }}
            onChange={(event) => {
              let value = event.target.value.replace(/[^0-9.]/g, "");
              const parts = value.split(".");
              if (parts.length > 2) value = `${parts[0]}.${parts.slice(1).join("")}`;
              updateProcessLine(row.rowIndex, "cycleTime", value);
            }}
            onBlur={(event) =>
              updateProcessLine(
                row.rowIndex,
                "cycleTime",
                Math.max(0, Number(event.target.value || 0)).toFixed(2),
              )
            }
            onKeyDown={(event) => {
              if (["-", "+", "e", "E"].includes(event.key)) {
                event.preventDefault();
                return;
              }

              if (event.key === "Enter") {
                event.preventDefault();
                const formattedValue = Math.max(
                  0,
                  Number(event.currentTarget.value || 0),
                ).toFixed(2);
                updateProcessLine(row.rowIndex, "cycleTime", formattedValue);
                requestAnimationFrame(() => {
                  cycleTimeRefs.current[row.rowIndex + 1]?.focus();
                });
              }
            }}
            className="global-tran-td-inputclass-ui !h-7 w-full text-right text-[11px]"
          />
        ),
      },
    ],
    [isBOMProcessEditing, bomProcessRows],
  );

  const bomProcessSummaryColumns = useMemo(
    () => [
      {
        key: "__actions",
        label: "Actions",
        width: 80,
        minWidth: 80,
        maxWidth: 80,
        sortable: false,
        filterable: false,
        requiredVisible: true,
        render: (row) => (
          <div className="flex w-full items-center justify-center">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                handleEditBOMProcess(row);
              }}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-blue-100 bg-blue-50 text-xs text-blue-600 transition-colors hover:border-blue-600 hover:bg-blue-600 hover:text-white"
              title="Edit BOM Process"
            >
              <FontAwesomeIcon icon={faPenToSquare} />
            </button>
          </div>
        ),
      },
      {
        key: "bomCode",
        label: "BOM Code",
        sortable: true,
        width: 135,
        requiredVisible: true,
      },
      {
        key: "processEffectivityDate",
        label: "Process Effectivity Date",
        sortable: true,
        width: 175,
        render: (row) => formatDate(row.processEffectivityDate),
      },
      {
        key: "bomEffectivityDate",
        label: "BOM Effectivity Date",
        sortable: true,
        width: 165,
        render: (row) => formatDate(row.bomEffectivityDate),
      },
      {
        key: "itemType",
        label: "Item Type",
        sortable: true,
        width: 105,
      },
      {
        key: "itemCode",
        label: "Item Code",
        sortable: true,
        width: 145,
      },
      {
        key: "itemDescription",
        label: "Item Description",
        sortable: true,
        width: 280,
      },
      {
        key: "uom",
        label: "UOM",
        sortable: true,
        width: 80,
      },
      {
        key: "quantity",
        label: "BOM Quantity",
        sortable: true,
        width: 130,
        renderType: "number",
        roundingOff: 6,
        render: (row) => (
          <div className="text-right">{formatQuantity(row.quantity)}</div>
        ),
      },
      {
        key: "processCount",
        label: "No. of Processes",
        sortable: true,
        width: 135,
        renderType: "number",
        render: (row) => (
          <div className="text-right">{Number(row.processCount || 0)}</div>
        ),
      },
      {
        key: "totalCycleTime",
        label: "Total Cycle Time",
        sortable: true,
        width: 145,
        renderType: "number",
        roundingOff: 2,
        render: (row) => (
          <div className="text-right">
            {Number(row.totalCycleTime || 0).toLocaleString("en-US", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </div>
        ),
      },
      {
        key: "remarks",
        label: "Remarks",
        sortable: true,
        width: 260,
      },
    ],
    [],
  );

  useEffect(() => {
    let mounted = true;
    useFieldLenghtCheck("BOMPROCESS_REF")
      .then((result) => {
        if (mounted) setTableFields(result || []);
      })
      .catch((error) => console.error("Unable to load BOM Process field lengths.", error));

    return () => {
      mounted = false;
    };
  }, []);

  const tabs = [
    { key: "list", label: "List of BOM Process" },
    { key: "process", label: "BOM Process" },
    { key: "summary", label: "BOM Process Summary" },
  ];

  const downloadExistingProcesses = async () => {
    setIsDownloadingProcess(true);
    try {
      const [records, references] = await Promise.all([
        apiClient.get("/prodBOMProcess/loadBOMProcess").then(parseResult),
        apiClient.get("/prodBOMProcess/load").then(parseResult),
      ]);
      if (!records.length && !references.length) {
        useSwalErrorAlert("Download Existing", "There are no saved BOM Processes or Process References to download.");
        return;
      }

      const routings = [];
      for (let index = 0; index < records.length; index += 4) {
        const details = await Promise.all(records.slice(index, index + 4).map(async (row) => {
          const response = await apiClient.post("/prodBOMProcess/getBOMProcess", {
            json_data: { bomProcessId: row.bomProcessId, bomId: row.bomId },
          });
          const record = parseResult(response)[0];
          if (!record) throw new Error("Could not load routing details for " + row.bomCode + ".");
          return record;
        }));

        for (const record of details) {
          const lines = Array.isArray(record.dt1) ? record.dt1 : record.dt1 ? JSON.parse(record.dt1) : [];
          const header = {
            bomCode: record.bomCode,
            dateText: String(record.processEffectivityDate || "").slice(0, 10),
            remarks: record.remarks,
          };
          if (!lines.length) routings.push(header);
          for (const line of lines) {
            routings.push({ ...header, processCode: line.processCode, cycleText: line.cycleTime });
          }
        }
      }

      await downloadProductionTemplate(
        "BOM_Process_Existing.xlsx",
        processUploadSheets.map((sheet) => ({
          ...sheet,
          data: sheet.key === "routings" ? routings : references,
        })),
      );
    } catch (error) {
      useSwalErrorAlert("Download Existing", error?.response?.data?.message || error.message || "Unable to download BOM Processes.");
    } finally {
      setIsDownloadingProcess(false);
    }
  };

  const isBusy =
    isDownloadingProcess ||
    isListLoading ||
    isSummaryLoading ||
    isChecking ||
    saveMutation.isPending ||
    deleteMutation.isPending ||
    saveBOMProcessMutation.isPending;

  return (
    <div className="global-ref-main-div-ui">
      {showProcessUpload && (
        <ProductionTemplateUpload
          title="Upload BOM Process"
          instructions="Enter one process per routing row. Repeat the BOM Code, effectivity date, and remarks for the same routing. Use YYYY-MM-DD for dates. Use the Process Reference sheet to add or update codes, or leave it blank to use existing active codes."
          sheets={processUploadSheets}
          submit={async (uploadOperation, json_data) => {
            const response = await apiClient.post("/prodBOMProcess/upsertBOMProcess", { uploadOperation, json_data });
            return response.data;
          }}
          summary={({ routingCount, lineCount, referenceCount }) =>
            routingCount + " routing(s), " + lineCount + " process line(s), and " + referenceCount + " reference(s) ready to upload."}
          onClose={() => setShowProcessUpload(false)}
          onImported={async () => {
            setShowProcessUpload(false);
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ["prodBOMProcessList"] }),
              queryClient.invalidateQueries({ queryKey: ["prodBOMProcessSummary"] }),
            ]);
            useSwalSuccessAlert("Upload BOM Process", "BOM Process workbook saved.");
          }}
        />
      )}
      {isBusy && <LoadingSpinner />}

      <div className="global-ref-header-ui">
        <div className="grid w-full grid-cols-1 items-center gap-3 xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="flex w-full min-w-0 items-center gap-4 xl:justify-self-start">
            <h1 className="global-ref-headertext-ui w-full truncate text-center xl:w-auto xl:text-left">
              Bill of Materials Process
            </h1>
          </div>

          <div className="flex w-full justify-center xl:w-auto xl:justify-self-center">
            <div className="w-full md:w-auto">
              <div className="no-scrollbar flex flex-nowrap overflow-x-auto border-b border-blue-300 dark:border-gray-700">
                {tabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`shrink-0 whitespace-nowrap rounded-md border-b-2 px-3 py-1 text-[10px] font-bold transition-all sm:px-4 sm:py-2 sm:text-[13px] ${
                      activeTab === tab.key
                        ? "border-blue-700 bg-blue-50/50 text-blue-700 dark:border-blue-500 dark:bg-blue-900/30 dark:text-blue-400"
                        : "border-transparent text-gray-500 hover:text-blue-500 dark:text-slate-400 dark:hover:text-blue-400"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-2 flex min-h-8 w-full justify-center xl:mt-0 xl:w-auto xl:justify-self-end">
            {activeTab === "process" && (
              <details ref={addMenuRef} className="relative mr-1" onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
              }}>
                <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs text-white hover:bg-blue-700">
                  <FontAwesomeIcon icon={faPlus} /> Add <FontAwesomeIcon icon={faChevronDown} className="text-[9px]" />
                </summary>
                <div className="absolute right-0 top-full z-[60] mt-1 w-48 rounded-md border border-blue-100 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
                  {[
                    ["New BOM Process", faPlus, () => {
                      resetBOMProcess();
                      setIsBOMProcessEditing(true);
                    }],
                    ["Download Template", faDownload, async () => {
                      try {
                        await downloadProductionTemplate("BOM_Process_Upload_Template.xlsx", processUploadSheets);
                      } catch {
                        useSwalErrorAlert("Download Template", "Unable to generate the BOM Process template.");
                      }
                    }],
                    ["Download Existing", faDownload, downloadExistingProcesses],
                    ["Upload BOM Process", faFileArrowUp, () => setShowProcessUpload(true)],
                  ].map(([label, icon, action]) => (
                    <button key={label} type="button" disabled={isBusy} className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-xs hover:bg-blue-50 disabled:opacity-50 dark:text-white dark:hover:bg-slate-700" onClick={() => {
                      addMenuRef.current.open = false;
                      action();
                    }}><FontAwesomeIcon icon={icon} fixedWidth className="text-blue-600 dark:text-blue-300" />{label}</button>
                  ))}
                </div>
              </details>
            )}
            {activeTab === "list" && (
              <div>
                <ButtonBar
                  buttons={[
                    {
                      key: "add",
                      label: "Add",
                      icon: faPlus,
                      disabled: isBusy,
                      onClick: () => {
                        resetForm();
                        setIsEditing(true);
                      },
                    },
                    {
                      key: "save",
                      label: "Save",
                      icon: faSave,
                      onClick: handleSave,
                      disabled: !isEditing || isBusy,
                    },
                    {
                      key: "delete",
                      label: "Delete",
                      icon: faTrashAlt,
                      onClick: handleDelete,
                      disabled: !selectedProcessCode || isBusy,
                    },
                    {
                      key: "reset",
                      label: "Reset",
                      icon: faRotateLeft,
                      onClick: resetForm,
                    },
                  ]}
                />
              </div>
            )}
            {activeTab === "process" && (
              <div>
                <ButtonBar
                  buttons={[
                    {
                      key: "save-process-routing",
                      label: "Save",
                      icon: faSave,
                      onClick: handleSaveBOMProcess,
                      disabled:
                        !isBOMProcessEditing ||
                        !bomProcessRows.some((row) =>
                          String(row.processCode || "").trim(),
                        ) ||
                        saveBOMProcessMutation.isPending,
                    },
                    {
                      key: "reset-process-routing",
                      label: "Reset",
                      icon: faRotateLeft,
                      onClick: resetBOMProcess,
                    },
                  ]}
                />
              </div>
            )}
            {activeTab === "summary" && (
              <div>
                <ButtonBar
                  buttons={[
                    {
                      key: "find-process-summary",
                      label: "Find",
                      icon: faMagnifyingGlass,
                      onClick: () => findBOMProcessSummary(),
                      disabled: isSummaryLoading,
                    },
                    {
                      key: "reset-process-summary",
                      label: "Reset",
                      icon: faRotateLeft,
                      onClick: resetBOMProcessSummary,
                      disabled: isSummaryLoading,
                    },
                  ]}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-20">
        {activeTab === "list" ? (
        <div
          ref={formTopRef}
          className="flex w-full flex-col gap-4 pb-4 pt-4 xl:flex-row"
        >
          <div className="flex h-fit w-full shrink-0 flex-col gap-4 xl:w-[400px]">
            <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-lg dark:border-gray-700 dark:bg-gray-800">
              <h2 className="mb-6 border-b pb-2 text-sm font-bold uppercase tracking-wider text-blue-600">
                Process Details
              </h2>
              <div className="space-y-6">
                <FieldRenderer
                  label="Process Code"
                  required
                  type="text"
                  value={formData.processCode}
                  disabled={!isEditing || Boolean(selectedProcessCode)}
                  maxLength={getMax("PROCESS_CODE")}
                  onChange={(value) =>
                    updateForm({ processCode: String(value || "").toUpperCase() })
                  }
                  onBlur={(event) => checkDuplicate(event.target.value)}
                />
                <FieldRenderer
                  label="Process Name"
                  required
                  type="text"
                  value={formData.processName}
                  disabled={!isEditing}
                  maxLength={getMax("PROCESS_NAME")}
                  onChange={(value) => updateForm({ processName: value || "" })}
                />
                <FieldRenderer
                  label="Active"
                  type="select"
                  value={formData.active}
                  disabled={!isEditing}
                  options={[
                    { value: "Y", label: "Yes" },
                    { value: "N", label: "No" },
                  ]}
                  onChange={(value) => updateForm({ active: value })}
                />
              </div>
            </div>

            <div className="rounded-xl border border-gray-100 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-800">
              <RegistrationInfo layout="stacked" data={registrationInfo} />
            </div>
          </div>

          <div className="global-tran-table-main-div-ui mt-0 flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-800 xl:self-start">
            <SearchGlobalReferenceTable
              docType="Bill of Materials Process"
              className="!h-auto !min-h-0 [&_.global-tran-table-main-sub-div-ui]:!min-h-0 [&_.global-tran-table-main-sub-div-ui]:!max-h-none [&_.global-tran-table-main-sub-div-ui]:!overflow-visible [&_.custom-scrollbar]:!max-h-[440px] xl:[&_.custom-scrollbar]:!max-h-[clamp(280px,calc(100dvh-310px),720px)]"
              columns={columns}
              data={processList}
              isLoading={isListLoading}
              onRowDoubleClick={handleEdit}
              itemsPerPage={50}
              adaptiveHeight
              showEmptyPagination
              autoFillGrid
              onRefresh={() =>
                queryClient.invalidateQueries({ queryKey: ["prodBOMProcessList"] })
              }
            />
          </div>
        </div>
      ) : activeTab === "process" ? (
        <div className="w-full pb-4 pt-4">
          <div className="global-tran-header-div-ui !mt-0">
            <div className="global-tran-header-tab-div-ui">
              <button className="global-tran-tab-padding-ui global-tran-tab-text_active-ui">
                BOM Information
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-lg lg:grid-cols-4">
              <input
                type="hidden"
                name="bomId"
                value={bomProcessForm.bomId}
                readOnly
              />
              <div className="grid grid-cols-1 items-start gap-x-4 gap-y-3 md:grid-cols-2 lg:col-span-3 lg:grid-cols-3">
                <div className="relative w-full">
                  <div
                    className={`global-ref-textbox-ui flex items-stretch ${
                      isBOMProcessEditing
                        ? "global-ref-textbox-enabled"
                        : "global-ref-textbox-disabled"
                    }`}
                  >
                    <DateFormatInput
                      id="processEffectivityDate"
                      className="peer flex-grow cursor-pointer border-none bg-transparent px-3 focus:outline-none"
                      value={bomProcessForm.processEffectivityDate}
                      disabled={!isBOMProcessEditing}
                      updateState={updateBOMProcessForm}
                    />
                  </div>
                  <label
                    htmlFor="processEffectivityDate"
                    className={`global-ref-floating-label ${
                      isBOMProcessEditing
                        ? "global-ref-label-enabled"
                        : "global-ref-label-disabled"
                    }`}
                  >
                    Process Effectivity Date <span className="text-red-500">*</span>
                  </label>
                </div>

                <FieldRenderer
                  id="itemType"
                  label="Item Type"
                  type="text"
                  value={bomProcessForm.itemType}
                  disabled
                  readOnly
                />

                <FieldRenderer
                  id="uom"
                  label="UOM"
                  type="text"
                  value={bomProcessForm.uom}
                  disabled
                  readOnly
                />

                <FieldRenderer
                  id="bomCode"
                  label="BOM Code"
                  type="lookup"
                  required
                  value={bomProcessForm.bomCode}
                  disabled={!isBOMProcessEditing}
                  onLookup={() => setShowBOMLookup(true)}
                />

                <FieldRenderer
                  id="itemCode"
                  label="Item Code"
                  type="text"
                  value={bomProcessForm.itemCode}
                  disabled
                  readOnly
                />

                <FieldRenderer
                  id="quantity"
                  label="BOM Quantity"
                  type="amount"
                  value={bomProcessForm.quantity}
                  disabled
                  readOnly
                />

                <div className="relative w-full">
                  <div className="global-ref-textbox-ui global-ref-textbox-disabled flex items-stretch">
                    <DateFormatInput
                      id="bomEffectivityDate"
                      className="peer flex-grow border-none bg-transparent px-3 focus:outline-none"
                      value={bomProcessForm.bomEffectivityDate}
                      disabled
                      updateState={updateBOMProcessForm}
                    />
                  </div>
                  <label
                    htmlFor="bomEffectivityDate"
                    className="global-ref-floating-label global-ref-label-disabled"
                  >
                    BOM Effectivity Date
                  </label>
                </div>

                <div className="md:col-span-1 lg:col-span-2">
                  <FieldRenderer
                    id="itemDescription"
                    label="Item Description"
                    type="text"
                    value={bomProcessForm.itemDescription}
                    disabled
                    readOnly
                  />
                </div>

                <div className="col-span-full">
                  <div className="relative">
                    <textarea
                      id="bomProcessRemarks"
                      rows={3}
                      value={bomProcessForm.remarks}
                      disabled={!isBOMProcessEditing}
                      onChange={(event) =>
                        updateBOMProcessForm({ remarks: event.target.value })
                      }
                      className="peer global-tran-textbox-remarks-ui px-3 pb-2 pt-6"
                    />
                    <label
                      htmlFor="bomProcessRemarks"
                      className="global-tran-floating-label-remarks"
                    >
                      Remarks
                    </label>
                  </div>
                </div>
              </div>

              <div className="global-tran-textbox-group-div-ui">
                <RegistrationInfo layout="stacked" data={initialRegistration} />
              </div>
            </div>
          </div>

          <div className="global-tran-tab-div-ui !pb-2">
            <div className="global-tran-tab-nav-ui">
              <button className="global-tran-tab-padding-ui global-tran-tab-text_active-ui">
                Process Details
              </button>
            </div>

            <div className="global-tran-table-main-div-ui relative overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
              <SearchGlobalReferenceTable
                key={`bom-process-details-${isBOMProcessEditing ? "edit" : "view"}`}
                docType="BOM Process Details"
                columns={bomProcessColumns}
                data={bomProcessDetailRows}
                itemsPerPage={100}
                showFilters
                tableSize="Half"
                autoFit
              />
            </div>

            <div className="global-tran-tab-footer-main-div-ui !mt-3">
              <div className="global-tran-tab-footer-button-div-ui">
                <button
                  type="button"
                  onClick={() => openProcessLookup(null)}
                  className="global-tran-tab-footer-button-add-ui"
                  style={{ visibility: isBOMProcessEditing ? "visible" : "hidden" }}
                >
                  <FontAwesomeIcon icon={faPlus} className="mr-2" />
                  Add Process
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="w-full pb-4 pt-4">
          <div className="global-tran-tab-div-ui !mt-0">
            <div className="global-tran-tab-nav-ui">
              <button className="global-tran-tab-padding-ui global-tran-tab-text_active-ui">
                BOM Process Summary
              </button>
            </div>

            <div className="global-tran-table-main-div-ui relative min-h-[420px] overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
              <SearchGlobalReferenceTable
                docType="BOM Process Summary"
                columns={bomProcessSummaryColumns}
                data={bomProcessSummary}
                isLoading={isSummaryLoading}
                itemsPerPage={100}
                showEmptyPagination
                showFilters
                autoFit={false}
                autoFillGrid
                onRefresh={() => findBOMProcessSummary()}
              />
            </div>
          </div>
        </div>
        )}
      </div>

      <BOMReferenceLookupModal
        isOpen={showBOMLookup}
        onClose={handleBOMSelect}
        title="Select BOM"
        endpoint="/prodBOMProcess/lookupBOM"
      />

      <SearchBOMProcessRef
        isOpen={showProcessLookup}
        onClose={handleProcessSelect}
        title="Select BOM Process"
        enableMultiSelect={processLookupRowIndex === null}
      />
    </div>
  );
};

export default ProdBOMProcess;
