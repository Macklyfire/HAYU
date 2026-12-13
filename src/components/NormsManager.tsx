import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Copy, Eye, Lock, Maximize2, Menu, Minimize2, Pencil, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { MASTER_LOCK_TOOLTIP } from "@/lib/auth";
import { formatNum, DEFAULT_PRECISION, type Precision } from "@/lib/format";
import type { ExecutionMode } from "@/lib/estimate";
import { supabase } from "@/lib/supabase";
import { resolveResourceRate } from "@/lib/projects";
import { useBodyScrollLock } from "@/lib/bodyScrollLock";
import { OFFICIAL_CODE_BY_REF } from "@/data/norms";
import {
  generateNormsLookup,
  normSectionOf,
  normSourceOf,
  normVariantOf,
  searchNormsLookup,
  splitNormRef,
  type NormItem,
  type NormSource,
} from "@/lib/norms-types";
import NormsImporter from "./NormsImporter";
import "./NormsManager.css";

type Norm = NormItem;
type Props = {
  norms: Norm[];
  rates: Record<string, number>;
  resourceLabel: (key: string) => string;
  resourceCategory?: (key: string) => "material" | "labour" | "equipment";
  precision?: Precision;
  isAdmin?: boolean;
  /** Bilingual driver: pure Nepali for user_committee, pure English for contract. */
  executionMode?: ExecutionMode;
  onSave: (norm: Norm) => void;
  onDuplicate: (norm: Norm) => void;
  onReset: () => void;
};

const safeResources = (norm: Norm | null | undefined): Record<string, number> =>
  norm?.resources && typeof norm.resources === "object" ? norm.resources : {};

const rate = (norm: Norm, rates: Record<string, number>) =>
  Object.entries(safeResources(norm)).reduce(
    (sum, [key, coefficient]) => sum + (Number(coefficient) || 0) * (resolveResourceRate(key, rates) ?? 0),
    0,
  );

const splitDescription = (desc: string) => {
  const { ref, name } = splitNormRef(desc);
  return { code: ref, work: name };
};

export default function NormsManager({ norms, rates, resourceLabel, resourceCategory, precision = DEFAULT_PRECISION, isAdmin = false, executionMode, onSave, onDuplicate, onReset }: Props) {
  /* Bilingual UI by executionMode: pure Nepali when user_committee,
     pure English when contract. Falls back to the <body> stamp set by
     Index.tsx when the prop is not passed inline (the usage sits on a
     giant single-line JSX block). The stamp is observed so switching
     the project mode re-renders this manager in the right language.
     Uses the existing Vite `supabase` client from @/lib/supabase —
     never Next.js helpers. */
  const [bodyMode, setBodyMode] = useState<ExecutionMode>(() =>
    document.body?.dataset.executionMode === "user_committee" ? "user_committee" : "contract",
  );
  useEffect(() => {
    const sync = () =>
      setBodyMode(document.body?.dataset.executionMode === "user_committee" ? "user_committee" : "contract");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { attributes: true, attributeFilter: ["data-execution-mode"] });
    return () => observer.disconnect();
  }, []);
  const mode: ExecutionMode = executionMode ?? bodyMode;
  const ne = mode === "user_committee";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const categoryOf = (key: string) =>
    resourceCategory ? resourceCategory(key) : key.endsWith("_md") ? "labour" : key.endsWith("_hr") ? "equipment" : "material";
  const [filter, setFilter] = useState<"all" | 1 | 2>("all");
  const [sourceFilter, setSourceFilter] = useState<NormSource | "ALL">("ALL");
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const [detailNorm, setDetailNorm] = useState<Norm | null>(null);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Norm | null>(null);
  const [draft, setDraft] = useState<Norm | null>(null);
  const [code, setCode] = useState("");
  const [nrmId, setNrmId] = useState("");
  const [dorCode, setDorCode] = useState("");
  const [newResource, setNewResource] = useState("");
  const [cloudMsg, setCloudMsg] = useState("");
  /* Layout-only state (no data/save impact): full-screen expand toggle,
     mobile sidebar drawer, and a snapshot of the draft at open time so
     closing with unsaved edits can ask for confirmation. */
  const [expanded, setExpanded] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [draftSnapshot, setDraftSnapshot] = useState<string | null>(null);
  /* Freeze-overlay body lock: locked while a detail/edit drawer is open,
     released on close/unmount via the hook cleanup. */
  useBodyScrollLock(!!detailNorm || !!editing);

  const safeRates = rates && typeof rates === "object" ? rates : {};
  const resources = useMemo(() => Object.keys(safeRates), [safeRates]);
  const safeNorms = Array.isArray(norms) ? norms.filter((n) => !!n && typeof n === "object") : [];
  const lookup = useMemo(() => generateNormsLookup(safeNorms), [safeNorms]);
  const officialOf = (n: Norm) => OFFICIAL_CODE_BY_REF[splitDescription(n.desc).code ? `Norms ${splitDescription(n.desc).code}` : ""];
  const filtered = useMemo(() => {
    const bySheet = (list: Norm[]) => (filter === "all" ? list : list.filter((n) => n.sheet === filter));
    const bySource = (list: Norm[]) =>
      sourceFilter === "ALL" ? list : list.filter((n) => normSourceOf(n) === sourceFilter);
    const q = search.trim();
    if (!q) return bySource(bySheet(safeNorms));
    const hits = searchNormsLookup(lookup, q);
    const hitIds = new Set(hits.map((n) => n.id));
    const lower = q.toLowerCase();
    const substring = safeNorms.filter((n) => {
      const official = officialOf(n);
      const haystack = `${String(n.desc ?? "")} ${String(n.unit ?? "")} ${n.nrmId || official?.nrmId || ""} ${n.dorCode || official?.dorCode || ""} ${n.nameNe || official?.nameNe || ""}`.toLowerCase();
      return haystack.includes(lower);
    });
    return bySource(bySheet([...hits, ...substring.filter((n) => !hitIds.has(n.id))]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeNorms, lookup, search, filter, sourceFilter]);

  /* Section accordions: group the filtered norms by source + section code. */
  const sectionGroups = useMemo(() => {
    const groups = new Map<string, { key: string; source: NormSource; code: string; items: Norm[] }>();
    filtered.forEach((norm) => {
      const source = normSourceOf(norm);
      const code = normSectionOf(norm) || "General";
      const key = `${source}:${code}`;
      const existing = groups.get(key);
      if (existing) existing.items.push(norm);
      else groups.set(key, { key, source, code, items: [norm] });
    });
    return [...groups.values()].sort((a, b) => a.source.localeCompare(b.source) || a.code.localeCompare(b.code, undefined, { numeric: true }));
  }, [filtered]);

  const toggleSection = (key: string) =>
    setOpenSections((prev) => ({ ...prev, [key]: prev[key] === false ? true : false }));
  const isSectionOpen = (key: string) => openSections[key] !== false;

  /* Read-only cloud probe via the Vite supabase client: confirms the
     shared master_settings row is reachable. Never writes here — saving
     stays with the existing autosave (engineer_admin only). */
  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from("master_settings")
          .select("rates")
          .eq("id", "global_config")
          .maybeSingle();
        if (cancelled || error || !data) return;
        setCloudMsg(
          ne
            ? "क्लाउड मास्टर सेटिङ जडान भयो — दररेटहरू सबै कर्मचारीसँग सिंक हुन्छन्।"
            : "Cloud master settings connected — rates sync with all staff.",
        );
      } catch {
        /* offline — local state still works */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ne]);

  const open = (norm: Norm) => {
    if (!isAdmin) return;
    setEditing(norm);
    setDraft({ ...norm, resources: { ...safeResources(norm) } });
    setCode(splitDescription(norm.desc).code);
    const official = officialOf(norm);
    setNrmId(norm.nrmId || official?.nrmId || "");
    setDorCode(norm.dorCode || official?.dorCode || "");
    setNewResource("");
    /* Snapshot for the dirty check only — never written to the DB. */
    setDraftSnapshot(
      JSON.stringify({
        desc: norm.desc,
        sheet: norm.sheet,
        unit: norm.unit,
        resources: safeResources(norm),
        code: splitDescription(norm.desc).code,
        nrmId: norm.nrmId || official?.nrmId || "",
        dorCode: norm.dorCode || official?.dorCode || "",
      }),
    );
  };
  const isDirty = () => {
    if (!draft || draftSnapshot === null) return false;
    return (
      JSON.stringify({
        desc: draft.desc,
        sheet: draft.sheet,
        unit: draft.unit,
        resources: safeResources(draft),
        code,
        nrmId,
        dorCode,
      }) !== draftSnapshot
    );
  };
  const close = () => {
    if (isDirty() && !confirm(L("सेभ नगरिएका परिवर्तनहरू छन्। बन्द गर्दा ती हराउनेछन् — जारी राख्ने?", "You have unsaved changes. Closing will discard them — continue?"))) return;
    setEditing(null);
    setDraft(null);
    setDraftSnapshot(null);
  };
  const save = () => {
    if (!draft || !isAdmin) return;
    const work = splitDescription(draft.desc).work;
    onSave({
      ...draft,
      desc: code.trim() ? `Norms ${code.trim()} — ${work.trim()}` : work.trim(),
      nrmId: nrmId.trim() || undefined,
      dorCode: dorCode.trim() || undefined,
    });
    /* Saved — clear the dirty snapshot so close() doesn't prompt. */
    setDraftSnapshot(null);
    close();
  };
  const duplicate = (norm: Norm) => {
    if (!isAdmin) return;
    const parts = splitDescription(norm.desc);
    onDuplicate({
      ...norm,
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      desc: `Norms ${parts.code || "Custom"} — ${parts.work} (${L("प्रतिलिपि", "Copy")})`,
      resources: { ...safeResources(norm) },
    });
  };

  const draftResources = draft ? safeResources(draft) : {};

  return (
    <section className="norms-manager">
      <div className={`norms-layout ${expanded ? "is-expanded" : "is-normal"} ${mobileNavOpen ? "nav-open" : ""}`}>
        <aside className="norms-sidebar print:hidden">
          <div className="norms-sidebar-head">
            <span className="section-eyebrow">{L("मुख्य दररेट तथा नर्म्स डाटाबेस", "MASTER RATES & NORMS DATABASE")}</span>
            <h2>{L("नर्म्स परिमार्जन / सम्पादन", "Edit Norms Coefficients")}</h2>
            <p>
              {L(
                "सम्पादन गरिएका गुणांकहरू बचत गरेपछि सबै BOQ लागत तथा स्रोत परिमाण पुनः गणना हुन्छन्।",
                "After saving edited coefficients, all BOQ costs and resource quantities are recalculated.",
              )}
            </p>
            {cloudMsg && <p className="norms-cloud-msg">{cloudMsg}</p>}
          </div>

          <label className="norm-search norms-sidebar-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={L("NRM / DOR कोड वा विवरण खोज्नुहोस्… (जस्तै NRM514)", "Search NRM / DOR code or description… (e.g. NRM514)")}
              aria-label={L("नर्म्स खोज्नुहोस्", "Search norms")}
            />
          </label>

          <div className="norms-sidebar-group">
            <span className="norms-sidebar-label">{L("स्रोत", "Source")}</span>
            <div className="norms-filters norms-filters-col" role="group" aria-label={L("स्रोत फिल्टर", "Source filter")}>
              {([
                ["ALL", L("सबै स्रोत", "All Sources")],
                ["DWRI 2081", "DWRI 2081"],
                ["DOR 2075", "DOR 2075"],
                ["DUDBC", "DUDBC"],
                ["CUSTOM", L("अनुकूलित", "Custom")],
              ] as Array<[NormSource | "ALL", string]>).map(([value, label]) => (
                <button key={value} className={sourceFilter === value ? "active" : ""} onClick={() => setSourceFilter(value)}>{label}</button>
              ))}
            </div>
          </div>

          <div className="norms-sidebar-group">
            <span className="norms-sidebar-label">{L("क्षेत्र", "Category")}</span>
            <div className="norms-filters norms-filters-col">
              <button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>{L("सबै", "All")}</button>
              <button className={filter === 1 ? "active" : ""} onClick={() => setFilter(1)}>{L("भवन निर्माण", "Building")}</button>
              <button className={filter === 2 ? "active" : ""} onClick={() => setFilter(2)}>{L("सडक तथा संरक्षण", "Road")}</button>
            </div>
          </div>

          <div className="norms-sidebar-group">
            <span className="norms-sidebar-label">{L("खण्डहरू", "Sections")}</span>
            <div className="norms-sidebar-sections">
              {sectionGroups.map((group) => (
                <button
                  key={group.key}
                  type="button"
                  className={`norms-sidebar-section ${isSectionOpen(group.key) ? "active" : ""}`}
                  onClick={() => {
                    setOpenSections((prev) => ({ ...prev, [group.key]: true }));
                    setMobileNavOpen(false);
                    document.getElementById(`norms-section-${group.key}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                >
                  <span>{group.source} — {L("खण्ड", "Section")} {group.code}</span>
                  <span className="norms-section-count">{group.items.length}</span>
                </button>
              ))}
              {!sectionGroups.length && (
                <p className="muted-cell">{L("खोजसँग मिल्ने नर्म्स भेटिएन।", "No norms match this search.")}</p>
              )}
            </div>
          </div>

          <div className="norms-sidebar-foot">
            {isAdmin ? (
              <button className="btn btn-outline" onClick={() => { if (confirm(L("सबै मूल नर्म्स कायम गर्ने?", "Restore all original norms?"))) onReset(); }}>
                <RotateCcw size={15} /> {L("पुरानो नर्म्स कायम गर्नुहोस्", "Reset Default Norms")}
              </button>
            ) : (
              <span className="norms-locked-badge" title={MASTER_LOCK_TOOLTIP}><Lock size={13} /> {L("पढ्न मात्र", "Read-Only")}</span>
            )}
          </div>
        </aside>
        {mobileNavOpen && (
          <button type="button" className="norms-sidebar-scrim print:hidden" aria-label={L("बन्द गर्नुहोस्", "Close")} onClick={() => setMobileNavOpen(false)} />
        )}

        <div className="norms-main">
          <div className="norms-toolbar print:hidden">
            <button type="button" className="icon-btn norms-nav-toggle" onClick={() => setMobileNavOpen(true)} aria-label={L("खण्डहरू देखाउनुहोस्", "Show sections")}>
              <Menu size={18} />
            </button>
            <div className="norms-toolbar-title">
              <span className="section-eyebrow">{L("मुख्य दररेट तथा नर्म्स", "MASTER RATES & NORMS")}</span>
              <h2>{L("नर्म्स परिमार्जन / सम्पादन", "Edit Norms Coefficients")}</h2>
            </div>
            <span className="norms-count-badge">{filtered.length} / {safeNorms.length} {L("नर्म्स", "norms")}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setExpanded((v) => !v)}
              title={expanded ? L("सानो गर्नुहोस्", "Shrink") : L("ठूलो गर्नुहोस्", "Expand")}
              aria-label={expanded ? L("सानो गर्नुहोस्", "Shrink") : L("ठूलो गर्नुहोस्", "Expand")}
            >
              {expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
          </div>

          <div className="norms-tools print:hidden">
            <div className="norms-filters" role="group" aria-label={L("स्रोत फिल्टर", "Source filter")}>
              {([
                ["ALL", L("सबै स्रोत", "All Sources")],
                ["DWRI 2081", "DWRI 2081"],
                ["DOR 2075", "DOR 2075"],
                ["DUDBC", "DUDBC"],
                ["CUSTOM", L("अनुकूलित", "Custom")],
              ] as Array<[NormSource | "ALL", string]>).map(([value, label]) => (
                <button key={value} className={sourceFilter === value ? "active" : ""} onClick={() => setSourceFilter(value)}>{label}</button>
              ))}
            </div>
            <div className="norms-filters">
              <button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>{L("सबै", "All")}</button>
              <button className={filter === 1 ? "active" : ""} onClick={() => setFilter(1)}>{L("भवन निर्माण", "Building")}</button>
              <button className={filter === 2 ? "active" : ""} onClick={() => setFilter(2)}>{L("सडक तथा संरक्षण", "Road")}</button>
            </div>
            <label className="norm-search">
              <Search size={16} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={L("NRM / DOR कोड वा विवरण खोज्नुहोस्… (जस्तै NRM514)", "Search NRM / DOR code or description… (e.g. NRM514)")}
                aria-label={L("नर्म्स खोज्नुहोस्", "Search norms")}
              />
            </label>
          </div>

          <div className="norms-scroll">
            <NormsImporter isAdmin={isAdmin} language={ne ? "ne" : "en"} />

      {sectionGroups.map((group) => {
        const sectionOpen = isSectionOpen(group.key);
        return (
          <div className="norms-section" key={group.key} id={`norms-section-${group.key}`}>
            <button
              type="button"
              className="norms-section-head print:hidden"
              aria-expanded={sectionOpen}
              onClick={() => toggleSection(group.key)}
            >
              {sectionOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              <span className="norms-section-title">
                {group.source} — {L("खण्ड", "Section")} {group.code}
              </span>
              <span className="norms-section-count">{group.items.length} {L("नर्म्स", "norms")}</span>
            </button>
            {sectionOpen && (
      <div className="table-wrap norms-table-wrap">
        <table className="report-table norms-table">
          <thead>
            <tr>
              <th>{L("नर्म्स नं.", "Norms No.")}</th>
              <th>{L("NRM आईडी / DOR·DUDBC कोड", "NRM ID / DOR·DUDBC Code")}</th>
              <th>{L("कामको विवरण", "Description")}</th>
              <th>{L("एकाइ", "Unit")}</th>
              <th>{L("स्रोत सारांश", "Resource Summary")}</th>
              <th className="num">{L("गणना गरिएको एकाइ दर (रु.)", "Calculated Unit Rate (NRs.)")}</th>
              <th className="print:hidden">{L("कार्य", "Action")}</th>
            </tr>
          </thead>
          <tbody>
            {group.items.map((norm) => {
              const parts = splitDescription(norm.desc);
              const resKeys = Object.keys(safeResources(norm));
              const mats = resKeys.filter((k) => categoryOf(k) === "material").length;
              const labour = resKeys.filter((k) => categoryOf(k) === "labour").length;
              const equipment = resKeys.filter((k) => categoryOf(k) === "equipment").length;
              const official = officialOf(norm);
              const shownNrm = norm.nrmId || official?.nrmId || "";
              const shownDor = norm.dorCode || official?.dorCode || "";
              return (
                <tr key={norm.id}>
                  <td className="norm-code">{parts.code || L("अनुकूलित", "Custom")}</td>
                  <td className="norm-official-codes">
                    {shownNrm && <span className="norm-nrm-badge">{shownNrm}</span>}
                    {shownDor && <span className="norm-dor-badge">{shownDor}</span>}
                    {!shownNrm && !shownDor && <span className="muted-cell">—</span>}
                  </td>
                  <td><span className="norm-work" title={parts.work}>{parts.work}</span></td>
                  <td>{norm.unit}</td>
                  <td>
                    <div className="norm-summary">
                      <span>{mats} {L("सामग्री", "materials")}</span>
                      <span>{labour} {L("श्रम", "labour")}</span>
                      <span>{equipment} {L("उपकरण", "equipment")}</span>
                    </div>
                  </td>
                  <td className="num norm-rate">{formatNum(rate(norm, safeRates), precision)}</td>
                  <td className="print:hidden">
                    <div className="norm-actions">
                      <button className="btn btn-outline" onClick={() => setDetailNorm(norm)} title={L("विवरण हेर्नुहोस्", "View details")}><Eye size={13} /> {L("विवरण", "Details")}</button>
                      {isAdmin ? (
                        <>
                          <button className="btn btn-outline" onClick={() => open(norm)}><Pencil size={13} /> {L("सम्पादन", "Edit")}</button>
                          <button className="icon-btn" title={L("प्रतिलिपि बनाउनुहोस्", "Duplicate")} onClick={() => duplicate(norm)}><Copy size={14} /></button>
                        </>
                      ) : (
                        <span className="norms-locked-badge" title={MASTER_LOCK_TOOLTIP}><Lock size={12} /> {L("पढ्न मात्र", "Read-Only")}</span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!group.items.length && (
              <tr><td colSpan={7} className="muted-cell">{L("खोजसँग मिल्ने नर्म्स भेटिएन।", "No norms match this search.")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
            )}
          </div>
        );
      })}
      {!filtered.length && (
        <p className="muted-cell">{L("खोजसँग मिल्ने नर्म्स भेटिएन।", "No norms match this search.")}</p>
      )}

      <div className="norms-count print:hidden">
        {filtered.length} / {safeNorms.length} {L("नर्म्स", "norms")}
        {!isAdmin && (
          <span className="norms-locked-note" title={MASTER_LOCK_TOOLTIP}> · <Lock size={11} /> {MASTER_LOCK_TOOLTIP}</span>
        )}
      </div>
          </div>
        </div>
      </div>

      {detailNorm && (
        <div className="modal-backdrop norm-editor-backdrop norm-drawer-backdrop print:hidden" onClick={() => setDetailNorm(null)}>
          <div className="modal norm-editor-modal norm-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head norm-drawer-head">
              <div>
                <span className="section-eyebrow">{L("नर्म्स विवरण", "NORM DETAILS")}</span>
                <h3>{splitDescription(detailNorm.desc).work}</h3>
                <p>{detailNorm.desc}</p>
              </div>
              <button className="icon-btn" onClick={() => setDetailNorm(null)} aria-label={L("बन्द गर्नुहोस्", "Close")}><X size={18} /></button>
            </div>
            <div className="norm-drawer-body">
            <div className="norm-detail-meta">
              <span><b>{L("स्रोत", "Source")}:</b> {normSourceOf(detailNorm)}</span>
              <span><b>{L("खण्ड", "Section")}:</b> {normSectionOf(detailNorm) || "—"}</span>
              <span><b>{L("प्रकार", "Variant")}:</b> {normVariantOf(detailNorm)}</span>
              <span><b>{L("एकाइ", "Unit")}:</b> {detailNorm.unit}</span>
              {detailNorm.nrmId && <span><b>NRM ID:</b> {detailNorm.nrmId}</span>}
              {detailNorm.dorCode && <span><b>{L("कोड", "Code")}:</b> {detailNorm.dorCode}</span>}
              {detailNorm.nameNe && <span><b>{L("नेपाली नाम", "Nepali Name")}:</b> {detailNorm.nameNe}</span>}
            </div>
            <div className="coefficient-list">
              {Object.entries(safeResources(detailNorm)).map(([key, value]) => (
                <div className="coefficient-row" key={key}>
                  <div className="coefficient-resource">
                    <b>{resourceLabel(key)}</b>
                    <small>{categoryOf(key) === "labour" ? L("श्रम-दिन", "Man-days") : categoryOf(key) === "equipment" ? L("घण्टा", "Hours") : L("सामग्री", "Material")}</small>
                  </div>
                  <span className="norm-detail-qty">{formatNum(Number(value) || 0, precision)}</span>
                  {resolveResourceRate(key, safeRates) === undefined ? (
                    <span className="norm-detail-amt no-rate-mapped" title={L("यो स्रोतका लागि कुनै दर म्याप गरिएको छैन — मास्टर दररेटमा थप्नुहोस्।", "No rate is mapped for this resource — add it in Master Rates.")}>{L("दर म्याप छैन", "No rate mapped")}</span>
                  ) : (
                    <span className="norm-detail-amt">{L("रु.", "NRs.")} {formatNum((Number(value) || 0) * (resolveResourceRate(key, safeRates) ?? 0), precision)}</span>
                  )}
                </div>
              ))}
              {!Object.keys(safeResources(detailNorm)).length && (
                <div className="empty-coefficients">{L("कुनै स्रोत छैन।", "No resources.")}</div>
              )}
            </div>
            <div className="norm-preview">
              <span>{L("गणना गरिएको एकाइ दर", "Calculated Unit Rate")}</span>
              <b>{L("रु.", "NRs.")} {formatNum(rate(detailNorm, safeRates), precision)}</b>
            </div>
            {detailNorm.remarks?.en || detailNorm.remarks?.np ? (
              <p className="form-hint">{ne ? detailNorm.remarks.np || detailNorm.remarks.en : detailNorm.remarks.en || detailNorm.remarks.np}</p>
            ) : null}
            </div>
            <div className="modal-actions norm-drawer-foot">
              <button className="btn btn-outline" onClick={() => setDetailNorm(null)}>{L("बन्द गर्नुहोस्", "Close")}</button>
              {isAdmin && (
                <button className="btn btn-primary" onClick={() => { const target = detailNorm; setDetailNorm(null); open(target); }}>
                  <Pencil size={14} /> {L("सम्पादन गर्नुहोस्", "Edit Norm")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {draft && editing && isAdmin && (
        <div className="modal-backdrop norm-editor-backdrop norm-drawer-backdrop print:hidden" onClick={close}>
          <div className="modal norm-editor-modal norm-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head norm-drawer-head">
              <div>
                <span className="section-eyebrow">{L("नर्म्स गुणांक सम्पादक", "NORMS COEFFICIENT EDITOR")}</span>
                <h3>{L("नर्म्स गुणांक सम्पादन", "Edit Norm")}</h3>
                <p>{editing.desc}</p>
              </div>
              <button className="icon-btn" onClick={close} aria-label={L("बन्द गर्नुहोस्", "Close")}><X size={18} /></button>
            </div>
            <div className="norm-drawer-body">

            <div className="norm-form-grid">
              <label className="field">
                <span>{L("नर्म्स नं.", "Norms No.")}</span>
                <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="20.2(C)" />
              </label>
              <label className="field">
                <span>NRM ID</span>
                <input value={nrmId} onChange={(e) => setNrmId(e.target.value)} placeholder="NRM276" />
              </label>
              <label className="field">
                <span>DOR / DUDBC Code</span>
                <input value={dorCode} onChange={(e) => setDorCode(e.target.value)} placeholder="DOR 20.2 C" />
              </label>
              <label className="field">
                <span>{L("क्षेत्र", "Category")}</span>
                <select value={draft.sheet} onChange={(e) => setDraft({ ...draft, sheet: Number(e.target.value) as 1 | 2 })}>
                  <option value={1}>{L("भवन निर्माण", "Building")}</option>
                  <option value={2}>{L("सडक तथा संरक्षण", "Road")}</option>
                </select>
              </label>
              <label className="field norm-work-field">
                <span>{L("कामको विवरण", "Work Description")}</span>
                <input value={splitDescription(draft.desc).work} onChange={(e) => setDraft({ ...draft, desc: `Norms ${code} — ${e.target.value}` })} />
              </label>
              <label className="field">
                <span>{L("एकाइ", "Unit")}</span>
                <select value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })}>
                  {["Cum", "Sqm", "Tonne", "Rm", "No"].map((unit) => <option key={unit}>{unit}</option>)}
                </select>
              </label>
            </div>

            <div className="coefficient-heading">
              <div>
                <h4>{L("स्रोत प्रति एकाइ गुणांक", "Resource Coefficients")}</h4>
                <span>{L("प्रति १ एकाइ आवश्यक परिमाण", "Quantity required per 1 unit")}</span>
              </div>
              <label className="add-resource-select">
                <select
                  value={newResource}
                  onChange={(e) => {
                    const key = e.target.value;
                    if (key && draftResources[key] === undefined) {
                      setDraft({ ...draft, resources: { ...draftResources, [key]: 0 } });
                    }
                    setNewResource("");
                  }}
                >
                  <option value="">{L("+ स्रोत थप्नुहोस्", "+ Add Resource to Norm")}</option>
                  {resources.filter((key) => draftResources[key] === undefined).map((key) => (
                    <option key={key} value={key}>{resourceLabel(key)} — {L("रु.", "NRs.")} {formatNum(safeRates[key] || 0, precision)}</option>
                  ))}
                </select>
                <Plus size={15} />
              </label>
            </div>

            <div className="coefficient-list">
              {Object.entries(draftResources).map(([key, value]) => (
                <div className="coefficient-row" key={key}>
                  <div className="coefficient-resource">
                    <b>{resourceLabel(key)}</b>
                    <small>{categoryOf(key) === "labour" ? L("श्रम-दिन", "Man-days") : categoryOf(key) === "equipment" ? L("घण्टा", "Hours") : L("सामग्री", "Material")}</small>
                  </div>
                  <label>
                    <span>{L("प्रति १ एकाइ", "Per 1 unit")}</span>
                    <input
                      type="text" inputMode="decimal"
                      min="0"
                      step="any"
                      value={value || ""}
                      placeholder="—"
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => setDraft({ ...draft, resources: { ...draftResources, [key]: Number(e.target.value) || 0 } })}
                    />
                  </label>
                  <button
                    className="icon-btn delete"
                    title={L("हटाउनुहोस्", "Delete")}
                    aria-label={L("स्रोत हटाउनुहोस्", "Delete resource")}
                    onClick={() => {
                      const next = { ...draftResources };
                      delete next[key];
                      setDraft({ ...draft, resources: next });
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              {!Object.keys(draftResources).length && (
                <div className="empty-coefficients">{L("कुनै स्रोत छैन। माथिको सूचीबाट स्रोत थप्नुहोस्।", "No resources. Add a resource from the list above.")}</div>
              )}
            </div>

            <div className="norm-preview">
              <span>{L("लाइभ गणना गरिएको एकाइ दर", "Live Unit Rate")}</span>
              <b>{L("रु.", "NRs.")} {formatNum(rate(draft, safeRates), precision)}</b>
            </div>
            </div>

            <div className="modal-actions norm-drawer-foot">
              <button className="btn btn-outline" onClick={close}>{L("रद्द गर्नुहोस्", "Cancel")}</button>
              <button className="btn btn-primary" onClick={save}>{L("परिवर्तन सेभ गर्नुहोस्", "Save Norm")}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
