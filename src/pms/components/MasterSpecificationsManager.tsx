import { useMemo, useState } from "react";
import { Eye, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import {
  nextCustomSpecId,
  normalizeMasterSpecifications,
  type MasterSpecification,
} from "@/types/masterSpecification";
import { saveMasterSpecifications } from "@/lib/cloudSync";
import type { Language } from "@/lib/translations";
import { showError, showSuccess } from "@/utils/toast";
import "./MasterSpecificationsManager.css";

/* ------------------------------------------------------------------ */
/* Master Specifications library (Settings → Rates & Norms sub-tab)    */
/*                                                                     */
/* All roles can view/search/filter and open the read-only detail      */
/* drawer. Only an active engineer_admin sees the Add / Edit / Delete  */
/* controls (hidden entirely for other roles — Supabase RLS + the      */
/* merge_master_settings RPC remain authoritative).                    */
/*                                                                     */
/* Saves write ONLY master_settings.specifications via                 */
/* saveMasterSpecifications() (RPC first, column-only fallback); the   */
/* full row is never sent. After a successful save the library is      */
/* refetched through the existing master-settings loader (onRefetch)   */
/* and normalized into shared state.                                   */
/* ------------------------------------------------------------------ */

const AUTHORITIES: MasterSpecification["authority"][] = ["DOR", "DWRI", "DUDBC", "CUSTOM"];
const DELETE_MESSAGE_EN =
  "Deleting this Master Specification may affect linked project norms. Any linked norms will fall back to automatic specification generation. Existing manually edited project descriptions will remain unchanged. Do you want to continue?";
const DELETE_MESSAGE_NE =
  "यो मुख्य स्पेसिफिकेसन मेटाउँदा लिङ्क गरिएका योजना नर्म्सहरू प्रभावित हुन सक्छन्। लिङ्क गरिएका नर्म्सहरू स्वतः स्पेसिफिकेसन उत्पादनमा फर्कनेछन्। म्यानुअल रूपमा सम्पादन गरिएका योजना विवरणहरू अपरिवर्तित रहनेछन्। जारी राख्न चाहनुहुन्छ?";

type Draft = MasterSpecification & { mappedText: string };

type Props = {
  specifications: MasterSpecification[];
  /** Interface language — pure Nepali in ne mode, pure English in en mode. */
  language?: Language;
  /** True only for an active engineer_admin (existing profile state). */
  isAdmin: boolean;
  /** Refetch master_settings via the existing loader after a save. */
  onRefetch?: () => Promise<void> | void;
  /** Push the freshly saved library into the existing shared state. */
  onSaved?: (specs: MasterSpecification[]) => void;
  /** True while the shared master-settings loader is fetching. */
  loading?: boolean;
  /** Last master-settings load error (shown as a non-destructive banner). */
  loadError?: string | null;
};

const toDraft = (spec: MasterSpecification): Draft => ({
  ...spec,
  mappedText: (Array.isArray(spec.mapped_norm_codes) ? spec.mapped_norm_codes : []).join(", "),
});

const fromDraft = (draft: Draft): MasterSpecification => {
  const { mappedText, ...rest } = draft;
  const clean: MasterSpecification = {
    ...rest,
    spec_id: String(rest.spec_id ?? "").trim(),
    clause_ref: String(rest.clause_ref ?? "").trim(),
    category: String(rest.category ?? "").trim(),
    boq_description_en: String(rest.boq_description_en ?? "").trim(),
    boq_description_np: String(rest.boq_description_np ?? "").trim(),
    measurement_rule: String(rest.measurement_rule ?? "").trim(),
    quality_standards: String(rest.quality_standards ?? "").trim(),
    mapped_norm_codes: mappedText
      .split(",")
      .map((c) => c.trim())
      .filter((c) => c !== ""),
  };
  /* Keep the description_en/np aliases in sync with the canonical boq_*
     fields so the saved JSONB never carries a stale alias (the seeded
     library mixes both conventions; normalizeMasterSpecifications reads
     boq_* first, then description_*). */
  clean.description_en = clean.boq_description_en;
  clean.description_np = clean.boq_description_np;
  return clean;
};

/** Mandatory-field + duplicate-id validation for the add/edit drawer. */
const validateDraft = (
  clean: MasterSpecification,
  isNew: boolean,
  existing: MasterSpecification[],
  ne: boolean,
): string | null => {
  if (!clean.spec_id) return ne ? "स्पेसिफिकेसन ID आवश्यक छ।" : "Specification ID is required.";
  if (!clean.clause_ref) return ne ? "खण्ड सन्दर्भ आवश्यक छ।" : "Clause Reference is required.";
  if (!clean.category) return ne ? "श्रेणी आवश्यक छ।" : "Category is required.";
  if (!clean.boq_description_en && !clean.boq_description_np)
    return ne ? "कम्तीमा एउटा विवरण (अङ्ग्रेजी वा नेपाली) आवश्यक छ।" : "At least one description (English or Nepali) is required.";
  if (!clean.measurement_rule) return ne ? "नापी नियम आवश्यक छ।" : "Measurement Rule is required.";
  if (!clean.quality_standards) return ne ? "गुणस्तर मापदण्डहरू आवश्यक छन्।" : "Quality Standards are required.";
  if (isNew) {
    const wanted = clean.spec_id.trim().toUpperCase();
    if (existing.some((s) => String(s.spec_id ?? "").trim().toUpperCase() === wanted))
      return ne
        ? `स्पेसिफिकेसन ID "${clean.spec_id}" पहिले नै छ। कृपया अद्वितीय ID छान्नुहोस्।`
        : `Specification ID "${clean.spec_id}" already exists. Please choose a unique ID.`;
  }
  return null;
};

export default function MasterSpecificationsManager({
  specifications,
  language = "ne",
  isAdmin,
  onRefetch,
  onSaved,
  loading = false,
  loadError = null,
}: Props) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const safeSpecs = useMemo(
    () => normalizeMasterSpecifications(specifications),
    [specifications],
  );
  const [search, setSearch] = useState("");
  const [authorityFilter, setAuthorityFilter] = useState<"ALL" | MasterSpecification["authority"]>("ALL");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<MasterSpecification | null>(null);
  const [viewing, setViewing] = useState<MasterSpecification | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeSpecs.filter((s) => {
      if (authorityFilter !== "ALL" && s.authority !== authorityFilter) return false;
      if (!q) return true;
      const hay = [
        s.spec_id,
        s.authority,
        s.clause_ref,
        s.category,
        ...(Array.isArray(s.mapped_norm_codes) ? s.mapped_norm_codes : []),
        s.boq_description_en,
        s.boq_description_np,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [safeSpecs, search, authorityFilter]);

  const persist = async (next: MasterSpecification[]) => {
    setSaving(true);
    const res = await saveMasterSpecifications(next);
    setSaving(false);
    if (!res.ok) {
      showError(L("मुख्य स्पेसिफिकेसनहरू सुरक्षित गर्न असफल भयो।", "Failed to save Master Specifications."));
      return false;
    }
    const normalized = normalizeMasterSpecifications(next);
    onSaved?.(normalized);
    try {
      await onRefetch?.();
    } catch {
      /* refetch is best-effort — the saved library is already in shared state */
    }
    showSuccess(L("मुख्य स्पेसिफिकेसनहरू सुरक्षित भयो।", "Master Specifications saved."));
    return true;
  };

  const openAdd = () => {
    if (!isAdmin) return;
    setIsNew(true);
    setFormError(null);
    setDraft({
      spec_id: nextCustomSpecId(safeSpecs),
      authority: "CUSTOM",
      clause_ref: "",
      category: "",
      boq_description_en: "",
      boq_description_np: "",
      measurement_rule: "",
      quality_standards: "",
      mapped_norm_codes: [],
      mappedText: "",
    });
  };

  const openEdit = (spec: MasterSpecification) => {
    if (!isAdmin) return;
    setIsNew(false);
    setFormError(null);
    setDraft(toDraft(spec));
  };

  const handleSave = async () => {
    if (!draft || !isAdmin) return;
    const clean = fromDraft(draft);
    const error = validateDraft(clean, isNew, safeSpecs, ne);
    if (error) {
      setFormError(error);
      showError(error);
      return;
    }
    setFormError(null);
    const next = isNew
      ? [...safeSpecs, clean]
      : safeSpecs.map((s) => (s.spec_id === clean.spec_id ? clean : s));
    const ok = await persist(next);
    if (ok) {
      setDraft(null);
      setIsNew(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete || !isAdmin) return;
    const target = pendingDelete;
    setPendingDelete(null);
    /* Delete only the selected specification — project workspace_state and
       live norms are never touched here. */
    await persist(safeSpecs.filter((s) => s.spec_id !== target.spec_id));
  };

  const setField = (patch: Partial<Draft>) =>
    setDraft((d) => (d ? { ...d, ...patch } : d));

  return (
    <section className="master-specs print:hidden" aria-label={L("मुख्य स्पेसिफिकेसनहरू", "Master Specifications")}>
      <div className="master-specs-head">
        <div>
          <span className="section-eyebrow">{L("मुख्य स्पेसिफिकेसन पुस्तकालय", "MASTER SPECIFICATIONS LIBRARY")}</span>
          <h3>{L("मुख्य स्पेसिफिकेसनहरू", "Master Specifications")}</h3>
          <p>
            {L(
              "BOQ विवरणहरू, नापी नियमहरू र गुणस्तर मापदण्डहरू उत्पादन गर्न प्रयोग हुने केन्द्रीय प्राविधिक सन्दर्भ खण्डहरू (DOR / DWRI / DUDBC / CUSTOM)।",
              "Central technical reference clauses (DOR / DWRI / DUDBC / CUSTOM) used to generate BoQ descriptions, measurement rules and quality standards.",
            )}
          </p>
        </div>
        {isAdmin && (
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Plus size={15} /> {L("+ स्पेसिफिकेसन खण्ड थप्नुहोस्", "+ Add Specification Clause")}
          </button>
        )}
      </div>

      {loadError && (
        <p className="master-specs-error" role="alert">
          {L(
            `क्लाउडबाट मुख्य स्पेसिफिकेसनहरू लोड गर्न सकिएन (${loadError})। अन्तिम लोड गरिएको पुस्तकालय देखाइँदैछ — पुनः प्रयास गर्न सेटिङहरू पुनः खोल्नुहोस्।`,
            `Could not load Master Specifications from the cloud (${loadError}). Showing the last loaded library — please reopen Settings to retry.`,
          )}
        </p>
      )}

      <div className="master-specs-tools">
        <div className="norms-filters" role="group" aria-label={L("निकाय फिल्टर", "Authority filter")}>
          {((["ALL", "DOR", "DWRI", "DUDBC", "CUSTOM"] as const)).map((a) => (
            <button
              key={a}
              type="button"
              className={authorityFilter === a ? "active" : ""}
              onClick={() => setAuthorityFilter(a)}
            >
              {a === "ALL" ? L("सबै", "All") : a}
            </button>
          ))}
        </div>
        <label className="norm-search master-specs-search">
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={L("स्पेसिफिकेसन ID, खण्ड, श्रेणी, नर्म्स कोड वा विवरण खोज्नुहोस्…", "Search Spec ID, clause, category, norm code or description…")}
            aria-label={L("मुख्य स्पेसिफिकेसनहरू खोज्नुहोस्", "Search master specifications")}
          />
        </label>
        <span className="norms-count-badge">
          {filtered.length} / {safeSpecs.length} {L("स्पेसिफिकेसनहरू", "specs")}
        </span>
      </div>

      {loading && !safeSpecs.length ? (
        <p className="master-specs-empty" role="status">
          {L("मुख्य स्पेसिफिकेसनहरू लोड हुँदैछ…", "Loading Master Specifications…")}
        </p>
      ) : !safeSpecs.length ? (
        <p className="master-specs-empty">
          {L(
            "कुनै मुख्य स्पेसिफिकेसनहरू उपलब्ध छैनन्। प्राविधिक सन्दर्भ पुस्तकालय बनाउन पहिलो स्पेसिफिकेसन खण्ड थप्नुहोस्।",
            "No Master Specifications available. Add your first specification clause to build the technical reference library.",
          )}
        </p>
      ) : (
        <div className="w-full max-w-full overflow-x-auto border border-slate-200 rounded-xl">
          <table className="report-table norms-table master-specs-table min-w-max">
            <thead>
              <tr>
                <th>{L("स्पेसिफिकेसन ID", "Spec ID")}</th>
                <th>{L("निकाय", "Authority")}</th>
                <th>{L("खण्ड", "Clause")}</th>
                <th>{L("श्रेणी", "Category")}</th>
                <th>{L("लिङ्क गरिएका नर्म्स कोडहरू", "Mapped Norm Codes")}</th>
                <th>{L("विवरण", "Description")}</th>
                <th className="print:hidden">{L("कार्य", "Action")}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.spec_id}>
                  <td className="norm-code">
                    <button
                      type="button"
                      className="master-spec-id-link"
                      onClick={() => setViewing(s)}
                      title={L(`हेर्नुहोस् ${s.spec_id}`, `View ${s.spec_id}`)}
                    >
                      {s.spec_id}
                    </button>
                  </td>
                  <td>
                    <span className="master-spec-auth">{s.authority}</span>
                  </td>
                  <td>{s.clause_ref || "—"}</td>
                  <td>{s.category}</td>
                  <td>
                    {(Array.isArray(s.mapped_norm_codes) ? s.mapped_norm_codes : []).length ? (
                      <div className="master-spec-codes">
                        {(s.mapped_norm_codes ?? []).map((c) => (
                          <span key={c} className="norm-dor-badge">
                            {c}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="muted-cell">—</span>
                    )}
                  </td>
                  <td>
                    <span className="master-spec-desc" title={s.boq_description_en}>
                      {s.boq_description_en || "—"}
                    </span>
                  </td>
                  <td className="print:hidden">
                    <div className="norm-actions">
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => setViewing(s)}
                      >
                        <Eye size={13} /> {L("हेर्नुहोस्", "View")}
                      </button>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            className="btn btn-outline"
                            onClick={() => openEdit(s)}
                          >
                            <Pencil size={13} /> {L("सम्पादन", "Edit")}
                          </button>
                          <button
                            type="button"
                            className="icon-btn delete"
                            title={L("स्पेसिफिकेसन मेटाउनुहोस्", "Delete specification")}
                            aria-label={L(`मेटाउनुहोस् ${s.spec_id}`, `Delete ${s.spec_id}`)}
                            onClick={() => setPendingDelete(s)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={7} className="muted-cell">
                    {L("यो खोजीसँग कुनै स्पेसिफिकेसनहरू मिल्दैनन्।", "No specifications match this search.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {viewing && (
        <div
          className="modal-backdrop norm-editor-backdrop norm-drawer-backdrop print:hidden"
          onClick={() => setViewing(null)}
        >
          <div className="modal norm-editor-modal norm-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head norm-drawer-head">
              <div>
                <span className="section-eyebrow">{L("मुख्य स्पेसिफिकेसन", "MASTER SPECIFICATION")}</span>
                <h3>{viewing.spec_id}</h3>
                <p>
                  {viewing.authority} · {viewing.clause_ref || "—"} · {viewing.category}
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setViewing(null)}
                aria-label={L("बन्द गर्नुहोस्", "Close")}
              >
                <X size={18} />
              </button>
            </div>
            <div className="norm-drawer-body master-spec-view">
              <div className="master-spec-view-row">
                <span>{L("लिङ्क गरिएका नर्म्स कोडहरू", "Mapped Norm Codes")}</span>
                <p>
                  {(Array.isArray(viewing.mapped_norm_codes) ? viewing.mapped_norm_codes : []).length
                    ? (viewing.mapped_norm_codes ?? []).join(", ")
                    : "—"}
                </p>
              </div>
              <div className="master-spec-view-row">
                <span>{L("BOQ विवरण (अङ्ग्रेजी)", "BOQ Description (English)")}</span>
                <p>{viewing.boq_description_en || "—"}</p>
              </div>
              <div className="master-spec-view-row">
                <span>{L("BOQ विवरण (नेपाली)", "BOQ Description (Nepali)")}</span>
                <p>{viewing.boq_description_np || "—"}</p>
              </div>
              <div className="master-spec-view-row">
                <span>{L("नापी नियम", "Measurement Rule")}</span>
                <p>{viewing.measurement_rule || "—"}</p>
              </div>
              <div className="master-spec-view-row">
                <span>{L("गुणस्तर मापदण्डहरू", "Quality Standards")}</span>
                <p>{viewing.quality_standards || "—"}</p>
              </div>
            </div>
            <div className="modal-actions norm-drawer-foot">
              <button type="button" className="btn btn-outline" onClick={() => setViewing(null)}>
                {L("बन्द गर्नुहोस्", "Close")}
              </button>
              {isAdmin && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const spec = viewing;
                    setViewing(null);
                    openEdit(spec);
                  }}
                >
                  <Pencil size={13} /> {L("स्पेसिफिकेसन सम्पादन गर्नुहोस्", "Edit Specification")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {draft && isAdmin && (
        <div
          className="modal-backdrop norm-editor-backdrop norm-drawer-backdrop print:hidden"
          onClick={() => setDraft(null)}
        >
          <div className="modal norm-editor-modal norm-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head norm-drawer-head">
              <div>
                <span className="section-eyebrow">{L("मुख्य स्पेसिफिकेसन", "MASTER SPECIFICATION")}</span>
                <h3>{isNew ? L("स्पेसिफिकेसन खण्ड थप्नुहोस्", "Add Specification Clause") : L(`सम्पादन ${draft.spec_id}`, `Edit ${draft.spec_id}`)}</h3>
                <p>{draft.spec_id}</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDraft(null)}
                aria-label={L("बन्द गर्नुहोस्", "Close")}
              >
                <X size={18} />
              </button>
            </div>
            <div className="norm-drawer-body">
              {formError && (
                <p className="master-specs-error" role="alert">
                  {formError}
                </p>
              )}
              <div className="norm-form-grid master-spec-form-grid">
                <label className="field">
                  <span>{L("स्पेसिफिकेसन ID", "Spec ID")}</span>
                  {isNew ? (
                    <input
                      value={draft.spec_id}
                      onChange={(e) => setField({ spec_id: e.target.value })}
                      placeholder={L("उदा. CUSTOM-001", "e.g. CUSTOM-001")}
                      aria-label={L("स्पेसिफिकेसन ID", "Spec ID")}
                    />
                  ) : (
                    <input value={draft.spec_id} readOnly aria-label={L("स्पेसिफिकेसन ID", "Spec ID")} />
                  )}
                </label>
                <label className="field">
                  <span>{L("निकाय", "Authority")}</span>
                  <select
                    value={draft.authority}
                    onChange={(e) =>
                      setField({ authority: e.target.value as MasterSpecification["authority"] })
                    }
                  >
                    {AUTHORITIES.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>{L("खण्ड सन्दर्भ *", "Clause Reference *")}</span>
                  <input
                    value={draft.clause_ref}
                    onChange={(e) => setField({ clause_ref: e.target.value })}
                    placeholder={L("उदा. DoR खण्ड ३१११", "e.g. DoR Cl. 3111")}
                  />
                </label>
                <label className="field">
                  <span>{L("श्रेणी *", "Category *")}</span>
                  <input
                    value={draft.category}
                    onChange={(e) => setField({ category: e.target.value })}
                    placeholder={L("उदा. सुक्खा ढुङ्गा सोलिङ", "e.g. Dry Stone Soling")}
                  />
                </label>
                <label className="field norm-work-field">
                  <span>{L("लिङ्क गरिएका नर्म्स कोडहरू (अल्पविरामले छुट्याइएको)", "Mapped Norm Codes (comma-separated)")}</span>
                  <input
                    value={draft.mappedText}
                    onChange={(e) => setField({ mappedText: e.target.value })}
                    placeholder={L("उदा. DSS-01, DSS-02", "e.g. DSS-01, DSS-02")}
                  />
                </label>
                <label className="field norm-work-field">
                  <span>{L("BOQ विवरण (अङ्ग्रेजी) *", "BOQ Description (English) *")}</span>
                  <textarea
                    rows={5}
                    value={draft.boq_description_en}
                    onChange={(e) => setField({ boq_description_en: e.target.value })}
                    placeholder={L("अङ्ग्रेजी BOQ विवरण टेम्प्लेट…", "English BOQ description template…")}
                  />
                </label>
                <label className="field norm-work-field">
                  <span>{L("BOQ विवरण (नेपाली)", "BOQ Description (Nepali)")}</span>
                  <textarea
                    rows={5}
                    value={draft.boq_description_np}
                    onChange={(e) => setField({ boq_description_np: e.target.value })}
                    placeholder={L("नेपाली BOQ विवरण टेम्प्लेट…", "Nepali BOQ description template…")}
                  />
                </label>
                <label className="field norm-work-field">
                  <span>{L("नापी नियम *", "Measurement Rule *")}</span>
                  <textarea
                    rows={3}
                    value={draft.measurement_rule}
                    onChange={(e) => setField({ measurement_rule: e.target.value })}
                  />
                </label>
                <label className="field norm-work-field">
                  <span>{L("गुणस्तर मापदण्डहरू *", "Quality Standards *")}</span>
                  <textarea
                    rows={3}
                    value={draft.quality_standards}
                    onChange={(e) => setField({ quality_standards: e.target.value })}
                  />
                </label>
              </div>
            </div>
            <div className="modal-actions norm-drawer-foot">
              <button type="button" className="btn btn-outline" onClick={() => setDraft(null)}>
                {L("रद्द गर्नुहोस्", "Cancel")}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={() => void handleSave()}
              >
                {saving ? L("सुरक्षित हुँदैछ…", "Saving…") : L("स्पेसिफिकेसन सुरक्षित गर्नुहोस्", "Save Specification")}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingDelete && isAdmin && (
        <div
          className="modal-backdrop print:hidden"
          onClick={() => setPendingDelete(null)}
        >
          <div className="modal gov-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head gov-modal-head">
              <div>
                <span className="section-eyebrow gov-eyebrow">{L("स्पेसिफिकेसन मेटाउनुहोस्", "DELETE SPECIFICATION")}</span>
                <h3>{L(`${pendingDelete.spec_id} मेटाउने?`, `Delete ${pendingDelete.spec_id}?`)}</h3>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPendingDelete(null)}
                aria-label={L("बन्द गर्नुहोस्", "Close")}
              >
                <X size={18} />
              </button>
            </div>
            <p className="master-spec-delete-msg">{ne ? DELETE_MESSAGE_NE : DELETE_MESSAGE_EN}</p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setPendingDelete(null)}
              >
                {L("रद्द गर्नुहोस्", "Cancel")}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={() => void handleDelete()}
              >
                <Trash2 size={14} /> {saving ? L("मेटाउँदैछ…", "Deleting…") : L("स्पेसिफिकेसन मेटाउनुहोस्", "Delete Specification")}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
