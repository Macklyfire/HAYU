import { useEffect, useMemo, useState } from "react";
import { Calculator, Cog, Lock, Plus, Search, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { MASTER_LOCK_TOOLTIP } from "@/lib/auth";
import { formatNum, type Precision } from "@/lib/format";
import type { ExecutionMode } from "@/lib/estimate";
import {
  generateNormsLookup,
  searchNormsLookup,
  splitNormRef,
  type NormItem,
} from "@/lib/norms-types";
import {
  DOR_EQUIPMENT_NORMS,
  calculateDorEquipmentHourlyRate,
  normalizeDistrictEquipmentInputs,
  type DistrictEquipmentInputs,
  type DorEquipmentNorm,
} from "@/data/dorEquipmentNorms";
import DorEquipmentCalculatorModal from "@/components/DorEquipmentCalculatorModal";
import "./RateAnalysisNormSelector.css";

export interface RateAnalysisNormSelectorProps {
  open: boolean;
  onClose: () => void;
  /** Full norms library (DWRI 2081 / DOR 2075 / DUDBC + custom). */
  norms: NormItem[];
  rates: Record<string, number>;
  resourceLabel: (key: string) => string;
  resourceCategory?: (key: string) => "material" | "labour" | "equipment";
  precision?: Precision;
  /** Bilingual driver: pure Nepali for user_committee, pure English for contract. */
  executionMode?: ExecutionMode;
  /** True only for engineer_admin — gates saving DoR district inputs. */
  isAdmin?: boolean;
  /** Saved district inputs (master_settings.rates.dor_equipment_inputs). */
  dorEquipmentInputs?: DistrictEquipmentInputs;
  /** Persist district inputs (engineer_admin only) without overwriting existing rates. */
  onSaveDorEquipmentInputs?: (inputs: DistrictEquipmentInputs) => void;
  /** Apply calculated DoR hourly rates into Master Rates (engineer_admin only). */
  onApplyToMasterRates?: (rates: Record<string, number>) => void;
  /** Pick a norm for the current Rate Analysis item. */
  onSelectNorm: (norm: NormItem) => void;
  /** Append a DoR equipment row (with calculated hourly rate) to the current item. */
  onApplyEquipment?: (norm: DorEquipmentNorm, totalHourlyRate: number) => void;
}

type PanelTab = "norms" | "equipment";

/**
 * Rate Analysis norm selector (DWRI 2081 / DOR 2075 / DUDBC).
 *
 * - Uses the existing Vite `supabase` client from `@/lib/supabase`
 *   (never `@supabase/auth-helpers-nextjs` / Next.js helpers).
 * - Bilingual UI driven by `executionMode`: pure Nepali labels when
 *   `executionMode === "user_committee"`, pure English labels when
 *   `executionMode === "contract"`.
 * - Equipment panel opens the DoR 48 Plant & Machinery Hourly Rate
 *   Calculator (official formulas: Fuel Cost = Fuel Demand × Rate / 1.13,
 *   Crew/hr = 30 × Daily Rate / (8 × 26)). engineer_admin may save the
 *   district diesel / heating oil / electricity / crew daily rates into
 *   `master_settings.rates.dor_equipment_inputs` without overwriting
 *   existing master rates.
 */
export default function RateAnalysisNormSelector({
  open,
  onClose,
  norms,
  rates,
  resourceLabel,
  resourceCategory,
  precision = 2,
  executionMode = "contract",
  isAdmin = false,
  dorEquipmentInputs,
  onSaveDorEquipmentInputs,
  onApplyToMasterRates,
  onSelectNorm,
  onApplyEquipment,
}: RateAnalysisNormSelectorProps) {
  const ne = executionMode === "user_committee";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const fmt = (n: number) => formatNum(n, precision);

  const [tab, setTab] = useState<PanelTab>("norms");
  const [search, setSearch] = useState("");
  const [sheetFilter, setSheetFilter] = useState<"all" | 1 | 2>("all");
  const [dorOpen, setDorOpen] = useState(false);
  const [cloudMsg, setCloudMsg] = useState("");

  const safeNorms = useMemo(
    () => (Array.isArray(norms) ? norms.filter((n) => !!n && typeof n === "object") : []),
    [norms],
  );
  const safeRates = rates && typeof rates === "object" ? rates : {};
  const lookup = useMemo(() => generateNormsLookup(safeNorms), [safeNorms]);

  const categoryOf = (key: string): "material" | "labour" | "equipment" =>
    resourceCategory
      ? resourceCategory(key)
      : key.endsWith("_md")
        ? "labour"
        : key.endsWith("_hr")
          ? "equipment"
          : "material";

  const unitRateOf = (norm: NormItem): number =>
    Object.entries(norm.resources ?? {}).reduce(
      (sum, [key, coefficient]) => sum + (Number(coefficient) || 0) * (Number(safeRates[key]) || 0),
      0,
    );

  const filteredNorms = useMemo(() => {
    const bySheet = (list: NormItem[]) =>
      sheetFilter === "all" ? list : list.filter((n) => n.sheet === sheetFilter);
    const q = search.trim();
    if (!q) return bySheet(safeNorms);
    const hits = searchNormsLookup(lookup, q);
    const hitIds = new Set(hits.map((n) => n.id));
    const lower = q.toLowerCase();
    const substring = safeNorms.filter((n) =>
      `${n.desc} ${n.nrmId ?? ""} ${n.dorCode ?? ""} ${n.nameNe ?? ""}`.toLowerCase().includes(lower),
    );
    const merged = [...hits, ...substring.filter((n) => !hitIds.has(n.id))];
    return bySheet(merged);
  }, [safeNorms, lookup, search, sheetFilter]);

  const districtInputs = useMemo(
    () => normalizeDistrictEquipmentInputs(dorEquipmentInputs),
    [dorEquipmentInputs],
  );

  const equipmentRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return DOR_EQUIPMENT_NORMS.filter(
      (n) =>
        !q ||
        n.equipment.toLowerCase().includes(q) ||
        n.equipmentNp.includes(q) ||
        n.activity.toLowerCase().includes(q) ||
        String(n.sn) === q,
    ).map((norm) => ({
      norm,
      totalHourlyRate: calculateDorEquipmentHourlyRate(norm, districtInputs).totalHourlyRate,
    }));
  }, [search, districtInputs]);

  /* Confirm the shared district inputs are reachable through the Vite
     Supabase client (master_settings.norms.dorEquipmentInputs — the same
     location cloudSync writes). Read-only probe — never writes, never
     overwrites existing rates. */
  useEffect(() => {
    if (!open || !supabase) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from("master_settings")
          .select("norms")
          .eq("id", "global_config")
          .maybeSingle();
        if (cancelled || error) return;
        const saved = (data?.norms as Record<string, unknown> | undefined)?.dorEquipmentInputs;
        if (saved && !cancelled) {
          setCloudMsg(
            ne
              ? "क्लाउडमा सुरक्षित जिल्ला दरहरू भेटिए — क्याल्कुलेटरमा देखाइन्छ।"
              : "Saved district rates found in cloud — shown in the calculator.",
          );
        }
      } catch {
        /* offline / not configured — local saved inputs still apply */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, ne]);

  if (!open) return null;

  const handleSaveDorInputs = (inputs: DistrictEquipmentInputs) => {
    if (!isAdmin) return;
    onSaveDorEquipmentInputs?.(normalizeDistrictEquipmentInputs(inputs));
  };

  return (
    <>
      <div
        className="modal-backdrop print:hidden"
        style={{ zIndex: 85 }}
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label={L("दर विश्लेषण नर्म्स छनोट", "Rate Analysis Norm Selector")}
      >
        <div
          className="modal rns-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="modal-head">
            <div>
              <span className="section-eyebrow">
                {L("DWRI २०८१ · DOR २०७५ · DUDBC नर्म्स", "DWRI 2081 · DOR 2075 · DUDBC Norms")}
              </span>
              <h3>{L("दर विश्लेषणका लागि नर्म्स छान्नुहोस्", "Select a Norm for Rate Analysis")}</h3>
              <p>
                {L(
                  "आधिकारिक कोड (NRM / DOR / DUDBC / DWRI) वा कामको नामबाट खोज्नुहोस्।",
                  "Search by official code (NRM / DOR / DUDBC / DWRI) or work name.",
                )}
              </p>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label={L("बन्द गर्नुहोस्", "Close")}
              title={L("बन्द गर्नुहोस्", "Close")}
            >
              <X size={18} />
            </button>
          </div>

          <div className="rns-tabs" role="tablist" aria-label={L("प्यानल", "Panel")}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "norms"}
              className={`rns-tab ${tab === "norms" ? "active" : ""}`}
              onClick={() => setTab("norms")}
            >
              <Search size={14} /> {L("नर्म्स सूची", "Norms Library")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "equipment"}
              className={`rns-tab ${tab === "equipment" ? "active" : ""}`}
              onClick={() => setTab("equipment")}
            >
              <Cog size={14} /> {L("मेसिनरी (DoR ४८)", "Equipment (DoR 48)")}
            </button>
          </div>

          <div className="rns-tools">
            <label className="norm-search rns-search">
              <Search size={15} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  tab === "norms"
                    ? L("NRM / DOR कोड वा विवरण खोज्नुहोस्… (जस्तै NRM514)", "Search NRM / DOR code or description… (e.g. NRM514)")
                    : L("मेसिन खोज्नुहोस् — जस्तै एक्स्काभेटर, क्रेन…", "Search equipment — e.g. excavator, crane…")
                }
                aria-label={L("खोज्नुहोस्", "Search")}
              />
            </label>
            {tab === "norms" && (
              <div className="norms-filters" role="group" aria-label={L("पाना फिल्टर", "Sheet filter")}>
                <button type="button" className={sheetFilter === "all" ? "active" : ""} onClick={() => setSheetFilter("all")}>
                  {L("सबै", "All")}
                </button>
                <button type="button" className={sheetFilter === 1 ? "active" : ""} onClick={() => setSheetFilter(1)}>
                  {L("भवन निर्माण", "Building")}
                </button>
                <button type="button" className={sheetFilter === 2 ? "active" : ""} onClick={() => setSheetFilter(2)}>
                  {L("सडक तथा संरक्षण", "Road")}
                </button>
              </div>
            )}
          </div>

          {tab === "norms" ? (
            <div className="table-wrap rns-table-wrap">
              <table className="report-table rns-table">
                <thead>
                  <tr>
                    <th>{L("नर्म्स नं.", "Norms No.")}</th>
                    <th>{L("NRM आईडी / DOR·DUDBC·DWRI कोड", "NRM ID / DOR·DUDBC·DWRI Code")}</th>
                    <th>{L("कामको विवरण", "Description")}</th>
                    <th>{L("एकाइ", "Unit")}</th>
                    <th className="num">{L("एकाइ दर (रु.)", "Unit Rate (NRs.)")}</th>
                    <th>{L("कार्य", "Action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredNorms.map((norm) => {
                    const { ref, name } = splitNormRef(norm.desc);
                    const resKeys = Object.keys(norm.resources ?? {});
                    const mats = resKeys.filter((k) => categoryOf(k) === "material").length;
                    const labour = resKeys.filter((k) => categoryOf(k) === "labour").length;
                    const equipment = resKeys.filter((k) => categoryOf(k) === "equipment").length;
                    return (
                      <tr key={norm.id}>
                        <td className="norm-code">{ref || L("अनुकूलित", "Custom")}</td>
                        <td className="norm-official-codes">
                          {norm.nrmId && <span className="norm-nrm-badge">{norm.nrmId}</span>}
                          {norm.dorCode && <span className="norm-dor-badge">{norm.dorCode}</span>}
                          {!norm.nrmId && !norm.dorCode && <span className="muted-cell">—</span>}
                        </td>
                        <td>
                          <span className="norm-work" title={name}>{name}</span>
                          {norm.nameNe && ne && <small className="rns-name-ne">{norm.nameNe}</small>}
                          <small className="rns-summary">
                            {mats} {L("सामग्री", "materials")} · {labour} {L("श्रम", "labour")} · {equipment} {L("उपकरण", "equipment")}
                          </small>
                        </td>
                        <td>{norm.unit}</td>
                        <td className="num norm-rate">{fmt(unitRateOf(norm))}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-primary rns-select-btn"
                            onClick={() => {
                              onSelectNorm(norm);
                              onClose();
                            }}
                          >
                            <Plus size={13} /> {L("छान्नुहोस्", "Select")}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {!filteredNorms.length && (
                    <tr>
                      <td colSpan={6} className="muted-cell">
                        {L("खोजसँग मिल्ने नर्म्स भेटिएन।", "No norms match this search.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rns-equipment-panel">
              <div className="rns-equipment-head">
                <div>
                  <h4>
                    {L(
                      "सडक विभाग प्लान्ट तथा मेसिनरी — ४८ आधिकारिक नर्म्स",
                      "DoR Plant & Machinery — 48 Official Norms",
                    )}
                  </h4>
                  <p>
                    {L(
                      "आधिकारिक सूत्र: इन्धन लागत = इन्धन माग × दर ÷ १.१३ · क्रु/घण्टा = ३० × दैनिक दर ÷ (८ × २६)।",
                      "Official formula: Fuel Cost = Fuel Demand × Rate / 1.13 · Crew/hr = 30 × Daily Rate / (8 × 26).",
                    )}
                  </p>
                  {cloudMsg && <p className="rns-cloud-msg">{cloudMsg}</p>}
                  {!isAdmin && (
                    <p className="rns-lock-note" title={MASTER_LOCK_TOOLTIP}>
                      <Lock size={12} />{" "}
                      {L(
                        "जिल्ला दरहरू Engineer (Admin) ले मात्र सुरक्षित गर्न सक्छन्।",
                        "Only the Engineer (Admin) can save district rates.",
                      )}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-primary rns-dor-btn"
                  onClick={() => setDorOpen(true)}
                >
                  <Calculator size={15} />{" "}
                  {L(
                    "DoR प्लान्ट तथा मेसिनरी घण्टा दर क्याल्कुलेटर खोल्नुहोस्",
                    "Open DoR Plant & Machinery Hourly Rate Calculator",
                  )}
                </button>
              </div>

              <div className="table-wrap rns-table-wrap">
                <table className="report-table rns-table">
                  <thead>
                    <tr>
                      <th>{L("क्र.सं.", "S.N.")}</th>
                      <th>{L("मेसिन", "Equipment")}</th>
                      <th>{L("गतिविधि", "Activity")}</th>
                      <th className="num">{L("कुल रु./घण्टा", "Total NRs/Hr")}</th>
                      <th>{L("कार्य", "Action")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {equipmentRows.map(({ norm, totalHourlyRate }) => (
                      <tr key={norm.sn}>
                        <td>{norm.sn}</td>
                        <td>
                          <span className="rns-eq-name">{ne ? norm.equipmentNp : norm.equipment}</span>
                          <small className="rns-eq-alt">{ne ? norm.equipment : norm.equipmentNp}</small>
                        </td>
                        <td>{norm.activity}</td>
                        <td className="num norm-rate">{fmt(totalHourlyRate)}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-outline rns-select-btn"
                            disabled={!onApplyEquipment}
                            title={
                              !onApplyEquipment
                                ? L("यो आइटममा मेसिन थप्न पहिले दर विश्लेषण आइटम छान्नुहोस्।", "Select a Rate Analysis item first to add equipment.")
                                : undefined
                            }
                            onClick={() => {
                              onApplyEquipment?.(norm, totalHourlyRate);
                              onClose();
                            }}
                          >
                            <Plus size={13} /> {L("दर विश्लेषणमा थप्नुहोस्", "Apply to Rate Analysis")}
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!equipmentRows.length && (
                      <tr>
                        <td colSpan={5} className="muted-cell">
                          {L("खोजसँग मिल्ने मेसिन भेटिएन।", "No equipment matches this search.")}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="rns-equipment-note">
                {L(
                  "स्रोत लेबलहरू: ",
                  "Resource labels: ",
                )}
                {Object.keys(safeRates)
                  .filter((k) => categoryOf(k) === "equipment")
                  .slice(0, 6)
                  .map((k) => resourceLabel(k))
                  .join(" · ")}
              </p>
            </div>
          )}

          <div className="rns-count">
            {tab === "norms"
              ? `${filteredNorms.length} / ${safeNorms.length} ${L("नर्म्स", "norms")}`
              : `${equipmentRows.length} / ${DOR_EQUIPMENT_NORMS.length} ${L("मेसिन नर्म्स", "equipment norms")}`}
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              {L("रद्द गर्नुहोस्", "Cancel")}
            </button>
          </div>
        </div>
      </div>

      <DorEquipmentCalculatorModal
        open={dorOpen}
        onClose={() => setDorOpen(false)}
        language={ne ? "ne" : "en"}
        precision={precision}
        canEdit={isAdmin}
        savedInputs={districtInputs}
        onSaveInputs={handleSaveDorInputs}
        onApplyToMasterRates={onApplyToMasterRates}
        onApplyToRateAnalysis={(norm, totalHourlyRate) => {
          onApplyEquipment?.(norm, totalHourlyRate);
          setDorOpen(false);
          onClose();
        }}
      />
    </>
  );
}
