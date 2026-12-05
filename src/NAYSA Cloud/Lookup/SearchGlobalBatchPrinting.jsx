import { useEffect, useMemo, useState } from "react";
import { CheckCircle, CheckSquare, ChevronDown, FileText, Printer, Search, Square, X } from "lucide-react";
import { apiClient } from "@/NAYSA Cloud/Configuration/BaseURL.jsx";
import { useAuth } from "@/NAYSA Cloud/Authentication/AuthContext.jsx";
import { useSwalErrorAlert, useSwalWarningAlert } from "@/NAYSA Cloud/Global/behavior.jsx";
import { LoadingSpinner } from "@/NAYSA Cloud/Global/utilities.jsx";
import { useHandleBatchPrint } from "@/NAYSA Cloud/Global/report.js";
import { useTopBranchRow, useTopDocControlRow } from "@/NAYSA Cloud/Global/top1RefTable";

const SearchGlobalBatchPrinting = ({
  isOpen,
  onClose,
  docCode,
  docDescription,
  formName,
  branchCode,
  branchName,
  initialStartNo = "",
  initialEndNo = "",
  printMode = "Final",
}) => {
  const { user } = useAuth();
  const userCode = user?.USER_CODE || user?.userCode || user?.user_code || "";
  const [startNo, setStartNo] = useState(initialStartNo);
  const [endNo, setEndNo] = useState(initialEndNo || initialStartNo);
  const [rows, setRows] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [printMenuOpen, setPrintMenuOpen] = useState(false);
  const [resolvedFormName, setResolvedFormName] = useState(formName || "");
  const [resolvedBranchName, setResolvedBranchName] = useState(branchName || "");
  const [loadingLatestNo, setLoadingLatestNo] = useState(
    Boolean(isOpen && docCode && branchCode),
  );
  const [loadingBranchName, setLoadingBranchName] = useState(
    Boolean(isOpen && !branchName && branchCode),
  );

  useEffect(() => {
    if (!isOpen) return;
    setStartNo(initialStartNo);
    setEndNo(initialEndNo || initialStartNo);
    setRows([]);
    setSelectedIds([]);
    setPrintMenuOpen(false);
  }, [isOpen, initialStartNo, initialEndNo]);

  useEffect(() => {
    if (!isOpen || !docCode || !branchCode) {
      setLoadingLatestNo(false);
      return;
    }

    let active = true;
    setLoadingLatestNo(true);

    apiClient
      .get("/getBatchPrintDocuments", {
        params: {
          mode: "Latest",
          docCode,
          branchCode,
        },
      })
      .then((response) => {
        if (!active) return;

        const latestDocNo = String(response?.data?.latestDocNo || "").trim();
        const suggestedStartNo = String(initialStartNo || latestDocNo).trim();

        setStartNo(suggestedStartNo);
        setEndNo(latestDocNo || suggestedStartNo);
      })
      .catch(() => {
        if (!active) return;

        setStartNo(initialStartNo);
        setEndNo(initialEndNo || initialStartNo);
      })
      .finally(() => {
        if (active) setLoadingLatestNo(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, docCode, branchCode, initialStartNo, initialEndNo]);

  useEffect(() => {
    if (!isOpen) return;

    if (formName) {
      setResolvedFormName(formName);
      return;
    }

    let active = true;
    useTopDocControlRow(docCode)
      .then((documentControl) => {
        if (active) setResolvedFormName(documentControl?.formName || "");
      })
      .catch(() => {
        if (active) setResolvedFormName("");
      });

    return () => {
      active = false;
    };
  }, [isOpen, docCode, formName]);

  useEffect(() => {
    if (!isOpen) {
      setLoadingBranchName(false);
      return;
    }

    if (branchName) {
      setResolvedBranchName(branchName);
      setLoadingBranchName(false);
      return;
    }

    if (!branchCode) {
      setResolvedBranchName("");
      setLoadingBranchName(false);
      return;
    }

    let active = true;
    setLoadingBranchName(true);
    useTopBranchRow(branchCode)
      .then((branchRow) => {
        if (active) setResolvedBranchName(branchRow?.branchName || branchCode);
      })
      .catch(() => {
        if (active) setResolvedBranchName(branchCode);
      })
      .finally(() => {
        if (active) setLoadingBranchName(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, branchCode, branchName]);

  const allSelected = useMemo(
    () => rows.length > 0 && selectedIds.length === rows.length,
    [rows, selectedIds],
  );
  const selectedRows = useMemo(
    () => rows.filter((row) => selectedIds.includes(String(row.tranId))),
    [rows, selectedIds],
  );
  const hasPendingApproval = useMemo(
    () => selectedRows.some((row) => Number(row.approvalPending || 0) === 1),
    [selectedRows],
  );
  const hasDraftAvailable = useMemo(
    () => selectedRows.some(
      (row) => Number(row.noReprints || 0) === 0 || Number(row.approvalPending || 0) === 1,
    ),
    [selectedRows],
  );

  const handleStartNoChange = (event) => {
    const value = event.target.value;
    setStartNo(value);
    if (!endNo || endNo === startNo) setEndNo(value);
  };

  const handleFind = async () => {
    if (!docCode || !branchCode || !startNo.trim() || !endNo.trim()) {
      useSwalErrorAlert(
        "Batch Printing",
        "Branch, starting document number, and ending document number are required.",
      );
      return;
    }

    try {
      setLoading(true);
      const response = await apiClient.get("/getBatchPrintDocuments", {
        params: {
          docCode,
          branchCode,
          startNo: startNo.trim(),
          endNo: endNo.trim(),
        },
      });
      const documents = response?.data?.data;
      const nextRows = Array.isArray(documents) ? documents : [];
      setRows(nextRows);
      setSelectedIds(nextRows.map((row) => String(row.tranId)));
    } catch (error) {
      setRows([]);
      setSelectedIds([]);
      useSwalErrorAlert(
        "Batch Printing",
        error?.response?.data?.message || "Unable to load documents.",
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleRow = (tranId) => {
    const key = String(tranId);
    setSelectedIds((current) =>
      current.includes(key)
        ? current.filter((id) => id !== key)
        : [...current, key],
    );
  };

  const toggleAll = () => {
    setSelectedIds(allSelected ? [] : rows.map((row) => String(row.tranId)));
  };

  const handlePrint = async (selectedPrintMode) => {
    if (!selectedIds.length) {
      useSwalErrorAlert("Batch Printing", "Select at least one document to print.");
      return;
    }

    if (!resolvedFormName) {
      useSwalErrorAlert("Batch Printing", "Report Name not defined.");
      return;
    }

    const requestedPrintMode = selectedPrintMode || printMode;
    const effectivePrintMode = requestedPrintMode === "Final" && hasPendingApproval
      ? "Draft"
      : requestedPrintMode;
    let transactionIdsToPrint = selectedIds;

    if (effectivePrintMode === "Draft") {
      const excludedRows = selectedRows.filter(
        (row) => Number(row.noReprints || 0) > 0 && Number(row.approvalPending || 0) !== 1,
      );
      transactionIdsToPrint = selectedRows
        .filter(
          (row) => Number(row.noReprints || 0) === 0 || Number(row.approvalPending || 0) === 1,
        )
        .map((row) => String(row.tranId));

      if (excludedRows.length) {
        useSwalWarningAlert(
          "Draft Printing",
          `Final-printed document(s) were excluded: ${excludedRows.map((row) => row.docNo).join(", ")}.`,
        );
      }

      if (!transactionIdsToPrint.length) return;
    }

    try {
      setPrinting(true);
      await useHandleBatchPrint({
        transactionIds: transactionIdsToPrint,
        formName: resolvedFormName,
        docCode,
        printMode: effectivePrintMode,
        userCode,
      });

      if (effectivePrintMode === "Final") {
        await handleFind();
      }
    } catch (error) {
      useSwalErrorAlert(
        "Batch Printing",
        error?.response?.data?.message || error?.message || "Unable to generate the batch report.",
      );
    } finally {
      setPrinting(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !loading && !printing) {
        onClose?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, loading, printing, onClose]);

  if (!isOpen) return null;
  if (loadingLatestNo || loadingBranchName) return <LoadingSpinner />;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-[2px] sm:p-4"
      onClick={() => !loading && !printing && onClose?.()}
    >
      {(loading || printing) && <LoadingSpinner />}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${docDescription || docCode} Batch Printing`}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[82vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 bg-slate-50/90 px-4 py-2.5 dark:border-slate-700 dark:bg-slate-800/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
              <Printer size={15} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-slate-800 dark:text-white">
                {docDescription || docCode} Batch Printing
              </h2>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                Select documents to combine into a single PDF preview.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 border-b border-slate-200/80 bg-slate-50/50 px-4 py-3 md:grid-cols-[1fr_1fr_1.35fr] dark:border-slate-700 dark:bg-slate-800/30">
          <label className="relative block">
            <span className="absolute -top-2 left-2.5 rounded bg-slate-50 px-1 text-[10px] font-medium text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              Branch
            </span>
            <input
              value={resolvedBranchName || branchCode || ""}
              disabled
              className="h-9 w-full rounded-lg border border-slate-300 bg-slate-100 px-3 text-xs text-slate-600 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            />
          </label>
          <label className="relative block">
            <span className="absolute -top-2 left-2.5 rounded bg-slate-50 px-1 text-[10px] font-medium text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              Starting Document No.
            </span>
            <input
              value={startNo}
              onChange={handleStartNoChange}
              onKeyDown={(event) => event.key === "Enter" && handleFind()}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs outline-none transition focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <div className="flex gap-2">
            <label className="relative block min-w-0 flex-1">
              <span className="absolute -top-2 left-2.5 rounded bg-slate-50 px-1 text-[10px] font-medium text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                Ending Document No.
              </span>
              <input
                value={endNo}
                onChange={(event) => setEndNo(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && handleFind()}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs outline-none transition focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
            <button
              type="button"
              onClick={handleFind}
              disabled={loading || printing}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
            >
              <Search size={14} /> Find
            </button>
          </div>
        </div>

        <div className="min-h-[210px] flex-1 overflow-auto p-3">
          <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
            <table className="w-full table-fixed border-collapse text-[11px]">
              <colgroup>
                <col className="w-[44px]" />
                <col className="w-[14%]" />
                <col className="w-[15%]" />
                <col className="w-[19%]" />
                <col className="w-[17%]" />
                <col className="w-[17%]" />
                <col className="w-[18%]" />
              </colgroup>
              <thead className="bg-blue-100 text-[10.5px] font-semibold uppercase tracking-wide text-slate-700 dark:bg-blue-950 dark:text-slate-200">
                <tr>
                  <th className="sticky top-0 z-20 border-b border-r border-slate-200 bg-blue-100 px-2 py-1.5 text-center dark:border-slate-700 dark:bg-blue-950">
                    <button type="button" onClick={toggleAll} aria-label="Select all documents" className="inline-flex items-center justify-center">
                      {allSelected ? <CheckSquare size={15} className="text-blue-600" /> : <Square size={15} className="text-slate-500" />}
                    </button>
                  </th>
                  <th className="sticky top-0 z-20 border-b border-r border-slate-200 bg-blue-100 px-2.5 py-1.5 text-left dark:border-slate-700 dark:bg-blue-950">Document No.</th>
                  <th className="sticky top-0 z-20 border-b border-r border-slate-200 bg-blue-100 px-2.5 py-1.5 text-left dark:border-slate-700 dark:bg-blue-950">Print Status</th>
                  <th className="sticky top-0 z-20 border-b border-r border-slate-200 bg-blue-100 px-2.5 py-1.5 text-left dark:border-slate-700 dark:bg-blue-950">Prepared By</th>
                  <th className="sticky top-0 z-20 border-b border-r border-slate-200 bg-blue-100 px-2.5 py-1.5 text-left dark:border-slate-700 dark:bg-blue-950">Checked By</th>
                  <th className="sticky top-0 z-20 border-b border-r border-slate-200 bg-blue-100 px-2.5 py-1.5 text-left dark:border-slate-700 dark:bg-blue-950">Noted By</th>
                  <th className="sticky top-0 z-20 border-b border-slate-200 bg-blue-100 px-2.5 py-1.5 text-left dark:border-slate-700 dark:bg-blue-950">Approved By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((row) => {
                  const key = String(row.tranId);
                  const selected = selectedIds.includes(key);
                  return (
                    <tr
                      key={key}
                      onClick={() => toggleRow(key)}
                      className={`cursor-pointer transition-colors ${selected ? "bg-blue-50/80 dark:bg-blue-950/40" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"}`}
                    >
                      <td className="border-r border-slate-200/80 px-2 py-1.5 text-center dark:border-slate-700">
                        {selected ? <CheckSquare size={15} className="mx-auto text-blue-600" /> : <Square size={15} className="mx-auto text-slate-400" />}
                      </td>
                      <td className="border-r border-slate-200/80 px-2.5 py-1.5 font-mono font-medium text-slate-800 dark:border-slate-700 dark:text-slate-100">
                        {row.docNo}
                      </td>
                      <td className="border-r border-slate-200/80 px-2.5 py-1.5 dark:border-slate-700">
                        {Number(row.noReprints || 0) > 0 ? (
                          <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                            Final Printed
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                            Draft Available
                          </span>
                        )}
                      </td>
                      <td className="truncate border-r border-slate-200/80 px-2.5 py-1.5 text-slate-700 dark:border-slate-700 dark:text-slate-200" title={row.preparedBy || ""}>
                        {row.preparedBy || <span className="text-slate-300 dark:text-slate-600">—</span>}
                      </td>
                      <td className="truncate border-r border-slate-200/80 px-2.5 py-1.5 text-slate-700 dark:border-slate-700 dark:text-slate-200" title={row.checkedBy || ""}>
                        {row.checkedBy || <span className="text-slate-300 dark:text-slate-600">—</span>}
                      </td>
                      <td className="truncate border-r border-slate-200/80 px-2.5 py-1.5 text-slate-700 dark:border-slate-700 dark:text-slate-200" title={row.notedBy || ""}>
                        {row.notedBy || <span className="text-slate-300 dark:text-slate-600">—</span>}
                      </td>
                      <td className="truncate px-2.5 py-1.5 text-slate-700 dark:text-slate-200" title={row.approvedBy || ""}>
                        {row.approvedBy || <span className="text-slate-300 dark:text-slate-600">—</span>}
                      </td>
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-xs text-slate-400">
                      <FileText size={24} className="mx-auto mb-1.5 opacity-55" />
                      Enter a document range and click <span className="font-medium text-slate-600 dark:text-slate-300">Find</span>.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/90 px-4 py-2.5 dark:border-slate-700 dark:bg-slate-800/50">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              {selectedIds.length} of {rows.length} selected
            </span>
            {rows.length > 0 && (
              <button
                type="button"
                onClick={toggleAll}
                className="text-[11px] font-medium text-slate-500 transition hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-300"
              >
                {allSelected ? "Clear selection" : "Select all"}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <div className="relative">
              {hasDraftAvailable && printMenuOpen && !printing && (
                <div className="absolute bottom-full right-0 z-50 mb-2 w-36 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => {
                      setPrintMenuOpen(false);
                      handlePrint("Draft");
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FileText size={14} className="text-blue-500" /> Draft
                  </button>
                  {!hasPendingApproval && (
                    <button
                      type="button"
                      onClick={() => {
                        setPrintMenuOpen(false);
                        handlePrint("Final");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <CheckCircle size={14} className="text-blue-500" /> Final
                    </button>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  if (hasDraftAvailable) {
                    setPrintMenuOpen((open) => !open);
                    return;
                  }

                  handlePrint("Final");
                }}
                disabled={!selectedIds.length || loading || printing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
              >
                <Printer size={14} /> {printing ? "Generating..." : "Preview Batch"}
                {!printing && hasDraftAvailable && <ChevronDown size={13} />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SearchGlobalBatchPrinting;
