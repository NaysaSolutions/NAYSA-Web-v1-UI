import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/NAYSA Cloud/Configuration/BaseURL.jsx";
import { LoadingSpinner } from "@/NAYSA Cloud/Global/utilities.jsx";
import FieldRenderer from "@/NAYSA Cloud/Global/FieldRenderer.jsx";
import { formatNumber, useSwalErrorAlert as showErrorAlert } from "@/NAYSA Cloud/Global/behavior.jsx";
import { useformatToDatev2 } from "@/NAYSA Cloud/Global/dates.js";
import { useTopRCRow as fetchRCRow } from "@/NAYSA Cloud/Global/top1RefTable.js";
import SearchProjectBOQ from "@/NAYSA Cloud/Lookup/SearchProjectBOQ.jsx";

export const BOQ_PR_TYPE = "PR03";

const headerFields = [
  ["BOQ_DATE", "BOQ Date", useformatToDatev2], ["BRANCH_NAME", "Branch"],
  ["PROJ_CODE", "Project Code"], ["PROJ_NAME", "Project Name"],
  ["TYPE", "BOQ Type", (value) => ({ O: "Original Contract", A: "Additive", D: "Deductive" })[value] ?? value],
  ["CUST_CODE", "Customer Code"], ["CUST_NAME", "Customer Name"], ["CUST_PO", "Customer PO"],
  ["PHASE_CODE", "Phase Code"], ["SITE_CODE", "Site Code"], ["ACT_CODE", "Activity Code"],
  ["RC_CODE", "Responsibility Center Code"], ["JO_REF", "JO No."], ["JO_AMOUNT", "JO Amount", formatNumber],
];

function boqQuery(branchCode, BOQ_ID) {
  return {
    queryKey: ["PR", "BOQ", branchCode, BOQ_ID],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get("/getPR", { params: { branchCode, BOQ_ID }, signal });
      const raw = data?.data?.[0]?.result;
      const boq = raw ? JSON.parse(raw) : null;
      if (!boq?.BOQ_ID) throw new Error("Bill of Quantity was not found for this branch.");
      return boq;
    },
  };
}

export function makePRBOQDetails(boq, dateNeeded, decimals) {
  // The BOQ line reference is separate from PR_DT1.GROUP_ID, which belongs to the new PR line.
  return (boq.dt1 ?? []).flatMap((line) => {
    const balance = Math.max(0, Number(line.BOQ_QTY) - Number(line.PR_QTY));
    if (!balance) return [];
    const scale = 10 ** decimals;
    const available = Math.floor(Number((balance * scale).toFixed(8))) / scale;
    const quantity = available ? formatNumber(available, decimals) : formatNumber(balance, 6);
    return [{
      BOQ_GROUP_ID: line.BOQ_GROUP_ID,
      BOQ_LINE_NO: line.BOQ_LINE_NO,
      groupId: "",
      prStatus: "O",
      invType: line.INV_TYPE,
      itemCode: line.ITEM_NO,
      itemName: line.ITEM_DESC,
      uomCode: line.UOM_CODE,
      uomCode2: line.UOM_CODE,
      conversionFactor: 1,
      qtyOnHand: formatNumber(line.QTY_HAND, decimals),
      qtyAlloc: formatNumber(0, decimals),
      qtyNeeded: quantity,
      uomQty2: quantity,
      dateNeeded,
      itemSpecs: "",
      poQty: formatNumber(0, decimals),
      rrQty: formatNumber(0, decimals),
    }];
  });
}

export default function PR_BOQ({ branchCode, BOQ_ID, disabled, onSelected }) {
  const [lookupOpen, setLookupOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const displayedQueryError = useRef(null);
  const mounted = useRef(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const { data: boq, isLoading, error: queryError } = useQuery({
    ...boqQuery(branchCode, BOQ_ID),
    enabled: Boolean(branchCode && BOQ_ID),
  });

  useEffect(() => {
    if (!queryError || displayedQueryError.current === queryError) return;
    displayedQueryError.current = queryError;
    showErrorAlert("Unable to Load Bill of Quantity", queryError.response?.data?.message || queryError.message);
  }, [queryError]);

  async function selectBOQ(row) {
    setLookupOpen(false);
    if (!row || disabled) return;
    setSelecting(true);
    try {
      const selected = await queryClient.fetchQuery(boqQuery(branchCode, row.BOQ_ID));
      if (!mounted.current) return;
      if (selected.BOQ_CANCELLED === "Y" || selected.BOQ_STATUS === "F") {
        throw new Error("Select an open Bill of Quantity.");
      }
      const department = await fetchRCRow(selected.RC_CODE);
      if (!mounted.current) return;
      if (!onSelected(selected, branchCode, department?.rcName ?? selected.RC_CODE)) {
        throw new Error("The selected BOQ has no available PR quantity.");
      }
    } catch (failure) {
      if (mounted.current) {
        showErrorAlert("Unable to Load Bill of Quantity", failure.response?.data?.message || failure.message);
      }
    } finally {
      if (mounted.current) setSelecting(false);
    }
  }

  return (
    <section aria-label="Bill of Quantity" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      <FieldRenderer label="BOQ No." type="lookup" value={boq?.BOQ_NO ?? ""} readOnly hideClearButton
        lookupDisabled={disabled || selecting || !branchCode} onLookup={() => setLookupOpen(true)} />
      {headerFields.map(([field, label, format]) => {
        const value = boq?.[field];
        return <FieldRenderer key={field} label={label} type="text" readOnly disabled
          value={value == null ? "" : format ? format(value) : value} />;
      })}
      {(selecting || isLoading) && <LoadingSpinner />}
      <SearchProjectBOQ isOpen={lookupOpen} branchCode={branchCode} source="PR" onClose={selectBOQ} />
    </section>
  );
}
