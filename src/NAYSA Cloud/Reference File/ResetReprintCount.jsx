import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Autocomplete from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";
import { AlertTriangle, ChevronDown, Eraser, Eye, EyeOff, FileCheck2, RotateCcw, X } from "lucide-react";
import { useAuth } from "@/NAYSA Cloud/Authentication/AuthContext.jsx";
import { apiClient } from "@/NAYSA Cloud/Configuration/BaseURL.jsx";
import FieldRenderer from "@/NAYSA Cloud/Global/FieldRenderer.jsx";
import { useSwalErrorAlert, useSwalProceedConfirm } from "@/NAYSA Cloud/Global/behavior.jsx";
import { LoadingSpinner } from "@/NAYSA Cloud/Global/utilities.jsx";
import BranchLookupModal from "@/NAYSA Cloud/Lookup/SearchBranchRef.jsx";

export default function ResetReprintCount({ onClose }) {
  const { user, currentUserRow } = useAuth();
  const userCode = user?.USER_CODE || user?.userCode || currentUserRow?.userCode || "";
  const [branch, setBranch] = useState(null);
  const [branchOpen, setBranchOpen] = useState(false);
  const [documentType, setDocumentType] = useState("");
  const [docNo, setDocNo] = useState("");
  const [documents, setDocuments] = useState([]);
  const [target, setTarget] = useState(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const documentTypes = documents.map(({ docCode, docName }) => ({
    code: docCode,
    label: `${docName} (${docCode})`,
  }));
  const selectedDocumentType = documentTypes.find(({ label }) => label === documentType) ?? null;
  const docCode = selectedDocumentType?.code;
  const canFind = branch?.branchCode && docCode && docNo.trim();
  const selection = { branchCode: branch?.branchCode, docCode, docNo: docNo.trim() };
  const hasFormData = Boolean(branch || documentType || docNo || target || password || reason || errorMessage);

  const clearForm = () => {
    setBranch(null);
    setDocumentType("");
    setDocNo("");
    setTarget(null);
    setPassword("");
    setShowPassword(false);
    setReason("");
    setErrorMessage("");
  };

  useEffect(() => {
    const controller = new AbortController();
    apiClient.get("/hsdoc/reprints/documents", { signal: controller.signal })
      .then(({ data }) => setDocuments(data.data || []))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setErrorMessage(error.response?.status === 403
            ? "Reprint reset requires an active administrator."
            : "Unable to load document types.");
        }
      });
    return () => controller.abort();
  }, []);

  const findDocument = async () => {
    if (busy || !canFind) return;
    setTarget(null);
    setErrorMessage("");
    setBusy(true);
    try {
      const { data } = await apiClient.get("/hsdoc/reprints/find", { params: selection });
      setTarget(data.data);
    } catch (error) {
      setErrorMessage(error.response?.data?.message || "Unable to find the document.");
    } finally {
      setBusy(false);
    }
  };

  const resetReprints = async (event) => {
    event.preventDefault();
    if (busy || !target || !userCode || !password || !reason.trim()) return;

    const confirmed = await useSwalProceedConfirm(
      "Confirm Reset Reprint",
      `Reset reprint count to 0 and clear printing activity for document ${target.docNo}?`,
      "Yes, Reset",
      "Cancel"
    );
    if (!confirmed?.isConfirmed) return;

    setErrorMessage("");
    setBusy(true);
    setResetting(true);
    try {
      const { data } = await apiClient.post("/hsdoc/reprints/reset", {
        ...selection, tranId: target.tranId, reason: reason.trim(),
        userCode, userPassword: password,
      }).finally(() => setResetting(false));

      const updatedDocNo = data.data?.docNo || target.docNo;
      setTarget(data.data);
      setReason("");
      setPassword("");
      setShowPassword(false);

      const nextAction = await useSwalProceedConfirm(
        "Reprint Count Reset",
        `Document ${updatedDocNo} reprint count is now 0.\nDo you want to reset another document?`,
        "Yes",
        "No"
      );

      if (nextAction?.isConfirmed) {
        clearForm();
      } else {
        onClose?.();
      }
    } catch (error) {
      await useSwalErrorAlert("Reset Reprints", error.response?.data?.message || "Unable to reset the reprint count.");
      setPassword("");
      setShowPassword(false);
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[999] grid place-items-center p-4" onClick={(event) => event.stopPropagation()}>
    <form onSubmit={resetReprints} aria-labelledby="resetReprintTitle"
      className="max-h-[90vh] w-[38.4rem] max-w-full overflow-auto rounded-2xl bg-white shadow-xl dark:bg-slate-900">
      <header className="flex items-center justify-between border-b border-blue-200/80 bg-gradient-to-r from-blue-50 to-blue-100/80 px-5 py-3.5 dark:border-slate-700 dark:from-slate-800 dark:to-slate-800">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 id="resetReprintTitle" className="text-base font-semibold leading-tight text-slate-900 dark:text-slate-100">
              Reset Reprint Count
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clear print history and reset document reprint counter
            </p>
          </div>
        </div>
        <button type="button" aria-label="Close" onClick={onClose} disabled={busy}
          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-blue-200/70 hover:text-slate-800 focus-visible:outline focus-visible:outline-blue-600 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      <div className="grid gap-3.5 px-5 py-4">
        <FieldRenderer label="Branch" type="lookup" required
          value={branch?.branchName || branch?.branchCode || ""}
          disabled={busy} onLookup={() => setBranchOpen(true)} readOnly />
        <Autocomplete
          size="small"
          popupIcon={<ChevronDown size={16} strokeWidth={3} />}
          clearIcon={<X size={14} />}
          className="text-slate-900 dark:text-slate-100"
          sx={{
            "& .MuiOutlinedInput-root": {
              height: "2rem", borderRadius: "0.5rem", color: "inherit",
              fontSize: "0.75rem", paddingLeft: "0.5rem",
              "& .MuiAutocomplete-input": { padding: 0 },
              "& .MuiOutlinedInput-notchedOutline": { borderColor: "#cbd5e1" },
              "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: "#2563eb", borderWidth: 1 },
            },
            "&.MuiAutocomplete-hasPopupIcon .MuiOutlinedInput-root": { paddingRight: "2.75rem" },
            "&.MuiAutocomplete-hasPopupIcon.MuiAutocomplete-hasClearIcon .MuiOutlinedInput-root": { paddingRight: "4.5rem" },
            "&& .MuiOutlinedInput-root .MuiAutocomplete-endAdornment": {
              top: "1px", right: "1px", bottom: "1px", transform: "none",
              display: "flex", alignItems: "center",
            },
            "& .MuiAutocomplete-clearIndicator": { marginRight: "0.375rem", color: "#64748b" },
            "& .MuiAutocomplete-popupIndicator": {
              width: "2.5rem", height: "100%", marginRight: 0,
              borderRadius: "0 0.4375rem 0.4375rem 0", bgcolor: "#eff6ff", color: "#2563eb",
              "&.MuiAutocomplete-popupIndicatorOpen": { transform: "none" },
            },
            "& .MuiInputLabel-root": {
              fontSize: "0.875rem",
              "&:not(.MuiInputLabel-shrink)": { transform: "translate(9px, 6px)" },
            },
            "& .MuiInputLabel-asterisk": { display: "none" },
          }}
          options={documentTypes}
          value={selectedDocumentType}
          inputValue={documentType}
          disabled={busy}
          openOnFocus
          selectOnFocus
          clearOnBlur={false}
          isOptionEqualToValue={(option, selected) => option.code === selected.code}
          onInputChange={(_, text, reason) => {
            if (reason === "input" || reason === "clear") {
              setDocumentType(text);
              setTarget(null);
            }
          }}
          onChange={(_, option) => {
            setDocumentType(option?.label ?? "");
            setTarget(null);
          }}
          slotProps={{
            popper: { sx: { zIndex: 1000 } },
            paper: { sx: { fontFamily: "inherit", fontSize: "0.75rem" } },
            listbox: {
              sx: {
                "&& .MuiAutocomplete-option": { minHeight: "2rem", py: 0.5 },
              },
            },
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              slotProps={{ inputLabel: { className: "!text-slate-600 dark:!text-slate-300" } }}
              label={<><span aria-hidden="true" className="mr-1 font-semibold text-red-600">*</span>Document Type</>}
              required
            />
          )}
        />
        <FieldRenderer label="Document No." type="lookup" required value={docNo} disabled={busy}
          allowLookupInput={!busy} lookupDisabled={!canFind} onLookup={findDocument}
          onChange={(value) => { setDocNo(value); setTarget(null); }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              findDocument();
            }
          }} />

        {errorMessage && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {target && (
          <div role="status" className="flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/90 px-3.5 py-2.5 text-sm text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-blue-100">
            <div className="flex items-center gap-2 font-medium">
              <FileCheck2 className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Document {target.docNo}</span>
            </div>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-blue-700 shadow-sm ring-1 ring-blue-200 dark:bg-slate-800 dark:text-blue-300 dark:ring-blue-700">
              Current Reprints: {target.noReprints}
            </span>
          </div>
        )}

        <div className="grid gap-1 text-sm">
          <label htmlFor="reset-reprint-password" className="font-medium text-slate-700 dark:text-slate-200">
            Password <span className="text-red-600">*</span>
          </label>
          <div className="relative">
            <input id="reset-reprint-password" type={showPassword ? "text" : "password"}
              autoComplete="current-password" value={password} placeholder="Enter your password"
              onChange={(event) => setPassword(event.target.value)} required disabled={busy}
              className="w-full rounded-lg border border-slate-300 bg-transparent py-2 pl-3 pr-11 text-sm transition focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 dark:border-slate-600" />
            <button type="button" aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((visible) => !visible)} disabled={busy}
              className="absolute inset-y-px right-px flex w-10 items-center justify-center rounded-r-[7px] bg-blue-50 text-blue-600 transition hover:bg-blue-100 disabled:opacity-50 dark:bg-slate-700 dark:text-blue-300 dark:hover:bg-slate-600">
              {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
          </div>
        </div>

        <label className="grid gap-1 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              Reason <span className="text-red-600">*</span>
            </span>
            <span className="text-xs text-slate-400">{reason.length}/500</span>
          </div>
          <textarea value={reason} onChange={(event) => setReason(event.target.value)}
            rows={2} maxLength={500} required disabled={busy}
            placeholder="Enter reason for resetting reprint count..."
            className="rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm transition focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 dark:border-slate-600" />
        </label>

        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>Printing activity for this document will be cleared.</span>
        </div>
      </div>

      <footer className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/80 px-5 py-3 dark:border-slate-700 dark:bg-slate-800/60">
        <button type="button" onClick={clearForm} disabled={busy || !hasFormData}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
          <Eraser className="h-4 w-4" aria-hidden="true" />
          <span>Clear</span>
        </button>
        <button type="submit"
          disabled={busy || !target || !userCode || !password || !reason.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50">
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Reset Reprints</span>
        </button>
      </footer>

      {branchOpen && <BranchLookupModal isOpen onClose={(selected) => {
        setBranchOpen(false);
        if (selected) { setBranch(selected); setTarget(null); }
      }} />}
      {resetting && createPortal(<LoadingSpinner />, document.body)}
    </form>
    </div>,
    document.body
  );
}
