import { useState } from "react";
import { RotateCcw, Search } from "lucide-react";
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
  { key: "emailBody", label: "Email Body", minWidth: 420, maxWidth: 640 },
  { key: "documentReference", label: "Document Reference", width: 180 },
];

const buttonClass = "inline-flex h-8 items-center justify-center gap-2 rounded-md bg-blue-600 px-4 text-[11px] text-white hover:bg-blue-700 disabled:opacity-50";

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
        <SearchGlobalReportTable columns={columns} data={records} itemsPerPage={50} showFilters />
      </section>
    </div>
  );
}
