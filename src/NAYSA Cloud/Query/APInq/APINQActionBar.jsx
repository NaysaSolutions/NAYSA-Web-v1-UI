// src/AccountsReceivable/APINQ/APINQActionBar.jsx
import React, { useRef, useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faUndo,
  faMagnifyingGlass,
  faFilePdf,
  faInfoCircle,
  faSpinner,
  faDatabase,
} from "@fortawesome/free-solid-svg-icons";

/**
 * Props:
 * - activeTab: "inquiry" | "advances" | "aging" | "schedule"
 * - onAction: (actionId: string) => void
 * - help: { pdfLink?: string, videoLink?: string }
 * - busy?: boolean
 */
export default function APINQActionBar({ activeTab, onAction, help = {}, busy = false }) {
  const [openGuide, setOpenGuide] = useState(false);
  const guideRef = useRef(null);

  useEffect(() => {
    const handleOutside = (event) => {
      if (guideRef.current && !guideRef.current.contains(event.target)) setOpenGuide(false);
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const click = (id) => () => onAction?.(id);

  // Button map per tab (IDs are used by the handler in APINQ.jsx)
  const BUTTONS = {
    inquiry: [
      { id: "find", label: "Find", icon: faMagnifyingGlass, color: "bg-blue-600" },
      { id: "reset", label: "Reset", icon: faUndo, color: "bg-blue-600" },
      { id: "beginningBalance", label: "Beginning Balance", icon: faDatabase, color: "bg-blue-600" },
    ],
    advances: [
      { id: "find", label: "Find", icon: faMagnifyingGlass, color: "bg-blue-600" },
      { id: "reset", label: "Reset", icon: faUndo, color: "bg-blue-600" },
      { id: "beginningBalance", label: "Beginning Balance", icon: faDatabase, color: "bg-blue-600" },
    ],
    aging: [
      { id: "reprocess", label: "Find", icon: faMagnifyingGlass, color: "bg-blue-600" },
      { id: "reset", label: "Reset", icon: faUndo, color: "bg-blue-600" },
    ],
    schedule: [
      { id: "find", label: "Find", icon: faMagnifyingGlass, color: "bg-blue-600" },
      { id: "reset", label: "Reset", icon: faUndo, color: "bg-blue-600" },
    ],
  };

  const items = BUTTONS[activeTab] || [];

  return (
    <div className="flex flex-wrap items-center justify-end gap-1 lg:gap-2">
      {items.map((btn) => (
        <button
          key={btn.id}
          type="button"
          onClick={click(btn.id)}
          disabled={busy}
          className={`flex items-center justify-center rounded-md px-3 py-2 text-xs font-medium text-white transition-colors duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 ${btn.color}`}
        >
          {busy ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={btn.icon} />}
          <span className="ml-2 hidden lg:block">{btn.label}</span>
        </button>
      ))}

      {/* Help dropdown (optional) */}
      {(help?.pdfLink || help?.videoLink) && (
        <div className="relative" ref={guideRef}>
          <button
            type="button"
            onClick={() => setOpenGuide((v) => !v)}
            className="flex items-center justify-center rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:opacity-90"
          >
            <FontAwesomeIcon icon={faInfoCircle} />
            <span className="ml-2 hidden lg:block">Guide</span>
          </button>
          {openGuide && (
            <div className="absolute right-0 z-50 mt-2 w-40 rounded-md bg-white shadow-lg ring-1 ring-black ring-opacity-5 dark:bg-gray-700 dark:ring-gray-600">
              {help.pdfLink && (
                <button
                  type="button"
                  onClick={() => {
                    window.open(help.pdfLink, "_blank");
                    setOpenGuide(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-600"
                >
                  <FontAwesomeIcon icon={faFilePdf} className="mr-2" />
                  PDF Guide
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
