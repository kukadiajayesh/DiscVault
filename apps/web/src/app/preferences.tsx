import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { setFormatPreferences } from "../ui/format.js";

/** §8 screen 9 "Preferences": simple client-only settings, persisted in localStorage. */
export interface Preferences {
  sizeUnits: "decimal" | "binary";
  dateFormat: "iso" | "us" | "long";
  defaultSearchScope: "Files" | "Folders" | "Both";
  showDriveLetter: boolean;
  liteMode: boolean;
  localOnly: boolean;
  wifiOnly: boolean;
}

const DEFAULTS: Preferences = {
  sizeUnits: "decimal",
  dateFormat: "iso",
  defaultSearchScope: "Files",
  showDriveLetter: false,
  liteMode: false,
  localOnly: false,
  wifiOnly: true,
};

const STORAGE_KEY = "discvault:preferences";

/** Keeps only stored values whose type matches the default's, so a corrupt entry can't leak through. */
function readInitial(): Preferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const stored = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const prefs: Record<string, unknown> = { ...DEFAULTS };
    for (const key of Object.keys(DEFAULTS) as (keyof Preferences)[]) {
      if (typeof stored[key] === typeof DEFAULTS[key]) prefs[key] = stored[key];
    }
    const result = prefs as unknown as Preferences;
    if (!["decimal", "binary"].includes(result.sizeUnits)) result.sizeUnits = DEFAULTS.sizeUnits;
    if (!["iso", "us", "long"].includes(result.dateFormat)) result.dateFormat = DEFAULTS.dateFormat;
    if (!["Files", "Folders", "Both"].includes(result.defaultSearchScope)) result.defaultSearchScope = DEFAULTS.defaultSearchScope;
    return result;
  } catch {
    return DEFAULTS;
  }
}

interface PreferencesContextValue {
  prefs: Preferences;
  setPref: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Preferences>(readInitial);
  // Synchronously, before children render, so the formatters already use the current units/format.
  setFormatPreferences(prefs);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Preference just won't persist across reloads.
    }
  }, [prefs]);

  const setPref = useCallback(<K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    setPrefs((p) => ({ ...p, [key]: value }));
  }, []);

  const value = useMemo(() => ({ prefs, setPref }), [prefs, setPref]);
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error("usePreferences must be used inside PreferencesProvider");
  return ctx;
}
