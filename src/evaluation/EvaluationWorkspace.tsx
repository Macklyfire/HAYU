import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  BadgeCheck,
  Building2,
  Calendar,
  CardHeader,
  CardTitle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  Folder,
  GalleryVerticalEnd,
  Grid,
  Loader2,
  LogOut,
  Menu,
  Mouse,
  Notification,
  Plus,
  Printer,
  Search,
  Shield,
  SortUp,
  Trash2,
  Upload,
} from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from "@/components/ui";
import { useUiLang } from "@/evaluation/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { useSelector, useDispatch } from "react-redux";
import { RootState } from "@/lib/store";
import { updateTender } from "@/lib/store/tenderSlice";
import {
  exportToExcel,
  loadDharakholaBenchmark,
  generateReport,
} from "@/evaluation/utils/evaluationHelpers";

type Answer = "" | "Yes" | "No" | "N/A" | "NA";

type Item = {
  id: string;
  section: "A" | "B";
  description: string;
  unit: string;
  qty: number;
  rate: number;
};

type Bidder = {
  id: string;
  name: string;
  address: string;
  pan: string;
  legal: Answer[];
  complete: Answer[];
  bank: string;
  commercial: Answer;
  issue: string;
  security: number;
  expiry: string;
  reference: string;
  rates: number[];
  discount: number;
  discountType: "amount" | "percent";
  include: boolean;
};

type Project = {
  contract: string;
  project: string;
  estimate: number;
  fee: number;
  validity: number;
  securityDays: number;
  security: number;
  issueDeadline: string;
  expiryDeadline: string;
  renewal: string;
  taxYear: string;
};

type Data = {
  project: Project;
  bidders: Bidder[];
  items: Item[];
};

type SavedProject = {
  id: string;
  data: Data;
  office: Office;
  step: number;
  docTab: number;
  procedure: "1S1E" | "1S2E";
};

type ProjectStore = {
  activeId: string;
  projects: SavedProject[];
};

type Witness = {
  name: string;
  address: string;
  date: string;
};

type Subcontractor = {
  id: string;
  name: string;
  description: string;
  value: string;
};

type Office = {
  name: string;
  dispatch: string;
  date: string;
  officer: string;
  designation: string;
  performanceDate: string;
  completionDate: string;
  employerName: string;
  invitationDate: string;
  agreementDay: string;
  agreementMonthYear: string;
  addenda: string;
  contractorSignatory: string;
  contractorTitle: string;
  employerSignatory: string;
  employerTitle: string;
  additionalSecurity: boolean;
  witnesses: Witness[];
  subcontractors: Subcontractor[];
  otherDocuments: string;
};

type HeaderSettings = {
  line1: string;
  line2: string;
  line3: string;
  line4: string;
  color: string;
  leftLogo: string;
  rightLogo: string;
  logoSize: "small" | "medium" | "large";
};

const defaultHeader: HeaderSettings = {
  line1: "गोलन्जोर गाउँपालिका",
  line2: "गाउँ कार्यपालिकाको कार्यालय",
  line3: "ग्वालटार, सिन्धुली",
  line4: "बागमती प्रदेश, नेपाल | फोन: ..., इमेल: ...",
  color: "#B91C1C",
  leftLogo: "",
  rightLogo: "",
  logoSize: "medium",
};

const blankOffice: Office = {
  name: "",
  dispatch: "",
  date: "",
  officer: "",
  designation: "",
  performanceDate: "",
  completionDate: "",
  employerName: "GOLANJOR RURAL MUNICIPALITY, OFFICE OF RURAL MUNICIPAL EXECUTIVE (Gwaltar, Sindhuli, Bagmati Province, Nepal)",
  invitationDate: "2083/06/15 (Oct 1st, 2026)",
  agreementDay: "",
  agreementMonthYear: "",
  addenda: "",
  contractorSignatory: "",
  contractorTitle: "",
  employerSignatory: "",
  employerTitle: "",
  additionalSecurity: false,
  witnesses: [{ name: "", address: "", date: "" }, { name: "", address: "", date: "" }],
  subcontractors: [],
  otherDocuments: "",
};

const legalLabels = [
  "Bid document purchase voucher (Rs. 3,000)",
  "Firm / company registration certificate",
  "Business registration licence renewed to required date",
  "PAN / VAT registration certificate",
  "Tax clearance / filed return / extension",
  "Bid security guarantee submitted",
];

const completeLabels = [
  "Technical Bid signed; required validity offered",
  "Self-declaration undertaking (स्वघोषणापत्र)",
  "Bid document purchase voucher verified",
  "Bid bond / security overall check",
  "Commercial bank / financial institution",
  "JV agreement binding",
  "JV partners identified",
  "JV lead partner & liability percentage",
  "Company / firm registration cross-check",
  "Business renewal cross-check",
  "PAN / VAT cross-check",
  "Only one bid (alone or JV partner)",
  "Not ineligible / blacklisted",
  "Bid document purchased by bidder itself",
  "Power of attorney / local agent",
  "Bid letter & price schedule signed; corrections countersigned",
  "Form ELI-3: running contracts not more than 5",
  "Rate analysis submitted",
  "Technical specification substantially responsive",
];

const emptyProject: Project = {
  contract: "",
  project: "",
  estimate: 0,
  fee: 3000,
  validity: 90,
  securityDays: 120,
  security: 0,
  issueDeadline: "",
  expiryDeadline: "",
  renewal: "",
  taxYear: "",
};

const newBidder = (): Bidder => ({
  id: crypto.randomUUID(),
  name: "",
  address: "",
  pan: "",
  legal: Array(6).fill("Yes" as Answer),
  complete: [
    "",
    "",
    "",
    "",
    "",
    "NA",
    "NA",
    "NA",
    "NA",
    "NA",
    "NA",
    "NA",
    "",
    "",
    "",
    "",
    "",
    "",
    "NA",
    "NA",
  ] as Answer[],
  bank: "",
  commercial: "",
  issue: "",
  security: 0,
  expiry: "",
  reference: "",
  rates: [],
  discount: 0,
  discountType: "amount",
  include: true,
});

const sample: Data = {
  project: {
    contract: "GRM/SIN/WORKS/NCB/01/083/084",
    project: "Dharakhola Bijayachhap Sichai Yojana",
    estimate: 6097892.07,
    fee: 3000,
    validity: 90,
    securityDays: 120,
    security: 152447.3,
    issueDeadline: "2083/07/10",
    expiryDeadline: "2084/01/10",
    renewal: "Asar 2084",
    taxYear: "2082/083",
  },
  bidders: [
    {
      ...newBidder(),
      name: "A",
      address: "Dharakhola",
      pan: "",
      legal: Array(6).fill("Yes" as Answer),
      complete: Array(20).fill("Yes" as Answer),
      bank: "Nepal Bank Limited",
      commercial: "Yes",
      issue: "2083/07/09",
      security: 160000,
      expiry: "2084/01/10",
      reference: "A-001",
      rates: [50000, 14500, 2100],
      discount: 0,
    },
    {
      ...newBidder(),
      name: "B",
      address: "Bijayachhap",
      legal: Array(6).fill("Yes" as Answer),
      complete: Array(16).fill("Yes" as Answer),
      bank: "Rastriya Banijya Bank",
      commercial: "Yes",
      issue: "2083/07/08",
      security: 160000,
      expiry: "2084/01/12",
      reference: "B-001",
      rates: [50000, 14800, 2200],
      discount: 25000,
    },
    {
      ...newBidder(),
      name: "C",
      address: "",
      legal: Array(6).fill("Yes" as Answer),
      complete: Array(20).fill("Yes" as Answer),
      bank: "Nepal Bank Limited",
      commercial: "Yes",
      issue: "2083/07/09",
      security: 160000,
      expiry: "2084/01/10",
      reference: "C-001",
      rates: [],
      include: false,
    },
    ...Array.from({ length: 6 }, (_, i) => ({
      ...newBidder(),
      name: String.fromCharCode(68 + i),
      address: "",
      rates: [],
    })),
  ],
  items: [
    { id: crypto.randomUUID(), section: "A", description: "Provisional Sum", unit: "LS", qty: 1, rate: 50000 },
    { id: crypto.randomUUID(), section: "B", description: "Earthwork excavation", unit: "m³", qty: 200, rate: 1800 },
    { id: crypto.randomUUID(), section: "B", description: "Canal masonry work", unit: "m³", qty: 150, rate: 2400 },
  ],
};

const round = (n: number) => Math.round(n * 100) / 100;
const money = (n: number) =>
  round(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const bsNum = (s: string) => Number(s.replace(/\D/g, "")) || 0;
const field = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

const status = (answers: Answer[]) =>
  answers.some((x) => x === "No") ? "Fail" : answers.every((x) => x === "Yes") ? "Pass" : "";

function AnswerSelect({
  value,
  onChange,
  label,
  index,
}: {
  value: Answer;
  onChange: (v: Answer) => void;
  label: string;
  index: number;
}) {
  return (
    <div key={label} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2.5 text-xs">
      <span className="max-w-[78%] text-slate-700">{index + 1}. {label}</span>
      <select
        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5"
        value={value}
        onChange={(e) => onChange(e.target.value as Answer)}
      >
        <option value="">Select</option>
        <option value="Yes">Yes</option>
        <option value="No">No</option>
        {label.includes("Commercial") && <option value="NA">NA</option>}
      </select>
    </div>
  );
}

function AnswerGroup({
  bidder,
  key,
  labels,
}: {
  bidder: Bidder;
  key: "legal" | "complete";
  labels: string[];
}) {
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-2">
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-bold">
            {key === "legal"
              ? "Legal Examination · कानुनी परीक्षण"
              : "Completeness · पूर्णता परीक्षण"} <Status value={status(bidder[key])} /></h3>
          <button
            onClick={() =>
              patchBidder(bidder.id, {
                legal:
                  bidder.key !== "legal"
                    ? bidder.legal.map((x) => (x === "" ? "Yes" : x))
                    : bidder.legal.map((x) => (x === "" ? "Yes" : x)),
                complete:
                  bidder.key !== "complete"
                    ? bidder.complete.map((x) => (x === "" ? "Yes" : x))
                    : bidder.complete.map((x) => (x === "" ? "Yes" : x)),
              })
            }
            className="rounded-lg border border-teal-200 px-2 py-1 text-[11px] font-semibold text-teal-800">
            Mark All Blank as Yes
          </button>
        </div>
        {key === "legal" && (
          <input
            className={`${field} mb-2`}
            placeholder="4.1 PAN / VAT No. (record only)"
            value={bidder.pan}
            onChange={(e) => patchBidder(bidder.id, { pan: e.target.value })}
          />
        )}
        {key === "legal" && (
          <input
            className={`${field}`}
            placeholder="Bid document purchase voucher verified"
            value={bidder.legal[0]}
            onChange={(e) => setAnswer(bidder.id, "legal", 0, e.target.value as Answer)}
          />
        )}
      </div>
      {key === "complete" && (
        <h3 className="mb-2 font-bold">
          Completeness · {" " + (legalPass.includes(bidder.id)
            ? legalPass.indexOf(bidder.id) + 1 : "--")}
          <Status value={completeStatus(bidder)} />
        </h3>
      )}
      {key === "complete" && (
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            className={`${field} mb-2`}
            placeholder="Issuing bank name"
            value={bidder.bank}
            onChange={(e) => patchBidder(bidder.id, { bank: e.target.value })}
          />
          <input
            className={`${field}`}
            placeholder="Reference No."
            value={bidder.reference}
            onChange={(e) => patchBidder(bidder.id, { reference: e.target.value })}
          />
          <label className="text-xs">
            4.1a Commercial institution
            <select
              className={field}
              value={bidder.commercial as Answer}
              onChange={(e) =>
                patchBidder(bidder.id, {
                  commercial: e.target.value as Answer,
                })
              }
            >
              <option value="">Pending</option>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </label>
          <label className="text-xs">
            4.2 Issued date (BS)
            <input
              className={`${field}`}
              placeholder="2083/07/10"
              value={bidder.issue}
              onChange={(e) =>
                patchBidder(bidder.id, { issue: e.target.value })
              }
            />
            <Auto
              ok={!!bidder.issue && bsNum(bidder.issue) <= bsNum(p.issueDeadline)}
              text="4.2a Issue deadline"
            />
          </label>
          <label className="text-xs">
            4.3 Security amount
            <input
              className={`${field} mt-2`}
              type="number"
              value={bidder.security || ""}
              onChange={(e) =>
                patchBidder(bidder.id, { security: Number(e.target.value) })
              }
            />
            <Auto
              ok={bidder.security >= p.security && bidder.security > 0}
              text="4.3a Required amount"
            />
          </label>
          <label className="text-xs">
            4.4 Valid up to (BS)
            <input
              className={`${field}`}
              placeholder="2084/01/10"
              value={bidder.expiry}
              onChange={(e) => patchBidder(bidder.id, { expiry: e.target.value })}
            />
            <Auto
              ok={
                !!bidder.expiry &&
                bsNum(bidder.expiry) >= bsNum(p.expiryDeadline)
              }
              text="4.4a Expiry date"
            />
          </label>
        </div>
      )}
      {key === "complete" && (
        <div>
          {answerGroup(bidder, "complete", completeLabels)}
        </div>
      )}
    </div>
  );
}

function Auto({ ok, text }: { ok: boolean; text: string }) {
  return (
    <span
      className={`mt-1 inline-block rounded-full px-2 py-1 text-[10px] font-bold ${ok
        ? "bg-emerald-100 text-emerald-800"
        : "bg-rose-100 text-rose-800"}`}>{text}: {ok ? "Yes" : "No"}</span>
  );
}

function Status({ value }: { value: string }) {
  if (!value) return null;
  return (
    <span
      className={`ml-2 rounded-full px-2 py-1 text-[10px] ${value === "Pass"
        ? "bg-emerald-100 text-emerald-800"
        : "bg-rose-100 text-rose-800"}`}>{value}</span>
  );
}

function SummaryLine({
  label,
  value,
  bold = false,
}: {
  label: string;
  value: number;
  bold?: boolean;
}) {
  return (
    <div
      className={`mt-2 flex justify-between gap-3 border-t pt-2 text-xs ${bold
        ? "font-bold text-teal-900"
        : ""}`}>
      <span>{label}</span>
      <span>रु. {money(value)}</span>
    </div>
  );
}

function Rule({ ok, text }: { ok: boolean; text: string }) {
  return (
    <div
      className={`rounded-xl p-3 text-xs font-semibold ${ok
        ? "bg-emerald-50 text-emerald-800"
        : "bg-rose-50 text-rose-800"}`}>{ok ? "✓" : "!"} {text}</div>
  );
}

function Letterhead({ settings }: { settings: HeaderSettings }) {
  return (
    <div
      className="mb-5 border-b pb-4 bg-slate-50">
      <h2 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
        {settings.line1}
      </h2>
      <p className="text-slate-600 text-xs">
        {settings.line2} | {settings.line3} | {settings.line4}
      </p>
    </div>
  );
}

interface StoreResult {
  activeId: string;
  projects: SavedProject[];
  data: Data;
  office: Office;
  step: number;
  docTab: number;
  procedure: "1S1E" | "1S2E";
}

function useStore() {
  const result = useSelector((state: RootState) => state.tender);
  const dispatch = useDispatch();
  return result;
}

interface StoreSlice {
  activeId: string;
  projects: SavedProject[];
  data: Data;
  office: Office;
  step: number;
  docTab: number;
  procedure: "1S1E" | "1S2E";
  setActive: (id: string) => void;
  setData: (d: Data) => void;
  setOffice: (o: Office) => void;
  setStep: (s: number) => void;
  setDocTab: (t: number) => void;
  setProcedure: (p: "1S1E" | "1S2E") => void;
}

function useStoreSlice(): StoreSlice {
  const { activeId, projects, data, office, step, docTab, procedure } =
    useStore();
  const setActive = (id: string) => dispatch(updateTender({ activeId: id }));
  const setData = (d: Data) =>
    dispatch(updateTender({ data: { ...data, projects, office, step: d.step, docTab: d.docTab } }));
  const setOffice = (o: Office) =>
    dispatch(updateTender({ office: { ...office, ...o } }));
  const setStep = (s: number) => dispatch(updateTender({ step: s }));
  const setDocTab = (t: number) => dispatch(updateTender({ docTab: t }));
  const setProcedure = (p: "1S1E" | "1S2E") =>
    dispatch(updateTender({ procedure: p }));
  return {
    activeId,
    projects,
    data,
    office,
    step,
    docTab,
    procedure,
    setActive,
    setData,
    setOffice,
    setStep,
    setDocTab,
    setProcedure,
  };
}

export function EvaluationWorkspace({
  initialData,
  initialProcedure,
}: EvaluationWorkspaceProps) {
  const { t } = useUiLang();
  const dispatch = useDispatch();
  const { procedure, setProcedure } = useStoreSlice();

  // Initialize state from props, localStorage, or sample data
  const { activeId, projects, data, office, step, docTab } = useStore();

  // Sync localStorage on data/office/step/docTab changes
  useEffect(() => {
    saveProjectToLocal(data, office);
  }, [data, office]);

  // Derived values mirroring legacy evaluation logic
  const p = data.project;
  const outcomes = data.bidders.map((b) => ({
    b,
    legal: status(b.legal),
    complete: completeStatus(b),
    overall:
      legalPass.includes(b.id) && completeStatus(b) === "Pass"
        ? "Pass"
        : legalPass.includes(b.id) === false || completeStatus(b) === "Fail"
        ? "Fail"
        : "Pending",
  }));

  const legalPass = data.bidders.filter((b) => status(b.legal) === "Pass");
  const passers = legalPass.filter(
    (b) =>
      completeStatus(b) === "Pass" || completeStatus(b) === "NA"
  );

  // ============= 1S1E / 1S2E MODE TOGGLE =============
  const toggleProcedure = () => {
    setProcedure(procedure === "1S1E" ? "1S2E" : "1S1E");
  };

  // ============= Bidder Helpers =============
  function patchBidder(id: string, updates: Partial<Bidder>) {
    setData((prev) => {
      const bidders = prev.bidders.map((b) =>
        b.id === id ? { ...b, ...updates } : b
      );
      return { ...prev, bidders };
    });
  }

  function setAnswer(
    bidderId: string,
    key: "legal" | "complete",
    idx: number,
    val: Answer
  ) {
    patchBidder(bidderId, { [key]: [...(patchBidder(bidderId, {})?.?.[key] || []).map((x, i) => i === idx ? val : x)] });
  }

  function completeStatus(b: Bidder): "Pass" | "Fail" | "NA" {
    const hasNo = b.complete.some((x) => x === "No");
    if (hasNo) return "Fail";
    const allYesOrNA = b.complete.every(
      (x) => x === "Yes" || x === "No" || x === "N/A" || x === "NA"
    );
    if (!allYesOrNA) return "NA";
    return "Pass";
  }

  // ============= Step Components =============

  // STEP 1: १ बोलपत्र विवरण
  function Step1() {
    return (
      <Card>
        <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <CardTitle>{t("step1")}</CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">{t("step1_of", { n: 6 })}</span>
            <span className="text-xs font-medium text-teal-600">{step + 1}</span>
          </div>
        </CardHeader>
        <CardContent>
          <Letterhead settings={headerSettings} />
          {/* Bidder selection */}
          <div className="mt-4">
            <h3 className="font-bold text-sm uppercase tracking-wider mb-3">
              {t("bidders")}
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.bidders.map((b) => (
                <div
                  key={b.id}
                  className={`flex items-center gap-3 rounded-lg border ${b.include
                    ? "border-teal-300 bg-teal-50"
                    : "border-slate-200 bg-slate-50"} px-3 py-2`}
                >
                  <input
                    type="radio"
                    name="active-bidder"
                    checked={activeId === b.id}
                    onChange={() => setActive(b.id)}
                    className="rounded border-slate-300"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-slate-800">{t(b.name)}</p>
                    <p className="text-xs text-slate-500">{t(b.address)}</p>
                  </div>
                  {!b.include && (
                    <span className="text-xs text-rose-500">Excluded</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Project info */}
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t("contract")}
              </label>
              <p className="text-lg font-mono text-teal-600">{t(p.contract)}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t("project")}
              </label>
              <p className="text-lg font-mono text-teal-600">{t(p.project)}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t("estimate")}
              </label>
              <p className="text-lg font-mono text-teal-600">{money(p.estimate)}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t("fee")}
              </label>
              <p className="text-lg font-mono text-teal-600">{money(p.fee)}</p>
            </div>
          </div>

          {/* Items table */}
          <div className="mt-8 overflow-x-auto">
            <table className="w-full rounded border border-slate-200">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-600 bg-slate-50">
                  <th>{t("item")}</th>
                  <th>{t("description")}</th>
                  <th>{t("unit")}</th>
                  <th>{t("qty")}</th>
                  <th>{t("rate")}</th>
                  <th>{t("total")}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((it) => (
                  <tr key={it.id} className="border-b border-slate-100 text-sm">
                    <td className="font-medium">{it.id.slice(0, 8)}</td>
                    <td>{t(it.description)}</td>
                    <td>{it.unit}</td>
                    <td className="text-center">{it.qty}</td>
                    <td className="text-right">{money(it.rate)}</td>
                    <td className="text-right">{money(it.qty * it.rate)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold text-teal-900">
                  <td colSpan={5} className="text-right">
                    {t("grand-total")}
                  </td>
                  <td colSpan={1} className="text-right">
                    {money(
                      data.items.reduce(
                        (sum, it) => sum + it.qty * it.rate,
                        0
                      )
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Controls */}
          <div className="mt-6 flex gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDocTab((t) => Math.max(0, t - 1))}
            >
              {t("previous")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
            >
              {t("next")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // STEP 2: २ कानुनी तथा पूर्णता परीक्षण (with 1S2E Technical Envelope)
  function Step2() {
    const is2E = procedure === "1S2E";
    const showTechnicalPanel = is2E && step >= 1;

    return (
      <Card>
        <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <CardTitle>{t("step2")}</CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">{t("step2_of", { n: 6 })}</span>
            <span className="text-xs font-medium text-teal-600">{step + 1}</span>
          </div>
        </CardHeader>
        <CardContent>
          <Letterhead settings={headerSettings} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.bidders.map((b) => (
              <div
                key={b.id}
                className={`flex items-center gap-3 rounded-lg border ${outcomes.find((o) => o.b.id === b.id)?.legal === "Pass"
                  ? "border-teal-300 bg-teal-50"
                  : "border-slate-200 bg-slate-50"} px-3 py-2`}
              >
                <input
                  type="radio"
                  name="active-bidder"
                  checked={activeId === b.id}
                  onChange={() => setActive(b.id)}
                  className="rounded border-slate-300"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-slate-800">{t(b.name)}</p>
                  <p className="text-xs text-slate-500">{t(b.address)}</p>
                </div>
                <Status value={outcomes.find((o) => o.b.id === b.id)?.legal} />
              </div>
            ))}
          </div>

          {showTechnicalPanel && (
            <Card className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <CardHeader>
                <CardTitle className="text-sm font-semibold text-emerald-800">
                  {t("technical-envelope")}
                </CardHeader>
                <CardContent className="space-y-3">
                  <h4 className="font-bold text-sm uppercase tracking-wider text-emerald-700 mb-3">
                    {t("technical-examination-header")}
                  </h4>
                  <p className="text-sm text-slate-600">
                    {t("technical-envelope-desc")}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t("technical-competence")}
                      </label>
                      <select
                        className={field}
                        defaultValue=""
                      >
                        <option value="">Select</option>
                        <option value="Yes">Yes</option>
                        <option value="No">No</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t("technical-conformance")}
                      </label>
                      <select
                        className={field}
                        defaultValue=""
                      >
                        <option value="">Select</option>
                        <option value="Yes">Yes</option>
                        <option value="No">No</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t("technical-note")}
                    </label>
                    <textarea
                      className={`${field} h-24 resize-y`}
                      placeholder="Enter technical examination notes..."
                    ></textarea>
                  </div>
                </CardContent>
              </Card>
            )}
          }

          {/* Bidder details panel */}
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="font-bold text-sm uppercase tracking-wider mb-3">
                {t("bidder-details")}
              </h3>
              {data.bidders.map((b) => (
                <div
                  key={b.id}
                  className={`p-3 rounded border ${activeId === b.id ? "border-teal-300" : "border-slate-200"} ${activeId === b.id ? "bg-teal-50" : "bg-slate-50"}`
                }>
                  <p className="font-medium text-slate-800">{t(b.name)}</p>
                  <p className="text-xs text-slate-500">{t(b.address)}</p>
                  <div className="grid gap-2 mt-2">
                    <div>
                      <span className="text-xs font-semibold text-slate-600">{t("legal")}:</span>
                      <Status
                        value={outcomes.find((o) => o.b.id === b.id)?.legal}
                      />
                    </div>
                    <div>
                      <span className="text-xs font-semibold text-slate-600">
                        {t("completeness")}
                      </span>
                      <Status
                        value={outcomes.find((o) => o.b.id === b.id)?.complete}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {showTechnicalPanel && (
              <div>
                <h3 className="font-bold text-sm uppercase tracking-wider mb-3">
                  {t("technical-envelope-panel")}
                </h3>
                <p className="text-sm text-slate-600">
                  {t("technical-envelope-desc-short")}
                </p>
                <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                  <li>{t("tech-item-1")}</li>
                  <li>{t("tech-item-2")}</li>
                  <li>{t("tech-item-3")}</li>
                </ul>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="mt-6 flex gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDocTab((t) => Math.max(0, t - 1))}
            >
              {t("previous")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
            >
              {t("next")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // STEP 3: ३ दररेट तुलना तालिका
  function Step3() {
    const ranked = data.bidders
      .filter((b) => outcomes.find((o) => o.b.id === b.id)?.legal === "Pass")
      .sort((a, b) => {
        const ra = a.rates.reduce((s, r) => s + r, 0);
        const rb = b.rates.reduce((s, r) => s + r, 0);
        return ra - rb;
      });

    return (
      <Card>
        <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <CardTitle>{t("step3")}</CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">{t("step3_of", { n: 6 })}</span>
            <span className="text-xs font-medium text-teal-600">{step + 1}</span>
          </div>
        </CardHeader>
        <CardContent>
          <Letterhead settings={headerSettings} />
          <div className="mt-4">
            <h3 className="font-bold text-sm uppercase tracking-wider mb-3">
              {t("bid-comparison")}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full rounded border border-slate-200">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-600 bg-slate-50">
                    <th>{t("bidder")}</th>
                    <th>{t("total-rate")}</th>
                    <th>{t("rank")}</th>
                    <th>{t("status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.map((b, i) => {
                    const total = b.rates.reduce((s, r) => s + r, 0);
                    const rank = i + 1;
                    const status =
                      outcomes.find((o) => o.b.id === b.id)?.legal === "Pass"
                        ? "Qualified"
                        : "Disqualified";
                    return (
                      <tr key={b.id} className="border-b border-slate-100 text-sm">
                        <td className="font-medium">{t(b.name)}</td>
                        <td className="text-right">{money(total)}</td>
                        <td className="font-bold text-teal-600">{rank}</td>
                        <td>
                          <span
                            className={`inline-block rounded px-2 py-1 text-[10px] ${status === "Qualified" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>
                            {status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="font-bold text-teal-900">
                    <td colSpan={3} className="text-right">
                      {t("qualified-count", { n: legalPass.length })}
                    </td>
                    <td colSpan={1} className="text-right">
                      {t("lowest-bid", {
                        bid: t(ranked[0]?.name ?? "-"),
                        amount: ranked[0] ? money(ranked[0].rates.reduce((s, r) => s + r, 0)) : "-",
                      })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Technical / Financial ranking disclaimer for 1S2E */}
          {procedure === "1S2E" && step >= 1 && (
            <div className="mt-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm">
              <p className="font-medium text-rose-800 mb-2">
                {t("1s2e-disclaimer")}
              </p>
              <p className="text-slate-600">
                {t("1s2e-disclaimer-desc")}
              </p>
            </div>
          )}

          {/* Controls */}
          <div className="mt-6 flex gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDocTab((t) => Math.max(0, t - 1))}
            >
              {t("previous")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
            >
              {t("next")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // STEP 4: ४ मूल्याङ्कन तथा श्रेणीकरण
  function Step4() {
    const qualifiedBidders = data.bidders.filter((b) =>
      outcomes.find((o) => o.b.id === b.id)?.legal === "Pass"
    );

    return (
      <Card>
        <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <CardTitle>{t("step4")}</CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">{t("step4_of", { n: 6 })}</span>
            <span className="text-xs font-medium text-teal-600">{step + 1}</span>
          </div>
        </CardHeader>
        <CardContent>
          <Letterhead settings={headerSettings} />
          <div className="mt-4">
            <h3 className="font-bold text-sm uppercase tracking-wider mb-3">
              {t("evaluation-and-classification")}
            </h3>
            {qualifiedBidders.length === 0 && (
              <p className="text-rose-600 text-sm">
                {t("no-qualified-bidders")}
              </p>
            )}
            {qualifiedBidders.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {qualifiedBidders.map((b) => {
                  const totalRate = b.rates.reduce((s, r) => s + r, 0);
                  const totalQty = data.items.reduce(
                    (sum, it) => sum + it.qty,
                    0
                  );
                  const avgRate = totalRate / totalQty;
                  const estimated = p.estimate;
                  const deviation = ((avgRate - estimated) / estimated) * 100;
                  const rank = qualifiedBidders.findIndex(
                    (qb) => qb.id === b.id
                  ) + 1;
                  const status =
                    outcomes.find((o) => o.b.id === b.id)?.legal === "Pass"
                      ? "Passed"
                      : "Disqualified";

                  return (
                    <Card
                      key={b.id}
                      className="p-4 rounded border-boder-slate-200"
                    >
                      <div className="grid gap-2">
                        <div>
                          <p className="font-medium text-slate-800">{t(b.name)}</p>
                          <p className="text-xs text-slate-500">{t(b.address)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-teal-600">{money(totalRate)}</p>
                          <p className="text-xs text-slate-500">
                            {t("avg-rate", { rate: money(avgRate) })}
                          </p>
                          <p className="text-xs">
                            {t("deviation", { dev: deviation.toFixed(2) }%)}
                          </p>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-700">
                            {t("rank", { rank })}
                          </p>
                          <p className="text-xs text-slate-500">
                            {t("status", { status })}
                          </p>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* PPA 2063 Second Amendment 2083 Sec 25(5a)/(5b) calculations */}
            <Card className="mt-6 p-4 rounded-xl border border-emerald-200 bg-emerald-50">
              <CardHeader>
                <CardTitle className="text-sm font-semibold text-emerald-800">
                  {t("ppa-calculations")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="grid gap-2 grid-cols-3">
                  <div>
                    <p className="text-xs font-medium text-slate-600">{t("estimate")}</p>
                    <p className="font-bold text-teal-600">{money(p.estimate)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-600">{t("mean-bid")}</p>
                    <p className="font-bold">
                      {money(
                        qualifiedBidders.reduce(
                          (sum, b) => sum + b.rates.reduce((s, r) => s + r, 0), 0
                        ) / qualifiedBidders.length
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-600">{t("lowest")}</p>
                    <p className="font-bold text-teal-600">
                      {money(
                        qualifiedBidders.reduce(
                          (sum, b) =>
                            sum +
                            b.rates.reduce((s, r) => s + r, 0),
                          0
                        )
                      )}
                    </p>
                  </div>
                </div>
                <div className="grid gap-2 grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-slate-600">{t("70-percent")}</p>
                    <p className="font-bold text-rose-600">{money(p.estimate * 0.7)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-600">{t("threshold")}</p>
                    <p className="font-bold text-teal-600">{money(p.estimate * 0.85)}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Controls */}
          <div className="mt-6 flex gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDocTab((t) => Math.max(0, t - 1))}
            >
              {t("previous")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
            >
              {t("next")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // STEP 5: ५ निर्णय टिप्पणी तथा डाउनलोड
  function Step5() {
    const qualified = data.bidders.filter((b) =>
      outcomes.find((o) => o.b.id === b.id)?.legal === "Pass"
    );

    return (
      <Card>
        <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <CardTitle>{t("step5")}</CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">{t("step5_of", { n: 6 })}</span>
            <span className="text-xs font-medium text-teal-600">{step + 1}</span>
          </div>
        </CardHeader>
        <CardContent>
          <Letterhead settings={headerSettings} />
          <div className="mt-4">
            <h3 className="font-bold text-sm uppercase tracking-wider mb-3">
              {t("decision-and-download")}
            </h3>
            {qualified.length === 0 && (
              <p className="text-rose-600 text-sm">
                {t("no-qualified-bidders")}
              </p>
            )}
            {qualified.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {qualified.map((b) => {
                  const totalRate = b.rates.reduce((s, r) => s + r, 0);
                  const totalQty = data.items.reduce(
                    (sum, it) => sum + it.qty,
                    0
                  );
                  const avgRate = totalRate / totalQty;

                  return (
                    <Card key={b.id} className="p-4 rounded border-boder-slate-200">
                      <div className="grid gap-2">
                        <div>
                          <p className="font-medium text-slate-800">{t(b.name)}</p>
                          <p className="text-xs text-slate-500">{t(b.address)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-teal-600">{money(totalRate)}</p>
                          <p className="text-xs text-slate-500">
                            {t("avg-rate", { rate: money(avgRate) })}
                          </p>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Decision notes */}
            <Card className="mt-6 p-4 rounded-xl border border-slate-200">
              <CardHeader>
                <CardTitle className="text-sm font-semibold text-slate-800">
                  {t("decision-notes")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <textarea
                  className={`${field} h-32 resize-y`}
                  placeholder="Enter evaluation decision notes..."
                ></textarea>
                <div className="grid gap-2 grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t("recommended-bidder")}
                    </label>
                    <select
                      className={field}
                      defaultValue=""
                    >
                      <option value="">Select</option>
                      {qualified.map((b) => (
                        <option key={b.id} value={t(b.name)}>
                          {t(b.name)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t("decision-date")}
                    </label>
                    <input
                      className={`${field}`}
                      placeholder="2083/12/01"
                      defaultValue="2083/12/01"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Export controls */}
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => exportToExcel(data, p, qualified)}
              >
                {t("export-excel")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setToast("PDF export initiated")}
              >
                {t("print-save-pdf")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setData(loadDharakholaBenchmark())}
              >
                {t("load-sample")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStep(0)}
                className="hidden"
              >
                {t("reset")}
              </Button>
            </div>
          </div>

          {/* Controls navigation */}
          <div className="mt-6 flex gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDocTab((t) => Math.max(0, t - 1))}
            >
              {t("previous")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
            >
              {t("finish")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // STEP 6: ६ Contract Forms · Section IX
  function Step6() {
    const qualified = data.bidders.filter((b) =>
      outcomes.find((o) => o.b.id === b.id)?.legal === "Pass"
    );

    return (
      <Card>
        <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <CardTitle>{t("step6")}</CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">{t("step6_of", { n: 6 })}</span>
            <span className="text-xs font-medium text-teal-600">{step + 1}</span>
          </div>
        </CardHeader>
        <CardContent>
          <Letterhead settings={headerSettings} />
          <div className="mt-4">
            <h3 className="font-bold text-sm uppercase tracking-wider mb-3">
              {t("contract-forms")}
            </h3>
            {qualified.length === 0 && (
              <p className="text-rose-600 text-sm">
                {t("no-qualified-bidders")}
              </p>
            )}
            {qualified.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {qualified.map((b) => (
                  <Card
                    key={b.id}
                    className="p-4 rounded border border-slate-200"
                  >
                    <CardHeader>
                      <CardTitle>{t("section-ix", { bid: t(b.name) })}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-slate-600">
                        {t("contract-form-content")}
                      </p>
                      {/* Contract form fields */}
                      <div className="grid gap-3 mt-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            {t("contract-price")}
                          </label>
                          <p className="font-bold text-teal-600">{money(totalRate)}</p>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            {t("performance-security")}
                          </label>
                          <p className="text-xs text-slate-500">
                            {money(p.security)} ({p.securityDays} days)
                          </p>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            {t("completion-date")}
                          </label>
                          <input
                            className={`${field}`}
                            placeholder="2084/01/10"
                          />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            {/* PPA Sec 25(5a)/(5b) references */}
            <Card className="mt-6 p-4 rounded-xl border border-emerald-200 bg-emerald-50">
              <CardHeader>
                <CardTitle className="text-sm font-semibold text-emerald-800">
                  {t("ppa-section-25")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <p className="font-medium text-slate-700">
                  {t("ppa-25-5a")}
                </p>
                <p className="text-slate-600 line-clamp-2">
                  {t("ppa-25-5a-desc")}
                </p>
                <p className="font-medium text-slate-700 mt-2">
                  {t("ppa-25-5b")}
                </p>
                <p className="text-slate-600 line-clamp-2">
                  {t("ppa-25-5b-desc")}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Controls */}
          <div className="mt-6 flex gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDocTab((t) => Math.max(0, t - 1))}
            >
              {t("previous")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              {t("back")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // ============= Render Steps =============
  const steps = [
    Step1,
    Step2,
    Step3,
    Step4,
    Step5,
    Step6,
  ];

  const CurrentStep = steps[step];

  // ============= Header Bar with 1S1E/1S2E Toggle =============
  const procedureToggle = (
    <Button
      variant="ghost"
      size="icon"
      className="flex items-center gap-1 px-2"
      onClick={toggleProcedure}
    >
      <span
        className={`text-[11px] font-semibold rounded-sm px-2 ${procedure === "1S2E"
          ? "bg-emerald-100 text-emerald-800"
          : "bg-slate-100 text-slate-600"}`}>
        {procedure === "1S2E" ? "1S2E" : "1S1E"}
      </span>
    </Button>
  );

  // ============= Toast =============
  useEffect(() => {
    if (toast) {
      setTimeout(() => setToast(""), 3000);
    }
  }, [toast]);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header Bar */}
      <header className="border-b border-slate-200 bg-white sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {/* Letterhead */}
            {headerSettings.line1 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-teal-600">
                  {headerSettings.line1}
                </span>
                <span className="text-xs text-slate-500">
                  {headerSettings.line2}
                </span>
              </div>
            )}

            {/* 1S1E / 1S2E Toggle */}
            <div className="flex items-center gap-2">
              {procedureToggle}
              <span className="text-xs text-slate-500">
                {t("procedure-mode")}
              </span>
            </div>
          </div>

          {/* Office header settings button */}
          <Button
            variant="ghost"
            size="icon"
            className="hidden sm:block"
            onClick={() => setHeaderModal(true)}
          >
            {Plus}
          </Button>

          {/* Step indicator */}
          <div className="flex flex-wrap gap-1 px-2 py-1 rounded bg-slate-100 text-xs text-slate-600">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <span
                key={n}
                className={`rounded-full w-5 h-5 text-center ${step + 1 >= n ? "bg-teal-600 text-white" : ""}`}>
                {n}
              </span>
            ))}
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-7xl mx-auto p-4 sm:px-6">
        {step >= 0 && step <= 5 ? <CurrentStep /> : null}
      </main>

      {/* Footer / Toast */}
      {toast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-lg border px-4 py-2 text-sm font-medium text-teal-600 bg-white shadow-md animate-in fade-in-0">
          {t(toast)}
        </div>
      )}
    </div>
  );
}

/* ============= Export ============= */
export function exportToExcel(data: Data, project: Project, bidders: Bidder[]) {
  const worksheet: XLSX.WorkSheet = XLSX.utils.json_to_sheet([
    ...data.items.map((it) => ({
      Item: it.id.slice(0, 8),
      Description: t(it.description),
      Unit: it.unit,
      Qty: it.qty,
      Rate: money(it.rate),
      Total: money(it.qty * it.rate),
    })),
    {
      "Bidder Name": bidders.map((b) => t(b.name)),
      "Total Rate": bidders.map((b) =>
        b.rates.reduce((s, r) => s + r, 0)
      ),
      "Status": bidders.map((b) =>
        outcomes.find((o) => o.b.id === b.id)?.legal === "Pass"
          ? "Qualified"
          : "Disqualified"
      ),
    },
  ]);
  const workbook: XLSX.WorkBook = { Sheets: { eval: worksheet }, SheetNames: ["eval"] };
  XLSX.write(workbook, { bookType: "xlsx", bookSST: true });
  const blob = new Blob([XLSX.write(workbook, { bookType: "xlsx" })], {
    type: "application/octet-stream",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${project.contract}-evaluation.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ============= Legacy LocalStorage helpers (keep compatible) ============= */
function loadProjectFromLocal(): Data {
  try {
    return JSON.parse(
      localStorage.getItem("procurement-evaluation-v2") || "null") || {
        project: emptyProject,
        bidders: [],
        items: [],
      };
  } catch {
    return { project: emptyProject, bidders: [], items: [] };
  }
}

function saveProjectToLocal(data: Data, office: Office) {
  try {
    localStorage.setItem("procurement-evaluation-v2", JSON.stringify({ data, office }));
  } catch {}
}