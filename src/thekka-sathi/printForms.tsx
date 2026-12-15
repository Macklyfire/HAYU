import type { ReactNode } from "react";
import { fmt, fmt0, amountInWords, parseMoney, stripSoftHyphens } from "./types";
import type { PartnerEqc, EqcSettings, PriceAdjData } from "./types";
import { calcCombined, fin5EffectiveB, fin5EffectiveF } from "./calc";
import { QrCodeSvg } from "./QrCodeSvg";
import { displayVerifyUrl } from "./verify";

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
  /** Include full Section III EQC forms (LIT-1, FIN-1..5, EXP-1/2) in the
   *  print bundle. Default true only for NCB 1S2E (> 20M); false for
   *  Sealed Quotation and NCB 1S1E. Core forms always print regardless. */
  includeFullEqc: boolean;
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
   *  72px SVG QR code pointing to the public verify URL. */
  showVerifyQr?: boolean;
  /** Deterministic verification code (TS-{CONTRACT_ID}-{HASH}). */
  verificationCode?: string;
  /** Full verification URL encoded in the QR code. */
  verificationUrl?: string;
}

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

/** Compact QR verification footer rendered at the foot of every printed
 *  Section IV form when the QR प्रमाणीकरण toggle is on. */
function VerifyFooter({ ctx }: { ctx: PrintCtx }) {
  if (!ctx.showVerifyQr || !ctx.verificationCode || !ctx.verificationUrl) return null;
  const code = ctx.verificationCode;
  return (
    <div
      className="print-verify-footer"
      style={{
        display: "flex", alignItems: "center", gap: "4mm",
        border: "1.5px solid #0B1F3A", borderRadius: "3mm",
        padding: "3mm 4mm", marginTop: "5mm", pageBreakInside: "avoid", breakInside: "avoid",
        background: "#ffffff",
      }}
    >
      <QrCodeSvg value={ctx.verificationUrl} size={72} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontWeight: "bold", fontSize: "10pt", color: "#0B1F3A", margin: 0 }}>
          QR प्रमाणीकरण (Verification QR)
        </p>
        <p style={{ fontSize: "9pt", margin: "1mm 0 0 0", color: "#111827" }}>
          {`Verify Authenticity: ${code}`}
        </p>
        <p style={{ fontSize: "8pt", margin: "0.5mm 0 0 0", color: "#374151", wordBreak: "break-all" }}>
          {`Scan QR or visit ${displayVerifyUrl(code)}`}
        </p>
        <p style={{ fontSize: "7.5pt", margin: "0.5mm 0 0 0", color: "#6b7280" }}>
          यो QR ले छापिएको कागजातको विवरण ठेक्का साथी Pro को मूल रेकर्डसँग मेल खान्छ भन्ने प्रमाणित गर्छ। विवरण परिवर्तन भएमा प्रमाणीकरण असफल हुन्छ।
        </p>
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
                  {designation && <><br />{designation}</>}
                  {firmEn && <><br />{firmEn}</>}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Sec({ label, children }: { label: string; children: ReactNode }) {
  return <div className="print-section"><p className="print-label">{label}</p><p className="print-value tracking-normal">{children}</p></div>;
}
function Tbl({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="print-table"><table>
      <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}
/** Compact two-column metadata grid (To / Contract ID / Project) so the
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

export function renderAllPrintPages(ctx: PrintCtx): ReactNode {
  const combined = calcCombined(ctx.partners, ctx.settings, ctx.estimate, ctx.quoted);
  const eachPct = parseMoney(ctx.settings.eachPartnerPct) || 25;
  const onePct = parseMoney(ctx.settings.onePartnerPct) || 40;
  const bestK = Math.min(10, Math.max(1, parseInt(ctx.settings.bestK, 10) || 3));
  const boqTotal = ctx.boqRows.reduce((s, r) => s + parseMoney(r.qty) * parseMoney(r.rate), 0);
  const boqAdj = parseFloat(ctx.boqAdjustPct) || 0;
  const boqAdjusted = boqTotal * (1 + boqAdj / 100);
  const pa = ctx.priceAdj;
  const paTotal = (parseFloat(pa.nonAdjustable) || 0) + (parseFloat(pa.labor) || 0) + (parseFloat(pa.materials) || 0) + (parseFloat(pa.equipment) || 0);
  const bidSecurityDisplay = parseMoney(ctx.bidSecurityAmount) > 0 ? parseMoney(ctx.bidSecurityAmount) : ctx.bidSecurityCalc;
  const performanceSecurityDisplay = parseMoney(ctx.performanceSecurityAmount) > 0 ? parseMoney(ctx.performanceSecurityAmount) : ctx.performanceSecurityCalc;
  const pages: ReactNode[] = [];
  const firmEn = opt(ctx.firmEn);
  const firmNp = opt(ctx.firmNp);
  const proprietor = opt(ctx.proprietor);
  const designation = opt(ctx.designation);
  const bidderLine = `${val(ctx.firmEn)}${firmNp ? ` (${firmNp})` : ""} — ${val(ctx.proprietor)}${designation ? `, ${designation}` : ""}`;

  /* Letter of Technical Bid / Letter of Bid — ALWAYS printed */
  pages.push(
    <Page key="tech" ctx={ctx} title={ctx.isTwoEnvelope ? "Letter of Technical Bid" : "Letter of Bid"} subtitle={`${ctx.tierLabel} — PPMO SBD Section IV`}>
      {headBlock(ctx)}
      {ctx.isLowBidDisqualified && <div className="print-section" style={{ border: "2px solid #b91c1c", background: "#fef2f2", padding: "3mm" }}><p style={{ fontWeight: "bold", color: "#b91c1c" }}>30% BELOW ESTIMATE ALERT (ITB 32.2 / 35.2): Bid Disqualified from Evaluation — {ctx.belowPct.toFixed(2)}% below estimate.</p></div>}
      <Sec label="Bidder:">{bidderLine}</Sec>
      {!ctx.isTwoEnvelope && <>
        <Sec label="Quoted Bid Amount (Figures):">NRs. {fmt(ctx.quoted)}</Sec>
        <Sec label="Quoted Bid Amount (Words):">{amountInWords(String(ctx.quoted))}</Sec>
      </>}
      {ctx.isTwoEnvelope && <Sec label="Price Disclosure:">No price is disclosed in this Technical Bid (NCB 1S2E Two-Envelope procedure). Price is submitted separately in the Letter of Price Bid.</Sec>}
      <Sec label="Bid Validity:">{ctx.bidValidity} days from date of submission</Sec>
      <Sec label="Declarations (PPMO Sep 2026):">We confirm we are not blacklisted, have no conflict of interest, and have fewer than 5 running open-competitive construction contracts as per ITB 4.10 &amp; 4.11. We agree to abide by this Bid for {ctx.bidValidity} days. Until a formal Contract is executed, this Bid together with your written acceptance shall constitute a binding Contract.</Sec>
      <Sec label="Bid Security:">NRs. {fmt(bidSecurityDisplay)} (validity: {ctx.bidSecurityValidity} days)</Sec>
      <Sec label="Performance Security:">NRs. {fmt(performanceSecurityDisplay)}</Sec>
    </Page>
  );

  /* Letter of Price Bid — ALWAYS printed for two-envelope */
  if (ctx.isTwoEnvelope) {
    const lotRows = ctx.settings.multiLot
      ? ctx.lots.map((l) => [<span>{l.name}</span>, <span>NRs. {fmt(parseMoney(l.quoted))}</span>, <span>{amountInWords(l.quoted)}</span>])
      : [[<span>{val(ctx.projectName)}</span>, <span>NRs. {fmt(ctx.quoted)}</span>, <span>{amountInWords(String(ctx.quoted))}</span>]];
    const commRows = ctx.commissions.map((c) => [<span>{c.lot}</span>, <span>{c.commissionPct}%</span>, <span>NRs. {fmt(parseMoney(c.commissionAmount))}</span>]);
    pages.push(
      <Page key="price" ctx={ctx} title="Letter of Price Bid" subtitle={`${ctx.tierLabel} — Price Envelope Only`}>
        {headBlock(ctx)}
        <Sec label="Offer:">We, the undersigned, offer to execute the above works for the sum stated below, in accordance with the Priced Bill of Quantities submitted in this Price Bid.</Sec>
        <Tbl head={["Lot / Contract", "Amount (NRs.)", "Amount in Words"]} rows={lotRows} />
        <Sec label="Total Quoted Bid Amount (Figures):">NRs. {fmt(ctx.quoted)}</Sec>
        <Sec label="Total Quoted Bid Amount (Words):">{amountInWords(String(ctx.quoted))}</Sec>
        {commRows.length > 0 && <>
          <Sec label="Commissions Table:">Commissions payable in connection with this Bid, if any, are declared below.</Sec>
          <Tbl head={["Lot", "Commission %", "Commission Amount (NRs.)"]} rows={commRows} />
        </>}
        <Sec label="Bid Validity:">{ctx.bidValidity} days from date of submission</Sec>
        <Sec label="Below % vs Estimate (ITB 32.2/35.2):">{ctx.belowPct.toFixed(2)}% below {ctx.isLowBidDisqualified ? "— DISQUALIFIED (>30%)" : ""}</Sec>
      </Page>
    );
  }

  /* Price Adjustment Table — ALWAYS printed */
  pages.push(
    <Page key="pa" ctx={ctx} title="Table of Price Adjustment Data" subtitle="GCC 53.1 & GCC 53.6 — Non-Adjustable 0.15 + Labor + Materials + Equipment = 1.00">
      {headBlock(ctx)}
      <Tbl head={["Component", "Coefficient", "Description / Cost Element"]} rows={[
        [<span>Non-Adjustable (a)</span>, <span>{pa.nonAdjustable || "0.15"}</span>, <span>Fixed portion</span>],
        [<span>Labor (b)</span>, <span>{pa.labor || "—"}</span>, <span>{pa.laborDesc || "—"}</span>],
        [<span>Materials (c)</span>, <span>{pa.materials || "—"}</span>, <span>{pa.materialsDesc || "—"}</span>],
        [<span>Equipment (d)</span>, <span>{pa.equipment || "—"}</span>, <span>{pa.equipmentDesc || "—"}</span>],
        [<span><strong>TOTAL (a+b+c+d)</strong></span>, <span><strong>{paTotal.toFixed(4)}</strong></span>, <span>{Math.abs(paTotal - 1) < 0.0001 ? "PASS (= 1.00)" : "FAIL — must sum to 1.00"}</span>],
      ]} />
      <Sec label="Note:">Coefficients must sum to 1.00. Non-Adjustable portion is fixed at 0.15 per GCC 53.1 unless the BDS specifies otherwise.</Sec>
    </Page>
  );

  /* ELI-1 & ELI-2 — ALWAYS printed; empty optional fields omitted */
  pages.push(
    <Page key="eli12" ctx={ctx} title="Bidder Information (ELI-1) & JV Information (ELI-2)" subtitle="Section IV — PPMO SBD">
      <Sec label="Bidder Name (ELI-1):">{`${val(ctx.firmEn)}${firmNp ? ` (${firmNp})` : ""}`}</Sec>
      {opt(ctx.address) && <Sec label="Address:">{opt(ctx.address)}</Sec>}
      {opt(ctx.panVat) && <Sec label="PAN / VAT No.:">{opt(ctx.panVat)}</Sec>}
      {opt(ctx.regNo) && <Sec label="Registration No.:">{opt(ctx.regNo)}</Sec>}
      <Sec label="Proprietor / Authorized Representative:">{`${val(ctx.proprietor)}${designation ? ` — ${designation}` : ""}`}</Sec>
      {(opt(ctx.phone) || opt(ctx.email)) && <Sec label="Phone / Email:">{`${opt(ctx.phone)}${opt(ctx.phone) && opt(ctx.email) ? " | " : ""}${opt(ctx.email)}`}</Sec>}
      <Sec label="Joint Venture Partners (ELI-2, BDS ITB 4.1(a)):">
        {ctx.isJV ? "" : "Single entity — not applicable"}
      </Sec>
      {ctx.isJV && <Tbl head={["Partner", "Share %", "Designation"]} rows={ctx.partners.map((p, i) => [<span>{p.name.trim() || `Partner ${i + 1}`}</span>, <span>{p.share || "—"}</span>, <span>{i === 0 ? "Lead Partner" : "Partner"}</span>])} />}
    </Page>
  );

  /* ELI-3 per partner — ALWAYS printed */
  ctx.partners.forEach((p, pi) => {
    const calc = combined.perPartner[pi];
    pages.push(
      <Page key={`eli3-${pi}`} ctx={ctx} title={`Form ELI-3 — Running Contracts (Partner ${pi + 1})`} subtitle={`${p.name || `Partner ${pi + 1}`} — Section III 2.1.6`}>
        {headBlock(ctx)}
        <Sec label="Rule:">{"Exclude contracts where (a) Notice/LoA is before 2078-12-03 BS (2022-03-17 AD), (b) PPR Rule 117 Work Acceptance Report is approved, or (c) Foreign Assistance (DP) funded. PASS if < 5 active GoN contracts; DISQUALIFIED if ≥ 5."}</Sec>
        <Tbl head={["Office Name", "Contract ID", "Source of Fund", "LoA Date", "Status", "Taking-Over Date", "Rule 117", "Counted?"]} rows={
          p.running.length ? p.running.map((r) => {
            const excluded = r.sourceFund === "DP" || r.rule117Approved || (r.loaDate !== "" && r.loaDate < "2022-03-17") || r.status === "Substantially completed";
            return [<span>{r.officeName || "—"}</span>, <span>{r.contractId || "—"}</span>, <span>{r.sourceFund}</span>, <span>{r.loaDate || "—"}</span>, <span>{r.status}</span>, <span>{r.takingOverDate || "—"}</span>, <span>{r.rule117Approved ? "Approved" : "No"}</span>, <span>{excluded ? "EXCLUDED" : "ACTIVE"}</span>];
          }) : [[<span>No running contracts declared</span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>]]
        } />
        <Sec label="Active GoN Running Count:">{`${calc.activeRunning} — ${calc.runningPass ? "PASS (< 5)" : "DISQUALIFIED (≥ 5)"}`}</Sec>
        <Sec label="Self-Declaration:">{`I, ${val(ctx.proprietor)}, representing ${val(ctx.firmEn)}, declare the above running contracts are true and complete. Date: ${ctx.declarationDate || "—"} · Place: ${ctx.declarationPlace || "—"}`}</Sec>
      </Page>
    );
  });

  /* ── Section III full EQC forms — tier-gated ──────────────────────────────
     LIT-1, FIN-1, FIN-2, FIN-3, FIN-4/5, EXP-1/2 print ONLY when
     ctx.includeFullEqc is true (default: NCB 1S2E only). For Sealed
     Quotation / NCB 1S1E the bundle keeps the core forms + gap summary. */
  if (ctx.includeFullEqc) {
    /* LIT-1 per partner */
    ctx.partners.forEach((p, pi) => {
      const calc = combined.perPartner[pi];
      pages.push(
        <Page key={`lit1-${pi}`} ctx={ctx} title={`Form LIT-1 — Pending Litigation (Partner ${pi + 1})`} subtitle={`${p.name || `Partner ${pi + 1}`} — Section III 2.2.1`}>
          {headBlock(ctx)}
          <Sec label="Net Worth (Latest Year, FIN-1):">NRs. {fmt(calc.netWorthLatest)}</Sec>
          <Tbl head={["Case Ref", "Description", "Claim Amount (NRs.)", "Status"]} rows={
            p.lit.length ? p.lit.map((l) => [<span>{l.caseRef || "—"}</span>, <span>{l.description || "—"}</span>, <span>{fmt(parseMoney(l.claimAmount))}</span>, <span>{l.status}</span>]) : [[<span>No pending litigation</span>, <span></span>, <span></span>, <span></span>]]
          } />
          <Sec label="Total Pending Claims:">NRs. {fmt(calc.litTotal)}</Sec>
          <Sec label="Pending Claim % of Net Worth:">{calc.litPct.toFixed(2)}% (Employer threshold: {ctx.settings.litThresholdPct || "50"}% of Net Worth) — {calc.litPass ? "PASS" : "FAIL"}</Sec>
        </Page>
      );
    });

    /* FIN-1 per partner */
    ctx.partners.forEach((p, pi) => {
      const calc = combined.perPartner[pi];
      pages.push(
        <Page key={`fin1-${pi}`} ctx={ctx} title={`Form FIN-1 — Historical Financial Performance (Partner ${pi + 1})`} subtitle={`${p.name || `Partner ${pi + 1}`} — Section III 2.3.1`}>
          {headBlock(ctx)}
          <Tbl head={["Fiscal Year", "Total Assets", "Total Liabilities", "Net Worth", "Current Assets", "Current Liabilities", "Total Revenues", "Profit After Tax"]} rows={
            p.fin1.map((y) => {
              const nw = parseMoney(y.totalAssets) - parseMoney(y.totalLiabilities);
              return [<span>{y.fy}</span>, <span>{fmt(parseMoney(y.totalAssets))}</span>, <span>{fmt(parseMoney(y.totalLiabilities))}</span>, <span>{fmt(nw)}</span>, <span>{fmt(parseMoney(y.currentAssets))}</span>, <span>{fmt(parseMoney(y.currentLiabilities))}</span>, <span>{fmt(parseMoney(y.totalRevenues))}</span>, <span>{fmt(parseMoney(y.profitAfterTax))}</span>];
            })
          } />
          <Sec label="Latest Year Net Worth > 0:">{`NRs. ${fmt(calc.netWorthLatest)} — ${calc.netWorthPass ? "PASS (> 0)" : "FAIL (≤ 0)"}`}</Sec>
        </Page>
      );
    });

    /* FIN-2 per partner */
    ctx.partners.forEach((p, pi) => {
      const calc = combined.perPartner[pi];
      pages.push(
        <Page key={`fin2-${pi}`} ctx={ctx} title={`Form FIN-2 — Average Annual Construction Turnover (Partner ${pi + 1})`} subtitle={`${p.name || `Partner ${pi + 1}`} — Section III 2.3.2 · Best ${bestK} of last 10 years`}>
          {headBlock(ctx)}
          <Tbl head={["Fiscal Year", "Turnover excl. VAT (NRs.)", "NRB WPI Factor", "Escalated Turnover (NRs.)"]} rows={
            p.fin2.map((y, yi) => [<span>{y.fy}</span>, <span>{fmt(parseMoney(y.turnover))}</span>, <span>{y.factor || "1.0"}</span>, <span>{fmt(calc.escalated[yi] || 0)}</span>])
          } />
          <Sec label={`AACT (Best ${bestK}):`}>NRs. {fmt(calc.aact)}</Sec>
          <Sec label="Required AACT:">NRs. {fmt(combined.requiredAact)} — Combined (100%): NRs. {fmt(combined.combinedAact)} · Each Partner ({eachPct}%): NRs. {fmt(combined.requiredAact * eachPct / 100)} · One Partner ({onePct}%): NRs. {fmt(combined.requiredAact * onePct / 100)}</Sec>
        </Page>
      );
    });

    /* FIN-3 per partner */
    ctx.partners.forEach((p, pi) => {
      const calc = combined.perPartner[pi];
      pages.push(
        <Page key={`fin3-${pi}`} ctx={ctx} title={`Form FIN-3 — Financial Resources / Cash Flow (Partner ${pi + 1})`} subtitle={`${p.name || `Partner ${pi + 1}`} — Section III 2.3.3`}>
          {headBlock(ctx)}
          <Tbl head={["Resource", "Amount (NRs.)"]} rows={[
            [<span>Liquid Assets</span>, <span>{fmt(parseMoney(p.fin3.liquidAssets))}</span>],
            [<span>Unencumbered Real Assets</span>, <span>{fmt(parseMoney(p.fin3.unencumberedRealAssets))}</span>],
            [<span>Line of Credit (excluding advance payments)</span>, <span>{fmt(parseMoney(p.fin3.lineOfCredit))}</span>],
            [<span><strong>Total Financial Resources</strong></span>, <span><strong>{fmt(calc.fin3Total)}</strong></span>],
          ]} />
          <Sec label="Required Cash Flow:">NRs. {fmt(combined.requiredCashFlow)} (Combined 100%) · Each Partner ({eachPct}%): NRs. {fmt(combined.requiredCashFlow * eachPct / 100)} · One Partner ({onePct}%): NRs. {fmt(combined.requiredCashFlow * onePct / 100)}</Sec>
        </Page>
      );
    });

    /* FIN-4 & FIN-5 per partner */
    ctx.partners.forEach((p, pi) => {
      const calc = combined.perPartner[pi];
      pages.push(
        <Page key={`fin45-${pi}`} ctx={ctx} title={`Forms FIN-4 & FIN-5 — Bid Capacity & Outstanding Works (Partner ${pi + 1})`} subtitle={`${p.name || `Partner ${pi + 1}`} — Section III 2.3.4`}>
          {headBlock(ctx)}
          <Sec label="FIN-5 Note 1 & Note 2:">{"If remaining months (f) < 12 or the contract period has already run out relative to the Invitation Date, effective f = 12. B = SUM((a × e / effective_f) × 12)."}</Sec>
          <Tbl head={["Contract Name", "Contractor", "Employer Contact", "Share % (a)", "Amount M (b)", "Date (c)", "Duration (d)", "Outstanding M (e)", "Remaining (f)", "B Contribution (NRs.)"]} rows={
            p.fin5.length ? p.fin5.map((r) => {
              const effB = fin5EffectiveB(r, ctx.settings.invitationDate);
              const effF = fin5EffectiveF(r, ctx.settings.invitationDate);
              return [<span>{r.contractName || "—"}</span>, <span>{r.contractor || "—"}</span>, <span>{r.employerContact || "—"}</span>, <span>{r.sharePct || "—"}</span>, <span>{r.contractAmountM || "—"}</span>, <span>{r.contractDate || "—"}</span>, <span>{r.durationMonths || "—"}</span>, <span>{r.outstandingM || "—"}</span>, <span>{r.remainingMonths || "—"} (eff. {effF})</span>, <span>{fmt(effB)}</span>];
            }) : [[<span>No outstanding works declared — B = 0</span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>]]
          } />
          <Sec label="B (Total Outstanding Works):">NRs. {fmt(calc.fin5B)}</Sec>
          <Sec label="A (Max Annual Turnover — AACT or A Override):">NRs. {fmt(calc.aValue)}</Sec>
          <Sec label="Bid Capacity:">{ctx.settings.bidCapacityFormula === "AN15-B" ? "(A × N × 1.5) − B" : "(5 × A) − B"} = NRs. {fmt(calc.bidCapacity)} (Required Combined: NRs. {fmt(combined.requiredBidCapacity)} · Each ({eachPct}%): NRs. {fmt(combined.requiredBidCapacity * eachPct / 100)} · One ({onePct}%): NRs. {fmt(combined.requiredBidCapacity * onePct / 100)})</Sec>
        </Page>
      );
    });

    /* EXP-1 & EXP-2 per partner */
    ctx.partners.forEach((p, pi) => {
      const calc = combined.perPartner[pi];
      pages.push(
        <Page key={`exp-${pi}`} ctx={ctx} title={`Forms EXP-1 & EXP-2(a)/(b) — Specific Experience (Partner ${pi + 1})`} subtitle={`${p.name || `Partner ${pi + 1}`} — Section III 2.4.1 & 2.4.2`}>
          {headBlock(ctx)}
          <Sec label="Rule:">{`One Partner ≥ ${combined.expOnePct * 100}% of Estimate (40% up to NRs. 100M / 60% above 100M)${ctx.settings.complexWork ? " + Each Partner ≥ 10% (Complex Work)" : ""}. Key Activity annual production rate must be ≥ 80% of required.`}</Sec>
          <Tbl head={["Contract Name", "Employer", "Completion", "Total Amount excl. VAT", "Participation %", "NRB Factor", "Escalated Effective", "Key Activity / Rate"]} rows={
            p.exp.length ? p.exp.map((e) => {
              const amt = parseMoney(e.totalAmountExclVat);
              const part = parseMoney(e.participationPct) / 100 || 1;
              const esc = parseFloat(e.escalationFactor) || 1;
              const rateOk = parseMoney(e.requiredRate) <= 0 || parseMoney(e.achievedRate) >= 0.8 * parseMoney(e.requiredRate);
              return [<span>{e.contractName || "—"}</span>, <span>{e.employer || "—"}</span>, <span>{e.completionDate || "—"}</span>, <span>{fmt(amt)}</span>, <span>{e.participationPct || "100"}</span>, <span>{e.escalationFactor || "1.0"}</span>, <span>{fmt(amt * part * esc)}</span>, <span>{e.keyActivity || "—"}: {e.achievedRate || "—"} vs {e.requiredRate || "—"} ({rateOk ? "PASS ≥80%" : "FAIL <80%"})</span>];
            }) : [[<span>No completed contracts entered</span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span></span>]]
          } />
          <Sec label="Best Single Contract (escalated):">NRs. {fmt(calc.expBestEscalated)} (Required One Partner: NRs. {fmt(combined.expOneRequired)})</Sec>
          {ctx.settings.complexWork && <Sec label="Each Partner 10% (Complex):">NRs. {fmt(calc.expEachBestEscalated)} (Required: NRs. {fmt(combined.expEachRequired)})</Sec>}
          <Sec label="Production Rate Check:">{calc.expRatePass ? "PASS (all key activities ≥ 80%)" : "FAIL (some key activity < 80%)"}</Sec>
        </Page>
      );
    });
  }

  /* PER-1 & PER-2 — ALWAYS printed */
  pages.push(
    <Page key="per" ctx={ctx} title="Forms PER-1 & PER-2 — Personnel Resumes" subtitle="Section IV — Key Personnel">
      {headBlock(ctx)}
      <Tbl head={["Role", "Name", "Qualification", "Experience (Years)", "DOB / Citizenship", "Education / Training"]} rows={
        ctx.personnel.map((r, i) => {
          const d = ctx.perDetails[String(i)];
          return [<span>{r.role}</span>, <span>{r.name || "—"}</span>, <span>{r.qualification || "—"}</span>, <span>{r.experience || "—"}</span>, <span>{d ? `${d.dob || "—"} / ${d.citizenshipNo || "—"}` : "—"}</span>, <span>{d ? `${d.education || "—"}${d.training ? ` · ${d.training}` : ""}` : "—"}</span>];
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

  /* EQU — ALWAYS printed */
  pages.push(
    <Page key="equ" ctx={ctx} title="Form EQU — Owned & Leased Equipment" subtitle="Section IV — Equipment Schedule">
      {headBlock(ctx)}
      <Tbl head={["Item", "Description / Model", "Capacity", "Qty", "Ownership", "Make/Model & Year", "Location / Condition"]} rows={
        ctx.equipment.map((r, i) => {
          const d = ctx.equDetails[String(i)];
          return [<span>{r.item}</span>, <span>{r.description || "—"}</span>, <span>{r.capacity || "—"}</span>, <span>{r.quantity || "—"}</span>, <span>{d?.ownership || "Owned"}</span>, <span>{d ? `${d.makeModel || "—"} (${d.year || "—"})` : "—"}</span>, <span>{d ? `${d.location || "—"} / ${d.condition || "—"}` : "—"}</span>];
        })
      } />
    </Page>
  );

  /* Site Organization / Method Statement — ALWAYS printed (non-Tier-A) */
  if (!ctx.isTierA) {
    pages.push(
      <Page key="site" ctx={ctx} title="Site Organization, Method Statement & Mobilization Schedule" subtitle="Section IV — Technical Proposal">
        {headBlock(ctx)}
        <Sec label="Method Statement:">{ctx.methodStatement || "—"}</Sec>
        <Sec label="Mobilization Schedule:">{ctx.mobilizationSchedule || "—"}</Sec>
        <Sec label="Key Personnel:">See PER-1/PER-2 above.</Sec>
        <Sec label="Equipment:">See Form EQU above.</Sec>
      </Page>
    );
  }

  /* BoQ — ALWAYS printed */
  pages.push(
    <Page key="boq" ctx={ctx} title="Priced Bill of Quantities (BoQ)" subtitle="Section IV — Price Schedule">
      <Tbl head={["Item No.", "Description", "Unit", "Quantity", "Rate (NRs.)", "Amount (NRs.)"]} rows={[
        ...ctx.boqRows.map((r) => [<span>{r.no}</span>, <span>{r.desc}</span>, <span>{r.unit}</span>, <span>{r.qty}</span>, <span>{fmt(parseMoney(r.rate))}</span>, <span>{fmt(parseMoney(r.qty) * parseMoney(r.rate))}</span>]),
        [<span><strong>Total BoQ Amount</strong></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span><strong>{fmt(boqTotal)}</strong></span>],
        [<span><strong>Adjusted Total ({boqAdj}%)</strong></span>, <span></span>, <span></span>, <span></span>, <span></span>, <span><strong>{fmt(boqAdjusted)}</strong></span>],
      ]} />
      <Sec label="Below % vs Estimate (ITB 32.2/35.2):">{ctx.belowPct.toFixed(2)}% below {ctx.isLowBidDisqualified ? "— DISQUALIFIED (>30%)" : ""}</Sec>
      <Sec label="Performance Security:">NRs. {fmt(performanceSecurityDisplay)}</Sec>
      <Sec label="Bid Security:">NRs. {fmt(bidSecurityDisplay)} ({ctx.bidSecurityRate}% of bid) · Front-loading additional: NRs. {fmt(ctx.frontLoadingAdditional)}</Sec>
    </Page>
  );

  /* PoA — ALWAYS printed; blank fields render as clean lines, never brackets */
  pages.push(
    <Page key="poa" ctx={ctx} title="Power of Attorney (PoA)" subtitle="Section IV — Auto-generated · Technical Bid Item A7">
      <div className="print-section"><p className="print-value tracking-normal">{`We, ${val(ctx.firmEn)}${firmNp ? ` (${firmNp})` : ""}, having its registered office at ${val(ctx.address)}, Registration No. ${val(ctx.regNo)} and PAN/VAT No. ${val(ctx.panVat)}, do hereby appoint and authorize ${val(ctx.authorizedRepName)}${opt(ctx.authorizedRepDesignation) ? `, ${opt(ctx.authorizedRepDesignation)}` : ""}, as our true and lawful attorney-in-fact.`}</p></div>
      <div className="print-section"><p className="print-value tracking-normal">{`The Authorized Representative is hereby granted full authority to sign, submit, modify, withdraw and execute, on our behalf, the Bid and all related documents for Contract Identification No. ${val(ctx.contractId)} — ${val(ctx.projectName)} — including the Letter of Technical Bid, Letter of Price Bid, Bill of Quantities, Bid Security and all Section IV forms.`}</p></div>
      <div className="print-section"><p className="print-value tracking-normal">This Power of Attorney shall remain valid for the bid validity period of {ctx.bidValidity} days from the date of bid submission and, if our Bid is accepted, until execution of the Contract.</p></div>
      <div className="print-section"><p className="print-value tracking-normal">{`Executed at ${val(ctx.poaPlace)} on ${val(ctx.poaDate)}.`}</p></div>
    </Page>
  );

  /* JV Agreement — ALWAYS printed for JV bids */
  if (ctx.isJV) {
    const shareTotal = ctx.partners.reduce((s, p) => s + parseMoney(p.share), 0);
    pages.push(
      <Page key="jv" ctx={ctx} title="Joint Venture (JV) Agreement" subtitle="Section IV — Auto-generated template · Technical Bid Item A8 · ITB 4.1">
        <div className="print-section"><p className="print-value tracking-normal">{`This Joint Venture Agreement is made at ${val(ctx.jvAgreementPlace)} on ${val(ctx.jvAgreementDate)}, for Contract Identification No. ${val(ctx.contractId)} — ${val(ctx.projectName)}.`}</p></div>
        <Tbl head={["Partner", "Share %", "Designation"]} rows={[
          ...ctx.partners.map((p, i) => [<span>{p.name.trim() || `Partner ${i + 1}`}</span>, <span>{p.share || "—"}</span>, <span>{i === 0 ? "Lead Partner" : "Partner"}</span>]),
          [<span><strong>Total</strong></span>, <span><strong>{shareTotal.toFixed(1)}%</strong></span>, <span>{Math.abs(shareTotal - 100) < 0.01 ? "PASS — sums to 100%" : "FAIL — must sum to 100%"}</span>],
        ]} />
        <div className="print-section"><p className="print-value tracking-normal">{`Lead Partner: ${val(ctx.partners[0]?.name)} is designated as the Lead Partner and is authorized to act on behalf of the Joint Venture, including signing and submitting the Bid and receiving instructions and payments on behalf of all partners.`}</p></div>
        <div className="print-section"><p className="print-value tracking-normal"><strong>Joint &amp; Several Liability (ITB 4.1):</strong> All partners shall be jointly and severally liable for the execution of the Contract in accordance with the Contract terms.</p></div>
        <div className="print-section"><p className="print-value tracking-normal">{`Authorized Representative: ${val(ctx.authorizedRepName)}${opt(ctx.authorizedRepDesignation) ? `, ${opt(ctx.authorizedRepDesignation)}` : ""}.`}</p></div>
      </Page>
    );
  }

  /* EQC Gap Summary — ALWAYS printed (summary stays even when full EQC forms are filtered out) */
  pages.push(
    <Page key="gap" ctx={ctx} title="Qualification & Gap Analysis Summary (पुग / अपुग)" subtitle={`${ctx.tierLabel} — Section III EQC · Best ${bestK} of last 10 years`}>
      <Tbl head={["Criterion", "Required (NRs.)", "Bidder (NRs.)", "Surplus / Shortfall", "Status"]} rows={[
        [<span>AACT Combined (100%)</span>, <span>{fmt(combined.requiredAact)}</span>, <span>{fmt(combined.combinedAact)}</span>, <span>{fmt(combined.combinedAact - combined.requiredAact)}</span>, <span>{combined.combinedAact >= combined.requiredAact ? "PASS" : "SHORTFALL"}</span>],
        [<span>AACT Each ({eachPct}%)</span>, <span>{fmt(combined.requiredAact * eachPct / 100)}</span>, <span>{fmt(combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0)}</span>, <span>{fmt((combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0) - combined.requiredAact * eachPct / 100)}</span>, <span>{(combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0) >= combined.requiredAact * eachPct / 100 ? "PASS" : "SHORTFALL"}</span>],
        [<span>AACT One ({onePct}%)</span>, <span>{fmt(combined.requiredAact * onePct / 100)}</span>, <span>{fmt(combined.maxAact)}</span>, <span>{fmt(combined.maxAact - combined.requiredAact * onePct / 100)}</span>, <span>{combined.maxAact >= combined.requiredAact * onePct / 100 ? "PASS" : "SHORTFALL"}</span>],
        [<span>Cash Flow Combined (100%)</span>, <span>{fmt(combined.requiredCashFlow)}</span>, <span>{fmt(combined.combinedFin3)}</span>, <span>{fmt(combined.combinedFin3 - combined.requiredCashFlow)}</span>, <span>{combined.combinedFin3 >= combined.requiredCashFlow ? "PASS" : "SHORTFALL"}</span>],
        [<span>Bid Capacity Combined (100%)</span>, <span>{fmt(combined.requiredBidCapacity)}</span>, <span>{fmt(combined.combinedBidCapacity)}</span>, <span>{fmt(combined.combinedBidCapacity - combined.requiredBidCapacity)}</span>, <span>{combined.combinedBidCapacity >= combined.requiredBidCapacity ? "PASS" : "SHORTFALL"}</span>],
        [<span>Specific Experience One ({combined.expOnePct * 100}%)</span>, <span>{fmt(combined.expOneRequired)}</span>, <span>{fmt(combined.maxExpEscalated)}</span>, <span>{fmt(combined.maxExpEscalated - combined.expOneRequired)}</span>, <span>{combined.maxExpEscalated >= combined.expOneRequired ? "PASS" : "SHORTFALL"}</span>],
      ]} />
      <Sec label="Bid Security:">{fmt(bidSecurityDisplay)} NRs. · Validity {ctx.bidSecurityValidity}d</Sec>
      <Sec label="Performance Security:">{fmt(performanceSecurityDisplay)} NRs.</Sec>
      {ctx.settings.multiLot && <Sec label="Multi-Lot Aggregated (Section III 1.2):">AACT Req NRs. {fmt(combined.multiLotAactRequired)} · EXP Req NRs. {fmt(combined.multiLotExpRequired)} · Cash Req NRs. {fmt(combined.multiLotCashRequired)} · BidCap Req NRs. {fmt(combined.multiLotBidCapRequired)}</Sec>}
    </Page>
  );

  /* eGP Checklist — ALWAYS printed */
  pages.push(
    <Page key="egp" ctx={ctx} title="e-GP Pre-Submission Audit Checklist (ITB 21.1(b) / 23.1(b))" subtitle="PPMO e-GP Mandatory Document Checklist & Non-Responsive Risk Gatekeeper">
      <Sec label="Readiness:">{ctx.egpScore}% ({ctx.egpReady}/{ctx.egpTotal}) · Mode: {ctx.isJV ? "Joint Venture" : "Single Entity"} · Contract: {ctx.contractId || "—"} — {ctx.projectName || "—"}</Sec>
      <div className="print-section" style={{ border: ctx.egpRisk ? "2px solid #b91c1c" : "2px solid #047857", background: ctx.egpRisk ? "#fef2f2" : "#ecfdf5", padding: "3mm" }}>
        <p style={{ fontWeight: "bold", color: ctx.egpRisk ? "#b91c1c" : "#047857" }}>{ctx.egpRisk ? "⚠️ NON-RESPONSIVE RISK (Note a): Missing mandatory document(s) will cause automatic bid rejection." : "CLEAR — all active mandatory documents ready."}</p>
        <p><strong>Confidentiality Guard (ITB 11.5 / 12.5):</strong> Do NOT upload any price/BoQ details inside the Technical Bid envelope/PDFs.</p>
      </div>
      <Tbl head={["Item", "Requirement", "Format", "Status"]} rows={[
        ...ctx.egpTechItems.map((it) => [<span>A{it.no}. {it.title}</span>, <span>{it.requirement}</span>, <span>{it.format}</span>, <span>{!it.active ? "N/A" : it.ready ? "READY" : "MISSING"}</span>]),
        ...ctx.egpPriceItems.map((it) => [<span>B{it.no}. {it.title}</span>, <span>{it.requirement}</span>, <span>{it.format}</span>, <span>{!it.active ? "N/A" : it.ready ? "READY" : "MISSING"}</span>]),
      ]} />
    </Page>
  );

  return <>{pages}</>;
}

export function fmt0Export(n: number): string { return fmt0(n); }
