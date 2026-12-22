import { amountInWords, fmt, parseMoney } from "./types";

/** Official Nepali Contractor Application Generator — template registry.
 * All 12 contractor applications live here as pure data + body builders.
 * The UI (TabsNepaliApplications.tsx) supplies the auto-filled variables
 * (employer, project, contract ID, firm details from contractor_profiles)
 * plus the template-specific editable fields, and the builders render the
 * formal Nepali body text. `buildApplicationPrintHtml` produces the
 * standalone clean-A4 print document (Noto Sans Devanagari).
 */

export type SalutationId = "chief" | "office-head";

export const SALUTATIONS: { id: SalutationId; label: string; hintNp: string; hintEn: string }[] = [
  {
    id: "chief",
    label: "श्री प्रमुख प्रशासकीय अधिकृत ज्यू",
    hintNp: "नगरपालिका / गाउँपालिकाका लागि (पूर्वनिर्धारित)",
    hintEn: "Municipalities / Rural Municipalities (default)",
  },
  {
    id: "office-head",
    label: "श्री कार्यालय प्रमुख ज्यू",
    hintNp: "डिभिजन कार्यालय, सडक, सिँचाइ, संघीय/प्रदेश कार्यालयका लागि",
    hintEn: "Division Offices, Roads, Irrigation, Federal/Provincial Offices",
  },
];

export type Vars = Record<string, string>;

export interface AppFieldDef {
  key: string;
  labelNp: string;
  labelEn: string;
  placeholder?: string;
  kind: "text" | "textarea" | "select";
  options?: string[];
  defaultValue?: string;
  /** Show the auto Nepali amount-in-words hint under this field. */
  amount?: boolean;
}

export type AppTemplateId =
  | "agreement"
  | "running-bill"
  | "final-bill"
  | "mobilization-advance"
  | "rate-submission"
  | "bid-bond-release"
  | "retention-release"
  | "retention-guarantee"
  | "retention-payment"
  | "time-extension"
  | "completion-certificate"
  | "experience-certificate";

export interface AppTemplate {
  id: AppTemplateId;
  titleNp: string;
  titleEn: string;
  fields: AppFieldDef[];
  subject: (v: Vars) => string;
  body: (v: Vars) => string;
}

/** Clean blank line used instead of raw placeholders in the letter body. */
const BLANK = "________________";

function val(v: string | undefined): string {
  const t = (v || "").trim();
  return t ? t : BLANK;
}

function amt(v: string | undefined): string {
  const t = (v || "").trim();
  return t ? fmt(parseMoney(t)) : BLANK;
}

/** Auto Nepali words for a numeric amount field ("" → शून्य रुपैयाँ मात्र). */
export function amountWordsFor(fields: Vars, key: string): string {
  return amountInWords(fields[key] || "");
}

/** Bill no options for running/final bill applications. */
export const BILL_NO_OPTIONS = [
  "पहिलो",
  "दोस्रो",
  "तेस्रो",
  "चौथो",
  "पाँचौं",
  "छैटौं",
  "सातौं",
  "आठौं",
];

/** ── 12 application templates ─────────────────────────────────────── */

export const APPLICATION_TEMPLATES: AppTemplate[] = [
  {
    id: "agreement",
    titleNp: "सम्झौता सम्बन्धमा",
    titleEn: "Contract Agreement Request",
    fields: [
      { key: "letterNo", labelNp: "कार्यालय पत्र च.नं.", labelEn: "Office Letter No. (च.नं.)", placeholder: "जस्तै १२३४", kind: "text" },
      { key: "letterRef", labelNp: "प.सं.", labelEn: "Ref. No. (प.सं.)", placeholder: "जस्तै ०५६/०८२/८३", kind: "text" },
      { key: "letterDate", labelNp: "पत्र मिति", labelEn: "Letter Date", placeholder: "२०८२/०९/१०", kind: "text" },
      { key: "bankName", labelNp: "बैंकको नाम (कार्यसम्पादन जमानत)", labelEn: "Bank Name (Performance Guarantee)", placeholder: "जस्तै Nabil Bank Ltd.", kind: "text" },
      { key: "bgNo", labelNp: "बैंक ग्यारेन्टी नं.", labelEn: "Bank Guarantee No.", placeholder: "जस्तै BG-2025-00123", kind: "text" },
      { key: "bgAmount", labelNp: "कार्यसम्पादन जमानत रकम (रु.)", labelEn: "Performance Guarantee Amount (NRs.)", placeholder: "जस्तै 1500000", kind: "text", amount: true },
    ],
    subject: (v) => `${val(v.projectName)} निर्माण कार्यको सम्झौता सम्बन्धमा।`,
    body: (v) =>
      [
        `यस कार्यालयको च.नं. ${val(v.letterNo)}, प.सं. ${val(v.letterRef)}, मिति ${val(v.letterDate)} को पत्रानुसार आ.व. ${val(v.fiscalYear)} मा प्रकाशित बोलपत्र सूचना बमोजिम ${val(v.projectName)} (Contract ID: ${val(v.contractId)}) निर्माण कार्यको लागि यस फर्मलाई छनोट गरिएकोमा हार्दिक धन्यवाद व्यक्त गर्दछौं।`,
        `उक्त कार्यको सम्झौता गर्न यस फर्म तयार रहेको व्यहोरा अनुरोध गर्दछौं। सम्झौताको लागि आवश्यक ${val(v.bankName)} बाट जारी गरिएको कार्यसम्पादन जमानत (Performance Bank Guarantee) नं. ${val(v.bgNo)}, रकम रु. ${amt(v.bgAmount)} (${val(v.bgAmountWords)}) यसै निवेदन साथ संलग्न गरिएको छ।`,
        `तसर्थ, उक्त कार्यको सम्झौता गरी कार्यादेश प्रदान गरिदिनुहुन सादर अनुरोध गर्दछौं।`,
      ].join("\n\n"),
  },
  {
    id: "running-bill",
    titleNp: "रनिङ बिल भुक्तानी सम्बन्धमा",
    titleEn: "Running Bill Payment",
    fields: [
      { key: "billNo", labelNp: "रनिङ बिल नं.", labelEn: "Running Bill No.", kind: "select", options: BILL_NO_OPTIONS, defaultValue: "पहिलो" },
      { key: "agreementDate", labelNp: "सम्झौता मिति", labelEn: "Agreement Date", placeholder: "२०८२/०९/१५", kind: "text" },
      { key: "agreementFy", labelNp: "सम्झौता आर्थिक वर्ष", labelEn: "Agreement Fiscal Year", placeholder: "२०८२/८३", kind: "text" },
      { key: "completedWork", labelNp: "सम्पन्न कार्यको विवरण", labelEn: "Completed Work Description", placeholder: "जस्तै: माटो खन्ने कार्य ८०%, ग्राभेल बिछ्याउने कार्य ६०% सम्पन्न भएको", kind: "textarea" },
    ],
    subject: (v) => `${val(v.projectName)} निर्माण कार्यको ${val(v.billNo)} रनिङ बिल भुक्तानी सम्बन्धमा।`,
    body: (v) =>
      [
        `यस कार्यालय र यस फर्मबीच मिति ${val(v.agreementDate)} मा आ.व. ${val(v.agreementFy)} को लागि भएको सम्झौता बमोजिम ${val(v.projectName)} (Contract ID: ${val(v.contractId)}) निर्माण कार्य सञ्चालन भइरहेको छ।`,
        `हालसम्म ${val(v.completedWork)} कार्य सम्पन्न भइसकेको छ। सम्पन्न कार्यको विवरण, नापजाँच (Measurement) तथा कार्य सम्पन्न भएको प्रमाणका रूपमा कार्यस्थलका तस्बिरहरू र प्रयोगशाला परीक्षण प्रतिवेदन (Lab Reports) यसै निवेदन साथ संलग्न गरिएको छ।`,
        `तसर्थ, सम्पन्न कार्यको ${val(v.billNo)} रनिङ बिल तयार गरी भुक्तानी गरिदिनुहुन सादर अनुरोध गर्दछौं।`,
      ].join("\n\n"),
  },
  {
    id: "final-bill",
    titleNp: "फाइनल बिल भुक्तानी सम्बन्धमा",
    titleEn: "Final Bill Payment",
    fields: [
      { key: "agreementDate", labelNp: "सम्झौता मिति", labelEn: "Agreement Date", placeholder: "२०८२/०९/१५", kind: "text" },
      { key: "agreementFy", labelNp: "सम्झौता आर्थिक वर्ष", labelEn: "Agreement Fiscal Year", placeholder: "२०८२/८३", kind: "text" },
    ],
    subject: (v) => `${val(v.projectName)} निर्माण कार्यको फाइनल बिल भुक्तानी सम्बन्धमा।`,
    body: (v) =>
      [
        `यस कार्यालय र यस फर्मबीच मिति ${val(v.agreementDate)} मा आ.व. ${val(v.agreementFy)} को लागि भएको सम्झौता बमोजिम ${val(v.projectName)} (Contract ID: ${val(v.contractId)}) निर्माण कार्य सम्पन्न भएको छ।`,
        `सम्पन्न कार्यको विवरण, नापजाँच (Measurement) तथा कार्य सम्पन्न भएको प्रमाणका रूपमा कार्यस्थलका तस्बिरहरू र प्रयोगशाला परीक्षण प्रतिवेदन (Lab Reports) यसै निवेदन साथ संलग्न गरिएको छ।`,
        `तसर्थ, उक्त कार्यको फाइनल बिल तयार गरी भुक्तानी गरिदिनुहुन सादर अनुरोध गर्दछौं।`,
      ].join("\n\n"),
  },
  {
    id: "mobilization-advance",
    titleNp: "पेस्की रकम (Mobilization Advance) सम्बन्धमा",
    titleEn: "Mobilization Advance",
    fields: [
      { key: "agreementDate", labelNp: "सम्झौता मिति", labelEn: "Agreement Date", placeholder: "२०८२/०९/१५", kind: "text" },
    ],
    subject: (v) => `${val(v.projectName)} निर्माण कार्यको पेस्की रकम (Mobilization Advance) सम्बन्धमा।`,
    body: (v) =>
      [
        `यस कार्यालय र यस फर्मबीच मिति ${val(v.agreementDate)} मा भएको सम्झौता बमोजिम ${val(v.projectName)} (Contract ID: ${val(v.contractId)}) निर्माण कार्यको लागि पेस्की रकम (Mobilization Advance) उपलब्ध गराइदिनुहुन अनुरोध गर्दछौं।`,
        `कार्यस्थल सफाइ (Site Clearance) सम्पन्न भइसकेको छ भने निर्माण कार्यको लागि आवश्यक बीमा (Insurance) गरिएको छ। कार्यस्थलका तस्बिरहरू र बीमा पोलिसी (Insurance Policy) यसै निवेदन साथ संलग्न गरिएको छ।`,
        `तसर्थ, सम्झौता शर्त बमोजिम पेस्की रकम भुक्तानी गरिदिनुहुन सादर अनुरोध गर्दछौं।`,
      ].join("\n\n"),
  },
  {
    id: "rate-submission",
    titleNp: "दररेट पेस सम्बन्धमा",
    titleEn: "Rate Submission for New/Variation Work",
    fields: [
      { key: "letterNo", labelNp: "कार्यालय पत्र च.नं.", labelEn: "Office Letter No. (च.नं.)", placeholder: "जस्तै १२३४", kind: "text" },
      { key: "letterRef", labelNp: "प.सं.", labelEn: "Ref. No. (प.सं.)", placeholder: "जस्तै ०५६/०८२/८३", kind: "text" },
      { key: "letterDate", labelNp: "पत्र मिति", labelEn: "Letter Date", placeholder: "२०८२/०९/१०", kind: "text" },
      { key: "workItem", labelNp: "कार्य / भेरिएसन आइटम", labelEn: "Work / Variation Item", placeholder: "जस्तै: अतिरिक्त RCC ड्रेन निर्माण कार्य", kind: "text" },
      { key: "rateDetail", labelNp: "दररेट विवरण", labelEn: "Rate Detail", placeholder: "जस्तै: प्रति घनमिटर रु. १२,५००/- का दरले", kind: "textarea" },
    ],
    subject: (v) => `${val(v.projectName)} निर्माण कार्यमा नयाँ/भेरिएसन कार्यको दररेट पेस सम्बन्धमा।`,
    body: (v) =>
      [
        `यस कार्यालयको च.नं. ${val(v.letterNo)}, प.सं. ${val(v.letterRef)}, मिति ${val(v.letterDate)} को पत्रानुसार आ.व. ${val(v.fiscalYear)} मा ${val(v.projectName)} (Contract ID: ${val(v.contractId)}) निर्माण कार्यमा ${val(v.workItem)} कार्य गर्नुपर्ने भएकोले उक्त कार्यको दररेट पेस गर्न अनुरोध गरिएकोमा,`,
        `यस फर्मले उक्त कार्यको लागि देहाय बमोजिम दररेट पेस गरेको छ: ${val(v.rateDetail)}`,
        `तसर्थ, पेस गरिएको दररेट स्वीकृत गरी कार्य अगाडि बढाउन अनुमति प्रदान गरिदिनुहुन सादर अनुरोध गर्दछौं।`,
      ].join("\n\n"),
  },
  {
    id: "bid-bond-release",
    titleNp: "धरौती (Bid Bond) फुकुवा सम्बन्धमा",
    titleEn: "Bid Bond Release",
    fields: [
      { key: "bankName", labelNp: "बैंकको नाम (धरौटी जारी गर्ने)", labelEn: "Bank Name (Issuing Bank)", placeholder: "जस्तै Nabil Bank Ltd.", kind: "text" },
      { key: "bondNo", labelNp: "धरौती नं.", labelEn: "Bid Bond No.", placeholder: "जस्तै BB-2025-00456", kind: "text" },
      { key: "bondAmount", labelNp: "धरौति रकम (रु.)", labelEn: "Bid Bond Amount (NRs.)", placeholder: "जस्तै 500000", kind: "text", amount: true },
      { key: "releaseBankName", labelNp: "फुकुवा रकम प्राप्त गर्ने बैंक", labelEn: "Release Bank Name", placeholder: "जस्तै Nabil Bank Ltd., शाखा कार्यालय", kind: "text" },
    ],
    subject: (v) => `${val(v.projectName)} निर्माण कार्यको धरौती (Bid Bond) फुकुवा सम्बन्धमा।`,
    body: (v) =>
      [
        `यस फर्मले आ.व. ${val(v.fiscalYear)} मा प्रकाशित ${val(v.projectName)} (Contract ID: ${val(v.contractId)}) निर्माण कार्यको बोलपत्रमा भाग लिँदा ${val(v.bankName)} बाट जारी गरिएको धरौती (Bid Bond) नं. ${val(v.bondNo)}, रकम रु. ${amt(v.bondAmount)} (${val(v.bondAmountWords)}) पेस गरेको थियो।`,
        `हाल उक्त बोलपत्रको प्रक्रिया सम्पन्न भइसकेकोले उक्त धरौती फुकुवा गरी ${val(v.releaseBankName)} मार्फत फिर्ता गरिदिनुहुन अनुरोध गर्दछौं।`,
        `तसर्थ, उक्त धरौती फुकुवा गरिदिनुहुन सादर अनुरोध गर्दछौं।`,
      ].join("\n\n"),
  },
  {
    id: "retention-release",
    titleNp: "रिटेन्सन (Retention) फुकुवा सम्बन्धमा",
    titleEn: "Retention Release",
    fields: [
      { key: "dlpEndDate", labelNp: "त्रुटि सच्याउने समय समाप्त मिति (DLP)", labelEn: "Defect Liability Period End Date", placeholder: "२०८३/०९/१५", kind: "text" },
    ],
    subject: (v) => `${val(v.projectName)} निर्माण कार्यको रिटेन्सन (Retention) फुकुवा सम्बन्धमा।`,
    body: (v) =>
      [
        `यस कार्यालय र यस फर्मबीच भएको सम्झौता बमोजिम ${val(v.projectName)} (Contract ID: ${val(v.contractId)}) निर्माण कार्य सम्पन्न भई कार्य सम्पन्न प्रमाणपत्र प्राप्त भएको छ।`,
        `उक्त कार्यको त्रुटि सच्याउने समय (Defect Liability Period) मिति ${val(v.dlpEndDate)} मा समाप्त भइसकेको छ र सो अवधिमा कुनै त्रुटि नदेखिएको व्यहोरा अनुरोध गर्दछौं।`,
        `तसर्थ, रोक्का राखिएको रिटेन्सन रकम फुकुवा गरिदिनुहुन सादर अनुरोध गर्दछौं।`,
      ].join("\n\n"),
  },
  {
    id: "retention-guarantee",
    titleNp: "रिटेन्सन (Retention) ग्यारेन्टी पत्र बनाइदिने सम्बन्धमा",
    titleEn: "Retention Guarantee Letter",
    fields: [
      { key: "dlpEndDate", labelNp: "त्रुटि सच्याउने समय समाप्त मिति (DLP)", labelEn: "Defect Liability Period End Date", placeholder: "२०८३/०९/१५", kind: "text" },
      { key: "bankName", labelNp: "बैंकको नाम (ग्यारेन्टी पत्र जारी गर्ने)", labelEn: "Bank Name (Guarantee Issuing Bank)", placeholder: "जस्तै Nabil Bank Ltd.", kind: "text" },
    ],
    subject: (v) => `${val(v.projectName)} निर्माण कार्यको रिटेन्सन (Retention) ग्यारेन्टी पत्र बनाइदिने सम्बन्धमा।`,
    body: (v) =>
      [
        `यस कार्यालय र यस फर्मबीच भएको सम्झौता बमोजिम ${val(v.projectName)} (Contract ID: ${val(v.contractId)}) निर्माण कार्य सम्पन्न भई कार्य सम्पन्न प्रमाणपत्र प्राप्त भएको छ।`,
        `उक्त कार्यको त्रुटि सच्याउने समय (Defect Liability Period) मिति ${val(v.dlpEndDate)} मा समाप्त हुने भएकोले, रोक्का राखिएको रिटेन्सन रकमको सट्टामा ${val(v.bankName)} बाट रिटेन्सन ग्यारेन्टी पत्र जारी गर्न अनुमति प्रदान गरिदिनुहुन अनुरोध गर्दछौं।`,
        `तसर्थ, ${val(v.bankName)} लाई रिटेन्सन ग्यारेन्टी पत्र जारी गर्न निर्देशन/अनुमति प्रदान गरिदिनुहुन सादर अनुरोध गर्दछौं।`,
      ].join("\n\n"),
  },
  {
    id: "retention-payment",
    titleNp: "रिटेन्सन (Retention) रकम भुक्तानी सम्बन्धमा",
    titleEn: "Retention Amount Payment",
    fields: [
      { key: "dlpEndDate", labelNp: "त्रुटि सच्याउने समय समाप्त मिति (DLP)", labelEn: "Defect Liability Period End Date", placeholder: "२०८३/०९/१५", kind: "text" },
      { key: "bankName", labelNp: "बैंकको नाम", labelEn: "Bank Name", placeholder: "जस्तै Nabil Bank Ltd.", kind: "text" },
      { key: "bgNo", labelNp: "बैंक ग्यारेन्टी नं.", labelEn: "Bank Guarantee No.", placeholder: "जस्तै BG-2025-00789", kind: "text" },
      { key: "bgAmount", labelNp: "बैंक ग्यारेन्टी रकम (रु.)", labelEn: "Bank Guarantee Amount (NRs.)", placeholder: "जस्तै 750000", kind: "text", amount: true },
    ],
    subject: (v) => `${val(v.projectName)} निर्माण कार्यको रिटेन्सन (Retention) रकम भुक्तानी सम्बन्धमा।`,
    body: (v) =>
      [
        `यस कार्यालय र यस फर्मबीच भएको सम्झौता बमोजिम ${val(v.projectName)} (Contract ID: ${val(v.contractId)}) निर्माण कार्य सम्पन्न भई कार्य सम्पन्न प्रमाणपत्र प्राप्त भएको छ।`,
        `उक्त कार्यको त्रुटि सच्याउने समय (Defect Liability Period) मिति ${val(v.dlpEndDate)} मा समाप्त भइसकेको छ। यस फर्मले ${val(v.bankName)} बाट जारी गरिएको बैंक ग्यारेन्टी नं. ${val(v.bgNo)}, रकम रु. ${amt(v.bgAmount)} (${val(v.bgAmountWords)}) पेस गरेको छ।`,
        `तसर्थ, उक्त बैंक ग्यारेन्टी स्वीकार गरी रोक्का राखिएको रिटेन्सन रकम भुक्तानी गरिदिनुहुन सादर अनुरोध गर्दछौं।`,
      ].join("\n\n"),
  },
  {
    id: "time-extension",
    titleNp: "निर्माण कार्यको म्याद थप सम्बन्धमा",
    titleEn: "Time Extension Request",
    fields: [
      { key: "agreementDate", labelNp: "सम्झौता मिति", labelEn: "Agreement Date", placeholder: "२०८२/०९/१५", kind: "text" },
      { key: "originalCompletionDate", labelNp: "मूल कार्य सम्पन्न मिति", labelEn: "Original Completion Date", placeholder: "२०८३/०३/१४", kind: "text", defaultValue: "३ महिना" },
      { key: "extensionDuration", labelNp: "म्याद थप अवधि", labelEn: "Extension Duration", placeholder: "जस्तै ३ महिना", kind: "text", defaultValue: "३ महिना" },
      { key: "reason1", labelNp: "तपसिल १ — कारण", labelEn: "Reason 1", placeholder: "जस्तै: वर्षातका कारण कार्य ढिलो भएको", kind: "textarea" },
      { key: "reason2", labelNp: "तपसिल २ — कारण", labelEn: "Reason 2", placeholder: "जस्तै: निर्माण सामग्री आपूर्तिमा ढिलाइ भएको", kind: "textarea" },
      { key: "reason3", labelNp: "तपसिल ३ — कारण", labelEn: "Reason 3", placeholder: "जस्तै: कार्यस्थलमा जग्गा विवादका कारण कार्य रोकिएको", kind: "textarea" },
    ],
    subject: (v) => `${val(v.projectName)} निर्माण कार्यको म्याद थप सम्बन्धमा।`,
    body: (v) => {
      const reasons = [v.reason1, v.reason2, v.reason3]
        .map((r) => (r || "").trim())
        .filter(Boolean);
      const tapasil = reasons.length
        ? `तपसिल:\\n${reasons.map((r, i) => `${["१", "२", "३", "४", "५"][i] || `${i + 1}`}. ${r}`).join("\\n")}`
        : `तपसिल:\\n१. ${BLANK}\\n२. ${BLANK}\\n३. ${BLANK}`;
      return [
        `यस कार्यालय र यस फर्मबीच मिति ${val(v.agreementDate)} मा भएको सम्झौता बमोजिम ${val(v.projectName)} (Contract ID: ${val(v.contractId)}) निर्माण कार्य ${val(v.originalCompletionDate)} भित्र सम्पन्न गर्नुपर्ने थियो।`,
        `तर देहायका कारणहरूले गर्दा कार्य निर्धारित समयमा सम्पन्न हुन नसकेकोले ${val(v.extensionDuration)} म्याद थप गरिदिनुहुन अनुरोध गर्दछौं:`,
        tapasil,
        `तसर्थ, माथि उल्लेखित कारणहरूका आधारमा ${val(v.extensionDuration)} म्याद थप गरिदिनुहुन सादर अनुरोध गर्दछौं।`,
      ].join("\n\n");
    },
  },
  {
    id: "completion-certificate",
    titleNp: "निर्माण कार्य सम्पन्न प्रमाणपत्र उपलब्ध गराइदिने सम्बन्धमा",
    titleEn: "Work Completion / Experience Certificate",
    fields: [
      { key: "dlpEndDate", labelNp: "त्रुटि सच्याउने समय समाप्त मिति (DLP)", labelEn: "Defect Liability Period Completion Date", placeholder: "२०८३/०९/१५", kind: "text" },
    ],
    subject: (v) => `${val(v.projectName)} निर्माण कार्य सम्पन्न प्रमाणपत्र उपलब्ध गराइदिने सम्बन्धमा।`,
    body: (v) =>
      [
        `यस कार्यालय र यस फर्मबीच भएको सम्झौता बमोजिम ${val(v.projectName)} (Contract ID: ${val(v.contractId)}) निर्माण कार्य सम्पन्न भइसकेको छ।`,
        `उक्त कार्यको त्रुटि सच्याउने समय (Defect Liability Period) मिति ${val(v.dlpEndDate)} मा समाप्त भइसकेको छ।`,
        `तसर्थ, उक्त कार्य सम्पन्न भएको आधिकारिक कार्य सम्पन्न प्रमाणपत्र (Work Completion / Experience Certificate) उपलब्ध गराइदिनुहुन सादर अनुरोध गर्दछौं।`,
      ].join("\n\n"),
  },
  // 12TH TEMPLATE: Work Experience Certificate Request
  {
    id: "experience-certificate",
    titleNp: "निर्माण कार्यको अनुभव प्रमाणपत्र माग निवेदन",
    titleEn: "Work Experience Certificate Request",
    subject: (v) =>
      `${val(v.projectName)} निर्माण कार्यको अनुभव प्रमाणपत्र उपलब्ध गराइदिने सम्बन्धमा।`,
    body: (v) => {
      const agreedDate = val(v.agreementDate);
      const contractId = val(v.contractId);
      const projName = val(v.projectName);
      const firmName = val(v.firmNameEn); // editable firm name

      return [
        `प्रस्तुत विषयमा तहाँ कार्यालय र यस फर्म/कम्पनीबीच मिति ${agreedDate} मा सम्झौता भई कार्यान्वयन गरिएको ${projName} (ठेक्का नं. ${contractId}) अन्तर्गतको निर्माण कार्य सम्पन्न गरी सम्बन्धित कार्यालयमा आवश्यक कागजातहरू पेस गरिएको व्यहोरा अनुरोध गर्दछु।`,
        `उक्त निर्माण कार्य सम्पन्न गरेको अनुभव यस फर्म/कम्पनीको आगामी निर्माण व्यवसायसम्बन्धी बोलपत्र तथा अन्य आवश्यक प्रयोजनमा उपयोग गर्नुपर्ने भएकाले कार्यालयको अभिलेखानुसार आयोजनाको नाम, ठेक्का नम्बर, सम्झौता रकम, सम्पन्न कार्यको मूल्य, कार्य सुरु तथा सम्पन्न मिति र निर्माण कार्यको विवरणसहितको निर्माण कार्यको अनुभव प्रमाणपत्र (Work Experience Certificate) उपलब्ध गराइदिनुहुन अनुरोध गर्दछु।`,
        `धन्यवाद।`,
        ``,
        `हस्ताक्षर:`,
        `नाम:`,
        `पद:`,
        `फर्म/कम्पनीको छाप:`,
      ].join("\n\n");
    },
    fields: [
      { key: "letterNo", labelNp: "कार्यालय पत्र च.नं.", labelEn: "Office Letter No. (च.नं.)", placeholder: "जस्तै १२३४", kind: "text" },
      { key: "letterRef", labelNp: "प.सं.", labelEn: "Ref. No. (प.सं.)", placeholder: "जस्तै ०५६/०८२/८३", kind: "text" },
      { key: "letterDate", labelNp: "पत्र मिति", labelEn: "Letter Date", placeholder: "२०८२/०९/१०", kind: "text" },
      { key: "agreementDate", labelNp: "सम्झौता मिति", labelEn: "Agreement Date", placeholder: "२०८२/०९/१५", kind: "text" },
      { key: "contractId", labelNp: "ठेक्का नं.", labelEn: "Contract No.", placeholder: "जस्तै NCB-01/083-84", kind: "text" },
      { key: "projectName", labelNp: "प्रोजेक्ट नाम", labelEn: "Project Name", placeholder: "जस्तै जल निगम सञ्चालित योजना", kind: "text" },
      { key: "firmNameEn", labelNp: "फर्म/कम्पनीको नाम (English)", labelEn: "Firm/Company Name (English)", placeholder: "जस्तै Contractor Pvt. Ltd.", kind: "text" },
      { key: "firmNameNp", labelNp: "फर्म/कम्पनीको नाम (नेपाली)", labelEn: "Firm/Company Name (Nepali)", placeholder: "जस्तै contracting कम्पनी", kind: "text" },
    ],
  },
];

/** Clean blank line used instead of raw placeholders in the letter body. */

export function getTemplate(id: AppTemplateId): AppTemplate {
  return APPLICATION_TEMPLATES.find((t) => t.id === id) || APPLICATION_TEMPLATES[0];
}

/** Today's date in the Nepali (BS) calendar, Devanagari digits: २०८२/०९/१५. */
export function todayBs(): string {
  try {
    const parts = new Intl.DateTimeFormat("en-u-ca-nepali", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
    const toNp = (s: string) =>
      s
        .split("")
        .map((c) => {
          const idx = "0123456789".indexOf(c);
          return idx >= 0 ? "०१२३४५६७८९"[idx] : c;
        })
        .join("");
    const y = get("year");
    const m = get("month");
    const d = get("day");
    if (y && m && d) return `${toNp(y)}/${toNp(m)}/${toNp(d)}`;
  } catch {
    /* fall through */
  }
  return "";
}

/** Escape HTML. */
function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Application print input interface. */
export interface ApplicationPrintInput {
  letterheadOn: boolean;
  firmNp: string;
  firmEn: string;
  address: string;
  phone: string;
  email: string;
  panVat: string;
  regNo: string;
  dateBs: string;
  salutation: string;
  officeName: string;
  officeAddress: string;
  subject: string;
  body: string;
  proprietor: string;
  designation: string;
  signatureDataUrl: string | null;
  stampDataUrl: string | null;
  showSignStamp: boolean;
  letterpadDataUrl: string | null;
}

/** Standalone clean-A4 print document for one Nepali application. */
export function buildApplicationPrintHtml(input: ApplicationPrintInput): string {
  const firmNp = input.firmNp.trim();
  const firmEn = input.firmEn.trim();
  const address = input.address.trim();
  const contactParts = [
    input.phone.trim(),
    input.email.trim(),
    input.panVat.trim() ? `PAN/VAT: ${input.panVat.trim()}` : "",
    input.regNo.trim() ? `Reg: ${input.regNo.trim()}` : "",
  ].filter(Boolean);
  const signatoryName = input.proprietor.trim() || "Authorized Signatory";
  const designation = input.designation.trim();
  const paragraphs = input.body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br />")}</p>`)
    .join("\n");

  const letterhead = input.letterheadOn
      ? input.letterpadDataUrl
        ? `<div class="letterpad-content">
            <!-- Letterpad background image (full A4) -->
            <div class="letterpad-bg" style="background-image: url('${input.letterpadDataUrl}');"></div>
            <!-- Conditional header: hidden when letterpad background is active -->
            ${firmNp ? `<div class="lh-np-suppressed" style="display:none;">${esc(firmNp)}</div>` : ""}
            ${firmEn ? `<div class="lh-en-suppressed" style="display:none;">${esc(firmEn)}</div>` : ""}
            ${address ? `<div class="lh-addr-suppressed" style="display:none;">${esc(address)}</div>` : ""}
            ${contactParts.length ? `<div class="lh-contact-suppressed" style="display:none;">${esc(contactParts.join(" | "))}</div>` : ""}
          </div>`
        : `<div class="lh">
          ${firmNp ? `<div class="lh-np">${esc(firmNp)}</div>` : ""}
          ${firmEn ? `<div class="lh-en">${esc(firmEn)}</div>` : ""}
          ${address ? `<div class="lh-addr">${esc(address)}</div>` : ""}
          ${contactParts.length ? `<div class="lh-contact">${esc(contactParts.join(" | "))}</div>` : ""}
        </div>`
      : `<div class="lh lh-blank">&nbsp;</div>`;

  const signBlock = input.showSignStamp
    ? `<div class="sign">
        <div class="sign-inner">
          ${input.stampDataUrl ? `<img class="stamp" src="${input.stampDataUrl}" alt="Company stamp" />` : ""}
          <div class="sign-col">
            <div class="sign-label-top">निवेदक:</div>
            ${input.signatureDataUrl ? `<img class="sig" src="${input.signatureDataUrl}" alt="Signature" />` : `<div class="sig-space"></div>`}
            <div class="sign-rule"></div>
            <div class="sign-name">${esc(signatoryName)}</div>
            ${designation ? `<div class="sign-desig">${esc(designation)}</div>` : ""}
            ${firmNp ? `<div class="sign-firm">${esc(firmNp)}</div>` : firmEn ? `<div class="sign-firm">${esc(firmEn)}</div>` : ""}
          </div>
        </div>
      </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="ne">
<head>
<meta charset="utf-8" />
<title>${esc(input.subject)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="crossorigin" />
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;600;700;800&amp;display=swap" rel="stylesheet" />
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body { font-family: 'Noto Sans Devanagari', 'Inter', sans-serif; color: #000; font-size: 12pt; line-height: 1.85; }
  .lh { text-align: center; border-bottom: 2px solid #000; padding-bottom: 3mm; margin-bottom: 5mm; }
  .lh-blank { border-bottom: none; }
  .lh-np { font-size: 16pt; font-weight: 800; line-height: 1.4; }
  .lh-en { font-size: 12pt; font-weight: 700; color: #222; line-height: 1.4; }
  .lh-addr { font-size: 10pt; color: #333; }
  .lh-contact { font-size: 9pt; color: #444; margin-top: 1mm; }
  .meta { display: flex; justify-content: space-between; align-items: flex-start; gap: 10mm; margin-bottom: 6mm; }
  .meta-left { font-weight: 600; line-height: 1.7; }
  .meta-office { font-weight: 700; }
  .meta-right { text-align: right; font-weight: 600; white-space: nowrap; }
  .subject { text-align: center; font-weight: 800; font-size: 13pt; margin: 0 0 6mm 0; line-height: 1.7; }
  .body p { text-align: justify; margin: 0 0 4mm 0; }
  .sign { margin-top: 10mm; page-break-inside: avoid; break-inside: avoid; }
  .sign-inner { display: flex; justify-content: flex-end; align-items: flex-end; gap: 6mm; }
  .stamp { height: 16mm; max-width: 36mm; object-fit: contain; }
  .sign-col { width: 62mm; }
  .sign-label-top { font-weight: 700; margin-bottom: 2mm; }
  .sig { height: 13mm; max-width: 55mm; object-fit: contain; display: block; }
  .sig-space { height: 13mm; }
  .sign-rule { border-bottom: 1px solid #000; margin-top: 1mm; }
  .sign-name { font-weight: 700; margin-top: 1.5mm; line-height: 1.5; }
  .sign-desig, .sign-firm { line-height: 1.5; }
  /* Suppressed letterhead classes when letterpad background is active */
  .lh-np-suppressed, .lh-en-suppressed, .lh-addr-suppressed, .lh-contact-suppressed { display: none !important; }
  /* Letterpad full-page A4 background when active */
  .letterpad-bg {
    position: fixed;
    top: 0; left: 0; width: 100%; height: 297mm;
    background-size: cover;
    background-position: center;
    pointer-events: none;
    z-index: -1;
    padding: 44mm 16mm 34mm 16mm;
  }
  .letterpad-content {
    position: relative;
    margin: 0 auto;
    max-width: 210mm;
    padding-bottom: 44mm;
  }
</style>
</head>
<body>
  ${letterhead}
  <div class="meta">
    <div class="meta-left">
      <div>${esc(input.salutation)}</div>
      <div class="meta-office">${esc(input.officeName.trim() || BLANK)}</div>
      ${input.officeAddress.trim() ? `<div>${esc(input.officeAddress.trim())}</div>` : ""}
    </div>
    <div class="meta-right">मिति: ${esc(input.dateBs.trim() || BLANK)}</div>
  </div>
  <h1 class="subject">विषय:- ${esc(input.subject)}</h1>
  <div class="body">
    ${paragraphs}
  </div>
  ${signBlock}
</body>
</html>`;
}