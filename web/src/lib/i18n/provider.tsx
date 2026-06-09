"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { dicts, type Dict, type Locale, type TKey } from "./dict";

type I18nValue = {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: TKey) => string;
  dir: "ltr" | "rtl";
};

const I18nCtx = createContext<I18nValue | null>(null);
const COOKIE_KEY = "lang";

function applyDir(locale: Locale) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
}

export function I18nProvider({
  initialLocale = "ar",
  children,
}: {
  initialLocale?: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = useCallback((l: Locale) => {
    document.cookie = `${COOKIE_KEY}=${l}; path=/; max-age=31536000; samesite=lax`;
    applyDir(l);
    setLocaleState(l);
  }, []);

  useEffect(() => {
    applyDir(locale);
  }, [locale]);

  const value = useMemo<I18nValue>(() => {
    const dict: Dict = dicts[locale] || dicts.en;
    return {
      locale,
      setLocale,
      t: (k: TKey) => dict[k] || dicts.en[k] || k,
      dir: locale === "ar" ? "rtl" : "ltr",
    };
  }, [locale, setLocale]);

  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nCtx);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
