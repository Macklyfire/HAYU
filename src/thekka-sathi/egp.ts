import { fmt } from "./types";
import type { EgpChecklistData } from "./state";

export interface EgpItem {
  id: string; no: number; title: string; requirement: string; format: string;
  active: boolean; ready: boolean; note: string;
  /** Screen-only plain-Nepali label (never used in print/export — official English title stays). */
  titleNp?: string;
  /** Master Vault PDF auto-synced into this row (firmReg/vatPan/businessLicense/taxClearance/poa). */
  vaultDoc?: boolean;
  vaultDocName?: string;
}

export const JV_DOC_DEFS = [
  { key: "companyReg", label: "Company Registration Certificate", labelNp: "कम्पनी दर्ता प्रमाणपत्र" },
  { key: "vatPan", label: "VAT / PAN Registration Certificate", labelNp: "VAT / PAN दर्ता प्रमाणपत्र" },
  { key: "businessLicense", label: "Business Registration Licence (renewed)", labelNp: "व्यवसाय दर्ता इजाजतपत्र (नवीकरण भएको)" },
  { key: "taxClearance", label: "Tax Clearance Certificate", labelNp: "कर चुक्ता प्रमाणपत्र" },
  { key: "bolpatraId", label: "Bolpatra (e-GP) ID / Registration", labelNp: "Bolpatra (e-GP) ID / दर्ता" },
  { key: "emailConsent", label: "Email Consent Confirmation (ITB 4.1)", labelNp: "इमेल सहमति पुष्टि (ITB 4.1)" },
] as const;

export interface EgpBuildInput {
  egp: EgpChecklistData;
  isJV: boolean;
  bgPass: boolean;
  bidSecurityAmountNum: number;
  minBidSecurityValidity: number;
  registrationNo: string;
  panVatNo: string;
  aactPass: boolean;
  expPass: boolean;
  boqTotal: number;
  partnerNames: string[];
  jvShareValid: boolean;
  jvShareTotal: number;
  /** Master Vault document presence (auto-sync gate). */
  vault?: {
    companyRegDoc: boolean;
    vatPanDoc: boolean;
    licenseRenewalDoc: boolean;
    licenseValid: boolean;
    taxDoc: boolean;
    taxValid: boolean;
    taxEvidenceLabel: string;
    taxDaysLeft: number | null;
    signatoryDoc: boolean;
    auditDoc: boolean;
  };
}

export interface EgpBuildResult {
  techItems: EgpItem[];
  priceItems: EgpItem[];
  activeItems: EgpItem[];
  readyCount: number;
  missingItems: EgpItem[];
  score: number;
  readyForScore: number;
  totalForScore: number;
  nonResponsiveRisk: boolean;
  jvDocTotal: number;
  jvDocReady: number;
  jvMissingLabels: string[];
  /** Screen-only Nepali versions of jvMissingLabels (print/export keep English). */
  jvMissingLabelsNp: string[];
  jvPartnerIndices: number[];
}

export function jvPartnerLabel(i: number): string {
  return i === 0 ? "Lead Partner" : `Partner ${i + 1}`;
}

export function buildEgpItems(inp: EgpBuildInput): EgpBuildResult {
  const { egp, isJV } = inp;
  const jvPartnerIndices = isJV ? [0, 1, 2].filter((i) => i < inp.partnerNames.length) : [];
  let jvDocTotal = 0;
  let jvDocReady = 0;
  const jvMissingLabels: string[] = [];
  const jvMissingLabelsNp: string[] = [];
  jvPartnerIndices.forEach((pi) => {
    JV_DOC_DEFS.forEach((d) => {
      jvDocTotal++;
      const k = `p${pi}-${d.key}`;
      if (egp.jvPartnerDocs[k]) jvDocReady++;
      else {
        jvMissingLabels.push(`${jvPartnerLabel(pi)} — ${d.label}`);
        jvMissingLabelsNp.push(`${pi === 0 ? "Lead Partner" : `पार्टनर ${pi + 1}`} — ${d.labelNp}`);
      }
    });
  });

  const v = inp.vault;
  const taxCountdown = v && v.taxDaysLeft !== null
    ? v.taxDaysLeft < 0
      ? ` ⏰ म्याद थप EXPIRED ${Math.abs(v.taxDaysLeft)} day(s) ago — upload the final Tax Clearance Certificate PDF now.`
      : ` ⏰ ${v.taxDaysLeft} day(s) remaining until expiry.`
    : "";
  const techItems: EgpItem[] = [
    { id: "techLetter", no: 1, title: "Letter of Technical Bid", titleNp: "Letter of Technical Bid (दररेट नखुलाउने पत्र)", requirement: "Mandatory", format: "PDF", active: true, ready: egp.techLetterReady, note: "Auto-linked to generated Letter of Technical Bid in Section IV (Form 1A) — no price disclosed." },
    { id: "bidSecurity", no: 2, title: "Bid Security / Bank Guarantee", titleNp: "बोलपत्र धरौटी / बैंक ग्यारेन्टी", requirement: "Mandatory", format: "PDF", active: true, ready: egp.bidSecurityReady && inp.bgPass, note: `Verify BG amount ≥ NRs. ${fmt(inp.bidSecurityAmountNum)} & validity ≥ Bid Validity + 30 days (${inp.minBidSecurityValidity}d). BG status: ${inp.bgPass ? "PASS" : "NOT VERIFIED — complete Bank Guarantee Verification (Form 5)."}` },
    { id: "firmReg", no: 3, title: "Firm or Company Registration Certificate", titleNp: "फर्म / कम्पनी दर्ता प्रमाणपत्र", requirement: "Mandatory", format: "PDF", active: true, ready: egp.firmRegReady && (!v || v.companyRegDoc), vaultDoc: !!v?.companyRegDoc, vaultDocName: "Company / Firm Registration Certificate (कम्पनी/फर्म दर्ता प्रमाणपत्र)", note: v?.companyRegDoc ? `✅ PDF uploaded in Master Profile (Vault Step 1) — auto-synced. Reg. No.: ${inp.registrationNo || "—"}` : inp.registrationNo ? `Reg. No. on profile: ${inp.registrationNo} — upload the scanned certificate PDF in Vault Step 1.` : "Enter Registration No. in Master Profile, then upload scanned certificate." },
    { id: "vatPan", no: 4, title: "VAT and PAN Registration Certificate", titleNp: "VAT र PAN दर्ता प्रमाणपत्र", requirement: egp.domesticBidder ? "Mandatory (for domestic bidders only)" : "Mandatory (for domestic bidders only) — N/A: foreign bidder", format: "PDF", active: egp.domesticBidder, ready: egp.vatPanReady && (!v || v.vatPanDoc), vaultDoc: !!v?.vatPanDoc, vaultDocName: "VAT & PAN Registration Certificate (मूल्य अभिवृद्धि कर तथा प्यान दर्ता प्रमाणपत्र)", note: !egp.domesticBidder ? "Not applicable — foreign bidder." : v?.vatPanDoc ? `✅ PDF uploaded in Master Profile (Vault Step 1) — auto-synced. PAN/VAT: ${inp.panVatNo || "—"}` : inp.panVatNo ? `PAN/VAT on profile: ${inp.panVatNo} — upload the scanned certificate PDF in Vault Step 1.` : "Enter PAN/VAT No. in Master Profile." },
    { id: "businessLicense", no: 5, title: "Business Registration Licence (Certificate)", titleNp: "व्यवसाय दर्ता इजाजतपत्र (प्रमाणपत्र)", requirement: "Mandatory", format: "PDF", active: true, ready: egp.businessLicenseReady && (!v || (v.licenseRenewalDoc && v.licenseValid)), vaultDoc: !!v?.licenseRenewalDoc, vaultDocName: "Renewed License & Renewal Receipt (इजाजतपत्र नवीकरण)", note: v?.licenseRenewalDoc ? (v.licenseValid ? `✅ Renewed License PDF uploaded (Vault Step 2, Stage 1) — FY ${egp.businessLicenseRenewalFY}, auto-synced.` : `⚠️ License PDF on file but EXPIRED — renew and re-upload the Renewal Receipt PDF (Vault Step 2, Stage 1).`) : `⚠️ License Renewal PDF Missing — Non-Responsive Risk. Upload Renewed License & Renewal Receipt PDF in Vault Step 2 (FY ${egp.businessLicenseRenewalFY}).` },
    { id: "taxClearance", no: 6, title: "Tax Clearance Certificate / Tax return submission evidence / evidence of time extension", titleNp: "कर चुक्ता प्रमाणपत्र / कर विवरण प्रमाण / म्याद थप प्रमाण", requirement: egp.domesticBidder ? "Mandatory (for domestic bidders only)" : "Mandatory (for domestic bidders only) — N/A: foreign bidder", format: "PDF", active: egp.domesticBidder, ready: egp.taxClearanceReady && (!v || (v.taxDoc && v.taxValid)), vaultDoc: !!v?.taxDoc, vaultDocName: v?.taxEvidenceLabel || "Tax Clearance Certificate (कर चुक्ता प्रमाणपत्र)", note: !egp.domesticBidder ? "Not applicable — foreign bidder." : v?.taxDoc ? (v.taxValid ? `✅ ${v.taxEvidenceLabel} PDF uploaded (Vault Step 2, Stage 2) — FY ${egp.taxClearanceFY}, auto-synced.${taxCountdown}` : `⚠️ Tax evidence PDF on file but EXPIRED — upload the final Tax Clearance Certificate PDF (Vault Step 2, Stage 2).${taxCountdown}`) : `⚠️ Tax Clearance / Return Evidence PDF Missing — Non-Responsive Risk. Upload the actual PDF in Vault Step 2, Stage 2 (FY ${egp.taxClearanceFY}).` },
    { id: "poa", no: 7, title: "Power of Attorney of Bid Signatory", titleNp: "सही गर्ने व्यक्तिको अख्तियारनामा (PoA)", requirement: "Mandatory", format: "PDF", active: true, ready: egp.poaReady && (!v || v.signatoryDoc), vaultDoc: !!v?.signatoryDoc, vaultDocName: "Authorized Signatory Citizenship / ID & Board Resolution", note: v?.signatoryDoc ? "✅ Signatory Citizenship/ID & Board Resolution PDF uploaded in Master Profile (Vault Step 1) — auto-synced. Print Form 8, sign & stamp." : "Auto-generated printable form in Section IV (Form 8) — print, sign, stamp & upload. Also upload Signatory Citizenship/ID & Board Resolution PDF in Vault Step 1." },
    { id: "jvAgreement", no: 8, title: "Joint Venture (JV) Agreement", titleNp: "JV सम्झौता", requirement: isJV ? "Conditional Mandatory — Mandatory in case of JV Bids Only (ACTIVE)" : "Conditional Mandatory (Mandatory in case of JV Bids Only)", format: "PDF", active: isJV, ready: egp.jvAgreementReady, note: isJV ? "JV mode active — auto-generated JV Agreement template in Section IV (Form 9), up to 3 partners." : "Auto-toggles to Mandatory when Bidding Mode = Joint Venture (JV)." },
    { id: "qualificationDocs", no: 9, title: "Qualification Documents (Profile data: financial details, contract details, etc. & Technical Proposal)", titleNp: "योग्यता कागजातहरू (वित्तीय विवरण, ठेक्का विवरण र Technical Proposal)", requirement: "Mandatory", format: "e-GP Profile + PDF", active: true, ready: egp.qualificationDocsReady, note: `Auto-linked to FIN-1/FIN-2/FIN-3/FIN-4/FIN-5/EXP EQC engine (AACT ${inp.aactPass ? "PASS" : "check"}, Specific Experience ${inp.expPass ? "PASS" : "check"}) & Technical Proposal.` },
    { id: "techAdditional", no: 10, title: "Additional documents specified in ITB 11.2 (i) / 12.2 (h)", titleNp: "ITB 11.2 (i) / 12.2 (h) मा तोकिएका थप कागजातहरू", requirement: egp.techAdditionalApplicable ? "Conditional Mandatory (If any) — ACTIVE per BDS" : "Conditional Mandatory (If any)", format: "PDF", active: egp.techAdditionalApplicable, ready: egp.techAdditionalReady, note: egp.techAdditionalApplicable ? (egp.techAdditionalNote || "BDS specifies extra document(s).") : "Toggle ON only if the BDS specifies extra documents." },
  ];
  const priceItems: EgpItem[] = [
    { id: "priceLetter", no: 1, title: "Letter of Price Bid", titleNp: "Letter of Price Bid (दररेटसहितको पत्र)", requirement: "Mandatory", format: "PDF", active: true, ready: egp.priceLetterReady, note: "Auto-linked to generated Letter of Price Bid in Section IV (Form 1B)." },
    { id: "boq", no: 2, title: "Completed Bill of Quantities (BoQ) / Price Schedule", titleNp: "पूरा गरिएको BoQ / दररेट तालिका", requirement: "Mandatory", format: "Online Forms / Excel", active: true, ready: egp.boqReady && inp.boqTotal > 0, note: `Auto-linked to Quoted BoQ (Form 7) — BoQ total: NRs. ${fmt(inp.boqTotal)}${inp.boqTotal > 0 ? "" : " (enter qty × rate for at least one item)"}.` },
    { id: "priceAdjustment", no: 3, title: "Price Adjustment Table", titleNp: "मूल्य समायोजन तालिका", requirement: egp.priceAdjustmentApplicable ? "Conditional Mandatory (If applicable per BDS ITB 14.6 / 15.4) — ACTIVE" : "Conditional Mandatory (If applicable per BDS ITB 14.6 / 15.4)", format: "Online Forms", active: egp.priceAdjustmentApplicable, ready: egp.priceAdjustmentReady, note: egp.priceAdjustmentApplicable ? "Price Adjustment enabled in Tender Setup — complete the Price Adjustment Table in e-GP Online Forms." : "Auto-toggles to Mandatory when Price Adjustment is enabled in Tender Setup." },
    { id: "priceAdditional", no: 4, title: "Additional Documents specified in ITB 11.3 (e) / 12.3 (c)", titleNp: "ITB 11.3 (e) / 12.3 (c) मा तोकिएका थप कागजातहरू", requirement: egp.priceAdditionalApplicable ? "Conditional Mandatory (If any) — ACTIVE per BDS" : "Conditional Mandatory (If any)", format: "PDF", active: egp.priceAdditionalApplicable, ready: egp.priceAdditionalReady, note: egp.priceAdditionalApplicable ? (egp.priceAdditionalNote || "BDS specifies extra price-bid document(s).") : "Toggle ON only if the BDS specifies extra price-bid documents." },
  ];

  const activeItems = [...techItems, ...priceItems].filter((i) => i.active);
  const readyCount = activeItems.filter((i) => i.ready).length;
  const missingItems = activeItems.filter((i) => !i.ready);
  const totalForScore = activeItems.length + jvDocTotal;
  const readyForScore = readyCount + jvDocReady;
  const score = totalForScore > 0 ? Math.round((readyForScore / totalForScore) * 100) : 0;
  const nonResponsiveRisk = missingItems.length > 0 || jvMissingLabels.length > 0 || (isJV && !inp.jvShareValid);
  return {
    techItems, priceItems, activeItems, readyCount, missingItems, score,
    readyForScore, totalForScore, nonResponsiveRisk,
    jvDocTotal, jvDocReady, jvMissingLabels, jvMissingLabelsNp, jvPartnerIndices,
  };
}
