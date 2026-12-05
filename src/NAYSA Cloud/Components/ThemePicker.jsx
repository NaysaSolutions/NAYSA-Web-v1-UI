import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Palette } from "lucide-react";
import { useAuth } from "@/NAYSA Cloud/Authentication/AuthContext.jsx";
import {
  NAYSA_THEMES,
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEY,
  applyTheme,
  broadcastThemeChange,
  getStoredThemeId,
  resolveTheme,
  saveUserTheme,
} from "@/NAYSA Cloud/Global/themes.js";

const CATEGORIES = ["All", "Classic", "Dark", "Pastel"];

export default function ThemePicker({
  buttonClassName = "",
  align = "right",
  iconSize = 16,
}) {
  const { user } = useAuth();
  const [activeThemeId, setActiveThemeId] = useState(() => getStoredThemeId());
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("All");
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

  const userCode = user?.USER_CODE || user?.AUTH_USER_CODE || "";
  const activeTheme = useMemo(() => resolveTheme(activeThemeId), [activeThemeId]);

  const filteredThemes = useMemo(() => {
    if (category === "All") return NAYSA_THEMES;
    return NAYSA_THEMES.filter((t) => t.category === category);
  }, [category]);

  useEffect(() => {
    const onThemeChange = (event) => {
      if (event.type === "storage" && event.key !== THEME_STORAGE_KEY) return;
      const nextId =
        event.type === "storage" ? event.newValue : event.detail?.theme;
      if (nextId) {
        const resolved = applyTheme(nextId);
        setActiveThemeId(resolved.id);
      }
    };

    window.addEventListener(THEME_CHANGE_EVENT, onThemeChange);
    window.addEventListener("storage", onThemeChange);
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange);
      window.removeEventListener("storage", onThemeChange);
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const panelWidth = 316;
      const panelHeight = 360;
      const rawLeft = align === "left" ? rect.left : rect.right - panelWidth;
      const left = Math.max(8, Math.min(rawLeft, window.innerWidth - panelWidth - 8));
      const fitsBelow = rect.bottom + 8 + panelHeight <= window.innerHeight;
      const top = fitsBelow
        ? rect.bottom + 8
        : Math.max(8, rect.top - panelHeight - 8);
      setCoords({ top, left });
    };

    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };

    const onMouseDown = (event) => {
      if (
        triggerRef.current?.contains(event.target) ||
        popoverRef.current?.contains(event.target)
      ) {
        return;
      }
      setOpen(false);
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onMouseDown);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onMouseDown);
    };
  }, [open, align]);

  const handleSelectTheme = (themeId) => {
    const resolved = applyTheme(themeId);
    setActiveThemeId(resolved.id);
    broadcastThemeChange(resolved.id);
    if (userCode) {
      saveUserTheme(userCode, resolved.id);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={`Theme: ${activeTheme.name}`}
        aria-label={`Select theme (current: ${activeTheme.name})`}
        aria-expanded={open}
        className={buttonClassName}
      >
        <Palette size={iconSize} aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Theme selector"
            style={{ top: coords.top, left: coords.left }}
            className="fixed z-[10060] w-[316px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl ring-1 ring-slate-900/5 dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Palette className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Appearance
                </span>
              </div>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {activeTheme.name}
              </span>
            </div>

            <div className="flex items-center gap-1 border-b border-slate-100 px-3 py-2 dark:border-slate-800">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    category === cat
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid max-h-[264px] grid-cols-2 gap-2 overflow-y-auto p-3">
              {filteredThemes.map((theme) => {
                const isSelected = theme.id === activeTheme.id;
                const [bg, card, accent] = theme.swatches;

                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => handleSelectTheme(theme.id)}
                    className={`group flex flex-col gap-1.5 rounded-xl border p-2 text-left transition ${
                      isSelected
                        ? "border-blue-500 bg-blue-50/50 ring-1 ring-blue-500/30 dark:border-blue-400 dark:bg-blue-950/40"
                        : "border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700/80 dark:hover:border-slate-600 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <div
                      data-theme-swatch="true"
                      className="flex h-7 w-full items-center gap-1 overflow-hidden rounded-md border border-black/10 p-1"
                      style={{ backgroundColor: bg }}
                    >
                      <span
                        className="h-full w-3 rounded-sm border border-black/5"
                        style={{ backgroundColor: card }}
                      />
                      <span
                        className="flex-1 h-full rounded-sm border border-black/5"
                        style={{ backgroundColor: card }}
                      />
                      <span
                        className="h-full w-4 rounded-sm"
                        style={{ backgroundColor: accent }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[11px] font-medium text-slate-700 dark:text-slate-200">
                        {theme.name}
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
