import { Fragment, useMemo, useState } from "react";
import {
  Calculator,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Fuel,
  HardHat,
  Printer,
  RotateCcw,
  Search,
  Zap,
  Flame,
  ArrowLeft,
  Check,
  Building2,
  Plus,
  Save,
  Lock,
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  DOR_EQUIPMENT_NORMS,
  DOR_NORM_TO_RESOURCE_KEY,
  DEFAULT_DISTRICT_INPUTS,
  calculateDorEquipmentHourlyRate,
  normalizeDistrictEquipmentInputs,
  type DistrictEquipmentInputs,
  type DorEquipmentNorm,
} from "@/pms/data/dorEquipment";
import { formatNum, type Precision } from "@/pms/lib/format";
import type { Language } from "@/pms/lib/translations";
import { MASTER_LOCK_TOOLTIP } from "@/pms/lib/auth";
import DecimalInput from "@/pms/components/DecimalInput";

const INPUT_FIELDS: Array<{
  key: keyof DistrictEquipmentInputs;
  labelEn: string;
  labelNe: string;
  unit: string;
  icon: typeof Fuel;
  hint: string;
}> = [
  {
    key: "dieselRatePerLiter",
    labelEn: "Diesel Rate",
    labelNe: "डिजेल दर",
    unit: "NRs/L",
    icon: Fuel,
    hint: "With VAT at site — formula divides by 1.13",
  },
  {
    key: "heatingOilRatePerLiter",
    labelEn: "Heating Oil Rate",
    labelNe: "हिटिङ तेल दर",
    unit: "NRs/L",
    icon: Flame,
    hint: "With VAT at site — formula divides by 1.13",
  },
  {
    key: "electricityRatePerUnit",
    labelEn: "Electricity Rate",
    labelNe: "विद्युत दर",
    unit: "NRs/Unit",
    icon: Zap,
    hint: "Per unit (kWh) consumed",
  },
  {
    key: "skilledCrewDailyRate",
    labelEn: "Skilled Crew Daily Rate",
    labelNe: "दक्ष क्रु दैनिक दर",
    unit: "NRs/Day",
    icon: HardHat,
    hint: "District rate — converted (30 × rate) / (8 × 26)",
  },
  {
    key: "unskilledAssistantDailyRate",
    labelEn: "Assistant (Helper) Daily Rate",
    labelNe: "सहायक (हेल्पर) दैनिक दर",
    unit: "NRs/Day",
    icon: HardHat,
    hint: "District rate — converted (30 × rate) / (8 × 26)",
  },
];

interface Props {
  /** When provided, shows "Apply to Master Rates" and calls this with key → hourly rate. */
  onApplyToMasterRates?: (rates: Record<string, number>) => void;
  /** When provided, shows a back button (e.g. back to the estimator). */
  onBack?: () => void;
  /** Interface language — pure English in contract mode, pure Nepali in user-committee mode. */
  language?: Language;
  /** Saved district defaults (master_settings). Seeds the input bar. */
  savedInputs?: DistrictEquipmentInputs;
  /** Engineer (Admin) only: persist the district inputs as the shared defaults. */
  onSaveInputs?: (inputs: DistrictEquipmentInputs) => void;
  /** True only for engineer_admin — gates saving defaults and applying to Master Rates. */
  canEdit?: boolean;
  /** Per-row action: append this equipment (with its calculated hourly rate) to the current Rate Analysis item. */
  onApplyToRateAnalysis?: (norm: DorEquipmentNorm, totalHourlyRate: number) => void;
  /** Display precision for money/quantity formatting. */
  precision?: Precision;
}

export default function DorEquipmentCalculator({
  onApplyToMasterRates,
  onBack,
  language = "en",
  savedInputs,
  onSaveInputs,
  canEdit = false,
  onApplyToRateAnalysis,
  precision = 2,
}: Props) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const fmt = (n: number) => formatNum(n, precision);
  const fmtQty = (n: number) => (n === 0 ? "—" : formatNum(n, precision));

  const [inputs, setInputs] = useState<DistrictEquipmentInputs>(() =>
    normalizeDistrictEquipmentInputs(savedInputs ?? DEFAULT_DISTRICT_INPUTS),
  );
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<number | null>(20); // Excavator open by default
  const [applied, setApplied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [appliedSn, setAppliedSn] = useState<number | null>(null);

  const setInput = (key: keyof DistrictEquipmentInputs, value: number) => {
    /* Local what-if edits are allowed for every role; only SAVING the
       shared defaults (and applying to Master Rates) is Engineer/Admin-only. */
    setInputs((prev) => ({ ...prev, [key]: Number.isFinite(value) ? value : 0 }));
    setApplied(false);
    setSaved(false);
  };

  const saveInputs = () => {
    if (!canEdit || !onSaveInputs) return;
    onSaveInputs(normalizeDistrictEquipmentInputs(inputs));
    setSaved(true);
  };

  const crewHourlyRate = (30 * inputs.skilledCrewDailyRate) / (8 * 26);
  const assistantHourlyRate = (30 * inputs.unskilledAssistantDailyRate) / (8 * 26);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return DOR_EQUIPMENT_NORMS.filter(
      (n) =>
        !q ||
        n.equipment.toLowerCase().includes(q) ||
        n.equipmentNp.includes(q) ||
        n.activity.toLowerCase().includes(q) ||
        String(n.sn) === q,
    ).map((norm) => ({ norm, calc: calculateDorEquipmentHourlyRate(norm, inputs) }));
  }, [search, inputs]);

  const applyToMaster = () => {
    if (!onApplyToMasterRates || !canEdit) return;
    const rates: Record<string, number> = {};
    DOR_EQUIPMENT_NORMS.forEach((norm) => {
      const key = DOR_NORM_TO_RESOURCE_KEY[norm.sn];
      if (key) rates[key] = Math.round(calculateDorEquipmentHourlyRate(norm, inputs).totalHourlyRate * 100) / 100;
    });
    onApplyToMasterRates(rates);
    setApplied(true);
  };

  const applyRow = (norm: DorEquipmentNorm, totalHourlyRate: number) => {
    if (!onApplyToRateAnalysis) return;
    onApplyToRateAnalysis(norm, totalHourlyRate);
    setAppliedSn(norm.sn);
    window.setTimeout(() => setAppliedSn((cur) => (cur === norm.sn ? null : cur)), 2200);
  };

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    const header = [
      "S.N.",
      "Equipment (English)",
      "Equipment (Nepali)",
      "Activity",
      "Ownership (NRs/Hr)",
      "Servicing (NRs/Hr)",
      "Maintenance (NRs/Hr)",
      "Fuel (L/hr)",
      "Electricity (Units/hr)",
      "Fuel Oil Heating (L/hr)",
      "Crew Skilled (hr)",
      "Assistant Helper (hr)",
      "Fuel Cost (NRs/Hr)",
      "Heating Oil Cost (NRs/Hr)",
      "Electricity Cost (NRs/Hr)",
      "Crew & Assistant Cost (NRs/Hr)",
      "Operational Cost (NRs/Hr)",
      "TOTAL HOURLY RATE (NRs/Hr)",
    ];
    const data = DOR_EQUIPMENT_NORMS.map((n) => {
      const c = calculateDorEquipmentHourlyRate(n, inputs);
      return [
        n.sn,
        n.equipment,
        n.equipmentNp,
        n.activity,
        n.ownershipCost,
        n.servicingCost,
        n.maintenanceCost,
        n.fuelLph,
        n.electricityUnits,
        n.fuelOilHeatingLph,
        n.crewSkilledHr,
        n.assistantHelperHr,
        Math.round(c.fuelCost * 100) / 100,
        Math.round(c.heatingOilCost * 100) / 100,
        Math.round(c.electricityCost * 100) / 100,
        Math.round(c.crewAssistantCost * 100) / 100,
        Math.round(c.operationalCost * 100) / 100,
        Math.round(c.totalHourlyRate * 100) / 100,
      ];
    });
    const ws = XLSX.utils.aoa_to_sheet([
      ["Department of Roads (DoR) — Plant & Machinery Hourly Rates"],
      ["सडक विभाग — प्लान्ट तथा मेसिनरी घण्टा दर"],
      [
        `District inputs — Diesel: NRs. ${inputs.dieselRatePerLiter}/L (÷1.13) · Heating Oil: NRs. ${inputs.heatingOilRatePerLiter}/L (÷1.13) · Electricity: NRs. ${inputs.electricityRatePerUnit}/Unit · Skilled Crew: NRs. ${inputs.skilledCrewDailyRate}/Day · Assistant: NRs. ${inputs.unskilledAssistantDailyRate}/Day`,
      ],
      [],
      header,
      ...data,
    ]);
    ws["!cols"] = [
      { wch: 6 }, { wch: 44 }, { wch: 34 }, { wch: 26 }, { wch: 16 }, { wch: 15 },
      { wch: 16 }, { wch: 11 }, { wch: 17 }, { wch: 18 }, { wch: 14 }, { wch: 15 },
      { wch: 15 }, { wch: 17 }, { wch: 17 }, { wch: 20 }, { wch: 18 }, { wch: 20 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "DoR Equipment Rates");
    XLSX.writeFile(wb, "dor-equipment-hourly-rates.xlsx");
  };

  const exportCsv = () => {
    const lines: string[][] = [
      ["S.N.", "Equipment", "Equipment (Nepali)", "Activity", "Ownership", "Servicing", "Maintenance", "Fuel L/hr", "Electricity Units/hr", "Heating Oil L/hr", "Crew Skilled hr", "Assistant hr", "Fuel Cost", "Heating Oil Cost", "Electricity Cost", "Crew & Assistant Cost", "Operational Cost", "Total Hourly Rate (NRs/Hr)"],
      ...DOR_EQUIPMENT_NORMS.map((n) => {
        const c = calculateDorEquipmentHourlyRate(n, inputs);
        return [
          String(n.sn), n.equipment, n.equipmentNp, n.activity,
          String(n.ownershipCost), String(n.servicingCost), String(n.maintenanceCost),
          String(n.fuelLph), String(n.electricityUnits), String(n.fuelOilHeatingLph),
          String(n.crewSkilledHr), String(n.assistantHelperHr),
          fmt(c.fuelCost), fmt(c.heatingOilCost), fmt(c.electricityCost),
          fmt(c.crewAssistantCost), fmt(c.operationalCost), fmt(c.totalHourlyRate),
        ];
      }),
    ];
    const csv = lines.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "dor-equipment-hourly-rates.csv";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  /* Plain render function (NOT a component): defining `Breakdown` inline
     recreated its type on every render, remounting the expanded row. */
  const renderBreakdown = (norm: DorEquipmentNorm) => {
    const c = calculateDorEquipmentHourlyRate(norm, inputs);
    const line = (
      label: string,
      detail: string,
      value: number,
      strong = false,
    ) => (
      <div
        key={label}
        className={`flex items-baseline justify-between gap-4 py-1.5 ${
          strong ? "border-t-2 border-[var(--ec-emerald,#10B981)] mt-1 pt-2.5" : "border-b border-[var(--ec-border,rgba(255,255,255,.08))]"
        }`}
      >
        <div className="min-w-0">
          <span className={`text-sm ${strong ? "font-bold text-[var(--ec-text,#F8FAFC)]" : "font-medium text-[var(--ec-body,#CBD5E1)]"}`}>
            {label}
          </span>
          <span className="block text-xs text-[var(--ec-muted,#94A3B8)]">{detail}</span>
        </div>
        <span
          className={`shrink-0 tabular-nums ${
            strong ? "text-base font-extrabold text-[var(--ec-text,#F8FAFC)]" : "text-sm font-semibold text-[var(--ec-body,#CBD5E1)]"
          }`}
        >
          {fmt(value)}
        </span>
      </div>
    );
    return (
      <div className="rounded-xl bg-[var(--ec-panel,rgba(255,255,255,.04))] border border-[var(--ec-border,rgba(255,255,255,.08))] px-4 py-3">
        <div className="grid gap-x-8 md:grid-cols-2">
          <div>
            {line(L("स्वामित्व लागत", "Ownership Cost"), L("स्थिर सडक विभाग नर्म (रु./घण्टा)", "Fixed DoR norm (NRs/Hr)"), norm.ownershipCost)}
            {line(L("सर्भिसिङ लागत", "Servicing Cost"), L("स्थिर सडक विभाग नर्म (रु./घण्टा)", "Fixed DoR norm (NRs/Hr)"), norm.servicingCost)}
            {line(L("मर्मत लागत", "Maintenance Cost"), L("स्थिर सडक विभाग नर्म (रु./घण्टा)", "Fixed DoR norm (NRs/Hr)"), norm.maintenanceCost)}
            {line(
              L("इन्धन लागत", "Fuel Cost"),
              `${fmtQty(norm.fuelLph)} ${L("लि./घण्टा", "L/hr")} × ${L("रु.", "NRs.")} ${fmt(inputs.dieselRatePerLiter)}/${L("लि.", "L")} ÷ 1.13`,
              c.fuelCost,
            )}
            {line(
              L("हिटिङ तेल लागत", "Heating Oil Cost"),
              `${fmtQty(norm.fuelOilHeatingLph)} ${L("लि./घण्टा", "L/hr")} × ${L("रु.", "NRs.")} ${fmt(inputs.heatingOilRatePerLiter)}/${L("लि.", "L")} ÷ 1.13`,
              c.heatingOilCost,
            )}
          </div>
          <div>
            {line(
              L("विद्युत लागत", "Electricity Cost"),
              `${fmtQty(norm.electricityUnits)} ${L("युनिट/घण्टा", "Units/hr")} × ${L("रु.", "NRs.")} ${fmt(inputs.electricityRatePerUnit)}/${L("युनिट", "Unit")}`,
              c.electricityCost,
            )}
            {line(
              L("क्रु तथा सहायक लागत", "Crew & Assistant Cost"),
              `${fmtQty(norm.crewSkilledHr)} ${L("घण्टा", "hr")} × ${L("रु.", "NRs.")} ${fmt(crewHourlyRate)}/${L("घण्टा", "hr")} + ${fmtQty(norm.assistantHelperHr)} ${L("घण्टा", "hr")} × ${L("रु.", "NRs.")} ${fmt(assistantHourlyRate)}/${L("घण्टा", "hr")}`,
              c.crewAssistantCost,
            )}
            {line(
              L("सञ्चालन लागत", "Operational Cost"),
              L("सर्भिसिङ + मर्मत + क्रु/सहायक + इन्धन + हिटिङ तेल + विद्युत", "Servicing + Maintenance + Crew/Assistant + Fuel + Heating Oil + Electricity"),
              c.operationalCost,
            )}
            {line(L("कुल घण्टा दर", "TOTAL HOURLY RATE"), L("स्वामित्व + सञ्चालन लागत (रु./घण्टा)", "Ownership + Operational Cost (NRs/Hr)"), c.totalHourlyRate, true)}
          </div>
        </div>
        {onApplyToRateAnalysis && (
          <button
            type="button"
            onClick={() => applyRow(norm, c.totalHourlyRate)}
            className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold ${
              appliedSn === norm.sn ? "bg-emerald-500 text-white" : "bg-[var(--ec-emerald,#10B981)] text-white hover:brightness-110"
            }`}
          >
            {appliedSn === norm.sn ? <Check size={15} /> : <Plus size={15} />}
            {appliedSn === norm.sn
              ? L("दर विश्लेषणमा थपियो ✓", "Added to Rate Analysis ✓")
              : L("दर विश्लेषणमा थप्नुहोस्", "Apply to Rate Analysis")}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="dor-page min-h-screen bg-[var(--ec-bg-2,#0A1226)] text-[var(--ec-body,#CBD5E1)]">
      {/* Header */}
      <header className="dor-no-print sticky top-0 z-20 border-b border-teal-900/20 bg-teal-900 text-white shadow-md">
        <div className="flex w-full flex-wrap items-center gap-3 px-5 py-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/20"
            >
              <ArrowLeft size={15} /> {L("अनुमानक", "Estimator")}
            </button>
          )}
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-teal-950">
              <Calculator size={20} />
            </span>
            <div>
              <h1 className="text-xl font-extrabold leading-tight tracking-tight sm:text-2xl">
                {L("सडक विभाग मेसिनरी दररेट क्याल्कुलेटर", "DoR Plant & Machinery Hourly Rate Calculator")}
              </h1>
              <p className="text-xs text-teal-100/90">
                {L("सडक विभाग प्लान्ट तथा मेसिनरी दर · ४८ आधिकारिक नर्म्स · पृष्ठ २ सूत्र", "Department of Roads Plant & Machinery Rates · 48 Official Norms · Page 2 Formula")}
              </p>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportExcel}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3.5 py-1.5 text-sm font-bold text-white hover:bg-emerald-400"
            >
              <FileSpreadsheet size={15} /> Excel
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-semibold hover:bg-white/20"
            >
              <Download size={15} /> CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-semibold hover:bg-white/20"
            >
              <Printer size={15} /> {L("छाप्नुहोस्", "Print")}
            </button>
          </div>
        </div>
      </header>

      {/* Print-only header + table */}
      <div className="dor-print-head">
        <h2 style={{ fontSize: 16, fontWeight: 800 }}>{L("सडक विभाग — प्लान्ट तथा मेसिनरी घण्टा दरहरू", "Department of Roads — Plant & Machinery Hourly Rates")}</h2>
        <p style={{ fontSize: 12 }}>
          {ne ? (
            <>
              डिजेल रु. {fmt(inputs.dieselRatePerLiter)}/लि. ÷१.१३ · हिटिङ तेल रु. {fmt(inputs.heatingOilRatePerLiter)}/लि. ÷१.१३ ·
              विद्युत रु. {fmt(inputs.electricityRatePerUnit)}/युनिट · दक्ष जनशक्ति रु. {fmt(inputs.skilledCrewDailyRate)}/दिन ·
              सहयोगी रु. {fmt(inputs.unskilledAssistantDailyRate)}/दिन
            </>
          ) : (
            <>
              Diesel NRs. {fmt(inputs.dieselRatePerLiter)}/L ÷1.13 · Heating Oil NRs. {fmt(inputs.heatingOilRatePerLiter)}/L ÷1.13 ·
              Electricity NRs. {fmt(inputs.electricityRatePerUnit)}/Unit · Skilled Crew NRs. {fmt(inputs.skilledCrewDailyRate)}/Day ·
              Assistant NRs. {fmt(inputs.unskilledAssistantDailyRate)}/Day
            </>
          )}
        </p>
      </div>
      <table className="dor-print-table">
        <thead>
          <tr>
            <th>{L("क्र.सं.", "S.N.")}</th>
            <th>{L("उपकरण", "Equipment")}</th>
            <th>{L("क्रियाकलाप", "Activity")}</th>
            <th className="num">{L("स्वामित्व", "Ownership")}</th>
            <th className="num">{L("सर्भिसिङ", "Servicing")}</th>
            <th className="num">{L("मर्मत", "Maintenance")}</th>
            <th className="num">{L("इन्धन लागत", "Fuel Cost")}</th>
            <th className="num">{L("हिटिङ तेल", "Heating Oil")}</th>
            <th className="num">{L("विद्युत", "Electricity")}</th>
            <th className="num">{L("जनशक्ति र सहयोगी", "Crew & Asst.")}</th>
            <th className="num">{L("सञ्चालन", "Operational")}</th>
            <th className="num">{L("कुल (रु./घण्टा)", "Total (NRs/Hr)")}</th>
          </tr>
        </thead>
        <tbody>
          {DOR_EQUIPMENT_NORMS.map((n) => {
            const c = calculateDorEquipmentHourlyRate(n, inputs);
            return (
              <tr key={n.sn}>
                <td>{n.sn}</td>
                <td>
                  {n.equipment} ({n.equipmentNp})
                </td>
                <td>{n.activity}</td>
                <td className="num">{fmt(n.ownershipCost)}</td>
                <td className="num">{fmt(n.servicingCost)}</td>
                <td className="num">{fmt(n.maintenanceCost)}</td>
                <td className="num">{fmt(c.fuelCost)}</td>
                <td className="num">{fmt(c.heatingOilCost)}</td>
                <td className="num">{fmt(c.electricityCost)}</td>
                <td className="num">{fmt(c.crewAssistantCost)}</td>
                <td className="num">{fmt(c.operationalCost)}</td>
                <td className="num">
                  <b>{fmt(c.totalHourlyRate)}</b>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <main className="dor-no-print w-full px-5 py-4">
        {/* District inputs */}
        <section className="rounded-2xl border border-[var(--ec-border,rgba(255,255,255,.08))] bg-[var(--ec-panel,rgba(255,255,255,.04))] p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[var(--ec-text,#F8FAFC)]">{L("जिल्ला आधार दरहरू", "District Base Rates")}</h2>
              <p className="text-sm text-[var(--ec-muted,#94A3B8)]">
                {L(
                  "हालको जिल्ला दरहरू प्रविष्ट गर्नुहोस् — तलका सबै घण्टा दरहरू तुरुन्तै पुनः गणना हुन्छन्।",
                  "Enter the current district rates — every hourly rate below recalculates instantly.",
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setInputs(DEFAULT_DISTRICT_INPUTS);
                setApplied(false);
                setSaved(false);
              }}
              className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-[var(--ec-border,rgba(255,255,255,.08))] px-3 py-1.5 text-sm font-semibold text-[var(--ec-body,#CBD5E1)] hover:bg-[var(--ec-panel-2,rgba(255,255,255,.06))]"
            >
              <RotateCcw size={14} /> {L("पूर्वनिर्धारितमा फर्काउनुहोस्", "Reset defaults")}
            </button>
          </div>
          {!canEdit && onSaveInputs && (
            <p className="mb-3 flex items-center gap-1.5 rounded-lg bg-[rgba(245,158,11,.1)] px-3 py-2 text-xs font-semibold text-[var(--ec-amber,#F59E0B)]">
              <Lock size={13} /> {L(
                "तपाईं यो योजनाका लागि दरहरू परिवर्तन गरेर गणना गर्न सक्नुहुन्छ, तर साझा पूर्वनिर्धारित दरहरू इन्जिनियर (प्रशासक) ले मात्र सुरक्षित गर्न सक्छन्।",
                "You can adjust rates locally for this project, but only the Engineer (Admin) can save the shared defaults.",
              )}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {INPUT_FIELDS.map((f) => {
              const Icon = f.icon;
              return (
                <label
                  key={f.key}
                  className="rounded-xl border border-[var(--ec-border,rgba(255,255,255,.08))] bg-[var(--ec-panel,rgba(255,255,255,.04))] p-3 focus-within:border-[var(--ec-cyan,#22D3EE)] focus-within:ring-2 focus-within:ring-[var(--ec-cyan,#22D3EE)]/20"
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--ec-emerald,#10B981)]">
                    <Icon size={14} /> {ne ? f.labelNe : f.labelEn}
                  </span>
                  <span className="mt-2 flex items-center gap-1">
                    <DecimalInput
                      value={inputs[f.key] || 0}
                      placeholder="0"
                      onChange={(n) => setInput(f.key, n)}
                      className="w-full rounded-lg border border-[var(--ec-border,rgba(255,255,255,.08))] bg-[var(--ec-input,rgba(255,255,255,.05))] px-2.5 py-2 text-base font-bold tabular-nums text-[var(--ec-text,#F8FAFC)] outline-none focus:border-[var(--ec-cyan,#22D3EE)]"
                    />
                    <span className="shrink-0 text-xs font-semibold text-[var(--ec-muted,#94A3B8)]">{ne ? f.unit.replace("NRs", "रु.") : f.unit}</span>
                  </span>
                  <span className="mt-1.5 block text-xs leading-snug text-[var(--ec-faint,#64748B)]">{f.hint}</span>
                </label>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-teal-900 px-4 py-3 text-sm text-teal-50">
            <span>
              {L("क्रु घण्टा दर:", "Crew hourly rate:")}{" "}
              <b className="tabular-nums text-amber-300">{L("रु.", "NRs.")} {fmt(crewHourlyRate)}/{L("घण्टा", "hr")}</b>{" "}
              <span className="text-[var(--ec-cyan,#22D3EE)]">(30 × {fmt(inputs.skilledCrewDailyRate)}) / (8 × 26)</span>
            </span>
            <span>
              {L("सहायक घण्टा दर:", "Assistant hourly rate:")}{" "}
              <b className="tabular-nums text-amber-300">{L("रु.", "NRs.")} {fmt(assistantHourlyRate)}/{L("घण्टा", "hr")}</b>{" "}
              <span className="text-[var(--ec-cyan,#22D3EE)]">(30 × {fmt(inputs.unskilledAssistantDailyRate)}) / (8 × 26)</span>
            </span>
            {onSaveInputs && (
              <button
                type="button"
                onClick={saveInputs}
                disabled={!canEdit}
                title={!canEdit ? MASTER_LOCK_TOOLTIP : undefined}
                className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
                  saved ? "bg-emerald-400 text-emerald-950" : "bg-white/15 text-white hover:bg-white/25"
                }`}
              >
                {saved ? <Check size={15} /> : <Save size={15} />}
                {saved
                  ? L("पूर्वनिर्धारित सुरक्षित भयो ✓", "Defaults saved ✓")
                  : L("पूर्वनिर्धारित सुरक्षित गर्नुहोस्", "Save as Defaults")}
              </button>
            )}
            {onApplyToMasterRates && (
              <button
                type="button"
                onClick={applyToMaster}
                disabled={!canEdit}
                title={!canEdit ? MASTER_LOCK_TOOLTIP : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
                  applied ? "bg-emerald-400 text-emerald-950" : "bg-amber-400 text-teal-950 hover:bg-amber-300"
                }`}
              >
                {applied ? <Check size={15} /> : <Building2 size={15} />}
                {applied
                  ? L("मुख्य दररेटमा लागू भयो ✓", "Applied to Master Rates ✓")
                  : L("मुख्य दररेटमा लागू गर्नुहोस्", "Apply to Master Rates")}
              </button>
            )}
          </div>
          {onApplyToMasterRates && (
            <p className="mt-2 text-xs text-[var(--ec-faint,#64748B)]">
              {L(
                "एक्स्काभेटर, लोडर, ग्रेडर, टिपर, ट्र्याक्टर, रोलर, मिक्सर, जेनेरेटर, डोजर, स्क्रु ज्याक र हिटिङ प्लेटका गणना गरिएका घण्टा दरहरू मुख्य दररेटमा लागू हुन्छन्।",
                "Applies the calculated hourly rates for Excavator, Loader, Grader, Tipper, Tractor, Roller, Mixer, Generator, Dozer, Screw Jack & Heating Plate into the estimator's Master Rates.",
              )}
            </p>
          )}
        </section>

        {/* Search */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <label className="flex min-w-[240px] flex-1 items-center gap-2 rounded-full border border-[var(--ec-border,rgba(255,255,255,.08))] bg-[var(--ec-input,rgba(255,255,255,.05))] px-4 py-2.5 shadow-sm focus-within:border-[var(--ec-cyan,#22D3EE)]">
            <Search size={16} className="text-[var(--ec-faint,#64748B)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={L("मेसिन खोज्नुहोस् — जस्तै एक्स्काभेटर, क्रेन, कम्प्याक्सन…", "Search equipment — e.g. excavator, crane, compaction…")}
              className="w-full bg-transparent text-sm outline-none text-[var(--ec-text,#F8FAFC)] placeholder:text-[var(--ec-faint,#64748B)]"
            />
          </label>
          <span className="text-sm font-semibold text-[var(--ec-muted,#94A3B8)]">
            {L("देखाइँदै", "Showing")} {rows.length} / {DOR_EQUIPMENT_NORMS.length} {L("नर्म्स", "norms")}
          </span>
        </div>

        {/* Formula note */}
        <div className="mt-4 rounded-xl border border-[rgba(245,158,11,.4)] bg-[rgba(245,158,11,.08)] px-4 py-3 text-xs leading-relaxed text-[var(--ec-amber,#F59E0B)]">
          <b>{L("आधिकारिक सडक विभाग सूत्र (पृष्ठ २ टिप्पणी):", "Official DoR formula (Page 2 Note):")}</b>{" "}
          {L(
            "कुल घण्टा दर = स्वामित्व + सर्भिसिङ + मर्मत + क्रु/सहायक + इन्धन + हिटिङ तेल + विद्युत, जहाँ इन्धन र हिटिङ तेल लागतमा VAT सहितको साइट दरलाई १.१३ ले भाग गरिन्छ, र क्रु/सहायक घण्टा दर = (३० × दैनिक दर) / (८ × २६)। पूर्ण लागत विवरण हेर्न कुनै पनि पङ्क्ति थिच्नुहोस्।",
            "Total Hourly Rate = Ownership + Servicing + Maintenance + Crew/Assistant + Fuel + Heating Oil + Electricity, where Fuel & Heating Oil costs divide the VAT-inclusive site rate by 1.13, and crew/assistant hourly rates = (30 × daily rate) / (8 × 26). Tap any row to see its full cost breakdown.",
          )}
        </div>

        {/* Table */}
        <section className="mt-4 overflow-hidden rounded-2xl border border-[var(--ec-border,rgba(255,255,255,.08))] bg-[var(--ec-panel,rgba(255,255,255,.04))] shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-sm">
              <thead>
                <tr className="bg-teal-900 text-left text-xs uppercase tracking-wide text-teal-50">
                  <th className="px-3 py-3 font-bold">{L("क्र.सं.", "S.N.")}</th>
                  <th className="px-3 py-3 font-bold">{L("मेसिन", "Equipment")}</th>
                  <th className="px-3 py-3 font-bold">{L("गतिविधि", "Activity")}</th>
                  <th className="px-3 py-3 text-right font-bold">{L("स्वामित्व", "Ownership")}</th>
                  <th className="px-3 py-3 text-right font-bold">{L("सर्भिसिङ", "Servicing")}</th>
                  <th className="px-3 py-3 text-right font-bold">{L("मर्मत", "Maintenance")}</th>
                  <th className="px-3 py-3 text-right font-bold">{L("इन्धन", "Fuel")}</th>
                  <th className="px-3 py-3 text-right font-bold">{L("हिटिङ तेल", "Heat Oil")}</th>
                  <th className="px-3 py-3 text-right font-bold">{L("विद्युत", "Elec.")}</th>
                  <th className="px-3 py-3 text-right font-bold">{L("क्रु/सहायक", "Crew/Asst")}</th>
                  <th className="px-3 py-3 text-right font-bold">{L("सञ्चालन", "Operational")}</th>
                  <th className="px-3 py-3 text-right font-bold text-amber-300">{L("कुल रु./घण्टा", "Total NRs/Hr")}</th>
                  {onApplyToRateAnalysis && <th className="px-3 py-3 font-bold">{L("कार्य", "Action")}</th>}
                  <th className="px-3 py-3" aria-label={L("विस्तार", "Expand")} />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ norm, calc }) => {
                  const open = expanded === norm.sn;
                  return (
                    <Fragment key={norm.sn}>
                      <tr
                        onClick={() => setExpanded(open ? null : norm.sn)}
                        className={`cursor-pointer border-t border-[var(--ec-border,rgba(255,255,255,.08))] transition-colors hover:bg-[var(--ec-panel-2,rgba(255,255,255,.06))] ${
                          open ? "bg-[var(--ec-panel-2,rgba(255,255,255,.06))]" : ""
                        }`}
                      >
                        <td className="px-3 py-2.5 font-semibold text-[var(--ec-muted,#94A3B8)]">{norm.sn}</td>
                        <td className="px-3 py-2.5">
                          <span className="font-semibold text-[var(--ec-body,#CBD5E1)]">{ne ? norm.equipmentNp : norm.equipment}</span>
                          <span className="block text-xs text-[var(--ec-muted,#94A3B8)]">{ne ? norm.equipment : norm.equipmentNp}</span>
                        </td>
                        <td className="px-3 py-2.5 text-[var(--ec-body,#CBD5E1)]">{norm.activity}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(norm.ownershipCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(norm.servicingCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(norm.maintenanceCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(calc.fuelCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(calc.heatingOilCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(calc.electricityCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(calc.crewAssistantCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-medium">{fmt(calc.operationalCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-extrabold text-[var(--ec-emerald,#10B981)]">
                          {fmt(calc.totalHourlyRate)}
                        </td>
                        {onApplyToRateAnalysis && (
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                applyRow(norm, calc.totalHourlyRate);
                              }}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                                appliedSn === norm.sn ? "bg-emerald-500 text-white" : "bg-[var(--ec-emerald,#10B981)] text-white hover:brightness-110"
                              }`}
                            >
                              {appliedSn === norm.sn ? <Check size={12} /> : <Plus size={12} />}
                              {L("दर विश्लेषणमा थप्नुहोस्", "Apply to Rate Analysis")}
                            </button>
                          </td>
                        )}
                        <td className="px-3 py-2.5 text-[var(--ec-faint,#64748B)]">
                          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </td>
                      </tr>
                      {open && (
                        <tr className="border-t border-[var(--ec-border,rgba(255,255,255,.08))] bg-[var(--ec-panel,rgba(255,255,255,.04))]">
                          <td colSpan={onApplyToRateAnalysis ? 14 : 13} className="px-4 py-3">
                            {renderBreakdown(norm)}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={onApplyToRateAnalysis ? 14 : 13} className="px-4 py-10 text-center text-[var(--ec-faint,#64748B)]">
                      {L("खोजसँग मिल्ने मेसिन भेटिएन:", "No equipment matches")} “{search}”.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <footer className="mt-6 pb-4 text-center text-xs text-[var(--ec-faint,#64748B)]">
          {L(
            "सडक विभाग (DoR), नेपाल — प्लान्ट तथा मेसिनरी नर्म्स · दरहरू रु./घण्टामा · इन्धन र हिटिङ तेल VAT बाहेक (÷१.१३)",
            "Department of Roads (DoR), Nepal — Plant & Machinery norms · Rates in NRs/Hr · Fuel & heating oil shown net of VAT (÷1.13)",
          )}
        </footer>
      </main>
    </div>
  );
}
