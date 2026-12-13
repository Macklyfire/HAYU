import { useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import {
  nextCustomSpecId,
  normalizeMasterSpecifications,
  type MasterSpecification,
} from "@/types/masterSpecification";
import { saveMasterSpecifications } from "@/lib/cloudSync";
import { showError, showSuccess } from "@/utils/toast";
import "./MasterSpecificationsManager.css";

/* ------------------------------------------------------------------ */
/* Master Specifications library (Settings → Rates & Norms sub-tab)    */
/*                                                                     */
/* All roles can view/search. Only an active engineer_admin sees the   */
/* Add / Edit / Delete controls (hidden entirely for other roles —     */
/* Supabase RLS + the merge_master_settings RPC remain authoritative). */
/* Saves write ONLY master_settings.specifications via                 */
/* saveMasterSpecifications(); the full row is never sent. After a     */
/* successful save the library is refetched through the existing       */
/* master-settings loader (onRefetch) and normalized into shared state.*/
/* ------------------------------------------------------------------ */

const AUTHORITIES: MasterSpecification["authority"][] = ["DOR", "DWRI", "DUDBC", "CUSTOM"];
const DELETE_MESSAGE =
  "Deleting this Master Specification may affect linked project norms. Any linked norms will fall back to automatic specification generation. Existing manually edited project descriptions will remain unchanged. Do you want to continue?";

type Draft = MasterSpecification & { mappedText: string };

type Props = {
  specifications: MasterSpecification[];
  /** True only for an active engineer_admin (existing profile state). */
  isAdmin: boolean;
  /** Refetch master_settings via the existing loader after a save. */
  onRefetch?: () => Promise<void> | void;
  /** Push the freshly saved library into the existing shared state. */
  onSaved?: (specs: MasterSpecification[]) => void;
};

const toDraft = (spec: MasterSpecification): Draft => ({
  ...spec,
  mappedText: (Array.isArray(spec.mapped_norm_codes) ? spec.mapped_norm_codes : []).join(", "),
});

const fromDraft = (draft: Draft): MasterSpecification => {
  const { mappedText, ...rest } = draft;
  return {
    ...rest,
    mapped_norm_codes: mappedText
      .split(",")
      .map((c) => c.trim())
      .filter((c) => c !== ""),
  };
};

export default function MasterSpecificationsManager({
  specifications,
  isAdmin,
  onRefetch,
  onSaved,
}: Props) {
  const safeSpecs = useMemo(
    () => normalizeMasterSpecifications(specifications),
    [specifications],
  );
  const [search, setSearch] = useState("");
  const [authorityFilter, setAuthorityFilter] = useState<"ALL" | MasterSpecification["authority"]>("ALL");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<MasterSpecification | null>(null);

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
      showError(res.error || "Failed to save Master Specifications.");
      return false;
    }
    const normalized = normalizeMasterSpecifications(next);
    onSaved?.(normalized);
    try {
      await onRefetch?.();
    } catch {
      /* refetch is best-effort — the saved library is already in shared state */
    }
    showSuccess("Master Specifications saved.");
    return true;
  };

  const openAdd = () => {
    if (!isAdmin) return;
    setIsNew(true);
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
    setDraft(toDraft(spec));
  };

  const handleSave = async () => {
    if (!draft || !isAdmin) return;
    const clean = fromDraft({
      ...draft,
      clause_ref: draft.clause_ref.trim(),
      category: draft.category.trim(),
      boq_description_en: draft.boq_description_en.trim(),
      boq_description_np: draft.boq_description_np.trim(),
      measurement_rule: draft.measurement_rule.trim(),
      quality_standards: draft.quality_standards.trim(),
    });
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
    <section className="master-specs print:hidden" aria-label="Master Specifications">
      <div className="master-specs-head">
        <div>
          <span className="section-eyebrow">MASTER SPECIFICATIONS LIBRARY</span>
          <h3>Master Specifications</h3>
          <p>
            Central technical reference clauses (DOR / DWRI / DUDBC / CUSTOM) used to
            generate BoQ descriptions, measurement rules and quality standards.
          </p>
        </div>
        {isAdmin && (
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Plus size={15} /> + Add Specification Clause
          </button>
        )}
      </div>

      <div className="master-specs-tools">
        <div className="norms-filters" role="group" aria-label="Authority filter">
          {(["ALL", ...AUTHORITIES] as const).map((a) => (
            <button
              key={a}
              type="button"
              className={authorityFilter === a ? "active" : ""}
              onClick={() => setAuthorityFilter(a)}
            >
              {a === "ALL" ? "All" : a}
            </button>
          ))}
        </div>
        <label className="norm-search master-specs-search">
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Spec ID, clause, category, norm code or description…"
            aria-label="Search master specifications"
          />
        </label>
        <span className="norms-count-badge">
          {filtered.length} / {safeSpecs.length} specs
        </span>
      </div>

      {!safeSpecs.length ? (
        <p className="master-specs-empty">
          No Master Specifications available. Add your first specification clause to build
          the technical reference library.
        </p>
      ) : (
        <div className="table-wrap norms-table-wrap master-specs-table-wrap">
          <table className="report-table norms-table master-specs-table">
            <thead>
              <tr>
                <th>Spec ID</th>
                <th>Authority</th>
                <th>Clause</th>
                <th>Category</th>
                <th>Mapped Norm Codes</th>
                <th>Description</th>
                {isAdmin && <th className="print:hidden">Action</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.spec_id}>
                  <td className="norm-code">{s.spec_id}</td>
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
                  {isAdmin && (
                    <td className="print:hidden">
                      <div className="norm-actions">
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => openEdit(s)}
                        >
                          <Pencil size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          className="icon-btn delete"
                          title="Delete specification"
                          aria-label={`Delete ${s.spec_id}`}
                          onClick={() => setPendingDelete(s)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="muted-cell">
                    No specifications match this search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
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
                <span className="section-eyebrow">MASTER SPECIFICATION</span>
                <h3>{isNew ? "Add Specification Clause" : `Edit ${draft.spec_id}`}</h3>
                <p>{draft.spec_id}</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDraft(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="norm-drawer-body">
              <div className="norm-form-grid master-spec-form-grid">
                <label className="field">
                  <span>Spec ID</span>
                  <input value={draft.spec_id} readOnly aria-label="Spec ID" />
                </label>
                <label className="field">
                  <span>Authority</span>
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
                  <span>Clause Reference</span>
                  <input
                    value={draft.clause_ref}
                    onChange={(e) => setField({ clause_ref: e.target.value })}
                    placeholder="e.g. DoR Cl. 3111"
                  />
                </label>
                <label className="field">
                  <span>Category</span>
                  <input
                    value={draft.category}
                    onChange={(e) => setField({ category: e.target.value })}
                    placeholder="e.g. Dry Stone Soling"
                  />
                </label>
                <label className="field norm-work-field">
                  <span>Mapped Norm Codes (comma-separated)</span>
                  <input
                    value={draft.mappedText}
                    onChange={(e) => setField({ mappedText: e.target.value })}
                    placeholder="e.g. DSS-01, DSS-02"
                  />
                </label>
                <label className="field norm-work-field">
                  <span>BOQ Description (English)</span>
                  <textarea
                    rows={5}
                    value={draft.boq_description_en}
                    onChange={(e) => setField({ boq_description_en: e.target.value })}
                    placeholder="English BOQ description template…"
                  />
                </label>
                <label className="field norm-work-field">
                  <span>BOQ Description (Nepali)</span>
                  <textarea
                    rows={5}
                    value={draft.boq_description_np}
                    onChange={(e) => setField({ boq_description_np: e.target.value })}
                    placeholder="नेपाली BOQ विवरण टेम्प्लेट…"
                  />
                </label>
                <label className="field norm-work-field">
                  <span>Measurement Rule</span>
                  <textarea
                    rows={3}
                    value={draft.measurement_rule}
                    onChange={(e) => setField({ measurement_rule: e.target.value })}
                  />
                </label>
                <label className="field norm-work-field">
                  <span>Quality Standards</span>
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
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={() => void handleSave()}
              >
                {saving ? "Saving…" : "Save Specification"}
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
                <span className="section-eyebrow gov-eyebrow">DELETE SPECIFICATION</span>
                <h3>Delete {pendingDelete.spec_id}?</h3>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPendingDelete(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <p className="master-spec-delete-msg">{DELETE_MESSAGE}</p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setPendingDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={() => void handleDelete()}
              >
                <Trash2 size={14} /> {saving ? "Deleting…" : "Delete Specification"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
