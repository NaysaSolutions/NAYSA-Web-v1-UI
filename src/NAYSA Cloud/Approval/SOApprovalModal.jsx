import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/NAYSA Cloud/Configuration/BaseURL.jsx";
import { useSwalErrorAlert, useSwalProceedConfirm, useSwalSuccessAlert } from "@/NAYSA Cloud/Global/behavior.jsx";
import SearchGlobalReportTable from "../Lookup/SearchGlobalReportTable";

const columns = [
  { key: "branchCode", label: "Branch" },
  { key: "docNo", label: "SO No." },
  { key: "soDate", label: "SO Date" },
  { key: "customerName", label: "Customer" },
  { key: "currencyCode", label: "Currency" },
  { key: "orderAmount", label: "Amount", renderType: "number" },
  { key: "approvalLevel", label: "Approval Level" },
  { key: "preparedBy", label: "Prepared By" },
];

const buttonClass = "rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50";

export default function SOApprovalModal({ isOpen = true, onClose }) {
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async (signal) => {
    setLoading(true);
    setMessage("");
    try {
      const { data } = await apiClient.get("/getSOApproval", { signal });
      setRows(data.data);
    } catch (error) {
      if (!signal?.aborted) {
        setRows([]);
        setMessage(error.response?.status === 403 ? "SO approval is available to assigned approvers." : "Unable to load sales orders.");
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [isOpen, load]);

  const act = async (approvalAction) => {
    if (!selected || saving) return;
    const note = reason.trim();
    if (approvalAction !== "Approved" && !note) return;
    setSaving(true);
    try {
      if (approvalAction !== "Comment") {
        const verb = approvalAction === "Approved" ? "Approve" : "Disapprove";
        const confirmation = await useSwalProceedConfirm(`${verb} Sales Order?`, `${verb} SO ${selected.docNo}?`, verb);
        if (!confirmation?.isConfirmed) return;
      }
      await apiClient.post("/approveSO", { tranId: selected.tranId, approvalAction, reason: note || null });
      setSelected(null);
      setReason("");
      await load();
      useSwalSuccessAlert("SO Approval", approvalAction === "Comment" ? "Approver note saved." : "Sales order updated.");
    } catch (error) {
      if (error.response?.status === 409) {
        setSelected(null);
        await load();
      }
      useSwalErrorAlert("SO Approval", error.response?.status === 409 ? "This sales order is no longer available at your approval level." : "Unable to save the approval action.");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <section className="space-y-4 bg-white p-4 dark:bg-slate-900" aria-labelledby="so-approval-title">
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-100 px-4 py-3 dark:bg-slate-800">
        <h2 id="so-approval-title" className="font-semibold text-blue-950 dark:text-blue-100">Approval of Sales Order</h2>
        <div className="flex gap-2">
          <button type="button" className={buttonClass} disabled={loading || saving} onClick={() => { setSelected(null); load(); }}>Refresh</button>
          {onClose && <button type="button" className={buttonClass} disabled={saving} onClick={onClose}>Close</button>}
        </div>
      </header>
      {message && <p role="status" className="text-sm">{message}</p>}
      {selected && (
        <div className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <p className="text-sm font-semibold">SO {selected.docNo} · {selected.branchCode} · {selected.customerName}</p>
          {selected.remarks && <p className="whitespace-pre-wrap break-words text-sm">{selected.remarks}</p>}
          <label className="grid gap-1 text-xs">
            Approver note or disapproval reason
            <textarea className="rounded-md border border-slate-300 bg-transparent p-2" rows={2}
              maxLength={500} value={reason} disabled={saving} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonClass} disabled={saving} onClick={() => act("Approved")}>Approve</button>
            <button type="button" className={buttonClass} disabled={saving || !reason.trim()} onClick={() => act("Disapprove")}>Disapprove</button>
            <button type="button" className={buttonClass} disabled={saving || !reason.trim()} onClick={() => act("Comment")}>Save Note</button>
          </div>
        </div>
      )}
      <SearchGlobalReportTable columns={columns} data={rows} loading={loading} itemsPerPage={50}
        rightActionLabel="View" onRowAction={(row) => { if (!saving) { setSelected(row); setReason(""); } }} />
    </section>
  );
}
