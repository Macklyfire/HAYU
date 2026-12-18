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
  signatureDataUrl: string | null;
  stampDataUrl: string | null;
  procurementTier: string;
  includeFullEqc: boolean;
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
  showVerifyQr?: boolean;
  verificationCode?: string;
  yearOfConstitution: string;
  employerSsfNo: string;
  declarationYear: string;
  verificationUrl?: string;
}

/** Bilingual constants */
const NP_LINE_HEIGHT = 1.75;
const EN_LINE_HEIGHT = 1.6;
const BLANK = "________________________";
function val(v: string | undefined | null): string {
  const t = (v || "").trim();
  return t ? stripSoftHyphens(t) : BLANK;
}
function opt(v: string | undefined | null): string {
  return stripSoftHyphens((v || "").trim());
}
function containsDevanagari(text: string): boolean {
  if (!text) return false;
  const devaRange = /[\u0900-\u097F]/;
  return devaRange.test(text);
}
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
        )}
      </div>
      <div className="print-content tracking-normal">
        <h1 className="print-title">{title}</h1>
        {subtitle && <p className="print-subtitle">{subtitle}</p>}
        {children}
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
                    {designation && designation !== signatoryName && (<><br />{designation}</>)}
                    {firmEn && (<><br />{firmEn}</>)}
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
function getLineHeight(text: string): number {
  return containsDevanagari(text) ? NP_LINE_HEIGHT : EN_LINE_HEIGHT;
}
function Sec({ label, children }: { label: string; children: ReactNode }) {
  const childrenText = typeof children === "string" ? children : String(children);
  const lineHeight = getLineHeight(childrenText);
  return (
    <div className="print-section">
      {label && <p className="print-label">{label}</p>}
      <p className="print-value tracking-normal" style={{ textAlign: "justify", lineHeight }}>{children}</p>
    </div>
  );
}
function headBlock(ctx: PrintCtx) {
  return (
    <div className="print-head-grid">
      <div><span className="print-label">To:</span> <span className="tracking-normal">{val(ctx.employer)}</span></div>
      <div><span className="print-label">Contract ID:</span> <span>{val(ctx.contractId)}</span></div>
      <div className="print-head-wide"><span className="print-label">Project:</span> <span className="tracking-normal">{val(ctx.projectName)}</span></div>
    </div>
  );
}
/** Bilingual Self-Declaration (स्व-घोषणापत्र) */
function FormSelfDeclaration({ ctx }: { ctx: PrintCtx }) {
  const firmEn = val(ctx.firmEn);
  const firmNp = opt(ctx.firmNp);
  const letterNo = val(ctx.letterNo) || val(ctx.declarationYear) || "२०८३/८४ (2083/84)";
  const proprietor = val(ctx.proprietor);
  const designation = val(ctx.designation);
  const declarationDate = val(ctx.declarationDate);
  const declarationPlace = val(ctx.declarationPlace);
  const noticeNo = val(ctx.noticeNo);
  const contractId = val(ctx.contractId);
  const projectName = val(ctx.projectName);
  const employer = val(ctx.employer);
  const address = val(ctx.address);

  return (
    <Page key="self-decl" ctx={ctx} title="Self-Declaration (स्व-घोषणापत्र)" subtitle="Section IV — Mandatory Compliance">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">पत्र संख्या / Letter No.: {letterNo}</p>
        <p className="print-label">चलानी नं. / Dispatch No.: {BLANK}</p>
        <div className="print-value tracking-normal" style={{ textAlign: "justify", lineHeight: NP_LINE_HEIGHT, whiteSpace: "pre-line", marginTop: "3mm" }}>
{`विषयः स्व-घोषणापत्र (Self-Declaration) पेश गरिएको सम्बन्धमा ।

उपरोक्त सम्बन्धमा तहाँ कार्यालयबाट प्रकाशित बोलपत्र आह्वानको सूचना नं. ${noticeNo} (ठेक्का नं. ${contractId}), आयोजनाको नाम ${projectName} को निर्माण कार्यको बोलपत्र खरिद प्रक्रियामा सहभागी हुन यस फर्म/कम्पनीको तर्फबाट देहाय बमोजिमको स्व-घोषणा गर्दछु/गर्दछौंः

Subject: Submission of Self-Declaration

We, ${firmEn}${firmNp ? ` (${firmNp})` : ""}, having our principal place of business at ${address}, hereby submit our Self-Declaration in the bid process for Construction Work under ${projectName}, Contract ID: ${contractId} as requested in Notice No. ${noticeNo} from the Office of the Public Procurement Authority (PPA):

१. कालोसूची तथा अयोग्यता सम्बन्धीः सार्वजनिक खरिद ऐन, २०६३ को दफा ६३ र सार्वजनिक खरिद नियमावली, २०६४ बमोजिम यस फर्म/कम्पनी तथा यसका सञ्चालक/प्रोप्राइटर सार्वजनिक खरिद अनुगमन कार्यालय (PPMO) वा प्रचलित नेपाल कानुन बमोजिम कालोसूचीमा परेको छैन र कालोसूचीमा पर्ने किसिमको कुनै कसुर गरेको छैन ।

1. No Blacklisting / Ineligibility: We have not been blacklisted under the Public Procurement Act, 2063 (Section 63) and Public Procurement Rules, 2064, nor have we committed any offense that would result in blacklisting under prevailing Nepali law.

२. स्वार्थ नबाझिएको सम्बन्धीः प्रस्तावित खरिद कारबाहीमा यस फर्म/कम्पनीको कुनै किसिमको स्वार्थ बाझिएको छैन र बोलपत्र मूल्याङ्कन प्रक्रियालाई प्रभाव पार्ने कुनै कार्य गरेको छैन ।

2. No Conflict of Interest: In the proposed procurement proceedings, this form/company has no conflict of interest and has not done any act that would influence the Bid Price Evaluation process.

३. पेशागत कसुर तथा चालु ठेक्का सीमा सम्बन्धीः सम्बन्धित पेशा वा व्यवसाय सम्बन्धी कसुरमा कुनै सजाय पाएको छैन तथा सार्वजनिक खरिद नियमावली (संशोधनसहित) बमोजिम ५ (पाँच) वटाभन्दा बढी निर्माण कार्यका ठेक्काहरू चालु नरहेको व्यहोरा प्रमाणित गर्दछु ।

3. No Professional Offense & Running Contracts Limit (ITB 4.9): I/we have not been punished for any offense relating to the concerned profession or business, and hereby certify that I/we have not more than five running construction contracts in accordance with the Public Procurement Rules, 2064 (with Amendment).

४. कागजातको सत्यता र कानुनी दायित्व सम्बन्धीः यस बोलपत्र साथ पेश गरिएका सम्पूर्ण प्रमाणपत्र, इजाजतपत्र, कर चुक्ता तथा विवरणहरू सत्य, तथ्य र दुरुस्त छन् । यदि पछि कुनै व्यहोरा झूटो वा कालोसूचीमा परेको ठहरिन आएमा प्रचलित कानुन बमोजिम बोलपत्र जमानत जफत हुने लगायतको जस्तोसुकै कारबाही र सजाय सहुँला बुझाउँला भनी मेरो/हाम्रो राजीखुसीले यो स्व-घोषणापत्र लेखी सहीछाप गरी तहाँ कार्यालय समक्ष पेश गरेको छु/छौं ।

4. Authenticity & Legal Liability (ITB 4.9): All documents, certificates, registrations, tax clearances and details submitted along with this Bid are true, accurate and complete. If any irregularity occurs later or a bidder is found blacklisted, I/we accept that all actions, penalties, recovery of proceeds or confiscation of securities as per prevailing law shall be borne by me/we, and I/we hereby certify that I have copied this Self-Declaration correctly and submitted it to the Office for verification.

Subject: Submission of Self-Declaration`}</div>
      </div>
      <div className="print-section" style={{ marginTop: "5mm" }}>
        <p className="print-label">Signature / Stamp · हस्ताक्षर / सीउमा:</p>
        <div className="print-value tracking-normal" style={{ whiteSpace: "pre-line", lineHeight: 1.8, textAlign: "justify" }}>
          {`Name / नाम: ${proprietor}
Designation / पद: ${designation}
Date / मिति: ${declarationDate || BLANK}
Place / स्थान: ${declarationPlace || BLANK}`}</div>
      </div>
    </Page>
  );
}
function FormLetterOfPriceBid({ ctx, bidderLine }: { ctx: PrintCtx; bidderLine: string }) {
  const performanceSecurityDisplay = parseMoney(ctx.performanceSecurityAmount) > 0 ? parseMoney(ctx.performanceSecurityAmount) : ctx.performanceSecurityCalc;
  const lotRows = ctx.settings.multiLot
    ? ctx.lots.map((l) => (<span>{l.name}</span>, <span>NRs. {fmt(parseMoney(l.quoted))}</span>, <span>{amountInWords(l.quoted)}</span>))
    : [[<span>{val(ctx.projectName)}</span>, <span>NRs. {fmt(ctx.quoted)}</span>, <span>{amountInWords(String(ctx.quoted))}</span>]];
  const commRows = ctx.commissions.map((c) => (<span>{c.lot}</span>, <span>{c.commissionPct}%</span>, <span>NRs. {fmt(parseMoney(c.commissionAmount))}</span>));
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
      <Sec label="Option 1, in case of single contract">{`Total price is: NRs. ${fmt(ctx.quoted)} (${amountInWords(String(ctx.quoted))})`}</Sec>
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
      <Sec label="Commissions, gratuities, or fees (ITB 4.6):">
        <Tbl head={[ "Name of Recipient", "Address", "Reason", "Amount (NRs.)" ]} rows={[
          (<span>None</span>, <span>—</span>, <span>—</span>, <span>0</span>),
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
function FormELI1({ ctx }: { ctx: PrintCtx }) {
  return (
    <Page key="eli1" ctx={ctx} title="Form ELI - 1: Bidder's Information Sheet" subtitle="Section IV — PPMO SBD">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">Bidder's Information Sheet (ELI-1):</p>
        <Tbl head={[ "Item", "Details" ]} rows={[
          (<span>Bidder's legal name</span>, <span>{val(ctx.firmEn)}{opt(ctx.firmNp) ? ` (${opt(ctx.firmNp})` : ""}</span>),
          (<span>In case of JV, legal name of each partner</span>, <span>{ctx.isJV ? ctx.partners.map((p, i) => <span key={i}>{p.name.trim() || `Partner ${i + 1}`}</span>) : "Single Entity — Not applicable"}</span>),
          (<span>Bidder's country of constitution</span>, <span>Nepal</span>),
          (<span>Bidder's year of constitution</span>, <span>{val(ctx.yearOfConstitution) || BLANK}</span>),
          (<span>Bidder's legal address</span>, <span>{val(ctx.address)}</span>),
          (<span>Bidder's authorized representative</span>, <span>{val(ctx.proprietor)}{opt(ctx.designation) ? `, ${opt(ctx.designation)}` : ""}</span>),
          (<span>Employer SSF No.</span>, <span>{val(ctx.employerSsfNo) || BLANK}</span>),
        ]} />
        <p className="print-value tracking-normal" style={{ marginTop: "2mm", fontSize: "9pt" }}>
          Attached are copies of original documents of: (1) Articles of incorporation/constitution, (2) Authorization to represent per ITB 17.2, (3) In case of JV, letter of intent or JV agreement per ITB 4.1, (4) Government-owned entity documents per ITB 4.5
        </p>
      </div>
    </Page>
  );
}
function FormELI2({ ctx }: { ctx: PrintCtx }) {
  if (!ctx.isJV) return null;
  return (
    <Page key="eli2" ctx={ctx} title="Form ELI - 2: JV Information Sheet" subtitle="Section IV — PPMO SBD (BDS ITB 4.1(a) — max 3 partners)">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">JV Information Sheet (ELI-2):</p>
        <Tbl head={[ "Bidder's legal name", "JV Partner's or Subcontractor's legal name", "Country of constitution", "Year of constitution", "Legal address in country of constitution", "Authorized representative information" ]} rows={ctx.partners.map((p, i) => (
          (<span>{i === 0 ? "Lead Partner" : `Partner ${i + 1}`}</span>,
          <span>{p.name.trim() || "—"}</span>,
          <span>Nepal</span>,
          <span>{val(ctx.yearOfConstitution) || BLANK}</span>,
          <span>{val(ctx.address)}</span>,
          <span>{val(ctx.proprietor)}{opt(ctx.designation) ? `, ${opt(ctx.designation)}` : ""}</span>,
        ))}
        />)
      </div>
    </Page>
  );
}
function FormELI3({ ctx, combined }: { ctx: PrintCtx; combined: ReturnType<typeof calcCombined> }) {
  const partnersData = (ctx.partners || []) as any[];
  return (
    <Page key="eli3" ctx={ctx} title="Form ELI - 3: Bidder's Running Contracts" subtitle="Section III 2.1.6 — ITB 4.10 & 4.11">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">Running Contracts Declaration (ITB 4.10 &amp; 4.11):</p>
        <Tbl head={[ "Name of Office", "Contract Identification No.", "Source of Fund*", "Date of Issuance of Letter of Acceptance", "Status of Contract**", "Date of Issuance of Taking Over Certificate***" ]} rows={partnersData.flatMap((p) => {
          const runningList = p.running || [];
          return runningList.length
            ? runningList.map((r: any) => (
                (<span>{r.officeName || "—"}</span>,
                <span>{r.contractId || "—"}</span>,
                <span>{r.sourceFund || "GoN"}</span>,
                <span>{r.loaDate || "—"}</span>,
                <span>{r.status || "Running"}</span>,
                <span>{r.takingOverDate || "—"}</span>,
              ))
              : (<span>No running contracts declared</span>, <span>—</span>, <span>—</span>, <span>—</span>, <span>—</span>, <span>—</span>);
        })}
        />
        <p className="print-value tracking-normal" style={{ marginTop: "3mm", fontSize: "8pt", lineHeight: 1.5, textAlign: "justify" }}>
          {`* Mention GON funded or DP funded or Other PE (Insert name) funded
          ** Mention "Yet to sign" if contract is not signed, "Running" if contract has been signed and contract is running and "Substantially completed" if taking over certificate has been issued.
          *** Insert date of issuance of taking over certificate if the awarded contract has been substantially completed and taking over certificate has been issued.
          ****Note: Following Procurement of Works contracts shall not be counted for this purpose: a) The works for which tender were invited or contracts accepted before 2078-12-03 B.S (March 17, 2022 A.D). b) The works for which tender have been invited and contracts accepted after 2078-12-03 B.S (March 17, 2022 A.D) but the work acceptance report has been approved according to Rule 117 of PPR. c) The works for which tenders were invited or contracts accepted under all types of foreign assistance.`}
        </p>
        {combined.perPartner && combined.perPartner.map((calc, pi) => {
          const p = partnersData[pi];
          return (
            <p key={pi} className="print-value tracking-normal" style={{ marginTop: "1mm", fontSize: "9pt" }}>
              {p?.name?.trim() || `Partner ${pi + 1}`}: Active GoN Running Count: {calc.activeRunning} — {calc.runningPass ? "PASS (< 5)" : "DISQUALIFIED (>= 5)"}
            </p>
          );
        })}
      </div>
    </Page>
  );
}
function FormLIT1({ ctx, combined }: { ctx: PrintCtx; combined: ReturnType<typeof calcCombined> }) {
  const partnersData = (ctx.partners || []) as any[];
  return (
    <Page key="lit1" ctx={ctx} title="Form LIT - 1: Pending Litigation" subtitle="Section III 2.2.1 — Criteria 2.2">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">Pending Litigation Declaration:</p>
        <p className="print-value tracking-normal" style={{ marginBottom: "2mm" }}>
          <span>☑ No pending litigation in accordance with Criteria 2.2 of Section III</span>
        </p>
        <p className="print-value tracking-normal" style={{ marginBottom: "2mm" }}>
          <span>☐ Pending litigation in accordance with Criteria 2.2 of Section III (details below)</span>
        </p>
        <Tbl head={[ "Year", "Matter in Dispute", "Value of Pending Claim in NRS", "Value of Pending Claim as a Percentage on Net Worth" ]} rows={partnersData.flatMap((p, pi) => {
          const calc = combined.perPartner?.[pi];
          if (!calc) return [];
          const litList = p.lit || [];
          return litList.length
            ? litList.map((l: any) => (
                (<span>{l.caseRef || "—"}</span>,
                <span>{l.description || "—"}</span>,
                <span>{fmt(parseMoney(l.claimAmount))}</span>,
                <span>{calc.netWorthLatest > 0 ? ((parseMoney(l.claimAmount) / calc.netWorthLatest) * 100).toFixed(2) : "—"}</span>,
              ))
              : (<span>No pending litigation</span>, <span>—</span>, <span>0</span>, <span>—</span>);
        })}
        />
        <p className="print-value tracking-normal" style={{ marginTop: "2mm", fontSize: "9pt" }}>
          {combined.perPartner.map((calc, pi) => {
            const p = partnersData[pi];
            return (
              <span key={pi}>
                {p?.name?.trim() || `Partner ${pi + 1}`}: Total Pending Claims: NRs. {fmt(calc.litTotal)} ({calc.litPct.toFixed(2)}% of Net Worth) — {calc.litPass ? "PASS" : "FAIL"} (Threshold: {ctx.settings.litThresholdPct || "50"}%)
                <br />
              </span>
            );
          })}
        </p>
      </div>
    </Page>
  );
}
function FormEXP1({ ctx, combined }: { ctx: PrintCtx; combined: ReturnType<typeof calcCombined> }) {
  const partnersData = (ctx.partners || []) as any[];
  return (
    <Page key="exp1" ctx={ctx} title="Form EXP - 1: Specific Experience (One Partner)" subtitle="Section III 2.4.1 — One Partner >= 40%/60% of Estimate">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">Specific Experience Requirement (One Partner):</p>
        <p className="print-value tracking-normal" style={{ marginBottom: "2mm", fontSize: "9pt" }}>
          {`One Partner must meet >= ${combined.expOnePct * 100}% of Estimated Cost (40% up to NRs. 100M; 60% above NRs. 100M).`}
          {ctx.settings.complexWork && " + Each Partner >= 10% (Complex Work)."}
          Key Activity annual production rate must be >= 80% of required rate.
        </p>
        <Tbl head={[ "Contract Name", "Employer", "Completion Date", "Total Amount excl. VAT (NRs.)", "Participation %", "NRB Escalation Factor", "Escalated Effective (NRs.)", "Key Activity / Production Rate" ]} rows={partnersData.flatMap((p) => {
          const expList = p.exp || [];
          return expList.length
            ? expList.map((e: any) => {
                const amt = parseMoney(e.totalAmountExclVat);
                const part = parseMoney(e.participationPct) / 100 || 1;
                const esc = parseFloat(e.escalationFactor) || 1;
                const rateOk = parseMoney(e.requiredRate) <= 0 || parseMoney(e.achievedRate) >= 0.8 * parseMoney(e.requiredRate);
                return (
                  (<span>{e.contractName || "—"}</span>,
                  <span>{e.employer || "—"}</span>,
                  <span>{e.completionDate || "—"}</span>,
                  <span>{fmt(amt)}</span>,
                  <span>{e.participationPct || "100"}</span>,
                  <span>{e.escalationFactor || "1.0"}</span>,
                  <span>{fmt(amt * part * esc)}</span>,
                  <span>{e.keyActivity || "—"}: {e.achievedRate || "—"} vs {e.requiredRate || "—"} ({rateOk ? "PASS >=80%" : "FAIL <80%"})</span>,
                  )
                )
              : (<span>No completed contracts entered</span>, <span>—</span>, <span>—</span>, <span>—</span>, <span>—</span>, <span>—</span>, <span>—</span>, <span>—</span>);
        })}
        />}
        <p className="print-value tracking-normal" style={{ marginTop: "2mm", fontSize: "9pt" }}>
          {`Best Single Contract (escalated): NRs. ${fmt(combined.maxExpEscalated)} (Required One Partner: NRs. ${fmt(combined.expOneRequired)})`}
          {ctx.settings.complexWork && (
            <>
              {` Each Partner 10% (Complex): NRs. ${fmt(combined.minExpEachEscalated)} (Required: NRs. ${fmt(combined.expEachRequired)})`}
            </>
          )}
          {` Production Rate Check: ${combined.perPartner.every((c) => c.expRatePass) ? "PASS (all key activities >= 80%)" : "FAIL (some key activity < 80%)"}`}
        </p>
      </div>
    </Page>
  );
}
function FormEXP2a({ ctx, combined }: { ctx: PrintCtx; combined: ReturnType<typeof calcCombined> }) {
  const partnersData = (ctx.partners || []) as any[];
  return (
    <Page key="exp2a" ctx={ctx} title="Form EXP - 2(a): Specific Experience (Each Partner)" subtitle="Section III 2.4.2 — Each Partner >= 10% (Complex Work)">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">Specific Experience — Each Partner (Complex Work):</p>
        <p className="print-value tracking-normal" style={{ marginBottom: "2mm", fontSize: "9pt" }}>
          Each Partner must demonstrate >= 10% of Estimated Cost in similar works. Key Activity production rate >= 80%.
        </p>
        <Tbl head={[ "Partner", "Contract Name", "Employer", "Completion", "Total Amount excl. VAT", "Participation %", "Escalated Effective", "Key Activity / Rate Check" ]} rows={partnersData.flatMap((p, pi) => {
          const expList = p.exp || [];
          return expList.length
            ? expList.map((e: any) => {
                const amt = parseMoney(e.totalAmountExclVat);
                const part = parseMoney(e.participationPct) / 100 || 1;
                const esc = parseFloat(e.escalationFactor) || 1;
                const rateOk = parseMoney(e.requiredRate) <= 0 || parseMoney(e.achievedRate) >= 0.8 * parseMoney(e.requiredRate);
                return (
                  (<span>{p.name.trim() || `Partner ${pi + 1}`}</span>,
                  <span>{e.contractName || "—"}</span>,
                  <span>{e.employer || "—"}</span>,
                  <span>{e.completionDate || "—"}</span>,
                  <span>{fmt(amt)}</span>,
                  <span>{e.participationPct || "100"}</span>,
                  <span>{fmt(amt * part * esc)}</span>,
                  <span>{e.keyActivity || "—"}: {e.achievedRate || "—"} vs {e.requiredRate || "—"} ({rateOk ? "PASS >=80%" : "FAIL <80%"})</span>,
                  )
                )
              : (<span>{p.name.trim() || `Partner ${pi + 1}`}</span>, <span>No contracts</span>, <span>—</span>, <span>—</span>, <span>—</span>, <span>—</span>, <span>—</span>, <span>—</span>);
        })}
        />}
        <p className="print-value tracking-normal" style={{ marginTop: "2mm", fontSize: "9pt" }}>
          {`Each Partner Best (escalated): ${ctx.partners.map((p, pi) => `${p.name.trim() || `Partner ${pi + 1}`}: NRs. ${fmt(combined.perPartner?.[pi]?.expEachBestEscalated || 0)}`).join(" | ")}`}
        </p>
      </div>
    </Page>
  );
}
function FormEXP2b({ ctx, combined }: { ctx: PrintCtx; combined: ReturnType<typeof calcCombined> }) {
  const partnersData = (ctx.partners || []) as any[];
  return (
    <Page key="exp2b" ctx={ctx} title="Form EXP - 2(b): Key Activity Production Rates" subtitle="Section III 2.4.2 — Production Rate Verification">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">Key Activity Annual Production Rate Verification:</p>
        <Tbl head={[ "Partner", "Key Activity", "Required Rate", "Achieved Rate", "Status" ]} rows={partnersData.flatMap((p, pi) => {
          const expList = p.exp || [];
          return expList.length
            ? expList.map((e: any) => {
                const req = parseMoney(e.requiredRate);
                const ach = parseMoney(e.achievedRate);
                const rateOk = req <= 0 || ach >= 0.8 * req;
                return (
                  (<span>{p.name.trim() || `Partner ${pi + 1}`}</span>,
                  <span>{e.keyActivity || "—"}</span>,
                  <span>{req > 0 ? fmt(req) : "—"}</span>,
                  <span>{ach > 0 ? fmt(ach) : "—"}</span>,
                  <span>{rateOk ? "PASS (>=80%)" : "FAIL (<80%)"}</span>,
                  )
                )
              : (<span>{p.name.trim() || `Partner ${pi + 1}`}</span>, <span>No data</span>, <span>—</span>, <span>—</span>, <span>—</span>);
        })}
        />}
      </div>
    </Page>
  );
}
function FormPriceAdjustment({ ctx }: { ctx: PrintCtx }) {
  const pa = ctx.priceAdj;
  const paTotal = (parseFloat(pa.nonAdjustable) || 0) + (parseFloat(pa.labor) || 0) + (parseFloat(pa.materials) || 0) + (parseFloat(pa.equipment) || 0);
  return (
    <Page key="pa" ctx={ctx} title="Table of Price Adjustment Data" subtitle="GCC 53.1 & GCC 53.6 — Non-Adjustable 0.15 + Labor + Materials + Equipment = 1.00">
      {headBlock(ctx)}
      <Tbl head={[ "Component", "Coefficient", "Description / Cost Element" ]} rows={[
        (<span>Non-Adjustable (a)</span>, <span>{pa.nonAdjustable || "0.15"}</span>, <span>Fixed portion</span>),
        (<span>Labor (b)</span>, <span>{pa.labor || "—"}</span>, <span>{pa.laborDesc || "—"}</span>),
        (<span>Materials (c)</span>, <span>{pa.materials || "—"}</span>, <span>{pa.materialsDesc || "—"}</span>),
        (<span>Equipment (d)</span>, <span>{pa.equipment || "—"}</span>, <span>{pa.equipmentDesc || "—"}</span>),
        (<span><strong>TOTAL (a+b+c+d)</strong></span>, <span><strong>{paTotal.toFixed(4)}</strong></span>, <span>{Math.abs(paTotal - 1) < 0.0001 ? "PASS (= 1.00)" : "FAIL — must sum to 1.00"}</span>),
      ]} />
      <Sec label="Note:">Coefficients must sum to 1.00. Non-Adjustable portion is fixed at 0.15 per GCC 53.1 unless the BDS specifies otherwise.</Sec>
    </Page>
  );
}
function FormPER({ ctx }: { ctx: PrintCtx }) {
  return (
    <Page key="per" ctx={ctx} title="Forms PER-1 & PER-2 — Personnel Resumes" subtitle="Section IV — Key Personnel">
      {headBlock(ctx)}
      <Tbl head={[ "Role", "Name", "Qualification", "Experience (Years)", "DOB / Citizenship", "Education / Training" ]} rows={ctx.personnel.map((r, i) => {
        const d = ctx.perDetails[String(i)];
        return (
          (<span>{r.role}</span>,
          <span>{r.name || "—"}</span>,
          <span>{r.qualification || "—"}</span>,
          <span>{r.experience || "—"}</span>,
          <span>{d ? `${d.dob || "—"} / ${d.citizenshipNo || "—"}` : "—"}</span>,
          <span>{d ? `${d.education || "—"}${d.training ? ` · ${d.training}` : ""}` : "—"}</span>,
          );
        })}
      />}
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
function FormEQU({ ctx }: { ctx: PrintCtx }) {
  return (
    <Page key="equ" ctx={ctx} title="Form EQU — Owned & Leased Equipment" subtitle="Section IV — Equipment Schedule">
      {headBlock(ctx)}
      <Tbl head={[ "Item", "Description / Model", "Capacity", "Qty", "Ownership", "Make/Model & Year", "Location / Condition" ]} rows={ctx.equipment.map((r, i) => {
        const d = ctx.equDetails[String(i)];
        return (
          (<span>{r.item}</span>,
          <span>{r.description || "—"}</span>,
          <span>{r.capacity || "—"}</span>,
          <span>{r.quantity || "—"}</span>,
          <span>{d?.ownership || "Owned"}</span>,
          <span>{d ? `${d.makeModel || "—"} (${d.year || "—"})` : "—"}</span>,
          <span>{d ? `${d.location || "—"} / ${d.condition || "—"}` : "—"}</span>,
          );
        })}
      />}
    </Page>
  );
}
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
function FormBoQ({ ctx }: { ctx: PrintCtx }) {
  const boqTotal = ctx.boqRows.reduce((s, r) => s + parseMoney(r.qty) * parseMoney(r.rate), 0);
  const boqAdj = parseFloat(ctx.boqAdjustPct) || 0;
  const boqAdjusted = boqTotal * (1 + boqAdj / 100);
  const performanceSecurityDisplay = parseMoney(ctx.performanceSecurityAmount) > 0 ? parseMoney(ctx.performanceSecurityAmount) : ctx.performanceSecurityCalc;
  const bidSecurityDisplay = parseMoney(ctx.bidSecurityAmount) > 0 ? parseMoney(ctx.bidSecurityAmount) : ctx.bidSecurityCalc;
  return (
    <Page key="boq" ctx={ctx} title="Priced Bill of Quantities (BoQ)" subtitle="Section IV — Price Schedule">
      <Tbl head={[ "Item No.", "Description", "Unit", "Quantity", "Rate (NRs.)", "Amount (NRs.)" ]} rows={[
        ...ctx.boqRows.map((r) => (<span>{r.no}</span>, <span>{r.desc}</span>, <span>{r.unit}</span>, <span>{r.qty}</span>, <span>{fmt(parseMoney(r.rate))}</span>, <span>{fmt(parseMoney(r.qty) * parseMoney(r.rate))}</span>)),
        (<span><strong>Total BoQ Amount</strong></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span><strong>{fmt(boqTotal)}</strong></span>),
        (<span><strong>Adjusted Total ({boqAdj}%)</strong></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span><strong>{fmt(boqAdjusted)}</strong></span>),
      ]}
      />
      <Sec label="Below % vs Estimate (ITB 32.2/35.2):">{ctx.belowPct.toFixed(2)}% below {ctx.isLowBidDisqualified ? "— DISQUALIFIED (>30%)" : ""}</Sec>
      <Sec label="Performance Security:">NRs. {fmt(performanceSecurityDisplay)}</Sec>
      <Sec label="Bid Security:">NRs. {fmt(bidSecurityDisplay)} ({ctx.bidSecurityRate}% of bid) · Front-loading additional: NRs. {fmt(ctx.frontLoadingAdditional)}</Sec>
    </Page>
  );
}
function FormPoA({ ctx }: { ctx: PrintCtx }) {
  const firmEn = val(ctx.firmEn);
  const firmNp = opt(ctx.firmNp);
  const authName = val(ctx.authorizedRepName);
  const authDesig = val(ctx.authorizedRepDesignation);
  const repCitizenship = opt(ctx.perDetails?.["0"]?.citizenshipNo) || BLANK;
    const repDistrict = opt(ctx.perDetails?.["0"]?.citizenshipDistrict) || BLANK;
    const poaPlace = val(ctx.poaPlace);
  const poaDate = val(ctx.poaDate);
  const proprietor = val(ctx.proprietor);
  const designation = val(ctx.designation);
  const mobileNo = opt(ctx.phone);

  return (
    <Page key="poa" ctx={ctx} title="Power of Attorney (अख्तियारनामा — ITB 17.2)" subtitle="Section IV — Authorized Representative Appointment">
      {headBlock(ctx)}
      <div className="print-section">
        <p className="print-label">Letter No.: {BLANK}</p>
        <div className="print-value tracking-normal" style={{ textAlign: "justify", lineHeight: 1.75, whiteSpace: "pre-line", marginTop: "3mm" }}>
          {`We, ${firmEn}${firmNp ? ` (${firmNp})` : ""}, having our registered office at ${val(ctx.address)}, do hereby appoint, nominate and constitute ${authName}${authDesig ? `, ${authDesig}` : ""}, as our true and lawful attorney-in-fact and authorized representative to act on our behalf in all matters concerning the bidding process for Contract Identification No. ${val(ctx.contractId)} — ${val(ctx.projectName)}.

हामी, ${firmEn}${firmNp ? ` (${firmNp})` : ""}, यसद्वारा ${authName} लाई हाम्रो आधिकारिक प्रतिनिधिको रूपमा नियुक्त गर्दछौं।

Representative Details / प्रतिनिधिको विवरण:
- Name / नाम: ${authName}
- Citizenship Number / नागरिकता नं.: ${repCitizenship}
- Citizenship Issuing District / जारी गर्ने जिल्ला: ${repDistrict}
- Designation / पद: ${authDesig || "Authorized Representative / आधिकारिक प्रतिनिधि"}
- Mobile No. / सम्पर्क मोबाइल नं.: ${mobileNo || BLANK}

The Authorized Representative is hereby granted full power and authority to sign, submit, negotiate, withdraw, and execute all bid documents, clarifications, securities, and agreements related to the said contract on our behalf.

यो अख्तियारनामा बमोजिम प्रतिनिधिले पेश गरेका सम्पूर्ण कागजात तथा निर्णयहरू हामीलाई पूर्ण रूपमा मान्य हुनेछन्।

This Power of Attorney shall remain valid and binding during the bid validity period of ${ctx.bidValidity} days and any extension thereof.

Executed at ${poaPlace} on ${poaDate}.`}
        </div>
      </div>
      <div className="print-section" style={{ marginTop: "5mm" }}>
        <p className="print-label">Signatory Block / हस्ताक्षरकर्ता:</p>
        <div className="print-value tracking-normal" style={{ whiteSpace: "pre-line", lineHeight: 1.8, textAlign: "justify" }}>
          {`Name / नाम: ${proprietor}
Designation / पद: ${designation}`}
        </div>
      </div>
      <div className="print-section" style={{ marginTop: "8mm" }}>
        <p className="print-label">Specimen Signature Boxes:</p>
        <div className="print-value tracking-normal" style={{ whiteSpace: "pre-line", lineHeight: 1.5 }}>
          १. ____________________<br />
          २. ____________________
        </div>
      </div>
    </Page>
  );
}
function FormJV({ ctx }: { ctx: PrintCtx }) {
  const shareTotal = ctx.partners.reduce((s, p) => s + parseMoney(p.share), 0);
  return (
    <Page key="jv" ctx={ctx} title="Joint Venture (JV) Agreement" subtitle="Section IV — Auto-generated template · Technical Bid Item A8 · ITB 4.1">
      <div className="print-section"><p className="print-value tracking-normal">{`This Joint Venture Agreement is made at ${val(ctx.jvAgreementPlace)} on ${val(ctx.jvAgreementDate)}, for Contract Identification No. ${val(ctx.contractId)} — ${val(ctx.projectName)}.`}</p></div>
      <Tbl head={[ "Partner", "Share %", "Designation" ]} rows={[
        ...ctx.partners.map((p, i) => (<span>{p.name.trim() || `Partner ${i + 1}`}</span>, <span>{p.share || "—"}</span>, <span>{i === 0 ? "Lead Partner" : "Partner"}</span>)),
        (<span><strong>Total</strong></span>, <span><strong>{shareTotal.toFixed(1)}%</strong></span>, <span>{Math.abs(shareTotal - 100) < 0.01 ? "PASS — sums to 100%" : "FAIL — must sum to 100%"}</span>),
      ]}
      />
      <div className="print-section"><p className="print-value tracking-normal">{`Lead Partner: ${val((ctx.partners || [])[0]?.name)} is designated as the Lead Partner and is authorized to act on behalf of the Joint Venture, including signing and submitting the Bid and receiving instructions and payments on behalf of all partners.`}</p></div>
      <div className="print-section"><p className="print-value tracking-normal"><strong>Joint & Several Liability (ITB 4.1):</strong> All partners shall be jointly and severally liable for the execution of the Contract in accordance with the Contract terms.</p></div>
      <div className="print-section"><p className="print-value tracking-normal">{`Authorized Representative: ${val(ctx.authorizedRepName)}${opt(ctx.authorizedRepDesignation) ? `, ${opt(ctx.authorizedRepDesignation)}` : ""}.`}</p></div>
    </Page>
  );
}
function FormGapSummary({ ctx, combined }: { ctx: PrintCtx; combined: ReturnType<typeof calcCombined> }) {
  const eachPct = parseMoney(ctx.settings.eachPartnerPct) || 25;
  const onePct = parseMoney(ctx.settings.onePartnerPct) || 40;
  const bestK = Math.min(10, Math.max(1, parseInt(ctx.settings.bestK, 10) || 3));
  const bidSecurityDisplay = parseMoney(ctx.bidSecurityAmount) > 0 ? parseMoney(ctx.bidSecurityAmount) : ctx.bidSecurityCalc;
  const performanceSecurityDisplay = parseMoney(ctx.performanceSecurityAmount) > 0 ? parseMoney(ctx.performanceSecurityAmount) : ctx.performanceSecurityCalc;
  return (
    <Page key="gap" ctx={ctx} title="Qualification & Gap Analysis Summary (पुग / अपुग)" subtitle={`${ctx.tierLabel} — Section III EQC · Best ${bestK} of last 10 years`}>
      <Tbl head={[ "Criterion", "Required (NRs.)", "Bidder (NRs.)", "Surplus / Shortfall", "Status" ]} rows={[
        (<span>AACT Combined (100%)</span>, <span>{fmt(combined.requiredAact}</span>, <span>{fmt(combined.combinedAact}</span>, <span>{fmt(combined.combinedAact - combined.requiredAact}</span>, <span>{combined.combinedAact >= combined.requiredAact ? "PASS" : "SHORTFALL"}</span>)),
        (<span>AACT Each ({eachPct}%)</span>, <span>{fmt(combined.requiredAact * eachPct / 100}</span>, <span>{fmt(combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0}</span>, <span>{fmt((combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0) - combined.requiredAact * eachPct / 100}</span>, <span>{(combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0) >= combined.requiredAact * eachPct / 100 ? "PASS" : "SHORTFALL"}</span>)),
        (<span>AACT One ({onePct}%)</span>, <span>{fmt(combined.requiredAact * onePct / 100}</span>, <span>{fmt(combined.maxAact}</span>, <span>{fmt(combined.maxAact - combined.requiredAact * onePct / 100}</span>, <span>{combined.maxAact >= combined.requiredAact * onePct / 100 ? "PASS" : "SHORTFALL"}</span>)),
        (<span>Cash Flow Combined (100%)</span>, <span>{fmt(combined.requiredCashFlow}</span>, <span>{fmt(combined.combinedFin3}</span>, <span>{fmt(combined.combinedFin3 - combined.requiredCashFlow}</span>, <span>{combined.combinedFin3 >= combined.requiredCashFlow ? "PASS" : "SHORTFALL"}</span>)),
        (<span>Bid Capacity Combined (100%)</span>, <span>{fmt(combined.requiredBidCapacity}</span>, <span>{fmt(combined.combinedBidCapacity}</span>, <span>{fmt(combined.combinedBidCapacity - combined.requiredBidCapacity}</span>, <span>{combined.combinedBidCapacity >= combined.requiredBidCapacity ? "PASS" : "SHORTFALL"}</span>)),
        (<span>Specific Experience One ({combined.expOnePct * 100}%)</span>, <span>{fmt(combined.expOneRequired}</span>, <span>{fmt(combined.maxExpEscalated}</span>, <span>{fmt(combined.maxExpEscalated - combined.expOneRequired}</span>, <span>{combined.maxExpEscalated >= combined.expOneRequired ? "PASS" : "SHORTFALL"}</span>)),
      ]}
      />}
      <Sec label="Bid Security:">{fmt(bidSecurityDisplay)} NRs. · Validity {ctx.bidSecurityValidity}d</Sec>
      <Sec label="Performance Security:">{fmt(performanceSecurityDisplay)} NRs.</Sec>
      {ctx.settings.multiLot && (
        <Sec label="Multi-Lot Aggregated (Section III 1.2:">{`AACT Req NRs. ${fmt(combined.multiLotAactRequired)} · EXP Req NRs. ${fmt(combined.multiLotExpRequired)} · Cash Req NRs. ${fmt(combined.multiLotCashRequired)} · BidCap Req NRs. ${fmt(combined.multiLotBidCapRequired)}`}
        </Sec>
      )}
    </Page>
  );
}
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
      <Tbl head={[ "Item", "Requirement", "Format", "Status" ]} rows={[
        ...ctx.egpTechItems.map((it) => (<span>A{it.no}. {it.title}</span>, <span>{it.requirement}</span>, <span>{it.format}</span>, <span>{!it.active ? "N/A" : it.ready ? "READY" : "MISSING"}</span>)),
        ...ctx.egpPriceItems.map((it) => (<span>B{it.no}. {it.title}</span>, <span>{it.requirement}</span>, <span>{it.format}</span>, <span>{!it.active ? "N/A" : it.ready ? "READY" : "MISSING"}</span>)),
      ]}
      />}
    </Page>
  );
}
function Tbl({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <table className="print-tbl">
      <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}
export function renderAllPrintPages(ctx: PrintCtx): ReactNode {
  const combined = calcCombined(ctx.partners, ctx.settings, ctx.estimate, ctx.quoted);
  const bidderLine = `${val(ctx.firmEn)}${opt(ctx.firmNp) ? ` (${opt(ctx.firmNp)})` : ""} — ${val(ctx.proprietor)}${opt(ctx.designation) ? `, ${opt(ctx.designation)}` : ""}`;
  const pages: ReactNode[] = [];
  pages.push(<FormLetterOfTechnicalBid key="tech" ctx={ctx} bidderLine={bidderLine} />);
  if (ctx.isTwoEnvelope) {
    pages.push(<FormLetterOfPriceBid key="price" ctx={ctx} bidderLine={bidderLine} />);
  }
  pages.push(<FormPriceAdjustment key="pa" ctx={ctx} />);
  pages.push(<FormELI1 key="eli1" ctx={ctx} />);
  if (ctx.isJV) {
    pages.push(<FormELI2 key="eli2" ctx={ctx} />);
  }
  pages.push(<FormELI3 key="eli3" ctx={ctx} combined={combined} />);
  pages.push(<FormSelfDeclaration key="self-decl" ctx={ctx} />);
  pages.push(<FormLIT1 key="lit1" ctx={ctx} combined={combined} />);
  if (ctx.experienceRequired) {
    pages.push(<FormEXP1 key="exp1" ctx={ctx} combined={combined} />);
    if (ctx.settings.complexWork) {
      pages.push(<FormEXP2a key="exp2a" ctx={ctx} combined={combined} />);
      pages.push(<FormEXP2b key="exp2b" ctx={ctx} combined={combined} />);
    }
  }
  pages.push(<FormPER key="per" ctx={ctx} />);
  pages.push(<FormEQU key="equ" ctx={ctx} />);
  if (!ctx.isTierA) {
    pages.push(<FormSite key="site" ctx={ctx} />);
  }
  pages.push(<FormBoQ key="boq" ctx={ctx} />);
  if (ctx.isJV) {
    pages.push(<FormJV key="jv" ctx={ctx} />);
  }
  pages.push(<FormPoA key="poa" ctx={ctx} />);
  pages.push(<FormGapSummary key="gap" ctx={ctx} combined={combined} />);
  pages.push(<FormEgpChecklist key="egp" ctx={ctx} />);
  return <>{pages}</>;
}
export function fmt0Export(n: number): string { return fmt0(n); }