import { createContext, useContext, type ReactNode } from "react";

/**
 * UI language mode for Thekka Sathi Pro.
 * - "np" (default): नेपाली सहज मोड — everyday Nepali labels with the short
 *   English PPMO code kept alongside (e.g. "चलिरहेका सरकारी ठेक्का (ELI-3)").
 * - "en": plain English UI.
 *
 * CRITICAL PRINT RULE: this context only affects on-screen UI. Printable
 * Section IV forms (printForms.tsx) and e-GP submission documents NEVER
 * consume it — they always print in standard PPMO Official English.
 */
export type UiLang = "np" | "en";

const LangContext = createContext<UiLang>("np");

export function LangProvider({ lang, children }: { lang: UiLang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useUiLang(): UiLang {
  return useContext(LangContext);
}

/** Pick the Nepali (default) or English label for the active UI mode. */
export function bi(lang: UiLang, np: string, en: string): string {
  return lang === "np" ? np : en;
}

/**
 * Exact plain-Nepali helper strings (सरल नेपाली अर्थ) shown under complex
 * EQC input sections in the Master Vault and the EQC calculator.
 */
export const EQC_HELPERS = {
  aactNp: "पछिल्लो १० वर्षमध्ये सबैभन्दा बढी कारोबार भएका ३ वर्षको VAT बाहेकको औसत रकम (राष्ट्र बैंकको सूचकांकले समायोजन हुने) ।",
  aactEn: "Average of the best 3 turnover years (excl. VAT) out of the last 10 years, adjusted by the NRB index.",
  liquidNp: "बैंक खातामा रहेको नगद मौज्दात + बैंकले यो ठेक्काको लागि दिने ऋण सीमा (Credit Line) ।",
  liquidEn: "Cash balance in the bank account + the credit line the bank will give for this tender.",
  unencumberedNp: "बैंक वा अन्यत्र धितो नराखिएको (फुकुवा) घरजग्गा वा स्थिर सम्पत्ति ।",
  unencumberedEn: "House/land or fixed assets not pledged with a bank or anywhere else (free from encumbrance).",
  bidCapacityNp: "तपाईंको कम्पनीले एकैपटक कति रकमसम्मको नयाँ ठेक्का लिन सक्छ भन्ने क्षमता ((५ × A) - B) ।",
  bidCapacityEn: "How much new work your company can take at once ((5 × A) - B).",
  runningNp: "२०७८/१२/०३ पछि सम्झौता भएका र कार्यस्वीकृति (Rule 117) नभएको ५ वटा भन्दा कम सरकारी ठेक्का मात्र हुनुपर्छ ।",
  runningEn: "Fewer than 5 government contracts signed after 2078/12/03 without Rule 117 approval.",
} as const;

/** Subtle reassuring helper line under a technical EQC input section. */
export function HelperText({ np, en }: { np: string; en: string }) {
  const lang = useUiLang();
  return <p className="text-xs text-slate-600">{lang === "np" ? np : en}</p>;
}
