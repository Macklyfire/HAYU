import { useState, useEffect } from "react";

export type UiLang = "en" | "np";

let currentLang: UiLang = "en";
const listeners = new Set<(lang: UiLang) => void>();

export function setUiLang(lang: UiLang) {
  currentLang = lang;
  listeners.forEach((l) => l(lang));
}

export function useUiLang(): UiLang {
  const [lang, setLang] = useState<UiLang>(currentLang);
  useEffect(() => {
    listeners.add(setLang);
    return () => {
      listeners.delete(setLang);
    };
  }, []);
  return lang;
}
