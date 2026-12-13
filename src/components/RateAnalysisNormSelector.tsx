import { useEffect, useMemo, useState } from "react";
import { Calculator, Clock, Cog, Lock, Package, Plus, Search, Users, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { resolveResourceRate } from "@/lib/projects";
import { MASTER_LOCK_TOOLTIP } from "@/lib/auth";
import { formatNum, type Precision } from "@/lib/format";
import type { ExecutionMode } from "@/lib/estimate";
import { useExecutionMode } from "@/context/ExecutionModeContext";
import {
  generateNormsLookup,
  normSourceOf,
  normVariantOf,
  searchNormsLookup,
  splitNormRef,
  type NormItem,
  type NormSource,
  type SelectedNormForRateAnalysis,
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
  /** True when the project workflow is Draft — sub_engineer may select norms only then. */
  isDraft?: boolean;
  /** Full selection payload (norm + chosen sub-item/variant + effective resources). */
  onSelectNormDetailed?: (selection: SelectedNormForRateAnalysis) => void;
  /** Norm ids that are the current user's own pending proposals (local use
      only, badged "Pending Admin Approval"). */
  pendingNormIds?: string[];
  /** True for sub_engineer — shows the "+ Propose New Norm" shortcut. */
  canPropose?: boolean;
  /** Opens the propose-norm form (Settings → Rates & Norms panel). */
  onProposeNorm?: () => void;
}

type PanelTab = "all" | "materials" | "manpower" | "equipment" | "approved";

/**
 * Rate Analysis norm selector (DWRI 2081 / DOR 2075 / DUDBC) — Tab 3.
 *
 * - Uses the existing Vite `supabase` client from `@/lib/supabase`
 *   (never `@supabase/auth-helpers-nextjs` / Next.js helpers).
 * - Bilingual UI driven by `executionMode`: pure Nepali labels in
 *   User Committee mode (manual variants preferred), pure English
 *   labels in Contract mode (mechanical variants preferred).
 * - Four category panels: Materials, Manpower, Equipment, Approved Rates.
 *   The Equipment panel header carries the button that launches the
 *   DoR 48 Plant & Machinery Hourly Rate Calculator modal (official
 *   formulas: Fuel Cost = Fuel Demand × Rate / 1.13,
 *   Crew/hr = 30 × Daily Rate / (8 × 26)). engineer_admin may save the
 *   district diesel / heating oil / electricity / crew daily rates into
 *   `master_settings.rates.dor_equipment_inputs` without overwriting
 *   existing master rates.
 * - `sub_engineer` may select norms only while the project workflow is
 *   Draft (`isDraft`); otherwise the selector is read-only.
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
  isDraft = true,
  onSelectNormDetailed,
  pendingNormIds,
  canPropose = false,
  onProposeNorm,
}: RateAnalysisNormSelectorProps) {
  /* Execution mode from the provider (Index.tsx wraps the workspace);
     the `executionMode` prop is kept only for backward compatibility. */
  const { isUserCommittee: ne } = useExecutionMode();
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const fmt = (n: number) => formatNum(n, precision);
  const canSelect = isDraft || isAdmin;

  const [tab, setTab] = useState<PanelTab>("all");
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<NormSource | "ALL">("ALL");
  const [dorOpen, setDorOpen] = useState(false);
  const [cloudMsg, setCloudMsg] = useState("");
  const [subItemNorm, setSubItemNorm] = useState<NormItem | null>(null);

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

  const unitRateOf = (norm: NormItem, resources?: Record<string, number>): number =>
    Object.entries(resources ?? norm.resources ?? {}).reduce(
      (sum, [key, coefficient]) => sum + (Number(coefficient) || 0) * (resolveResourceRate(key, safeRates) ?? 0),
      0,
    );

  /** True when every resource of the norm resolves to a mapped rate. */
  const hasAllRatesMapped = (norm: NormItem, resources?: Record<string, number>): boolean =>
    Object.keys(resources ?? norm.resources ?? {}).every(
      (key) => resolveResourceRate(key, safeRates) !== undefined,
    );

  const filteredNorms = useMemo(() => {
    const bySource = (list: NormItem[]) =>
      sourceFilter === "ALL" ? list : list.filter((n) => normSourceOf(n) === sourceFilter);
    const q = search.trim();
    if (!q) return bySource(safeNorms);
    const hits = searchNormsLookup(lookup, q);
    const hitIds = new Set(hits.map((n) => n.id));
    const lower = q.toLowerCase();
    const substring = safeNorms.filter((n) =>
      `${n.desc} ${n.nrmId ?? ""} ${n.dorCode ?? ""} ${n.nameNe ?? ""}`.toLowerCase().includes(lower),
    );
    return bySource([...hits, ...substring.filter((n) => !hitIds.has(n.id))]);
  }, [safeNorms, lookup, search, sourceFilter]);

  /* Preferred variant first: manual for user_committee, mechanical for contract. */
  const preferredVariant = ne ? "manual" : "mechanical";
  const sortedNorms = useMemo(() => {
    const rank = (n: NormItem) => (normVariantOf(n) === preferredVariant ? 0 : normVariantOf(n) === "mixed" ? 1 : 2);
    return [...filteredNorms].sort((a, b) => rank(a) - rank(b));
  }, [filteredNorms, preferredVariant]);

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
     Supabase client (master_settings.rates.dor_equipment_inputs — the
     same location cloudSync writes). Read-only probe — never writes,
     never overwrites existing rates. */
  useEffect(() => {
    if (!open || !supabase) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from("master_settings")
          .select("rates, norms")
          .eq("id", "global_config")
          .maybeSingle();
        if (cancelled || error) return;
        const ratesPayload = (data?.rates as Record<string, unknown> | undefined) ?? {};
        const normsPayload = (data?.norms as Record<string, unknown> | undefined) ?? {};
        const saved = ratesPayload.dor_equipment_inputs ?? normsPayload.dorEquipmentInputs;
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

  const pickNorm = (norm: NormItem, subItemId?: string) => {
    if (!canSelect) return;
    const subItem = subItemId ? norm.subItems?.find((s) => s.id === subItemId) : undefined;
    onSelectNormDetailed?.({
      normId: norm.id,
      subItemId,
      variant: subItem?.variant ?? norm.variant ?? normVariantOf(norm),
      resources: subItem?.resources ?? norm.resources ?? {},
    });
    onSelectNorm(norm);
    setSubItemNorm(null);
    onClose();
  };

  const openSubItemPicker = (norm: NormItem) => {
    if (!canSelect) return;
    if (norm.subItems && norm.subItems.length > 1) setSubItemNorm(norm);
    else pickNorm(norm);
  };

  const renderNormTable = (list: NormItem[], showApproved: boolean) => (
    <div className="table-wrap rns-table-wrap">
      <table className="report-table rns-table">
        <thead>
          <tr>
            <th>{L("नर्म्स नं.", "Norms No.")}</th>
            <th>{L("NRM आईडी / DOR·DUDBC·DWRI कोड", "NRM ID / DOR·DUDBC·DWRI Code")}</th>
            <th>{L("कामको विवरण", "Description")}</th>
            <th>{L("एकाइ", "Unit")}</th>
            <th className="num">{L("एकाइ दर (रु.)", "Unit Rate (NRs.)")}</th>
            {showApproved && <th className="num">{L("स्वीकृत दर (रु.)", "Approved Rate (NRs.)")}</th>}
            <th>{L("कार्य", "Action")}</th>
          </tr>
        </thead>
        <tbody>
          {list.map((norm) => {
            const { ref, name } = splitNormRef(norm.desc);
            const resKeys = Object.keys(norm.resources ?? {});
            const mats = resKeys.filter((k) => categoryOf(k) === "material").length;
            const labour = resKeys.filter((k) => categoryOf(k) === "labour").length;
            const equipment = resKeys.filter((k) => categoryOf(k) === "equipment").length;
            const approvedRate = ne ? norm.ucRate : norm.contractorRate;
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
                  {pendingNormIds?.includes(norm.id) && (
                    <span className="pn-local-badge" title={L("यो नर्म्स इन्जिनियर (प्रशासक) प्रमाणीकरण बाँकी छ — तपाईंको योजनामा मात्र प्रयोग हुन्छ।", "This norm is awaiting Engineer (Admin) verification — usable in your project only.")}>
                      <Clock size={11} /> {L("प्रशासक स्वीकृति बाँकी", "Pending Admin Approval")}
                    </span>
                  )}
                  {norm.nameNe && ne && <small className="rns-name-ne">{norm.nameNe}</small>}
                  <small className="rns-summary">
                    {mats} {L("सामग्री", "materials")} · {labour} {L("श्रम", "labour")} · {equipment} {L("उपकरण", "equipment")}
                    {" · "}{normSourceOf(norm)}{" · "}{normVariantOf(norm)}
                  </small>
                </td>
                <td>{norm.unit}</td>
                <td className="num norm-rate">{hasAllRatesMapped(norm) ? fmt(unitRateOf(norm)) : <span className="no-rate-mapped" title={L("केही स्रोतहरूका लागि दर म्याप गरिएको छैन।", "Some resources have no mapped rate.")}>{L("दर म्याप छैन", "No rate mapped")}</span>}</td>
                {showApproved && (
                  <td className="num norm-rate">
                    {typeof approvedRate === "number" && Number.isFinite(approvedRate) ? fmt(approvedRate) : "—"}
                  </td>
                )}
                <td>
                  <button
                    type="button"
                    className="btn btn-primary rns-select-btn"
                    disabled={!canSelect}
                    title={!canSelect ? L("मस्यौदा अवस्थामा मात्र नर्म्स छान्न सकिन्छ।", "Norms can be selected only while the project is in Draft.") : undefined}
                    onClick={() => openSubItemPicker(norm)}
                  >
                    <Plus size={13} /> {L("छान्नुहोस्", "Select")}
                  </button>
                </td>
              </tr>
            );
          })}
          {!list.length && (
            <tr>
              <td colSpan={showApproved ? 7 : 6} className="muted-cell">
                {L("खोजसँग मिल्ने नर्म्स भेटिएन।", "No norms match this search.")}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  const materialsNorms = sortedNorms.filter((n) =>
    Object.keys(n.resources ?? {}).some((k) => categoryOf(k) === "material"),
  );
  const manpowerNorms = sortedNorms.filter((n) =>
    Object.keys(n.resources ?? {}).some((k) => categoryOf(k) === "labour"),
  );
  const approvedNorms = sortedNorms.filter(
    (n) => typeof (ne ? n.ucRate : n.contractorRate) === "number",
  );

  const tabs: Array<{ id: PanelTab; label: string; icon: typeof Package }> = [
    { id: "all", label: L("सबै नर्म्स", "All Norms"), icon: Package },
    { id: "materials", label: L("सामग्री", "Materials"), icon: Package },
    { id: "manpower", label: L("जनशक्ति", "Manpower"), icon: Users },
    { id: "equipment", label: L("मेसिनरी", "Equipment"), icon: Cog },
    { id: "approved", label: L("स्वीकृत दरहरू", "Approved Rates"), icon: Search },
  ];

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
              {!canSelect && (
                <p className="rns-lock-note" title={MASTER_LOCK_TOOLTIP}>
                  <Lock size={12} />{" "}
                  {L(
                    "यो योजना मस्यौदा अवस्थामा छैन — नर्म्स छनोट पढ्न मात्र हो।",
                    "This project is not in Draft — norm selection is read-only.",
                  )}
                </p>
              )}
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
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={`rns-tab ${tab === id ? "active" : ""}`}
                onClick={() => setTab(id)}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>

          <div className="rns-tools">
            <label className="norm-search rns-search">
              <Search size={15} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  tab === "equipment"
                    ? L("मेसिन खोज्नुहोस् — जस्तै एक्स्काभेटर, क्रेन…", "Search equipment — e.g. excavator, crane…")
                    : L("NRM / DOR कोड वा विवरण खोज्नुहोस्… (जस्तै NRM514)", "Search NRM / DOR code or description… (e.g. NRM514)")
                }
                aria-label={L("खोज्नुहोस्", "Search")}
              />
            </label>
            {tab !== "equipment" && (
              <div className="norms-filters" role="group" aria-label={L("स्रोत फिल्टर", "Source filter")}>
                {([
                  ["ALL", L("सबै", "All")],
                  ["DWRI 2081", "DWRI 2081"],
                  ["DOR 2075", "DOR 2075"],
                  ["DUDBC", "DUDBC"],
                ] as Array<[NormSource | "ALL", string]>).map(([value, label]) => (
                  <button key={value} type="button" className={sourceFilter === value ? "active" : ""} onClick={() => setSourceFilter(value)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {tab === "all" && renderNormTable(sortedNorms, false)}
          {tab === "materials" && renderNormTable(materialsNorms, false)}
          {tab === "manpower" && renderNormTable(manpowerNorms, false)}
          {tab === "approved" && renderNormTable(approvedNorms, true)}

          {tab === "equipment" && (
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
                        "जिल्ला दरहरू इन्जिनियर (प्रशासक) ले मात्र सुरक्षित गर्न सक्छन्।",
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
                            disabled={!onApplyEquipment || !canSelect}
                            title={
                              !canSelect
                                ? L("मस्यौदा अवस्थामा मात्र मेसिन थप्न सकिन्छ।", "Equipment can be added only while the project is in Draft.")
                                : !onApplyEquipment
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
                {L("स्रोत लेबलहरू: ", "Resource labels: ")}
                {Object.keys(safeRates)
                  .filter((k) => categoryOf(k) === "equipment")
                  .slice(0, 6)
                  .map((k) => resourceLabel(k))
                  .join(" · ")}
              </p>
            </div>
          )}

          <div className="rns-count">
            {tab === "materials" && `${materialsNorms.length} / ${safeNorms.length} ${L("नर्म्स", "norms")}`}
            {tab === "manpower" && `${manpowerNorms.length} / ${safeNorms.length} ${L("नर्म्स", "norms")}`}
            {tab === "approved" && `${approvedNorms.length} / ${safeNorms.length} ${L("नर्म्स", "norms")}`}
            {tab === "equipment" && `${equipmentRows.length} / ${DOR_EQUIPMENT_NORMS.length} ${L("मेसिन नर्म्स", "equipment norms")}`}
          </div>

          <div className="modal-actions">
            {canPropose && onProposeNorm && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onClose();
                  onProposeNorm();
                }}
                title={L("नयाँ अनुकूलित नर्म्स प्रस्ताव गर्नुहोस्", "Propose a new custom norm")}
              >
                <Plus size={15} /> {L("+ नयाँ नर्म्स प्रस्ताव गर्नुहोस्", "+ Propose New Norm")}
              </button>
            )}
            <button type="button" className="btn btn-outline" onClick={onClose}>
              {L("रद्द गर्नुहोस्", "Cancel")}
            </button>
          </div>
        </div>
      </div>

      {subItemNorm && (
        <div
          className="modal-backdrop print:hidden"
          style={{ zIndex: 88 }}
          onClick={() => setSubItemNorm(null)}
          role="dialog"
          aria-modal="true"
          aria-label={L("उप-आइटम छान्नुहोस्", "Select Sub-Item")}
        >
          <div className="modal rns-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="section-eyebrow">{L("उप-आइटम / प्रकार छान्नुहोस्", "Select Sub-Item / Variant")}</span>
                <h3>{splitNormRef(subItemNorm.desc).name}</h3>
                <p>{subItemNorm.desc}</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSubItemNorm(null)} aria-label={L("बन्द गर्नुहोस्", "Close")}>
                <X size={18} />
              </button>
            </div>
            <div className="table-wrap rns-table-wrap">
              <table className="report-table rns-table">
                <thead>
                  <tr>
                    <th>{L("उप-आइटम", "Sub-Item")}</th>
                    <th>{L("प्रकार", "Variant")}</th>
                    <th className="num">{L("एकाइ दर (रु.)", "Unit Rate (NRs.)")}</th>
                    <th>{L("कार्य", "Action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(subItemNorm.subItems ?? []).map((sub) => (
                    <tr key={sub.id}>
                      <td>
                        <span className="norm-work" title={sub.nameEn}>{ne ? sub.nameNp : sub.nameEn}</span>
                        <small className="rns-name-ne">{ne ? sub.nameEn : sub.nameNp}</small>
                      </td>
                      <td>{sub.variant ?? "—"}</td>
                      <td className="num norm-rate">{hasAllRatesMapped(subItemNorm, sub.resources) ? fmt(unitRateOf(subItemNorm, sub.resources)) : <span className="no-rate-mapped" title={L("केही स्रोतहरूका लागि दर म्याप गरिएको छैन।", "Some resources have no mapped rate.")}>{L("दर म्याप छैन", "No rate mapped")}</span>}</td>
                      <td>
                        <button type="button" className="btn btn-primary rns-select-btn" disabled={!canSelect} onClick={() => pickNorm(subItemNorm, sub.id)}>
                          <Plus size={13} /> {L("छान्नुहोस्", "Select")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={() => setSubItemNorm(null)}>
                {L("रद्द गर्नुहोस्", "Cancel")}
              </button>
            </div>
          </div>
        </div>
      )}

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
