import { useState } from "react";
import { Building2, Check, CheckCircle2, Clock, Copy, ExternalLink, FileText, Hash, Mail, MailOpen, RotateCcw, Search, X } from "lucide-react";
import Dialog from "@mui/material/Dialog";
import { apiClient } from "@/NAYSA Cloud/Configuration/BaseURL.jsx";
import FieldRenderer from "@/NAYSA Cloud/Global/FieldRenderer.jsx";
import { useSwalErrorAlert } from "@/NAYSA Cloud/Global/behavior.jsx";
import { LoadingSpinner } from "@/NAYSA Cloud/Global/utilities.jsx";
import SearchGlobalReportTable from "../../Lookup/SearchGlobalReportTable";

const columns = [
  { key: "sentAt", label: "Sent Date/Time", width: 175 },
  { key: "sentBy", label: "Sent By", width: 130 },
  { key: "recipientEmail", label: "Recipient", width: 250 },
  { key: "cc", label: "CC", minWidth: 160 },
  { key: "subject", label: "Subject", width: 360 },
  { key: "emailBody", label: "Email Body", minWidth: 520, maxWidth: 680 },
  { key: "documentReference", label: "Document No.", minWidth: 104, maxWidth: 130 },
  { key: "documentType", label: "Doc Type", minWidth: 82, maxWidth: 98 },
  { key: "branchCode", label: "Branch", minWidth: 72, maxWidth: 90 },
];

const buttonClass = "inline-flex h-8 items-center justify-center gap-2 rounded-md bg-blue-600 px-4 text-[11px] text-white hover:bg-blue-700 disabled:opacity-50";

function parseAddressList(value) {
  if (!value) return [];
  return String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function getInitials(name) {
  if (!name) return "SY";
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatSentAt(value) {
  if (!value) return "—";
  const parsed = new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function normalizeEmailBodyLines(rawBody) {
  if (!rawBody) return [];
  return String(rawBody)
    .replace(/\r\n/g, "\n")
    .replace(/(Review Document)(Thank you\.?)/gi, "$1\n$2")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function defaultDateRange() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 6);
  const dateInput = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return { startDate: dateInput(start), endDate: dateInput(end) };
}

export default function EmailNotificationHistory() {
  const [startDate, setStartDate] = useState(() => defaultDateRange().startDate);
  const [endDate, setEndDate] = useState(() => defaultDateRange().endDate);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [copied, setCopied] = useState(false);

  const closeModal = () => {
    setSelectedEmail(null);
    setCopied(false);
  };

  const bodyLines = normalizeEmailBodyLines(selectedEmail?.emailBody);

  const handleCopyBody = async () => {
    if (bodyLines.length === 0) return;
    try {
      await navigator.clipboard.writeText(bodyLines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const findHistory = async (event) => {
    event.preventDefault();
    if (loading || !startDate || !endDate) return;
    if (startDate > endDate) {
      await useSwalErrorAlert("Invalid Date Range", "End Date must be on or after Start Date.");
      return;
    }

    setLoading(true);
    setRecords([]);
    try {
      const { data } = await apiClient.get("/email-notification-history", {
        params: { startDate, endDate },
      });
      setRecords(data.data);
      if (data.data.length === 0) {
        useSwalErrorAlert("No Records Found", "No email notifications were sent in the selected date range.");
      }
    } catch (error) {
      useSwalErrorAlert("Email Notification History", error.response?.status === 403
        ? "Email history requires administrator access."
        : "Unable to load email history.");
    } finally {
      setLoading(false);
    }
  };

  const resetHistory = () => {
    const dates = defaultDateRange();
    setStartDate(dates.startDate);
    setEndDate(dates.endDate);
    setRecords([]);
  };

  const recipients = parseAddressList(selectedEmail?.recipientEmail);
  const ccRecipients = parseAddressList(selectedEmail?.cc);
  const totalRecipients = recipients.length + ccRecipients.length;
  const hasDocContext = Boolean(selectedEmail?.documentType || selectedEmail?.branchCode || selectedEmail?.documentReference);

  const renderBodyLine = (line, idx) => {
    const docRef = selectedEmail?.documentReference?.trim();

    if (idx === 0 && /^dear\b/i.test(line)) {
      return (
        <p key={idx} className="text-xs font-medium text-slate-800 dark:text-slate-100">
          {line}
        </p>
      );
    }

    if (docRef && line === docRef) {
      return (
        <div key={idx} className="my-1 border-l-2 border-blue-500 bg-blue-50/50 py-1.5 pl-3 pr-3 dark:border-blue-400 dark:bg-blue-950/30">
          <div className="text-[10px] font-medium uppercase tracking-wider text-blue-600/80 dark:text-blue-400">
            Document Reference
          </div>
          <div className="font-mono text-xs font-medium tracking-wide text-slate-800 dark:text-slate-100">
            {line}
          </div>
        </div>
      );
    }

    const kvMatch = line.match(/^([A-Za-z][A-Za-z0-9 /()-]{1,30}):\s+(.+)$/);
    if (kvMatch) {
      return (
        <p key={idx} className="text-xs font-normal text-slate-600 dark:text-slate-300">
          <span className="text-slate-500 dark:text-slate-400">{kvMatch[1]}:</span>{" "}
          <span className="font-medium text-slate-800 dark:text-slate-100">{kvMatch[2]}</span>
        </p>
      );
    }

    if (/^review document$/i.test(line)) {
      return (
        <div key={idx} className="pt-1">
          <span
            title="Email CTA button preview (read-only)"
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600/10 px-2.5 py-1 text-[11px] font-medium text-blue-700 ring-1 ring-inset ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/25">
            <span>{line}</span>
            <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
          </span>
        </div>
      );
    }

    if (/^(thank you|regards|best regards|sincerely)/i.test(line)) {
      return (
        <p key={idx} className="pt-2 text-xs font-normal text-slate-500 dark:text-slate-400">
          {line}
        </p>
      );
    }

    return (
      <p key={idx} className="text-xs font-normal leading-relaxed text-slate-600 dark:text-slate-300">
        {line}
      </p>
    );
  };

  return (
    <div className="space-y-4 px-4 pb-4">
      {loading && <LoadingSpinner />}
      <form onSubmit={findHistory}>
        <div className="global-ref-header-ui flex flex-wrap items-center justify-between gap-3">
          <h1 className="global-ref-headertext-ui">Email Notification History</h1>
          <div className="flex gap-2">
            <button type="submit" className={buttonClass} disabled={loading || !startDate || !endDate}>
              <Search size={12} aria-hidden="true" /> Find
            </button>
            <button type="button" className={buttonClass} disabled={loading} onClick={resetHistory}>
              <RotateCcw size={12} aria-hidden="true" /> Reset
            </button>
          </div>
        </div>
        <div className="mt-32 grid gap-4 rounded-xl bg-white p-5 shadow-sm sm:mt-24 sm:grid-cols-[14rem_14rem] dark:bg-slate-900">
          <FieldRenderer label="Start Date" type="date" value={startDate} onChange={setStartDate} required disabled={loading} />
          <FieldRenderer label="End Date" type="date" value={endDate} onChange={setEndDate} required disabled={loading} />
        </div>
      </form>
      <section className="global-tran-table-main-div-ui p-4" aria-labelledby="email-history-title">
        <h2 id="email-history-title" className="mb-3 inline-block border-b-2 border-blue-600 pb-1 font-semibold text-blue-700 dark:text-blue-300">History</h2>
        <SearchGlobalReportTable columns={columns} data={records}
          itemsPerPage={50} showFilters
          rightActionLabel="View" onRowAction={(row) => { setCopied(false); setSelectedEmail(row); }} />
      </section>
      <Dialog open={Boolean(selectedEmail)} onClose={closeModal}
        aria-labelledby="email-details-title" fullWidth maxWidth="sm" sx={{ zIndex: 10000 }}
        slotProps={{
          backdrop: { sx: { backdropFilter: "blur(3px)", backgroundColor: "rgba(15, 23, 42, 0.45)" } },
          paper: { className: "!max-w-[38rem] !overflow-hidden !rounded-2xl !border !border-slate-200/80 !shadow-2xl dark:!border-slate-700 dark:!bg-slate-900 dark:!text-slate-100" },
        }}>
        {selectedEmail && (
          <>
            {/* Top Utility Bar */}
            <header className="flex items-center justify-between gap-3 border-b border-slate-200/80 bg-slate-50/90 px-5 py-2.5 dark:border-slate-800 dark:bg-slate-900/95">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-600 text-white shadow-sm">
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h2 id="email-details-title" className="text-[11px] font-medium uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Email Notification
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/25">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Sent
                </span>
              </div>
              <button type="button" aria-label="Close email details" onClick={closeModal}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 focus-visible:outline focus-visible:outline-blue-600 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            {/* Email Header: Subject, Unified Context Strip, Sender & Recipients */}
            <div className="space-y-3 px-5 pt-4 pb-3.5">
              <div className="space-y-2">
                <h3 className="break-words text-sm font-semibold leading-snug text-slate-800 dark:text-white">
                  {selectedEmail.subject || "(No subject)"}
                </h3>

                {hasDocContext && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {selectedEmail.documentType && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-600 ring-1 ring-inset ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
                        <FileText className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        {selectedEmail.documentType}
                      </span>
                    )}
                    {selectedEmail.branchCode && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-600 ring-1 ring-inset ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
                        <Building2 className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        {selectedEmail.branchCode}
                      </span>
                    )}
                    {selectedEmail.documentReference && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-mono font-medium text-blue-700 ring-1 ring-inset ring-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-800">
                        <Hash className="h-3 w-3 text-blue-500" aria-hidden="true" />
                        {selectedEmail.documentReference}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Sender & Recipient Row (Email Client Style) */}
              <div className="flex items-start gap-3 rounded-xl bg-slate-50/90 p-3 ring-1 ring-inset ring-slate-200/80 dark:bg-slate-800/50 dark:ring-slate-700/80">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-[11px] font-medium text-white shadow-sm">
                  {getInitials(selectedEmail.sentBy)}
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                      {selectedEmail.sentBy || "System"}
                    </span>
                    <span
                      title={selectedEmail.sentAt || ""}
                      className="inline-flex items-center gap-1 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      <Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                      {formatSentAt(selectedEmail.sentAt)}
                    </span>
                  </div>

                  <div className="space-y-1 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="w-5 shrink-0 font-normal text-slate-400">To</span>
                      {recipients.length > 0 ? recipients.map((email, idx) => (
                        <span key={`${email}-${idx}`}
                          className="break-all rounded-md bg-white px-2 py-0.5 font-normal text-slate-600 ring-1 ring-inset ring-slate-200/90 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                          {email}
                        </span>
                      )) : <span className="text-slate-400">—</span>}
                    </div>

                    {ccRecipients.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="w-5 shrink-0 font-normal text-slate-400">CC</span>
                        {ccRecipients.map((email, idx) => (
                          <span key={`${email}-${idx}`}
                            className="break-all rounded-md bg-white px-2 py-0.5 font-normal text-slate-600 ring-1 ring-inset ring-slate-200/90 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                            {email}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Direct Letter Message Surface */}
            <div className="border-t border-slate-200/80 px-5 py-4 dark:border-slate-800">
              {bodyLines.length > 0 ? (
                <div className="max-h-[42vh] space-y-2 overflow-y-auto pr-1">
                  {bodyLines.map((line, idx) => renderBodyLine(line, idx))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center dark:border-slate-700 dark:bg-slate-800/30">
                  <MailOpen className="h-5 w-5 text-slate-400" aria-hidden="true" />
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    No email body was recorded for this notification.
                  </p>
                </div>
              )}
            </div>

            {/* Sleek Footer */}
            <footer className="flex items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/80 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/80">
              <span className="text-xs text-slate-400">
                {totalRecipients} {totalRecipients === 1 ? "recipient" : "recipients"}
              </span>
              {bodyLines.length > 0 && (
                <button type="button" onClick={handleCopyBody}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Message</span>
                    </>
                  )}
                </button>
              )}
            </footer>
          </>
        )}
      </Dialog>
    </div>
  );
}
