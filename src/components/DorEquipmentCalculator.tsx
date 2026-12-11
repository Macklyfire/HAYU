import { useMemo, useState } from "react";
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
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  DOR_EQUIPMENT_NORMS,
  DOR_NORM_TO_RESOURCE_KEY,
  DEFAULT_DISTRICT_INPUTS,
  calculateDorEquipmentHourlyRate,
  type DistrictEquipmentInputs,
  type DorEquipmentNorm,
} from "@/data/dorEquipment";
import { formatNum } from "@/lib/format";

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

const fmt = (n: number) => formatNum(n, 2);
const fmtQty = (n: number) => (n === 0 ? "—" : formatNum(n, 2));

interface Props {
  /** When provided, shows "Apply to Master Rates" and calls this with key → hourly rate. */
  onApplyToMasterRates?: (rates: Record<string, number>) => void;
  /** When provided, shows a back button (e.g. back to the estimator). */
  onBack?: () => void;
}

export default function DorEquipmentCalculator({ onApplyToMasterRates, onBack }: Props) {
  const [inputs, setInputs] = useState<DistrictEquipmentInputs>(DEFAULT_DISTRICT_INPUTS);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<number | null>(20); // Excavator open by default
  const [applied, setApplied] = useState(false);

  const setInput = (key: keyof DistrictEquipmentInputs, value: string) => {
    const n = Number(String(value).replace(/,/g, ""));
    setInputs((prev) => ({ ...prev, [key]: Number.isFinite(n) ? n : 0 }));
    setApplied(false);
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
    if (!onApplyToMasterRates) return;
    const rates: Record<string, number> = {};
    DOR_EQUIPMENT_NORMS.forEach((norm) => {
      const key = DOR_NORM_TO_RESOURCE_KEY[norm.sn];
      if (key) rates[key] = Math.round(calculateDorEquipmentHourlyRate(norm, inputs).totalHourlyRate * 100) / 100;
    });
    onApplyToMasterRates(rates);
    setApplied(true);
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

  const Breakdown = ({ norm }: { norm: DorEquipmentNorm }) => {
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
          strong ? "border-t-2 border-teal-700 mt-1 pt-2.5" : "border-b border-slate-100"
        }`}
      >
        <div className="min-w-0">
          <span className={`text-sm ${strong ? "font-bold text-teal-900" : "font-medium text-slate-700"}`}>
            {label}
          </span>
          <span className="block text-xs text-slate-500 truncate">{detail}</span>
        </div>
        <span
          className={`shrink-0 tabular-nums ${
            strong ? "text-base font-extrabold text-teal-800" : "text-sm font-semibold text-slate-800"
          }`}
        >
          {fmt(value)}
        </span>
      </div>
    );
    return (
      <div className="rounded-xl bg-teal-50/70 border border-teal-100 px-4 py-3">
        <div className="grid gap-x-8 md:grid-cols-2">
          <div>
            {line("Ownership Cost", "Fixed DoR norm (NRs/Hr)", norm.ownershipCost)}
            {line("Servicing Cost", "Fixed DoR norm (NRs/Hr)", norm.servicingCost)}
            {line("Maintenance Cost", "Fixed DoR norm (NRs/Hr)", norm.maintenanceCost)}
            {line(
              "Fuel Cost",
              `${fmtQty(norm.fuelLph)} L/hr × NRs. ${fmt(inputs.dieselRatePerLiter)}/L ÷ 1.13`,
              c.fuelCost,
            )}
            {line(
              "Heating Oil Cost",
              `${fmtQty(norm.fuelOilHeatingLph)} L/hr × NRs. ${fmt(inputs.heatingOilRatePerLiter)}/L ÷ 1.13`,
              c.heatingOilCost,
            )}
          </div>
          <div>
            {line(
              "Electricity Cost",
              `${fmtQty(norm.electricityUnits)} Units/hr × NRs. ${fmt(inputs.electricityRatePerUnit)}/Unit`,
              c.electricityCost,
            )}
            {line(
              "Crew & Assistant Cost",
              `${fmtQty(norm.crewSkilledHr)} hr × NRs. ${fmt(crewHourlyRate)}/hr + ${fmtQty(norm.assistantHelperHr)} hr × NRs. ${fmt(assistantHourlyRate)}/hr`,
              c.crewAssistantCost,
            )}
            {line(
              "Operational Cost",
              "Servicing + Maintenance + Crew/Assistant + Fuel + Heating Oil + Electricity",
              c.operationalCost,
            )}
            {line("TOTAL HOURLY RATE", "Ownership + Operational Cost (NRs/Hr)", c.totalHourlyRate, true)}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="dor-page min-h-screen bg-[#f4f1e8] text-slate-800">
      {/* Header */}
      <header className="dor-no-print sticky top-0 z-20 border-b border-teal-900/20 bg-teal-900 text-white shadow-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/20"
            >
              <ArrowLeft size={15} /> Estimator
            </button>
          )}
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-teal-950">
              <Calculator size={20} />
            </span>
            <div>
              <h1 className="text-base font-extrabold leading-tight sm:text-lg">
                DoR Equipment Hourly Rate Calculator
              </h1>
              <p className="text-xs text-teal-100/90">
                सडक विभाग प्लान्ट तथा मेसिनरी दर · 48 Official Norms · Page 2 Formula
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
              <Printer size={15} /> Print
            </button>
          </div>
        </div>
      </header>

      {/* Print-only header + table */}
      <div className="dor-print-head">
        <h2 style={{ fontSize: 16, fontWeight: 800 }}>Department of Roads — Plant &amp; Machinery Hourly Rates</h2>
        <p style={{ fontSize: 11 }}>
          Diesel NRs. {fmt(inputs.dieselRatePerLiter)}/L ÷1.13 · Heating Oil NRs. {fmt(inputs.heatingOilRatePerLiter)}/L ÷1.13 ·
          Electricity NRs. {fmt(inputs.electricityRatePerUnit)}/Unit · Skilled Crew NRs. {fmt(inputs.skilledCrewDailyRate)}/Day ·
          Assistant NRs. {fmt(inputs.unskilledAssistantDailyRate)}/Day
        </p>
      </div>
      <table className="dor-print-table">
        <thead>
          <tr>
            <th>S.N.</th>
            <th>Equipment</th>
            <th>Activity</th>
            <th className="num">Ownership</th>
            <th className="num">Servicing</th>
            <th className="num">Maintenance</th>
            <th className="num">Fuel Cost</th>
            <th className="num">Heating Oil</th>
            <th className="num">Electricity</th>
            <th className="num">Crew &amp; Asst.</th>
            <th className="num">Operational</th>
            <th className="num">Total (NRs/Hr)</th>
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

      <main className="dor-no-print mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* District inputs */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-teal-950">District Rates (जिल्ला दर)</h2>
              <p className="text-sm text-slate-500">
                Enter the current district rates — every hourly rate below recalculates instantly.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setInputs(DEFAULT_DISTRICT_INPUTS);
                setApplied(false);
              }}
              className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw size={14} /> Reset defaults
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {INPUT_FIELDS.map((f) => {
              const Icon = f.icon;
              return (
                <label
                  key={f.key}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/20"
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-teal-800">
                    <Icon size={14} /> {f.labelEn}
                  </span>
                  <span className="block text-[11px] text-slate-500">{f.labelNe}</span>
                  <span className="mt-2 flex items-center gap-1">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={inputs[f.key] === 0 ? "" : inputs[f.key]}
                      placeholder="0"
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => setInput(f.key, e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-base font-bold tabular-nums text-slate-900 outline-none focus:border-teal-600"
                    />
                    <span className="shrink-0 text-xs font-semibold text-slate-500">{f.unit}</span>
                  </span>
                  <span className="mt-1.5 block text-[11px] leading-snug text-slate-400">{f.hint}</span>
                </label>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-teal-900 px-4 py-3 text-sm text-teal-50">
            <span>
              Crew hourly rate:{" "}
              <b className="tabular-nums text-amber-300">NRs. {fmt(crewHourlyRate)}/hr</b>{" "}
              <span className="text-teal-200">(30 × {fmt(inputs.skilledCrewDailyRate)}) / (8 × 26)</span>
            </span>
            <span>
              Assistant hourly rate:{" "}
              <b className="tabular-nums text-amber-300">NRs. {fmt(assistantHourlyRate)}/hr</b>{" "}
              <span className="text-teal-200">(30 × {fmt(inputs.unskilledAssistantDailyRate)}) / (8 × 26)</span>
            </span>
            {onApplyToMasterRates && (
              <button
                type="button"
                onClick={applyToMaster}
                className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold ${
                  applied ? "bg-emerald-400 text-emerald-950" : "bg-amber-400 text-teal-950 hover:bg-amber-300"
                }`}
              >
                {applied ? <Check size={15} /> : <Building2 size={15} />}
                {applied ? "Applied to Master Rates ✓" : "Apply to Master Rates"}
              </button>
            )}
          </div>
          {onApplyToMasterRates && (
            <p className="mt-2 text-xs text-slate-400">
              Applies the calculated hourly rates for Excavator, Loader, Grader, Tipper, Tractor, Roller, Mixer,
              Generator, Dozer, Screw Jack &amp; Heating Plate into the estimator's Master Rates.
            </p>
          )}
        </section>

        {/* Search */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <label className="flex min-w-[240px] flex-1 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2.5 shadow-sm focus-within:border-teal-600">
            <Search size={16} className="text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search equipment — e.g. excavator, क्रेन, compaction…"
              className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
            />
          </label>
          <span className="text-sm font-semibold text-slate-500">
            Showing {rows.length} of {DOR_EQUIPMENT_NORMS.length} norms
          </span>
        </div>

        {/* Formula note */}
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
          <b>Official DoR formula (Page 2 Note):</b> Total Hourly Rate = Ownership + Servicing + Maintenance +
          Crew/Assistant + Fuel + Heating Oil + Electricity, where Fuel &amp; Heating Oil costs divide the
          VAT-inclusive site rate by 1.13, and crew/assistant hourly rates = (30 × daily rate) / (8 × 26).
          Tap any row to see its full cost breakdown.
        </div>

        {/* Table */}
        <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-sm">
              <thead>
                <tr className="bg-teal-900 text-left text-xs uppercase tracking-wide text-teal-50">
                  <th className="px-3 py-3 font-bold">S.N.</th>
                  <th className="px-3 py-3 font-bold">Equipment</th>
                  <th className="px-3 py-3 font-bold">Activity</th>
                  <th className="px-3 py-3 text-right font-bold">Ownership</th>
                  <th className="px-3 py-3 text-right font-bold">Servicing</th>
                  <th className="px-3 py-3 text-right font-bold">Maintenance</th>
                  <th className="px-3 py-3 text-right font-bold">Fuel</th>
                  <th className="px-3 py-3 text-right font-bold">Heat Oil</th>
                  <th className="px-3 py-3 text-right font-bold">Elec.</th>
                  <th className="px-3 py-3 text-right font-bold">Crew/Asst</th>
                  <th className="px-3 py-3 text-right font-bold">Operational</th>
                  <th className="px-3 py-3 text-right font-bold text-amber-300">Total NRs/Hr</th>
                  <th className="px-3 py-3" aria-label="Expand" />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ norm, calc }) => {
                  const open = expanded === norm.sn;
                  return (
                    <>
                      <tr
                        key={norm.sn}
                        onClick={() => setExpanded(open ? null : norm.sn)}
                        className={`cursor-pointer border-t border-slate-100 transition-colors hover:bg-teal-50/60 ${
                          open ? "bg-teal-50" : ""
                        }`}
                      >
                        <td className="px-3 py-2.5 font-semibold text-slate-500">{norm.sn}</td>
                        <td className="px-3 py-2.5">
                          <span className="font-semibold text-slate-800">{norm.equipment}</span>
                          <span className="block text-xs text-slate-500">{norm.equipmentNp}</span>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{norm.activity}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(norm.ownershipCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(norm.servicingCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(norm.maintenanceCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(calc.fuelCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(calc.heatingOilCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(calc.electricityCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmt(calc.crewAssistantCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-medium">{fmt(calc.operationalCost)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-extrabold text-teal-800">
                          {fmt(calc.totalHourlyRate)}
                        </td>
                        <td className="px-3 py-2.5 text-slate-400">
                          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </td>
                      </tr>
                      {open && (
                        <tr key={`${norm.sn}-detail`} className="border-t border-teal-100 bg-teal-50/40">
                          <td colSpan={13} className="px-4 py-3">
                            <Breakdown norm={norm} />
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={13} className="px-4 py-10 text-center text-slate-400">
                      No equipment matches “{search}”.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <footer className="mt-6 pb-4 text-center text-xs text-slate-400">
          Department of Roads (DoR), Nepal — Plant &amp; Machinery norms · Rates in NRs/Hr · Fuel &amp; heating oil
          shown net of VAT (÷1.13)
        </footer>
      </main>
    </div>
  );
}
