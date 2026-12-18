import type { ReactNode } from "react";
import { fmt, fmt0, amountInWords, parseMoney, stripSoftHyphens } from "./types";
import type { PartnerEqc, EqcSettings, PriceAdjData } from "./types";
import { calcCombined, fin5EffectiveB, fin5EffectiveF } from "./calc";
import { QrCodeSvg } from "./QrCodeSvg";

export interface PrintCtx {
  firmEn: string; firmNp: string; address: string; proprietor: string; designation: string;
  phone: string; email: string; panVat: string; regNo: string;
  employer: string; contractId: string; projectName: string;
  estimate: number; quoted: number; bidValidity: string; bidSecurityValidity: string;
  bidSecurityAmount: string; performanceSecurityAmount: string;
  tierLabel: string; isTwoEnvelope: boolean; isTierA: boolean; isJV: boolean;
  partners: PartnerEqc[]; settings: EqcSettings; priceAdj: PriceAdjData;
  personnel: { role: string; name: string; qualification: string; experience: string }[];
  equipment: { item: string; description: string; capacity: string; quantity: string }[];
  perDetails: Record<string, { dob: string; citizenshipNo: string; fatherName: string; address: string; education: string; employmentHistory: string; training: string; languages: string }>;
  equDetails: Record<string, { ownership: string; makeModel: string; year: string; location: string; condition: string }>;
  boqRows: { no: string; desc: string; unit: string; qty: string; rate: string }[];
  boqAdjustPct: string;
  authorizedRepName: string; authorizedRepDesignation: string;
  poaPlace: string; poaDate: string; jvAgreementDate: string; jvAgreementPlace: string;
  declarationDate: string; declarationPlace: string;
  letterheadMode: string; printMode: string;
  /** Contractor's OWN signature (contractor_profiles.signature_data_url via
   *  profileToContractor). NEVER sourced from PMS user_profiles. */
  signatureDataUrl: string | null;
  /** Contractor's OWN stamp (contractor_profiles.stamp_data_url). */
  stampDataUrl: string | null;
  /** Procurement tier key: "tierA-sealed" | "tierB-1s1e" | "tierC-1s2e". */
  procurementTier: string;
  /** Include full Section III EQC forms (LIT-1, FIN-1..5) in the
   *  print bundle. Default true only for NCB 1S2E (> 20M); false for
   *  Sealed Quotation and NCB 1S1E. Core forms always print regardless. */
  includeFullEqc: boolean;
  /** Experience Required toggle — when false (default for Tier B NCB 1S1E),
   *  EXP-1, EXP-2(a), EXP-2(b) are omitted from the print bundle. */
  experienceRequired?: boolean;
  egpScore: number; egpReady: number; egpTotal: number; egpRisk: boolean;
  egpTechItems: { no: number; title: string; requirement: string; format: string; active: boolean; ready: boolean }[];
  egpPriceItems: { no: number; title: string; requirement: string; format: string; active: boolean; ready: boolean }[];
  jvPartnerDocs: Record<string, boolean>;
  belowPct: number; isLowBidDisqualified: boolean;
  performanceSecurityCalc: number; bidSecurityCalc: number; bidSecurityRate: number;
  frontLoadingAdditional: number;
  lots: { name: string; estimateV: string; quoted: string }[];
  commissions: { lot: string; commissionPct: string; commissionAmount: string }[];
  methodStatement: string; mobilizationSchedule: string;
  /** QR प्रमाणीकरण toggle (default true). When enabled, every printed
   *  Section IV form carries a compact verification footer with a crisp
   *  54px SVG QR code pointing to the public verify URL. */
  showVerifyQr?: boolean;
  /** Deterministic verification code (TS-{CONTRACT_ID}-{HASH}). */
  verificationCode?: string;
    yearOfConstitution: string; employerSsfNo: string;
  /** Full verification URL encoded in the QR code. */
  verificationUrl?: string;
}

/** Text-justify settings for A4 print:
 *  - Devanagari (Nepali): lineHeight 1.75 for justified text flow
 *  - English: lineHeight 1.6 for justified text flow
 *  These constants are applied to all body paragraphs and numbered clauses. */
const NP_LINE_HEIGHT = 1.75;
const EN_LINE_HEIGHT = 1.6;

/** Clean blank line used instead of raw [bracket] placeholders in print. */
const BLANK = "________________________";
/** Value or clean blank line (for required legal fields). */
function val(v: string | undefined | null): string {
  const t = (v || "").trim();
  return t ? stripSoftHyphens(t) : BLANK;
}
/** Trimmed value or "" (for optional fields that are omitted when empty). */
function opt(v: string | undefined | null): string {
  return stripSoftHyphens((v || "").trim());
}

/** Detect if text contains Devanagari (Nepali script) characters.
 *  Devanagari Unicode range: U+0900–U+097F */
function containsDevanagari(text: string): boolean {
  if (!text) return false;
  const devaRange = /[\u0900-\u097F]/;
  return devaRange.test(text);
}

/** Minimal QR verification footer rendered at the foot of every printed
 *  Section IV form when the QR प्रमाणीकरण toggle is on.
 *  Shows ONLY a crisp 54px QR code with a tiny monospace verification ID label. */
function VerifyFooter({ ctx }: { ctx: PrintCtx }) {
  if (!ctx.showVerifyQr || !ctx.verificationCode || !ctx.verificationUrl) return null;
  const code = ctx.verificationCode;
  return (
    <div
      className="print-verify-footer"
      style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        gap: "3mm", marginTop: "5mm", pageBreakInside: "avoid", breakInside: "avoid",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "2mm" }}>
        <QrCodeSvg value={ctx.verificationUrl} size={54} />
        <span
          style={{
            fontFamily: "monospace", fontSize: "8pt",
            color: "#111827", fontWeight: "500",
            letterSpacing: "0.5px",
          }}
        >
          {code}
        </span>
      </div>
    </div>
  );
}

function Page({ ctx, title, subtitle, children }: { ctx: PrintCtx; title: string; subtitle?: string; children: ReactNode }) {
  const showSign = ctx.printMode === "with-sign-stamp";
  const firmEn = opt(ctx.firmEn);
  const firmNp = opt(ctx.firmNp);
  const address = opt(ctx.address);
  const contactParts = [opt(ctx.phone), opt(ctx.email), ctx.panVat.trim() ? `PAN/VAT: ${opt(ctx.panVat)}` : "", ctx.regNo.trim() ? `Reg: ${opt(ctx.regNo)}` : ""].filter(Boolean);
  const signatoryName = opt(ctx.proprietor) || "Authorized Signatory";
  const designation = opt(ctx.designation);
  return (
    <div className="print-page">
      <div className="print-header">
        {ctx.letterheadMode === "letterhead" ? (
          <div className="print-letterhead">
            <div className="print-firm-name">{firmEn || BLANK}</div>
            {firmNp && <div className="print-firm-name-np tracking-normal">{firmNp}</div>}
            {address && <div className="print-firm-address tracking-normal">{address}</div>}
            {contactParts.length > 0 && <div className="print-firm-contact">{contactParts.join(" | ")}</div>}
          </div>
        ) : (
          <div className="print-letterhead"><div className="print-firm-name">&nbsp;</div></div>
        )
        }
      </div>
      <div className="print-content tracking-normal">
        <h1 className="print-title">{title}</h1>
        {subtitle && <p className="print-subtitle">{subtitle}</p>}
        {children}
        {/* Footer row: QR verification + signature block stay together (no orphan page break) */}
        <div
          className="print-footer-row"
          style={{ marginTop: "4mm", pageBreakInside: "avoid", breakInside: "avoid" }}
        >
          <VerifyFooter ctx={ctx} />
          {showSign && (
            <div className="print-sign-block">
              <div className="print-sign-inner">
                {ctx.stampDataUrl && <img src={ctx.stampDataUrl} alt="Company stamp" className="print-stamp-img" />}
                <div className="print-sign-col">
                  {ctx.signatureDataUrl
                    ? <img src={ctx.signatureDataUrl} alt="Signature" className="print-sig-img" />
                    : <div className="print-sig-placeholder" />}
                  <div className="print-sig-rule" />
                  <div className="print-sig-label">
                    <span className="print-sig-name">{signatoryName}</span>
                    {designation && designation !== signatoryName && <><br />{designation}</>}
                    {firmEn && <><br />{firmEn}</>}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Apply text-justify with script-appropriate line height.
 *  - Devanagari (Nepali): lineHeight 1.75
 *  - English: lineHeight 1.6 */
function getLineHeight(text: string): number {
  return containsDevanagari(text) ? NP_LINE_HEIGHT : EN_LINE_HEIGHT;
}

function Sec({ label, children }: { label: string; children: ReactNode }) {
  const childrenText = typeof children === "string" ? children : String(children);
  const lineHeight = getLineHeight(childrenText);
  return <div className="print-section"><p className="print-label">{label}</p><p className="print-value tracking-normal" style={{ textAlign: "justify", lineHeight }}>{children}</p></div>;
}

/** Two-column metadata grid (To / Contract ID / Project) so the
 *  header block never pushes the signature onto an orphan page. */
function headBlock(ctx: PrintCtx) {
  return (
    <div className="print-head-grid">
      <div><span className="print-label">To:</span> <span className="tracking-normal">{val(ctx.employer)}</span></div>
      <div><span className="print-label">Contract ID:</span> <span>{val(ctx.contractId)}</span></div>
      <div className="print-head-wide"><span className="print-label">Project:</span> <span className="tracking-normal">{val(ctx.projectName)}</span></div>
    </div>
  );
}

/** Official PPMO SBD Section IV — Form 1: Letter of Technical Bid (exact verbatim) */
function FormLetterOfTechnicalBid({ ctx, bidderLine }: { ctx: PrintCtx; bidderLine: string }) {
  return (
    <Page
      key="tech"
      ctx={ctx}
      title={ctx.isTwoEnvelope ? "Letter of Technical Bid" : "Letter of Bid"}
      subtitle={`${ctx.tierLabel} — PPMO SBD Section IV`}
    >
      {headBlock(ctx)}
      {ctx.isLowBidDisqualified && (
        <div className="print-section" style={{ border: "2px solid #b91c1c", background: "#fef2f2", padding: "3mm" }}>
          <p style={{ fontWeight: "bold", color: "#b91c1c" }}>
            30% BELOW ESTIMATE ALERT (ITB 32.2 / 35.2): Bid Disqualified from Evaluation — {ctx.belowPct.toFixed(2)}% below estimate.
          </p>
        </div>
      )}
      <Sec label="Bidder:">{bidderLine}</Sec>
      {!ctx.isTwoEnvelope && (
        <>
          <Sec label="Quoted Bid Amount (Figures):">NRs. {fmt(ctx.quoted)}</Sec>
          <Sec label="Quoted Bid Amount (Words):">{amountInWords(String(ctx.quoted))}</Sec>
        </>
      )}
      {ctx.isTwoEnvelope && (
        <Sec label="Price Disclosure:">No price is disclosed in this Technical Bid (NCB 1S2E Two-Envelope procedure). Price is submitted separately in the Letter of Price Bid.</Sec>
      )}
      <Sec label="Bid Validity:">{ctx.bidValidity} days from date of submission</Sec>
      <div className="print-section">
        <p className="print-label">Declarations (PPMO Dec 2026):</p>
        <div className="print-value tracking-normal" style={{ textAlign: "justify", whiteSpace: "pre-line", lineHeight: 1.6 }}>
          {`We, the undersigned, declare that:

(a) We have examined and have no reservations to the Bidding Documents, including Addenda issued in accordance with Instructions to Bidders (ITB) Clause 8;

(b) We offer to execute in conformity with the Bidding Documents the following Works: ${val(ctx.projectName)};

(c) The total price of our Bid, excluding any discounts offered in item (d) below is: ${ctx.quoted !== "" && ctx.quoted !== undefined ? `NRs. ${fmt(ctx.quoted)} (${amountInWords(String(ctx.quoted))}` : "as indicated in the Bill of Quantities"};

(d) The discounts offered and the methodology for their application are: Nil / Not Applicable;

(e) Our bid shall be valid for a period of Ninety (90) days (or BDS specified days) from the date fixed for the bid submission deadline in accordance with the Bidding Documents, and it shall remain binding upon us and may be accepted at any time before the expiration of that period;

(f) If our bid is accepted, we commit to obtain a performance security in accordance with the Bidding Document;

(g) Our firm, including any subcontractors or suppliers for any part of the Contract, have nationalities from eligible countries: Nepal;

(h) We, including any subcontractors or suppliers for any part of the contract, do not have any conflict of interest in accordance with ITB 4.3;

(i) We are not participating, as a Bidder or as a subcontractor, in more than one bid in this bidding process in accordance with ITB 4.3;

(j) Our firm, its affiliates or subsidiaries, including any Subcontractors or Suppliers for any part of the contract, has not been declared ineligible, under the Employer's country laws or official regulations or by an act of compliance with a decision of the United Nations Security Council;

(k) We are not a government owned entity;

(l) We understand that this bid, together with your written acceptance thereof included in your notification of award, shall constitute a binding contract between us, until a formal contract is prepared and executed;

(m) We declare that, we have not been blacklisted as per ITB 3.4 and no conflict of interest in the proposed procurement proceedings and we have not been punished for an offense relating to the concerned profession or business;

(n) We declare that we have not yet secured five (5) number of construction contracts (in open competitive bidding) as described in ITB Sub-Clause 4.9;

(o) We understand that you are not bound to accept the bid closest to the Average Bid Price or any other bid that you may receive;

(p) If awarded the contract, the person named below shall act as Contractor's Representative: ${val(ctx.proprietor) || "________________________"};

(q) We agree to permit the Employer/DP or its representative to inspect our accounts and records and other documents relating to the bid submission and to have them audited by auditors appointed by the Employer; and

(r) We declare that we are solely responsible for the authenticity of the documents submitted by us. The document and information submitted by us are true and correct. If any document/information given is found to be concealed at a later date, we shall accept any legal actions by the Employer.`}
        </div>
      </div>
      <Sec label="Bid Security:">NRs. {fmt(parseMoney(ctx.bidSecurityAmount) > 0 ? parseMoney(ctx.bidSecurityAmount) : ctx.bidSecurityCalc)} (validity: {ctx.bidSecurityValidity} days)</Sec>
      <Sec label="Performance Security:">NRs. {fmt(parseMoney(ctx.performanceSecurityAmount) > 0 ? parseMoney(ctx.performanceSecurityAmount) : ctx.performanceSecurityCalc)}</Sec>
      <div className="print-section">
        <p className="print-label">Signature Block:</p>
        <div className="print-value tracking-normal" style={{ whiteSpace: "pre-line", lineHeight: 1.8 }}>
          {`Name: ${val(ctx.proprietor)}
In the capacity of: ${val(ctx.designation)}
Signed: [Signature]
Duly authorized to sign the Bid for and on behalf of ${val(ctx.firmEn)}
Date: [Date]`}
        </div>
      </div>
    </Page>
  );
}

/** Bilingual Self-Declaration (स्व-घोषणापत्र) */
function FormSelfDeclaration({ ctx }: { ctx: PrintCtx }) {
  return (
    <Page key="self-decl" ctx={ctx} title="स्व-घोषणापत्र (Self-Declaration)" subtitle="Section IV — Official Declaration">
      {headBlock(ctx)}
      <Sec label="विषयः स्व-घोषणापत्र (Self-Declaration) पेश गरिएको सम्बन्धमा ।">
        {`१. सार्वजनिक खरिद ऐन, २०६३ को दफा ६३ र सार्वजनिक खरिद नियमावली, २०६४ बमोजिम यस फर्म/कम्पनी तथा यसका सञ्चालक/प्रोप्राइटर सार्वजनिक खरिद अनुगमन कार्यालय (PPMO) वा प्रचलित नेपाल कानुन बमोजिम कालोसूचीमा परेको छैन र कालोसूचीमा पर्ने किसिमको कुनै कसुर गरेको छैन ।
        \n२. प्रस्तावित खरिद कारबाहीमा यस फर्म/कम्पनीको कुनै किसिमको स्वार्थ बाझिएको छैन र बोलपत्र मूल्याङ्कन प्रक्रियालाई प्रभाव पार्ने कुनै कार्य गरेको छैन ।
        \n३. सम्बन्धित पेशा वा व्यवसाय सम्बन्धी कसुरमा कुनै सजाय पाएको छैन तथा सार्वजनिक खरिद नियमावली (संशोधनसहित) बमोजिम ५ (पाँच) वटाभन्दा बढी निर्माण कार्यका ठेक्काहरू चालु नरहेको व्यहोरा प्रमाणित गर्दछु ।
        \n४. यस बोलपत्र साथ पेश गरिएका सम्पूर्ण प्रमाणपत्र, इजाजतपत्र, कर चुक्ता तथा विवरणहरू सत्य, तथ्य र दुरुस्त छन् । यदि पछि कुनै व्यहोरा झूटो वा कालोसूचीमा परेको ठहरिन आएमा प्रचलित कानुन बमोजिम बोलपत्र जमानत जफत हुने लगायतको जस्तोसुकै कारबाही र सजाय सहुँला बुझाउँला भनी मेरो/हाम्रो राजीखुसीले यो स्व-घोषणापत्र लेखी सहीछाप गरी तहाँ कार्यालय समक्ष पेश गरेको छु/छौं ।`}
      </Sec>
      <Sec label="English Version:">
        {`1. In accordance with Section 63 of the Public Procurement Act, 2063 and the Public Procurement Rules, 2064, we declare that this firm/company and its directors/proprietors are not blacklisted by the Public Procurement Monitoring Office (PPMO) or under prevailing Nepali law, and have committed no offense leading to blacklisting.
        \n2. We declare no conflict of interest in the proposed procurement process and that we have not engaged in any action to influence the bid evaluation process.
        \n3. We certify that we have not been penalized for any professional or business-related offense and that we have fewer than 5 (five) active construction contracts in accordance with the Public Procurement Rules (as amended).
        \n4. All certificates, licenses, tax clearances, and details submitted with this bid are true, factual, and accurate. If any information is found to be false or if we are found to be blacklisted later, we hereby accept any action taken against us, including forfeiture of bid security, under prevailing laws.`}
      </Sec>
      <div className="print-section">
        <p className="print-label">Signature Block:</p>
        <div className="print-value tracking-normal" style={{ whiteSpace: "pre-line", lineHeight: 1.8 }}>
          {`Authorized Signature & Official Stamp: [Signature & Stamp]
Name: ${val(ctx.proprietor)}
Designation: ${val(ctx.designation)}`}
        </div>
      </div>
    </Page>
  );
}

/** Official PPMO SBD Section IV — Form 2: Letter of Price Bid (exact verbatim) */
function FormLetterOfPriceBid({ ctx, bidderLine }: { ctx: PrintCtx; bidderLine: string }) {
  const bidSecurityDisplay = parseMoney(ctx.bidSecurityAmount) > 0 ? parseMoney(ctx.bidSecurityAmount) : ctx.bidSecurityCalc;
  const performanceSecurityDisplay = parseMoney(ctx.performanceSecurityAmount) > 0 ? parseMoney(ctx.performanceSecurityAmount) : ctx.performanceSecurityCalc;
  const lotRows = ctx.settings.multiLot
    ? ctx.lots.map((l) => [<span>{l.name}</span>, <span>NRs. {fmt(parseMoney(l.quoted))}</span>, <span>{amountInWords(l.quoted)}</span>])
    : [[<span>{val(ctx.projectName)}</span>, <span>NRs. {fmt(ctx.quoted)}</span>, <span>{amountInWords(String(ctx.quoted))}</span>]];
  const commRows = ctx.commissions.map((c) => [<span>{c.lot}</span>, <span>{c.commissionPct}%</span>, <span>NRs. {fmt(parseMoney(c.commissionAmount))}</span>]);
  return (
    <Page
      key="price"
      ctx={ctx}
      title="Letter of Price Bid"
      subtitle={`${ctx.tierLabel} — Price Envelope Only`}
    >
      {headBlock(ctx)}
      <Sec label="Offer:">We, the undersigned, offer to execute the above works for the sum stated below, in accordance with the Priced Bill of Quantities submitted in this Price Bid.</Sec>
      <Tbl head={[ "Lot / Contract", "Amount (NRs.)", "Amount in Words" ]} rows={lotRows} />
      <Sec label="Total Quoted Bid Amount (Figures):">NRs. {fmt(ctx.quoted)}</Sec>
      <Sec label="Total Quoted Bid Amount (Words):">{amountInWords(String(ctx.quoted))}</Sec>
      <Sec label="Option 1, in case of single contract:">Total price is: [Quoted Amount in figures and words] — {`NRs. ${fmt(ctx.quoted)} (${amountInWords(String(ctx.quoted))})`}</Sec>
      {commRows.length > 0 && (
        <>
          <Sec label="Discounts offered:">Commissions payable in connection with this Bid, if any, are declared below.</Sec>
          <Tbl head={[ "Lot", "Commission %", "Commission Amount (NRs.)" ]} rows={commRows} />
        </>
      )}
      {commRows.length === 0 && (
        <Sec label="Discounts offered:">None</Sec>
      )}
      <Sec label="Bid Validity:">{ctx.bidValidity} days from date of submission</Sec>
      <Sec label="Performance Security Commitment:">We commit to furnish a Performance Security of NRs. {fmt(performanceSecurityDisplay)} in accordance with the Bidding Documents.</Sec>
      <Sec label="Commissions, gratuities, or fees (ITB 4.6:">
        <Tbl head={[ "Name of Recipient", "Address", "Reason", "Amount (NRs.)" ]} rows={[
          [<span>None</span>, <span>—</span>, <span>—</span>, <span>0</span>],
        ]} />
      </Sec>
      <Sec label="Below % vs Estimate (ITB 32.2/35.2):">{ctx.belowPct.toFixed(2)}% below {ctx.isLowBidDisqualified ? "— DISQUALIFIED (>30%)" : ""}</Sec>
      <div className="print-section">
        <p className="print-label">Signature Block:</p>
        <div className="print-value tracking-normal" style={{ whiteSpace: "pre-line", lineHeight: 1.8 }}>
          {`Name: ${val(ctx.proprietor)}
In the capacity of: ${val(ctx.designation)}
Signed: [Signature]
Duly authorized to sign the Bid for and on behalf of ${val(ctx.firmEn)}
Date: [Date]`}
        </div>
      </div>
    </Page>
  );
}

/** Official PPMO SBD Section IV — Form 3: Form ELI-1: Bidder's Information Sheet (exact bordered table) */
function FormELI1({ ctx }: { ctx: PrintCtx }) {
  return (
    <Page key="eli1" ctx={ctx} title="Form ELI - 1: Bidder's Information Sheet" subtitle="Section IV — PPMO SBD">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">Bidder's Information Sheet (ELI-1):</p>
        <Tbl head={[ "Item", "Details" ]} rows={[
                  [<span>Bidder's legal name</span>, <span>{val(ctx.firmEn)}${opt(ctx.firmNp) ? ` (${opt(ctx.firmNp)})` : ""}</span>],
                  [<span>In case of JV, legal name of each partner</span>, <span>{ctx.isJV ? ctx.partners.map((p, i) => <span key={i}>{p.name.trim() || `Partner ${i + 1}`}</span>) : "Single Entity — Not applicable"}</span>],
                  [<span>Bidder's country of constitution</span>, <span>Nepal</span>],
                  [<span>Bidder's year of constitution</span>, <span>{val(ctx.yearOfConstitution) || BLANK}</span>],
                  [<span>Bidder's legal address</span>, <span>{val(ctx.address)}</span>],
                  [<span>Bidder's authorized representative</span>, <span>{val(ctx.proprietor)}${opt(ctx.designation) ? `, ${opt(ctx.designation)}` : ""}</span>],
                  [<span>Employer SSF No.</span>, <span>{val(ctx.employerSsfNo) || BLANK}</span>],
                ]} />
                <p className="print-value tracking-normal" style={{ marginTop: "2mm", fontSize: "9pt" }}>
                  Attached are copies of original documents of: (1) Articles of incorporation/constitution, (2) Authorization to represent per ITB 17.2, (3) In case of JV, letter of intent or JV agreement per ITB 4.1, (4) Government-owned entity documents per ITB 4.5
                </p>
      </div>
    </Page>
  );
}

/** Official PPMO SBD Section IV — Form 4: Form ELI-2: JV Information Sheet (exact bordered table) */
function FormELI2({ ctx }: { ctx: PrintCtx }) {
  if (!ctx.isJV) return null;
  return (
    <Page key="eli2" ctx={ctx} title="Form ELI - 2: JV Information Sheet" subtitle="Section IV — PPMO SBD (BDS ITB 4.1(a) — max 3 partners)">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">JV Information Sheet (ELI-2):</p>
        <Tbl head={[ "Bidder's legal name", "JV Partner's or Subcontractor's legal name", "Country of constitution", "Year of constitution", "Legal address in country of constitution", "Authorized representative information" ]} rows={
          ctx.partners.map((p, i) => [
            <span>{i === 0 ? "Lead Partner" : `Partner ${i + 1}`}</span>,
            <span>{p.share || "—"}</span>,
            <span>{i === 0 ? "Lead Partner" : "Partner"}</span>,
            <span>{p.name.trim() || "—"}</span>,
            <span>Nepal</span>,
            <span>{opt(ctx.regNo) || BLANK}</span>,
            <span>{val(ctx.address)}</span>,
            <span>{val(ctx.proprietor)}${opt(ctx.designation) ? `, ${opt(ctx.designation)}` : ""}</span>,
          ])
        } />
      </div>
    </Page>
  );
}

/** Official PPMO SBD Section IV — Form 5: Form ELI-3: Bidder's Running Contracts (exact bordered table with footnotes) */
function FormELI3({ ctx, combined }: { ctx: PrintCtx; combined: ReturnType<typeof calcCombined> }) {
  return (
    <Page key="eli3" ctx={ctx} title="Form ELI - 3: Bidder's Running Contracts" subtitle="Section III 2.1.6 — ITB 4.10 & 4.11">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">Running Contracts Declaration (ITB 4.10 &amp; 4.11):</p>
        <Tbl head={[ "Name of Office", "Contract Identification No.", "Source of Fund*", "Date of Issuance of Letter of Acceptance", "Status of Contract**", "Date of Issuance of Taking Over Certificate***" ]} rows={
          ctx.partners.flatMap((p, pi) => {
            const calc = combined.perPartner[pi];
            return p.running.length
              ? p.running.map((r) => [
                  <span>{r.officeName || "—"}</span>,
                  <span>{r.contractId || "—"}</span>,
                  <span>{r.sourceFund}</span>,
                  <span>{r.loaDate || "—"}</span>,
                  <span>{r.status}</span>,
                  <span>{r.takingOverDate || "—"}</span>,
                ])
              : [[<span>No running contracts declared</span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>]];
          })
        } />
        <p className="print-value tracking-normal" style={{ marginTop: "2mm", fontSize: "8pt", lineHeight: 1.5 }}>
          * Mention GON funded or DP funded or Other PE (Insert name) funded
          ** Mention "Yet to sign" if contract is not signed, "Running" if contract has been signed and contract is running and "Substantially completed" if taking over certificate has been issued.
          *** Insert date of issuance of taking over certificate if the awarded contract has been substantially completed and taking over certificate has been issued.
          ****Note: Following Procurement of Works contracts shall not be counted for this purpose: a) The works for which tender were invited or contracts accepted before 2078-12-03 B.S (March 17, 2022 A.D). b) The works for which tender have been invited and contracts accepted after 2078-12-03 B.S (March 17, 2022 A.D) but the work acceptance report has been approved according to Rule 117 of PPR. c) The works for which tenders were invited or contracts accepted under all types of foreign assistance.
          {ctx.partners.map((p, pi) => {
            const calc = combined.perPartner[pi];
            return (
              <span key={pi}>
                {p.name.trim() || `Partner ${pi + 1}`}: Active GoN Running Count: {calc.activeRunning} — {calc.runningPass ? "PASS (< 5)" : "DISQUALIFIED (≥ 5)"}<br />
              </span>
            );
          })}
        </p>
      </div>
    </Page>
  );
}

/** Official PPMO SBD Section IV — Form 6: Form LIT-1: Pending Litigation (exact with checkboxes and table) */
function FormLIT1({ ctx, combined }: { ctx: PrintCtx; combined: ReturnType<typeof calcCombined> }) {
  return (
    <Page key="lit1" ctx={ctx} title="Form LIT - 1: Pending Litigation" subtitle="Section III 2.2.1 — Criteria 2.2">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">Pending Litigation Declaration:</p>
        <p className="print-value tracking-normal" style={{ marginBottom: "2mm" }}>
          ☑ No pending litigation in accordance with Criteria 2.2 of Section III
        </p>
        <p className="print-value tracking-normal" style={{ marginBottom: "2mm" }}>
          ☐ Pending litigation in accordance with Criteria 2.2 of Section III (details below)
        </p>
        <Tbl head={[ "Year", "Matter in Dispute", "Value of Pending Claim in NRS", "Value of Pending Claim as a Percentage on Net Worth" ]} rows={
          ctx.partners.flatMap((p, pi) => {
            const calc = combined.perPartner[pi];
            return p.lit.length
              ? p.lit.map((l) => [
                  <span>{l.caseRef || "—"}</span>,
                  <span>{l.description || "—"}</span>,
                  <span>{fmt(parseMoney(l.claimAmount))}</span>,
                  <span>{calc.netWorthLatest > 0 ? ((parseMoney(l.claimAmount) / calc.netWorthLatest) * 100).toFixed(2) : "—"}</span>,
                ])
              : [[<span>No pending litigation</span>, <span></span>, <span></span>, <span></span>]];
          })
        } />
        <p className="print-value tracking-normal" style={{ marginTop: "2mm", fontSize: "9pt" }}>
          {ctx.partners.map((p, pi) => {
            const calc = combined.perPartner[pi];
            return (
              <span key={pi}>
                {p.name.trim() || `Partner ${pi + 1}`}: Total Pending Claims: NRs. {fmt(calc.litTotal)} ({calc.litPct.toFixed(2)}% of Net Worth) — {calc.litPass ? "PASS" : "FAIL"} (Threshold: {ctx.settings.litThresholdPct || "50"}%)
                <br />
              </span>
            );
          })}
        </p>
      </div>
    </Page>
  );
}

/** Official PPMO SBD Section IV — Form EXP-1: Specific Experience (exact verbatim) */
function FormEXP1({ ctx, combined }: { ctx: PrintCtx; combined: ReturnType<typeof calcCombined> }) {
  return (
    <Page key="exp1" ctx={ctx} title="Form EXP - 1: Specific Experience (One Partner)" subtitle="Section III 2.4.1 — One Partner ≥ 40%/60% of Estimate">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">Specific Experience Requirement (One Partner):</p>
        <p className="print-value tracking-normal" style={{ marginBottom: "2mm", fontSize: "9pt" }}>
          One Partner must meet ≥ {combined.expOnePct * 100}% of Estimated Cost (40% up to NRs. 100M; 60% above NRs. 100M).
          {ctx.settings.complexWork && " + Each Partner ≥ 10% (Complex Work)."}
          Key Activity annual production rate must be ≥ 80% of required rate.
        </p>
        <Tbl head={[ "Contract Name", "Employer", "Completion Date", "Total Amount excl. VAT (NRs.)", "Participation %", "NRB Escalation Factor", "Escalated Effective (NRs.)", "Key Activity / Production Rate" ]} rows={
          ctx.partners.flatMap((p, pi) => {
            const calc = combined.perPartner[pi];
            return p.exp.length
              ? p.exp.map((e) => {
                  const amt = parseMoney(e.totalAmountExclVat);
                  const part = parseMoney(e.participationPct) / 100 || 1;
                  const esc = parseFloat(e.escalationFactor) || 1;
                  const rateOk = parseMoney(e.requiredRate) <= 0 || parseMoney(e.achievedRate) >= 0.8 * parseMoney(e.requiredRate);
                  return [
                    <span>{e.contractName || "—"}</span>,
                    <span>{e.employer || "—"}</span>,
                    <span>{e.completionDate || "—"}</span>,
                    <span>{fmt(amt)}</span>,
                    <span>{e.participationPct || "100"}</span>,
                    <span>{e.escalationFactor || "1.0"}</span>,
                    <span>{fmt(amt * part * esc)}</span>,
                    <span>{e.keyActivity || "—"}: {e.achievedRate || "—"} vs {e.requiredRate || "—"} ({rateOk ? "PASS ≥80%" : "FAIL <80%"})</span>,
                  ];
                })
              : [[<span>No completed contracts entered</span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>]];
          })
        } />
        <p className="print-value tracking-normal" style={{ marginTop: "2mm", fontSize: "9pt" }}>
          Best Single Contract (escalated): NRs. {fmt(combined.maxExpEscalated)} (Required One Partner: NRs. {fmt(combined.expOneRequired)})
          {ctx.settings.complexWork && (
            <>
              Each Partner 10% (Complex): NRs. {fmt(combined.minExpEachEscalated)} (Required: NRs. {fmt(combined.expEachRequired)})
            </>
          )}
          Production Rate Check: {combined.perPartner.every((c) => c.expRatePass) ? "PASS (all key activities ≥ 80%)" : "FAIL (some key activity < 80%)"}
        </p>
      </div>
    </Page>
  );
}

/** Official PPMO SBD Section IV — Form EXP-2(a): Specific Experience (Each Partner) */
function FormEXP2a({ ctx, combined }: { ctx: PrintCtx; combined: ReturnType<typeof calcCombined> }) {
  return (
    <Page key="exp2a" ctx={ctx} title="Form EXP - 2(a): Specific Experience (Each Partner)" subtitle="Section III 2.4.2 — Each Partner ≥ 10% (Complex Work)">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">Specific Experience — Each Partner (Complex Work):</p>
        <p className="print-value tracking-normal" style={{ marginBottom: "2mm", fontSize: "9pt" }}>
          Each Partner must demonstrate ≥ 10% of Estimated Cost in similar works. Key Activity production rate ≥ 80%.
        </p>
        <Tbl head={[ "Partner", "Contract Name", "Employer", "Completion", "Total Amount excl. VAT", "Participation %", "Escalated Effective", "Key Activity / Rate Check" ]} rows={
          ctx.partners.flatMap((p, pi) => {
            const calc = combined.perPartner[pi];
            return p.exp.length
              ? p.exp.map((e) => {
                  const amt = parseMoney(e.totalAmountExclVat);
                  const part = parseMoney(e.participationPct) / 100 || 1;
                  const esc = parseFloat(e.escalationFactor) || 1;
                  const rateOk = parseMoney(e.requiredRate) <= 0 || parseMoney(e.achievedRate) >= 0.8 * parseMoney(e.requiredRate);
                  return [
                    <span>{p.name.trim() || `Partner ${pi + 1}`}</span>,
                    <span>{e.contractName || "—"}</span>,
                    <span>{e.employer || "—"}</span>,
                    <span>{e.completionDate || "—"}</span>,
                    <span>{fmt(amt)}</span>,
                    <span>{e.participationPct || "100"}</span>,
                    <span>{fmt(amt * part * esc)}</span>,
                    <span>{e.keyActivity || "—"}: {e.achievedRate || "—"} vs {e.requiredRate || "—"} ({rateOk ? "PASS ≥80%" : "FAIL <80%"})</span>,
                  ];
                })
              : [[<span>{p.name.trim() || `Partner ${pi + 1}`}</span>, <span>No contracts</span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>]];
          })
        } />
        <p className="print-value tracking-normal" style={{ marginTop: "2mm", fontSize: "9pt" }}>
          Each Partner Best (escalated): {ctx.partners.map((p, pi) => `${p.name.trim() || `Partner ${pi + 1}`}: NRs. ${fmt(combined.perPartner[pi].expEachBestEscalated)}`).join(" | ")}
        </p>
      </div>
    </Page>
  );
}

/** Official PPMO SBD Section IV — Form EXP-2(b): Key Activity Production Rates */
function FormEXP2b({ ctx, combined }: { ctx: PrintCtx; combined: ReturnType<typeof calcCombined> }) {
  return (
    <Page key="exp2b" ctx={ctx} title="Form EXP - 2(b): Key Activity Production Rates" subtitle="Section III 2.4.2 — Production Rate Verification">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">Key Activity Annual Production Rate Verification:</p>
        <Tbl head={[ "Partner", "Key Activity", "Required Rate", "Achieved Rate", "Status" ]} rows={
          ctx.partners.flatMap((p, pi) => {
            return p.exp.length
              ? p.exp.map((e) => {
                  const req = parseMoney(e.requiredRate);
                  const ach = parseMoney(e.achievedRate);
                  const rateOk = req <= 0 || ach >= 0.8 * req;
                  return [
                    <span>{p.name.trim() || `Partner ${pi + 1}`}</span>,
                    <span>{e.keyActivity || "—"}</span>,
                    <span>{req > 0 ? fmt(req) : "—"}</span>,
                    <span>{ach > 0 ? fmt(ach) : "—"}</span>,
                    <span>{rateOk ? "PASS (≥80%)" : "FAIL (<80%)"}</span>,
                  ];
                })
              : [[<span>{p.name.trim() || `Partner ${pi + 1}`}</span>, <span>No data</span>, <span></span>, <span></span>, <span></span>]];
          })
        } />
      </div>
    </Page>
  );
}

/** Price Adjustment Table */
function FormPriceAdjustment({ ctx }: { ctx: PrintCtx }) {
  const pa = ctx.priceAdj;
  const paTotal = (parseFloat(pa.nonAdjustable) || 0) + (parseFloat(pa.labor) || 0) + (parseFloat(pa.materials) || 0) + (parseFloat(pa.equipment) || 0);
  return (
    <Page key="pa" ctx={ctx} title="Table of Price Adjustment Data" subtitle="GCC 53.1 & GCC 53.6 — Non-Adjustable 0.15 + Labor + Materials + Equipment = 1.00">
      {headBlock(ctx)}
      <Tbl head={[ "Component", "Coefficient", "Description / Cost Element" ]} rows={[
        [<span>Non-Adjustable (a)</span>, <span>{pa.nonAdjustable || "0.15"}</span>, <span>Fixed portion</span>],
        [<span>Labor (b)</span>, <span>{pa.labor || "—"}</span>, <span>{pa.laborDesc || "—"}</span>],
        [<span>Materials (c)</span>, <span>{pa.materials || "—"}</span>, <span>{pa.materialsDesc || "—"}</span>],
        [<span>Equipment (d)</span>, <span>{pa.equipment || "—"}</span>, <span>{pa.equipmentDesc || "—"}</span>],
        [<span><strong>TOTAL (a+b+c+d)</strong></span>, <span><strong>{paTotal.toFixed(4)}</strong></span>, <span>{Math.abs(paTotal - 1) < 0.0001 ? "PASS (= 1.00)" : "FAIL — must sum to 1.00"}</span>],
      ]} />
      <Sec label="Note:">Coefficients must sum to 1.00. Non-Adjustable portion is fixed at 0.15 per GCC 53.1 unless the BDS specifies otherwise.</Sec>
    </Page>
  );
}

/** PER-1 & PER-2 Personnel Resumes */
function FormPER({ ctx }: { ctx: PrintCtx }) {
  return (
    <Page key="per" ctx={ctx} title="Forms PER-1 & PER-2 — Personnel Resumes" subtitle="Section IV — Key Personnel">
      {headBlock(ctx)}
      <Tbl head={[ "Role", "Name", "Qualification", "Experience (Years)", "DOB / Citizenship", "Education / Training" ]} rows={
        ctx.personnel.map((r, i) => {
          const d = ctx.perDetails[String(i)];
          return [
            <span>{r.role}</span>, <span>{r.name || "—"}</span>, <span>{r.qualification || "—"}</span>,
            <span>{r.experience || "—"}</span>, <span>{d ? `${d.dob || "—"} / ${d.citizenshipNo || "—"}` : "—"}</span>,
            <span>{d ? `${d.education || "—"}${d.training ? ` · ${d.training}` : ""}` : "—"}</span>,
          ];
        })
      } />
      {ctx.personnel.map((r, i) => {
        const d = ctx.perDetails[String(i)];
        if (!d) return null;
        return (
          <div key={i} className="print-section">
            <p className="print-label">PER-{i + 1} Detail — {r.role}: {r.name || "—"}</p>
            <p className="print-value tracking-normal">Father: {d.fatherName || "—"} · Address: {d.address || "—"} · Languages: {d.languages || "—"}</p>
            <p className="print-value tracking-normal">Employment History: {d.employmentHistory || "—"}</p>
          </div>
        );
      })}
    </Page>
  );
}

/** EQU Equipment Schedule */
function FormEQU({ ctx }: { ctx: PrintCtx }) {
  return (
    <Page key="equ" ctx={ctx} title="Form EQU — Owned & Leased Equipment" subtitle="Section IV — Equipment Schedule">
      {headBlock(ctx)}
      <Tbl head={[ "Item", "Description / Model", "Capacity", "Qty", "Ownership", "Make/Model & Year", "Location / Condition" ]} rows={
        ctx.equipment.map((r, i) => {
          const d = ctx.equDetails[String(i)];
          return [
            <span>{r.item}</span>, <span>{r.description || "—"}</span>, <span>{r.capacity || "—"}</span>,
            <span>{r.quantity || "—"}</span>, <span>{d?.ownership || "Owned"}</span>,
            <span>{d ? `${d.makeModel || "—"} (${d.year || "—"})` : "—"}</span>,
            <span>{d ? `${d.location || "—"} / ${d.condition || "—"}` : "—"}</span>,
          ];
        })
      } />
    </Page>
  );
}

/** Site Organization / Method Statement */
function FormSite({ ctx }: { ctx: PrintCtx }) {
  return (
    <Page key="site" ctx={ctx} title="Site Organization, Method Statement & Mobilization Schedule" subtitle="Section IV — Technical Proposal">
      {headBlock(ctx)}
      <Sec label="Method Statement:">{ctx.methodStatement || "—"}</Sec>
      <Sec label="Mobilization Schedule:">{ctx.mobilizationSchedule || "—"}</Sec>
      <Sec label="Key Personnel:">See PER-1/PER-2 above.</Sec>
      <Sec label="Equipment:">See Form EQU above.</Sec>
    </Page>
  );
}

/** BoQ */
function FormBoQ({ ctx }: { ctx: PrintCtx }) {
  const boqTotal = ctx.boqRows.reduce((s, r) => s + parseMoney(r.qty) * parseMoney(r.rate), 0);
  const boqAdj = parseFloat(ctx.boqAdjustPct) || 0;
  const boqAdjusted = boqTotal * (1 + boqAdj / 100);
  const performanceSecurityDisplay = parseMoney(ctx.performanceSecurityAmount) > 0 ? parseMoney(ctx.performanceSecurityAmount) : ctx.performanceSecurityCalc;
  const bidSecurityDisplay = parseMoney(ctx.bidSecurityAmount) > 0 ? parseMoney(ctx.bidSecurityAmount) : ctx.bidSecurityCalc;
  return (
    <Page key="boq" ctx={ctx} title="Priced Bill of Quantities (BoQ)" subtitle="Section IV — Price Schedule">
      <Tbl head={[ "Item No.", "Description", "Unit", "Quantity", "Rate (NRs.)", "Amount (NRs.)" ]} rows={
        [
          ...ctx.boqRows.map((r) => [<span>{r.no}</span>, <span>{r.desc}</span>, <span>{r.unit}</span>, <span>{r.qty}</span>, <span>{fmt(parseMoney(r.rate))}</span>, <span>{fmt(parseMoney(r.qty) * parseMoney(r.rate))}</span>]),
          [<span><strong>Total BoQ Amount</strong></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span><strong>{fmt(boqTotal)}</strong></span>],
          [<span><strong>Adjusted Total ({boqAdj}%)</strong></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span><strong>{fmt(boqAdjusted)}</strong></span>],
        ]
      } />
      <Sec label="Below % vs Estimate (ITB 32.2/35.2):">{ctx.belowPct.toFixed(2)}% below {ctx.isLowBidDisqualified ? "— DISQUALIFIED (>30%)" : ""}</Sec>
      <Sec label="Performance Security:">NRs. {fmt(performanceSecurityDisplay)}</Sec>
      <Sec label="Bid Security:">NRs. {fmt(bidSecurityDisplay)} ({ctx.bidSecurityRate}% of bid) · Front-loading additional: NRs. {fmt(ctx.frontLoadingAdditional)}</Sec>
    </Page>
  );
}

/** Bilingual Self-Declaration (स्व-घोषणापत्र) */
function FormSelfDeclaration({ ctx }: { ctx: PrintCtx }) {
  return (
    <Page key="self-decl" ctx={ctx} title="स्व-घोषणापत्र (Self-Declaration)" subtitle="Section IV — Official Declaration">
      {headBlock(ctx)}
      <Sec label="विषयः स्व-घोषणापत्र (Self-Declaration) पेश गरिएको सम्बन्धमा ।">
        {`१. सार्वजनिक खरिद ऐन, २०६३ को दफा ६३ र सार्वजनिक खरिद नियमावली, २०६४ बमोजिम यस फर्म/कम्पनी तथा यसका सञ्चालक/प्रोप्राइटर सार्वजनिक खरिद अनुगमन कार्यालय (PPMO) वा प्रचलित नेपाल कानुन बमोजिम कालोसूचीमा परेको छैन र कालोसूचीमा पर्ने किसिमको कुनै कसुर गरेको छैन ।
        \n२. प्रस्तावित खरिद कारबाहीमा यस फर्म/कम्पनीको कुनै किसिमको स्वार्थ बाझिएको छैन र बोलपत्र मूल्याङ्कन प्रक्रियालाई प्रभाव पार्ने कुनै कार्य गरेको छैन ।
        \n३. सम्बन्धित पेशा वा व्यवसाय सम्बन्धी कसुरमा कुनै सजाय पाएको छैन तथा सार्वजनिक खरिद नियमावली (संशोधनसहित) बमोजिम ५ (पाँच) वटाभन्दा बढी निर्माण कार्यका ठेक्काहरू चालु नरहेको व्यहोरा प्रमाणित गर्दछु ।
        \n४. यस बोलपत्र साथ पेश गरिएका सम्पूर्ण प्रमाणपत्र, इजाजतपत्र, कर चुक्ता तथा विवरणहरू सत्य, तथ्य र दुरुस्त छन् । यदि पछि कुनै व्यहोरा झूटो वा कालोसूचीमा परेको ठहरिन आएमा प्रचलित कानुन बमोजिम बोलपत्र जमानत जफत हुने लगायतको जस्तोसुकै कारबाही र सजाय सहुँला बुझाउँला भनी मेरो/हाम्रो राजीखुसीले यो स्व-घोषणापत्र लेखी सहीछाप गरी तहाँ कार्यालय समक्ष पेश गरेको छु/छौं ।`}
      </Sec>
      <Sec label="English Version:">
        {`1. In accordance with Section 63 of the Public Procurement Act, 2063 and the Public Procurement Rules, 2064, we declare that this firm/company and its directors/proprietors are not blacklisted by the Public Procurement Monitoring Office (PPMO) or under prevailing Nepali law, and have committed no offense leading to blacklisting.
        \n2. We declare no conflict of interest in the proposed procurement process and that we have not engaged in any action to influence the bid evaluation process.
        \n3. We certify that we have not been penalized for any professional or business-related offense and that we have fewer than 5 (five) active construction contracts in accordance with the Public Procurement Rules (as amended).
        \n4. All certificates, licenses, tax clearances, and details submitted with this bid are true, factual, and accurate. If any information is found to be false or if we are found to be blacklisted later, we hereby accept any action taken against us, including forfeiture of bid security, under prevailing laws.`}
      </Sec>
      <div className="print-section">
        <p className="print-label">Signature Block:</p>
        <div className="print-value tracking-normal" style={{ whiteSpace: "pre-line", lineHeight: 1.8 }}>
          {`Authorized Signature & Official Stamp: [Signature & Stamp]
Name: ${val(ctx.proprietor)}
Designation: ${val(ctx.designation)}`}
        </div>
      </div>
    </Page>
  );
}

/** Power of Attorney — Bilingual with Citizenship No. & District, two signature boxes, NO attachments */
function FormPoA({ ctx }: { ctx: PrintCtx }) {
  const firmNp = opt(ctx.firmNp);
  const repCitizenship = opt(ctx.perDetails?.["0"]?.citizenshipNo) || "";
  
  return (
    <Page key="poa" ctx={ctx} title="Power of Attorney (अख्तियारनामा)" subtitle="Section IV — Auto-generated">
      <Sec label="">
        {`पत्र संख्या: ${BLANK}
        We, ${val(ctx.firmEn)}${firmNp ? ` (${firmNp})` : ""}, having its registered office at ${val(ctx.address)}, do hereby appoint and authorize ${val(ctx.authorizedRepName)}${opt(ctx.authorizedRepDesignation) ? `, ${opt(ctx.authorizedRepDesignation)}` : ""}, as our true and lawful attorney-in-fact.
        <br />
        <strong>Representative Details:</strong>
        <br />
        Name: ${val(ctx.authorizedRepName)}
        <br />
        Citizenship No.: ${repCitizenship || BLANK}
        <br />
        District: ${BLANK}
        `}
      </Sec>
      <Sec label="">{`The Authorized Representative is hereby granted full authority to sign, submit, modify, withdraw and execute, on our behalf, the Bid and all related documents for Contract Identification No. ${val(ctx.contractId)} — ${val(ctx.projectName)}.`}</Sec>
      <Sec label="">{`This Power of Attorney shall remain valid for the bid validity period of ${ctx.bidValidity} days.`}</Sec>
      <Sec label="">{`Executed at ${val(ctx.poaPlace)} on ${val(ctx.poaDate)}.`}</Sec>
      <div className="print-sign-block" style={{ marginTop: "10mm" }}>
        <div className="print-sign-inner">
          <div className="print-sign-col">
            <div className="print-sig-rule" />
            <div className="print-sig-label">
              <span className="print-sig-name">{val(ctx.proprietor)}</span>
              <br />
              {val(ctx.designation)}
            </div>
          </div>
        </div>
      </div>
    </Page>
  );
}

/** JV Agreement */
function FormJV({ ctx }: { ctx: PrintCtx }) {
  const shareTotal = ctx.partners.reduce((s, p) => s + parseMoney(p.share), 0);
  return (
    <Page key="jv" ctx={ctx} title="Joint Venture (JV) Agreement" subtitle="Section IV — Auto-generated template · Technical Bid Item A8 · ITB 4.1">
      <div className="print-section"><p className="print-value tracking-normal">{`This Joint Venture Agreement is made at ${val(ctx.jvAgreementPlace)} on ${val(ctx.jvAgreementDate)}, for Contract Identification No. ${val(ctx.contractId)} — ${val(ctx.projectName)}.`}</p></div>
      <Tbl head={[ "Partner", "Share %", "Designation" ]} rows={
        [
          ...ctx.partners.map((p, i) => [<span>{p.name.trim() || `Partner ${i + 1}`}</span>, <span>{p.share || "—"}</span>, <span>{i === 0 ? "Lead Partner" : "Partner"}</span>]),
          [<span><strong>Total</strong></span>, <span><strong>{shareTotal.toFixed(1)}%</strong></span>, <span>{Math.abs(shareTotal - 100) < 0.01 ? "PASS — sums to 100%" : "FAIL — must sum to 100%"}</span>],
        ]
      } />
      <div className="print-section"><p className="print-value tracking-normal">{`Lead Partner: ${val(ctx.partners[0]?.name)} is designated as the Lead Partner and is authorized to act on behalf of the Joint Venture, including signing and submitting the Bid and receiving instructions and payments on behalf of all partners.`}</p></div>
      <div className="print-section"><p className="print-value tracking-normal"><strong>Joint & Several Liability (ITB 4.1):</strong> All partners shall be jointly and severally liable for the execution of the Contract in accordance with the Contract terms.</p></div>
      <div className="print-section"><p className="print-value tracking-normal">{`Authorized Representative: ${val(ctx.authorizedRepName)}${opt(ctx.authorizedRepDesignation) ? `, ${opt(ctx.authorizedRepDesignation)}` : ""}.`}</p></div>
    </Page>
  );
}

/** EQC Gap Summary */
function FormGapSummary({ ctx, combined }: { ctx: PrintCtx; combined: ReturnType<typeof calcCombined> }) {
  const eachPct = parseMoney(ctx.settings.eachPartnerPct) || 25;
  const onePct = parseMoney(ctx.settings.onePartnerPct) || 40;
  const bestK = Math.min(10, Math.max(1, parseInt(ctx.settings.bestK, 10) || 3));
  const bidSecurityDisplay = parseMoney(ctx.bidSecurityAmount) > 0 ? parseMoney(ctx.bidSecurityAmount) : ctx.bidSecurityCalc;
  const performanceSecurityDisplay = parseMoney(ctx.performanceSecurityAmount) > 0 ? parseMoney(ctx.performanceSecurityAmount) : ctx.performanceSecurityCalc;
  return (
    <Page key="gap" ctx={ctx} title="Qualification & Gap Analysis Summary (पुग / अपुग)" subtitle={`${ctx.tierLabel} — Section III EQC · Best ${bestK} of last 10 years`}>
      <Tbl head={[ "Criterion", "Required (NRs.)", "Bidder (NRs.)", "Surplus / Shortfall", "Status" ]} rows={
        [
          [<span>AACT Combined (100%)</span>, <span>{fmt(combined.requiredAact)}</span>, <span>{fmt(combined.combinedAact)}</span>, <span>{fmt(combined.combinedAact - combined.requiredAact)}</span>, <span>{combined.combinedAact >= combined.requiredAact ? "PASS" : "SHORTFALL"}</span>],
          [<span>AACT Each ({eachPct}%)</span>, <span>{fmt(combined.requiredAact * eachPct / 100)}</span>, <span>{fmt(combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0)}</span>, <span>{fmt((combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0) - combined.requiredAact * eachPct / 100)}</span>, <span>{(combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0) >= combined.requiredAact * eachPct / 100 ? "PASS" : "SHORTFALL"}</span>],
          [<span>AACT One ({onePct}%)</span>, <span>{fmt(combined.requiredAact * onePct / 100)}</span>, <span>{fmt(combined.maxAact)}</span>, <span>{fmt(combined.maxAact - combined.requiredAact * onePct / 100)}</span>, <span>{combined.maxAact >= combined.requiredAact * onePct / 100 ? "PASS" : "SHORTFALL"}</span>],
          [<span>Cash Flow Combined (100%)</span>, <span>{fmt(combined.requiredCashFlow)}</span>, <span>{fmt(combined.combinedFin3)}</span>, <span>{fmt(combined.combinedFin3 - combined.requiredCashFlow)}</span>, <span>{combined.combinedFin3 >= combined.requiredCashFlow ? "PASS" : "SHORTFALL"}</span>],
          [<span>Bid Capacity Combined (100%)</span>, <span>{fmt(combined.requiredBidCapacity)}</span>, <span>{fmt(combined.combinedBidCapacity)}</span>, <span>{fmt(combined.combinedBidCapacity - combined.requiredBidCapacity)}</span>, <span>{combined.combinedBidCapacity >= combined.requiredBidCapacity ? "PASS" : "SHORTFALL"}</span>],
          [<span>Specific Experience One ({combined.expOnePct * 100}%)</span>, <span>{fmt(combined.expOneRequired)}</span>, <span>{fmt(combined.maxExpEscalated)}</span>, <span>{fmt(combined.maxExpEscalated - combined.expOneRequired)}</span>, <span>{combined.maxExpEscalated >= combined.expOneRequired ? "PASS" : "SHORTFALL"}</span>],
        ]
      } />
      <Sec label="Bid Security:">{fmt(bidSecurityDisplay)} NRs. · Validity {ctx.bidSecurityValidity}d</Sec>
      <Sec label="Performance Security:">{fmt(performanceSecurityDisplay)} NRs.</Sec>
      {ctx.settings.multiLot && (
        <Sec label="Multi-Lot Aggregated (Section III 1.2):">
          AACT Req NRs. {fmt(combined.multiLotAactRequired)} · EXP Req NRs. {fmt(combined.multiLotExpRequired)} · Cash Req NRs. {fmt(combined.multiLotCashRequired)} · BidCap Req NRs. {fmt(combined.multiLotBidCapRequired)}
        </Sec>
      )}
    </Page>
  );
}

/** eGP Checklist */
function FormEgpChecklist({ ctx }: { ctx: PrintCtx }) {
  return (
    <Page key="egp" ctx={ctx} title="e-GP Pre-Submission Audit Checklist (ITB 21.1(b) / 23.1(b))" subtitle="PPMO e-GP Mandatory Document Checklist & Non-Responsive Risk Gatekeeper">
      <Sec label="Readiness:">{ctx.egpScore}% ({ctx.egpReady}/{ctx.egpTotal}) · Mode: {ctx.isJV ? "Joint Venture" : "Single Entity"} · Contract: {ctx.contractId || "—"} — {ctx.projectName || "—"}</Sec>
      <div className="print-section" style={{ border: ctx.egpRisk ? "2px solid #b91c1c" : "2px solid #047857", background: ctx.egpRisk ? "#fef2f2" : "#ecfdf5", padding: "3mm" }}>
        <p style={{ fontWeight: "bold", color: ctx.egpRisk ? "#b91c1c" : "#047857" }}>
          {ctx.egpRisk ? "⚠️ NON-RESPONSIVE RISK (Note a): Missing mandatory document(s) will cause automatic bid rejection." : "CLEAR — all active mandatory documents ready."}
        </p>
        <p><strong>Confidentiality Guard (ITB 11.5 / 12.5):</strong> Do NOT upload any price/BoQ details inside the Technical Bid envelope/PDFs.</p>
      </div>
      <Tbl head={[ "Item", "Requirement", "Format", "Status" ]} rows={
        [
          ...ctx.egpTechItems.map((it) => [<span>A{it.no}. {it.title}</span>, <span>{it.requirement}</span>, <span>{it.format}</span>, <span>{!it.active ? "N/A" : it.ready ? "READY" : "MISSING"}</span>]),
          ...ctx.egpPriceItems.map((it) => [<span>B{it.no}. {it.title}</span>, <span>{it.requirement}</span>, <span>{it.format}</span>, <span>{!it.active ? "N/A" : it.ready ? "READY" : "MISSING"}</span>]),
        ]
      } />
    </Page>
  );
}

export function renderAllPrintPages(ctx: PrintCtx): ReactNode {
  const combined = calcCombined(ctx.partners, ctx.settings, ctx.estimate, ctx.quoted);
  const bidderLine = `${val(ctx.firmEn)}${opt(ctx.firmNp) ? ` (${opt(ctx.firmNp)})` : ""} — ${val(ctx.proprietor)}${opt(ctx.designation) ? `, ${opt(ctx.designation)}` : ""}`;
  const pages: ReactNode[] = [];

  // Core forms — ALWAYS printed
  pages.push(<FormLetterOfTechnicalBid key="tech" ctx={ctx} bidderLine={bidderLine} />);
  pages.push(<FormSelfDeclaration key="self-decl" ctx={ctx} />);

  if (ctx.isTwoEnvelope) {
    pages.push(<FormLetterOfPriceBid key="price" ctx={ctx} bidderLine={bidderLine} />);
  }

  pages.push(<FormPriceAdjustment key="pa" ctx={ctx} />);
  pages.push(<FormELI1 key="eli1" ctx={ctx} />);
  pages.push(<FormELI2 key="eli2" ctx={ctx} />);
  pages.push(<FormELI3 key="eli3" ctx={ctx} combined={combined} />);
  pages.push(<FormLIT1 key="lit1" ctx={ctx} combined={combined} />);

  // Conditional Experience Forms — ONLY when experienceRequired is true (default false for Tier B NCB 1S1E)
  if (ctx.experienceRequired) {
    pages.push(<FormEXP1 key="exp1" ctx={ctx} combined={combined} />);
    if (ctx.settings.complexWork) {
      pages.push(<FormEXP2a key="exp2a" ctx={ctx} combined={combined} />);
      pages.push(<FormEXP2b key="exp2b" ctx={ctx} combined={combined} />);
    }
  }

  // Core forms continued — ALWAYS printed
  pages.push(<FormPER key="per" ctx={ctx} />);
  pages.push(<FormEQU key="equ" ctx={ctx} />);

  if (!ctx.isTierA) {
    pages.push(<FormSite key="site" ctx={ctx} />);
  }

  pages.push(<FormBoQ key="boq" ctx={ctx} />);
  pages.push(<FormPoA key="poa" ctx={ctx} />);

  if (ctx.isJV) {
    pages.push(<FormJV key="jv" ctx={ctx} />);
  }

  // EQC Gap Summary — ALWAYS printed
  pages.push(<FormGapSummary key="gap" ctx={ctx} combined={combined} />);

  // eGP Checklist — ALWAYS printed
  pages.push(<FormEgpChecklist key="egp" ctx={ctx} />);

  return <>{pages}</>;
}

export function fmt0Export(n: number): string { return fmt0(n); }