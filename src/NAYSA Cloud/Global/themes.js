import { apiClient } from "@/NAYSA Cloud/Configuration/BaseURL.jsx";

export const THEME_STORAGE_KEY = "theme";
export const THEME_CHANGE_EVENT = "naysa-theme-change";

export const NAYSA_THEMES = [
  // Classic / Neutral
  {
    id: "light",
    name: "Original",
    category: "Classic",
    isDark: false,
    swatches: ["#f8fafc", "#ffffff", "#2563eb"],
  },
  {
    id: "soft-gray",
    name: "Soft Gray",
    category: "Classic",
    isDark: false,
    swatches: ["#e8ecf1", "#f8fafc", "#3b82f6"],
  },
  {
    id: "warm-light",
    name: "Warm Light",
    category: "Classic",
    isDark: false,
    swatches: ["#f5eddd", "#fdfaf4", "#b45309"],
  },

  // Dark
  {
    id: "dark",
    name: "Dark",
    category: "Dark",
    isDark: true,
    swatches: ["#0f172a", "#1e293b", "#3b82f6"],
  },
  {
    id: "midnight-blue",
    name: "Midnight Blue",
    category: "Dark",
    isDark: true,
    swatches: ["#0b1426", "#13223d", "#38bdf8"],
  },
  {
    id: "nord-dark",
    name: "Nord Dark",
    category: "Dark",
    isDark: true,
    swatches: ["#1b222d", "#242d3b", "#60a5fa"],
  },
  {
    id: "forest-dark",
    name: "Forest Dark",
    category: "Dark",
    isDark: true,
    swatches: ["#0d1915", "#142620", "#10b981"],
  },
  {
    id: "royal-indigo",
    name: "Royal Indigo",
    category: "Dark",
    isDark: true,
    swatches: ["#131126", "#1d1a38", "#6366f1"],
  },

  // Pastel / Tinted (mirrored from NAYSA Financials V10)
  {
    id: "ocean-blue",
    name: "Ocean Blue",
    category: "Pastel",
    isDark: false,
    swatches: ["#e7f0f8", "#f6fafe", "#0284c7"],
  },
  {
    id: "sage-green",
    name: "Sage Green",
    category: "Pastel",
    isDark: false,
    swatches: ["#eaf2e9", "#f7fbf6", "#15803d"],
  },
  {
    id: "lavender-mist",
    name: "Lavender Mist",
    category: "Pastel",
    isDark: false,
    swatches: ["#efeaf7", "#faf8fe", "#7c3aed"],
  },
  {
    id: "rose-blush",
    name: "Rose Blush",
    category: "Pastel",
    isDark: false,
    swatches: ["#f9ebef", "#fef8fa", "#e11d48"],
  },
  {
    id: "mint-lavender",
    name: "Mint Lavender",
    category: "Pastel",
    isDark: false,
    swatches: ["#e4f6ee", "#f5fcf9", "#0d9488"],
  },
  {
    id: "peach-lagoon",
    name: "Peach Lagoon",
    category: "Pastel",
    isDark: false,
    swatches: ["#ffecdc", "#fffaf5", "#ea580c"],
  },
  {
    id: "aqua-splash-2027",
    name: "2027 Aqua Splash",
    category: "Pastel",
    isDark: false,
    swatches: ["#d8f9f7", "#f2fefd", "#0891b2"],
  },
];

const THEME_MAP = new Map(NAYSA_THEMES.map((t) => [t.id, t]));

export function resolveTheme(themeId) {
  const key = String(themeId || "").trim().toLowerCase();
  return THEME_MAP.get(key) || THEME_MAP.get("light");
}

export function getStoredThemeId() {
  try {
    return resolveTheme(localStorage.getItem(THEME_STORAGE_KEY)).id;
  } catch {
    return "light";
  }
}

export function applyTheme(themeId) {
  const theme = resolveTheme(themeId);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = theme.id;
    document.documentElement.classList.toggle("dark", theme.isDark);
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme.id);
  } catch {
    // Ignore storage quota errors
  }
  return theme;
}

export function broadcastThemeChange(themeId) {
  const theme = resolveTheme(themeId);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(THEME_CHANGE_EVENT, {
        detail: { theme: theme.id, isDark: theme.isDark },
      })
    );
  }
}

export async function fetchUserTheme(userCode) {
  if (!userCode) return { ok: false, theme: null };
  try {
    const { data } = await apiClient.get("/user/theme", {
      params: { USER_CODE: userCode },
    });
    const serverTheme = data?.data?.theme;
    // If user has no saved theme in DB (null/empty), explicitly default to Original ("light")
    return {
      ok: true,
      theme: serverTheme ? resolveTheme(serverTheme).id : "light",
    };
  } catch {
    return { ok: false, theme: null };
  }
}

export async function saveUserTheme(userCode, themeId) {
  if (!userCode) return;
  const resolved = resolveTheme(themeId).id;
  try {
    await apiClient.post("/user/theme", {
      userCode,
      theme: resolved,
    });
  } catch {
    // Keep localStorage theme active even if network save fails temporarily
  }
}
