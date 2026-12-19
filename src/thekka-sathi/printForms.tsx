import React from "react";
import type { StampPrintMode } from "./state";

export type PrintMode = StampPrintMode | "poa" | "selfDeclaration" | "technicalBidLetter" | "priceBidLetter";

export type PrintCtx = {
  mode?: PrintMode;
  tenderData?: any;
  perDetails?: Record<string, { 
    dob: string; 
    citizenshipNo: string; 
    citizenshipDistrict: string; 
    fatherName: string; 
    address: string; 
    education: string; 
    employmentHistory: string; 
    training: string; 
    languages: string; 
  }>;
  printMode?: PrintMode;
  
  // Additional properties from Main.tsx
  firmEn?: string;
  firmNp?: string;
  address?: string;
  proprietor?: string;
  designation?: string;
  phone?: string;
  email?: string;
  panVat?: string;
  regNo?: string;
  employer?: string;
  contractId?: string;
  projectName?: string;
  yearOfConstitution?: string;
  employerSsfNo?: string;
  estimate?: number;
  quoted?: number;
  bidValidity?: string;
  bidSecurityValidity?: string;
  bidSecurityAmount?: string;
  performanceSecurityAmount?: string;
  tierLabel?: string;
  isTwoEnvelope?: boolean;
  isTierA?: boolean;
  isJV?: boolean;
  partners?: any[];
  settings?: any;
  priceAdj?: any;
  personnel?: any[];
  equipment?: any[];
  equDetails?: Record<string, any>;
  boqRows?: any[];
  boqAdjustPct?: string;
  authorizedRepName?: string;
  authorizedRepDesignation?: string;
  poaPlace?: string;
  poaDate?: string;
  jvAgreementDate?: string;
  jvAgreementPlace?: string;
  declarationDate?: string;
  declarationPlace?: string;
  declarationYear?: string;
  letterheadMode?: string;
  signatureDataUrl?: string | null;
  stampDataUrl?: string | null;
  procurementTier?: string;
  includeFullEqc?: boolean;
  experienceRequired?: boolean;
  egpScore?: number;
    egpReady?: number;
  egpTotal?: number;
  egpRisk?: number;
  egpTechItems?: any[];
  egpPriceItems?: any[];
  jvPartnerDocs?: Record<string, any>;
  belowPct?: number;
  isLowBidDisqualified?: boolean;
  performanceSecurityCalc?: number;
  bidSecurityCalc?: number;
  bidSecurityRate?: number;
  frontLoadingAdditional?: number;
  lots?: any[];
  commissions?: any[];
  methodStatement?: string;
  mobilizationSchedule?: string;
  showVerifyQr?: boolean;
  verificationCode?: string;
  verificationUrl?: string;
};

const FormSelfDeclaration = ({ ctx }: { ctx: PrintCtx }) => {
  const person = ctx.perDetails?.["0"];
  if (!person) return null;
  
  return (
    <div className="print-section" style={{ marginBottom: "8mm" }}>
      <div style={{ fontFamily: "serif", fontSize: "14pt", lineHeight: 1.6 }}>
        <p style={{ marginBottom: "4mm" }}><strong>{ctx.mode === "selfDeclaration" ? "Self Declaration" : "Declaration"}</strong></p>
        <p style={{ marginBottom: "2mm" }}>
          I hereby declare that I have read and understood the terms and conditions of the tender and I am qualified to participate in it.
        </p>
        <p style={{ marginBottom: "2mm" }}>
          I confirm that all the details furnished by me are true and correct to the best of my knowledge and belief.
        </p>
        <p style={{ marginBottom: "4mm" }}>
          Name: {person.fatherName || "____________________"}<br />
          DOB: {person.dob || "____________________"}<br />
          Citizenship No: {person.citizenshipNo || "____________________"}<br />
          District: {person.citizenshipDistrict || "____________________"}<br />
          Address: {person.address || "____________________"}<br />
        </p>
        <p style={{ marginBottom: "4mm" }}>
          Date: ____________________<br />
          Signature: ____________________
        </p>
      </div>
    </div>
  );
};

const FormPoA = ({ ctx }: { ctx: PrintCtx }) => {
  const person = ctx.perDetails?.["0"];
  const repDistrict = ctx.perDetails?.["0"]?.citizenshipDistrict;
  
  if (!person) return null;
  
  return (
    <div className="print-section" style={{ marginBottom: "8mm" }}>
      <div style={{ fontFamily: "serif", fontSize: "14pt", lineHeight: 1.6 }}>
        <p style={{ marginBottom: "4mm" }}><strong>Power of Attorney (पावर ओफ अटारनी)</strong></p>
        
        <p style={{ marginBottom: "2mm" }}>
          I/We, {person.fatherName || "____________________"}, son/daughter of ______________________, having obtained citizenship no. {person.citizenshipNo || "____________________"} having Permanent Permanent Address of ______________________, District: {repDistrict || "____________________"}, hereby do hereby give Power of Attorney to my/our authorized representative, ______________________, having citizenship certificate no. ______________________ of District ______________________ to represent me/us in all matters relating to this tender and to sign all forms and documents and to collect the result and to take all necessary steps and decisions which may be necessary in connection therewith.
        </p>
        
        <p style={{ marginBottom: "4mm" }}>
          This Power of Attorney is granted on ______________________ at ______________________.
        </p>
        
        <p style={{ marginBottom: "2mm" }}>Date: ____________________</p>
        <p style={{ marginBottom: "2mm" }}>Place: ____________________</p>
        
        <div style={{ marginTop: "8mm", paddingTop: "8mm", borderTop: "1px solid #000", textAlign: "right" }}>
          <p style={{ marginBottom: "1mm" }}>Signature: ____________________</p>
          <p style={{ marginBottom: "1mm" }}>Name: {person.fatherName || "____________________"}</p>
          <p style={{ marginBottom: "1mm" }}>Designation: ____________________</p>
        </div>
      </div>
    </div>
  );
};

const FormLetterOfTechnicalBid = () => (
  <div className="print-section" style={{ marginBottom: "8mm" }}>
    <div style={{ fontFamily: "serif", fontSize: "14pt", lineHeight: 1.6 }}>
      <p style={{ marginBottom: "4mm" }}><strong>Letter of Technical Bid</strong></p>
      <p style={{ marginBottom: "2mm" }}>
        We hereby confirm that the undermentioned bidder has read the document and is of the opinion that it is technically feasible and is capable of executing the same in all respects.
      </p>
      <p style={{ marginBottom: "2mm" }}>
        We further certify that all the terms and conditions mentioned in the document are clear and acceptable to us.
      </p>
      <p style={{ marginBottom: "4mm" }}>
        Date: ____________________<br />
        Signature: ____________________<br />
        (Candidate Signature and Name in English)<br />
        Designation: ____________________
      </p>
    </div>
  </div>
);

const FormLetterOfPriceBid = () => (
  <div className="print-section" style={{ marginBottom: "8mm" }}>
    <div style={{ fontFamily: "serif", fontSize: "14pt", lineHeight: 1.6 }}>
      <p style={{ marginBottom: "4mm" }}><strong>Letter of Price Bid</strong></p>
      <p style={{ marginBottom: "2mm" }}>
        We hereby confirm that the undermentioned bidder has read the terms and conditions of the document and is in a position to execute the same in all respects.
      </p>
      <p style={{ marginBottom: "2mm" }}>
        We further certify that all the terms and conditions mentioned in the document are clear and acceptable to us.
      </p>
      <p style={{ marginBottom: "4mm" }}>
        Date: ____________________<br />
        Signature: ____________________<br />
        (Candidate Signature and Name in English)<br />
        Designation: ____________________
      </p>
    </div>
  </div>
);

export const renderAllPrintPages = ({
  mode,
  ctx,
}: {
  mode: PrintMode;
  ctx: PrintCtx;
}) => {
  const pages = [];

  if (mode === "poa") {
    pages.push(<FormPoA key="poa" ctx={ctx} />);
  } else if (mode === "selfDeclaration") {
    pages.push(<FormSelfDeclaration key="selfDeclaration" ctx={ctx} />);
  } else if (mode === "technicalBidLetter") {
    pages.push(<FormLetterOfTechnicalBid key="technicalBidLetter" />);
  } else if (mode === "priceBidLetter") {
    pages.push(<FormLetterOfPriceBid key="priceBidLetter" />);
  }

  return pages;
};

export { FormSelfDeclaration, FormPoA, FormLetterOfTechnicalBid, FormLetterOfPriceBid };