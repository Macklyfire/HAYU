import { useMemo, useState } from "react";
import {
  BadgeCheck,
  Check,
  Clock,
  Eye,
  Pencil,
  Plus,
  Send,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { formatNum, type Precision } from "@/lib/format";
import type { ExecutionMode } from "@/lib/estimate";
import { resolveResourceRate } from "@/lib/projects";
import {
  pendingNormResources,
  pendingNormToNormItem,
  type PendingNorm,
  type PendingNormCategory,
  type PendingNormResource,
} from "@/lib/norms-types";
import type { MasterSpecification } from "@/types/masterSpecification";
import "./PendingNormsPanel.css";

/* ------------------------------------------------------------------ */
/* Custom Norm Proposal & Admin Verification                           */
/*                                                                     */
/* - sub_engineer: "+ Propose New Norm" form (pick existing master     */
/*   rates + coefficients) → "Submit for Admin Verification" appends   */
/*   to master_settings.norms.pending_norms via RPC. "My Proposed      */
/*   Norms" shows Pending Verification / Rejected (+ remark).          */
/* - engineer_admin: "Pending Norms Verification" panel — inspect,     */
/*   edit coefficients, Approve & Make Live / Reject with remark.      */
/* - cao: read-only (no propose, no approve) — panel hidden.           */
/* Bilingual: pure Nepali for user_committee, pure English for         */
/* contract (mirrors NormsManager). Print: panels are print:hidden.    */
/* ------------------------------------------------------------------ */

export type PendingNormResourceOption = {
  key: string;
  label: string;
  unit: string;
  category: "manpower" | "material" | "equipment";
  rate?: number;
};

type DraftLine = { resourceCode: string; coefficient: number };

const CATEGORIES: PendingNormCategory[] = ["DWRI", "DOR", "DUDBC", "Custom"];
const UNITS = ["Cum", "Sqm", "Tonne", "Rm", "No", "Kg", "Ltr", "Set", "Hour"];

const emptyDraft = () => ({
  norm_code: "",
  category: "Custom" as PendingNormCategory,
  description: "",
  unit: "Cum",
  base_quantity: 1,
  linked_spec_id: "",
  manpower: [] as DraftLine[],
  materials: [] as DraftLine[],
  equipment: [] as DraftLine[],
});

type Props = {
  /** All pending norms (master_settings.norms.pending_norms). */
  pendingNorms: PendingNorm[];
  /** Current user id — "My Proposed Norms" filters by proposed_by.id. */
  currentUserId: string | null;
  currentUserName: string;
  /** App role: subeng | engineer | cao. */
  role: "subeng" | "engineer" | "cao" | null;
  /** Existing master rate items the proposer can pick from. */
  resourceOptions: PendingNormResourceOption[];
  /** Master Specifications library — optional link dropdown source. */
  masterSpecifications?: MasterSpecification[];
  rates: Record<string, number>;
  precision?: Precision;
  executionMode?: ExecutionMode;
  /** Submit a new proposal (RPC append to pending_norms). */
  onPropose: (norm: PendingNorm) => Promise<boolean>;
  /** Approve & make live (engineer_admin only). */
  onApprove: (norm: PendingNorm) => Promise<boolean>;
  /** Reject with optional remark (engineer_admin only). */
  onReject: (normId: string, remark?: string) => Promise<boolean>;
  /** Use one of my own pending norms locally in the active project. */
  onUseLocally?: (norm: PendingNorm) => void;
};

export default function PendingNormsPanel({
  pendingNorms,
  currentUserId,
  currentUserName,
  role,
  resourceOptions,
  masterSpecifications,
  rates,
  precision = 2,
  executionMode = "contract",
  onPropose,
  onApprove,
  onReject,
  onUseLocally,
}: Props) {
  const ne = executionMode === "user_committee";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const fmt = (n: number) => formatNum(n, precision);

  const isSubEngineer = role === "subeng";
  const isAdmin = role === "engineer";
  const isCao = role === "cao";

  const safePending = useMemo(
    () => (Array.isArray(pendingNorms) ? pendingNorms : []),
    [pendingNorms],
  );
  const pendingList = useMemo(
    () => safePending.filter((n) => n.status === "pending"),
    [safePending],
  );
  const myNorms = useMemo(
    () =>
      currentUserId
        ? safePending.filter((n) => n.proposed_by?.id === currentUserId)
        : [],
    [safePending, currentUserId],
  );

  const optionByKey = useMemo(() => {
    const m = new Map<string, PendingNormResourceOption>();
    resourceOptions.forEach((o) => m.set(o.key, o));
    return m;
  }, [resourceOptions]);

  const unitRateOf = (norm: PendingNorm): number => {
    const resources = pendingNormResources(norm);
    const base = Number(norm.base_quantity) > 0 ? Number(norm.base_quantity) : 1;
    return (
      Object.entries(resources).reduce(
        (sum, [key, coefficient]) =>
          sum + (Number(coefficient) || 0) * (resolveResourceRate(key, rates) ?? 0),
        0,
      ) / base
    );
  };

  /* ---------------- Propose form state ---------------- */
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [addPick, setAddPick] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const draftLines = (group: "manpower" | "materials" | "equipment"): DraftLine[] =>
    draft[group];

  const setLines = (group: "manpower" | "materials" | "equipment", lines: DraftLine[]) =>
    setDraft((d) => ({ ...d, [group]: lines }));

  const addLine = (group: "manpower" | "materials" | "equipment") => {
    const key = addPick[group];
    if (!key) return;
    if (draft[group].some((l) => l.resourceCode === key)) return;
    setLines(group, [...draft[group], { resourceCode: key, coefficient: 0 }]);
    setAddPick((p) => ({ ...p, [group]: "" }));
  };

  const updateLine = (
    group: "manpower" | "materials" | "equipment",
    resourceCode: string,
    coefficient: number,
  ) =>
    setLines(
      group,
      draft[group].map((l) =>
        l.resourceCode === resourceCode ? { ...l, coefficient } : l,
      ),
    );

  const removeLine = (group: "manpower" | "materials" | "equipment", resourceCode: string) =>
    setLines(group, draft[group].filter((l) => l.resourceCode !== resourceCode));

  const toResources = (lines: DraftLine[]): PendingNormResource[] =>
    lines
      .filter((l) => l.resourceCode && Number(l.coefficient) > 0)
      .map((l) => {
        const opt = optionByKey.get(l.resourceCode);
        return {
          resourceCode: l.resourceCode,
          nameEn: opt?.label ?? l.resourceCode,
          nameNp: opt?.label ?? l.resourceCode,
          unit: opt?.unit ?? "",
          coefficient: Number(l.coefficient) || 0,
        };
      });

  const draftUnitRate = useMemo(() => {
    const base = Number(draft.base_quantity) > 0 ? Number(draft.base_quantity) : 1;
    const sum = (["manpower", "materials", "equipment"] as const).reduce(
      (acc, group) =>
        acc +
        draft[group].reduce(
          (s, l) =>
            s + (Number(l.coefficient) || 0) * (resolveResourceRate(l.resourceCode, rates) ?? 0),
          0,
        ),
      0,
    );
    return sum / base;
  }, [draft, rates]);

  const submitProposal = async () => {
    setFormError("");
    const description = draft.description.trim();
    if (!description) {
      setFormError(L("कामको विवरण आवश्यक छ।", "Work description is required."));
      return;
    }
    const manpower = toResources(draft.manpower);
    const materials = toResources(draft.materials);
    const equipment = toResources(draft.equipment);
    if (!manpower.length && !materials.length && !equipment.length) {
      setFormError(
        L(
          "कम्तीमा एउटा स्रोत (जनशक्ति / सामग्री / उपकरण) गुणांकसहित थप्नुहोस्।",
          "Add at least one resource (manpower / materials / equipment) with a coefficient.",
        ),
      );
      return;
    }
    const norm: PendingNorm = {
      id: `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      norm_code: draft.norm_code.trim(),
      category: draft.category,
      description,
      unit: draft.unit,
      base_quantity: Number(draft.base_quantity) > 0 ? Number(draft.base_quantity) : 1,
      manpower,
      materials,
      equipment,
      proposed_by: { id: currentUserId ?? "", full_name: currentUserName },
      proposed_at: new Date().toISOString(),
      status: "pending",
      /* Optional Master Specification link — left undefined when nothing
         is selected so the pending_norms shape stays backwards compatible. */
      ...(draft.linked_spec_id.trim() ? { linked_spec_id: draft.linked_spec_id.trim() } : {}),
    };
    setSubmitting(true);
    const ok = await onPropose(norm);
    setSubmitting(false);
    if (ok) {
      setDraft(emptyDraft());
      setFormOpen(false);
    } else {
      setFormError(
        L(
          "प्रस्ताव पठाउन असफल भयो — कृपया पुनः प्रयास गर्नुहोस्।",
          "Failed to submit the proposal — please try again.",
        ),
      );
    }
  };

  /* ---------------- Admin review state ---------------- */
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [reviewDraft, setReviewDraft] = useState<PendingNorm | null>(null);
  const [rejectRemark, setRejectRemark] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const openReview = (norm: PendingNorm) => {
    setReviewId(norm.id);
    setReviewDraft(JSON.parse(JSON.stringify(norm)) as PendingNorm);
    setRejectRemark("");
  };
  const closeReview = () => {
    setReviewId(null);
    setReviewDraft(null);
    setRejectRemark("");
  };

  const reviewLine = (
    group: "manpower" | "materials" | "equipment",
    resourceCode: string,
    coefficient: number,
  ) => {
    if (!reviewDraft) return;
    setReviewDraft({
      ...reviewDraft,
      [group]: reviewDraft[group].map((r) =>
        r.resourceCode === resourceCode ? { ...r, coefficient } : r,
      ),
    });
  };

  const handleApprove = async () => {
    if (!reviewDraft) return;
    setBusyId(reviewDraft.id);
    const ok = await onApprove(reviewDraft);
    setBusyId(null);
    if (ok) closeReview();
  };

  const handleReject = async () => {
    if (!reviewDraft) return;
    setBusyId(reviewDraft.id);
    const ok = await onReject(reviewDraft.id, rejectRemark.trim() || undefined);
    setBusyId(null);
    if (ok) closeReview();
  };

  /* ---------------- Render helpers ---------------- */
  const groupLabel = (group: "manpower" | "materials" | "equipment") =>
    group === "manpower"
      ? L("जनशक्ति", "Manpower")
      : group === "materials"
        ? L("सामग्री", "Materials")
        : L("उपकरण", "Equipment");

  const renderResourceRows = (
    norm: PendingNorm,
    editable: boolean,
    onChange?: (
      group: "manpower" | "materials" | "equipment",
      resourceCode: string,
      coefficient: number,
    ) => void,
  ) =>
    (["manpower", "materials", "equipment"] as const).map((group) => {
      const rows = norm[group];
      if (!rows.length) return null;
      return (
        <div key={group} className="pn-group">
          <h5>
            {groupLabel(group)} <span className="pn-group-count">{rows.length}</span>
          </h5>
          <div className="pn-lines">
            {rows.map((r) => {
              const rate = resolveResourceRate(r.resourceCode, rates);
              return (
                <div className="pn-line" key={`${group}-${r.resourceCode}`}>
                  <div className="pn-line-name">
                    <b>{r.nameEn || r.resourceCode}</b>
                    <small>
                      {r.resourceCode}
                      {r.unit ? ` · ${r.unit}` : ""}
                    </small>
                  </div>
                  {editable && onChange ? (
                    <label className="pn-line-coeff">
                      <span>{L("प्रति एकाइ", "Per unit")}</span>
                      <input
                        type="text" inputMode="decimal"
                        min="0"
                        step="any"
                        value={r.coefficient || ""}
                        placeholder="—"
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) =>
                          onChange(group, r.resourceCode, Number(e.target.value) || 0)
                        }
                        aria-label={`${r.nameEn} coefficient`}
                      />
                    </label>
                  ) : (
                    <span className="pn-line-qty">{fmt(r.coefficient)}</span>
                  )}
                  <span className="pn-line-amt">
                    {rate === undefined
                      ? L("दर म्याप छैन", "No rate mapped")
                      : `${L("रु.", "NRs.")} ${fmt((r.coefficient * rate) / (Number(norm.base_quantity) > 0 ? Number(norm.base_quantity) : 1))}`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    });

  const statusBadge = (norm: PendingNorm) =>
    norm.status === "pending" ? (
      <span className="pn-badge pn-badge-pending">
        <Clock size={12} /> {L("प्रमाणीकरण बाँकी", "Pending Verification")}
      </span>
    ) : (
      <span className="pn-badge pn-badge-rejected">
        <XCircle size={12} /> {L("अस्वीकृत", "Rejected")}
      </span>
    );

  const metaLine = (norm: PendingNorm) => (
    <div className="pn-meta">
      <span>
        <b>{L("वर्ग", "Category")}:</b> {norm.category}
      </span>
      <span>
        <b>{L("कोड", "Code")}:</b> {norm.norm_code || "—"}
      </span>
      <span>
        <b>{L("एकाइ", "Unit")}:</b> {norm.unit}
      </span>
      <span>
        <b>{L("आधार परिमाण", "Base Qty")}:</b> {fmt(Number(norm.base_quantity) || 1)}
      </span>
      {norm.linked_spec_id && (
        <span>
          <b>{L("स्पेसिफिकेसन", "Spec")}:</b> {norm.linked_spec_id}
        </span>
      )}
      <span>
        <b>{L("प्रस्तावक", "Proposed by")}:</b> {norm.proposed_by?.full_name || "—"}
      </span>
      {norm.proposed_at && (
        <span>
          <b>{L("मिति", "Date")}:</b> {norm.proposed_at.slice(0, 10)}
        </span>
      )}
    </div>
  );

  /* CAO is strictly read-only here — no propose, no approve, no panel. */
  if (isCao) return null;
  if (!isSubEngineer && !isAdmin) return null;

  return (
    <section className="pn-panel print:hidden" aria-label={L("प्रस्तावित नर्म्स", "Proposed Norms")}>
      {/* ---------- Sub-Engineer: propose + my list ---------- */}
      {isSubEngineer && (
        <>
          <div className="pn-head">
            <div>
              <span className="section-eyebrow">{L("अनुकूलित नर्म्स प्रस्ताव", "CUSTOM NORM PROPOSAL")}</span>
              <h3>{L("मेरा प्रस्तावित नर्म्स", "My Proposed Norms")}</h3>
              <p>
                {L(
                  "नयाँ नर्म्स प्रस्ताव गर्नुहोस् — इन्जिनियर (प्रशासक) ले प्रमाणीकरण गरेपछि मात्र सबैका लागि लाइभ हुन्छ। स्वीकृत नभएसम्म तपाईं आफ्नो प्रस्तावित नर्म्स आफ्नो योजनामा प्रयोग गर्न सक्नुहुन्छ।",
                  "Propose a new norm — it goes live for everyone only after Engineer (Admin) verification. Until then you can use your own proposed norm in your project.",
                )}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary pn-propose-btn"
              onClick={() => {
                setFormOpen((v) => !v);
                setFormError("");
              }}
            >
              <Plus size={15} /> {L("+ नयाँ नर्म्स प्रस्ताव गर्नुहोस्", "+ Propose New Norm")}
            </button>
          </div>

          {formOpen && (
            <div className="pn-form">
              <div className="pn-form-grid">
                <label className="field">
                  <span>{L("नर्म्स कोड", "Norm Code")}</span>
                  <input
                    value={draft.norm_code}
                    onChange={(e) => setDraft({ ...draft, norm_code: e.target.value })}
                    placeholder="e.g. CUSTOM-1 / 20.2(C)"
                  />
                </label>
                <label className="field">
                  <span>{L("वर्ग", "Category")}</span>
                  <select
                    value={draft.category}
                    onChange={(e) =>
                      setDraft({ ...draft, category: e.target.value as PendingNormCategory })
                    }
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field pn-form-wide">
                  <span>{L("कामको विवरण", "Work Description")}</span>
                  <input
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    placeholder={L("उदा. स्थानीय ढुङ्गा पिचिङ", "e.g. Local stone pitching")}
                  />
                </label>
                <label className="field">
                  <span>{L("एकाइ", "Unit")}</span>
                  <select
                    value={draft.unit}
                    onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>{L("आधार परिमाण", "Base Quantity")}</span>
                  <input
                    type="text" inputMode="decimal"
                    min="0"
                    step="any"
                    value={draft.base_quantity || ""}
                    placeholder="1"
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) =>
                      setDraft({ ...draft, base_quantity: Number(e.target.value) || 0 })
                    }
                  />
                </label>
                <label className="field pn-form-wide">
                  <span>{L("मास्टर स्पेसिफिकेसनसँग जोड्नुहोस् (वैकल्पिक)", "Link to Master Specification (optional)")}</span>
                  <select
                    value={draft.linked_spec_id}
                    onChange={(e) => setDraft({ ...draft, linked_spec_id: e.target.value })}
                    aria-label={L("मास्टर स्पेसिफिकेसनसँग जोड्नुहोस् (वैकल्पिक)", "Link to Master Specification (optional)")}
                  >
                    <option value="">{L("— कुनै स्पेसिफिकेसन छैन —", "— No specification —")}</option>
                    {(Array.isArray(masterSpecifications) ? masterSpecifications : []).map((s) => (
                      <option key={s.spec_id} value={s.spec_id}>
                        {s.spec_id} — {s.clause_ref} — {s.category}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {(["manpower", "materials", "equipment"] as const).map((group) => {
                const options = resourceOptions.filter(
                  (o) => o.category === group && !draft[group].some((l) => l.resourceCode === o.key),
                );
                return (
                  <div key={group} className="pn-form-group">
                    <div className="pn-form-group-head">
                      <h4>{groupLabel(group)}</h4>
                      <label className="pn-add-select">
                        <select
                          value={addPick[group] ?? ""}
                          onChange={(e) => setAddPick((p) => ({ ...p, [group]: e.target.value }))}
                          aria-label={`${groupLabel(group)} ${L("थप्नुहोस्", "add")}`}
                        >
                          <option value="">
                            {L("+ स्रोत थप्नुहोस्", "+ Add Resource")}
                          </option>
                          {options.map((o) => (
                            <option key={o.key} value={o.key}>
                              {o.label} — {L("रु.", "NRs.")} {fmt(o.rate ?? resolveResourceRate(o.key, rates) ?? 0)}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-outline pn-add-btn"
                          disabled={!addPick[group]}
                          onClick={() => addLine(group)}
                        >
                          <Plus size={14} /> {L("थप्नुहोस्", "Add")}
                        </button>
                      </label>
                    </div>
                    <div className="pn-lines">
                      {draftLines(group).map((line) => {
                        const opt = optionByKey.get(line.resourceCode);
                        const rate = resolveResourceRate(line.resourceCode, rates);
                        return (
                          <div className="pn-line" key={`${group}-${line.resourceCode}`}>
                            <div className="pn-line-name">
                              <b>{opt?.label ?? line.resourceCode}</b>
                              <small>
                                {line.resourceCode}
                                {opt?.unit ? ` · ${opt.unit}` : ""}
                              </small>
                            </div>
                            <label className="pn-line-coeff">
                              <span>{L("प्रति एकाइ", "Per unit")}</span>
                              <input
                                type="text" inputMode="decimal"
                                min="0"
                                step="any"
                                value={line.coefficient || ""}
                                placeholder="—"
                                onFocus={(e) => e.currentTarget.select()}
                                onChange={(e) =>
                                  updateLine(group, line.resourceCode, Number(e.target.value) || 0)
                                }
                                aria-label={`${opt?.label ?? line.resourceCode} coefficient`}
                              />
                            </label>
                            <span className="pn-line-amt">
                              {rate === undefined
                                ? L("दर म्याप छैन", "No rate mapped")
                                : `${L("रु.", "NRs.")} ${fmt((line.coefficient * rate) / (Number(draft.base_quantity) > 0 ? Number(draft.base_quantity) : 1))}`}
                            </span>
                            <button
                              type="button"
                              className="icon-btn delete"
                              title={L("हटाउनुहोस्", "Delete")}
                              aria-label={L("स्रोत हटाउनुहोस्", "Delete resource")}
                              onClick={() => removeLine(group, line.resourceCode)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        );
                      })}
                      {!draftLines(group).length && (
                        <p className="muted-cell">
                          {L("कुनै स्रोत छैन — माथिबाट थप्नुहोस्।", "No resources yet — add one above.")}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}

              <div className="pn-preview">
                <span>{L("गणना गरिएको एकाइ दर", "Calculated Unit Rate")}</span>
                <b>
                  {L("रु.", "NRs.")} {fmt(draftUnitRate)}
                </b>
              </div>
              {formError && (
                <p className="pn-error" role="alert">
                  {formError}
                </p>
              )}
              <div className="pn-form-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setFormOpen(false);
                    setFormError("");
                  }}
                >
                  {L("रद्द गर्नुहोस्", "Cancel")}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={submitting}
                  onClick={() => void submitProposal()}
                >
                  <Send size={15} />{" "}
                  {submitting
                    ? L("पठाउँदैछ…", "Submitting…")
                    : L("प्रमाणीकरणका लागि पठाउनुहोस्", "Submit for Admin Verification")}
                </button>
              </div>
            </div>
          )}

          <div className="pn-list">
            {myNorms.map((norm) => (
              <article key={norm.id} className="pn-card">
                <div className="pn-card-head">
                  <div>
                    <h4>{norm.description}</h4>
                    <small>
                      {norm.norm_code ? `${norm.norm_code} · ` : ""}
                      {norm.category} · {norm.unit}
                    </small>
                  </div>
                  {statusBadge(norm)}
                </div>
                {metaLine(norm)}
                {renderResourceRows(norm, false)}
                <div className="pn-card-foot">
                  <span className="pn-rate">
                    {L("एकाइ दर", "Unit Rate")} {L("रु.", "NRs.")} {fmt(unitRateOf(norm))}
                  </span>
                  {norm.status === "pending" && onUseLocally && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => onUseLocally(norm)}
                      title={L(
                        "यो प्रस्तावित नर्म्स हालको योजनामा प्रयोग गर्नुहोस्",
                        "Use this proposed norm in the active project",
                      )}
                    >
                      <Eye size={14} /> {L("योजनामा प्रयोग गर्नुहोस्", "Use in Project")}
                    </button>
                  )}
                </div>
                {norm.status === "rejected" && (
                  <p className="pn-reject-note">
                    <b>{L("अस्वीकृत कारण", "Rejection reason")}:</b>{" "}
                    {norm.rejection_remark?.trim()
                      ? norm.rejection_remark
                      : L("कारण दिइएको छैन।", "No reason given.")}
                    {norm.rejected_by?.full_name
                      ? ` — ${norm.rejected_by.full_name}`
                      : ""}
                  </p>
                )}
              </article>
            ))}
            {!myNorms.length && (
              <p className="muted-cell">
                {L(
                  "तपाईंले अहिलेसम्म कुनै नर्म्स प्रस्ताव गर्नुभएको छैन।",
                  "You have not proposed any norms yet.",
                )}
              </p>
            )}
          </div>
        </>
      )}

      {/* ---------- Engineer Admin: verification panel ---------- */}
      {isAdmin && (
        <>
          <div className="pn-head">
            <div>
              <span className="section-eyebrow">{L("प्रशासक प्रमाणीकरण", "ADMIN VERIFICATION")}</span>
              <h3>
                {L("नर्म्स प्रमाणीकरण बाँकी", "Pending Norms Verification")}{" "}
                <span className="pn-count-badge">{pendingList.length}</span>
              </h3>
              <p>
                {L(
                  "सब-इन्जिनियरले प्रस्ताव गरेका नर्म्स जाँच गर्नुहोस्, गुणांक सम्पादन गर्नुहोस्, र स्वीकृत गर्नुहोस् — स्वीकृत नर्म्स तुरुन्तै सबैका लागि लाइभ हुन्छन्।",
                  "Inspect norms proposed by Sub-Engineers, edit coefficients if needed, and approve — approved norms go live for everyone immediately.",
                )}
              </p>
            </div>
          </div>

          <div className="pn-list">
            {pendingList.map((norm) => (
              <article key={norm.id} className="pn-card">
                <div className="pn-card-head">
                  <div>
                    <h4>{norm.description}</h4>
                    <small>
                      {norm.norm_code ? `${norm.norm_code} · ` : ""}
                      {norm.category} · {norm.unit}
                    </small>
                  </div>
                  {statusBadge(norm)}
                </div>
                {metaLine(norm)}
                {renderResourceRows(norm, false)}
                <div className="pn-card-foot">
                  <span className="pn-rate">
                    {L("एकाइ दर", "Unit Rate")} {L("रु.", "NRs.")} {fmt(unitRateOf(norm))}
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => openReview(norm)}
                  >
                    <Pencil size={14} /> {L("जाँच / सम्पादन", "Inspect / Edit")}
                  </button>
                </div>
              </article>
            ))}
            {!pendingList.length && (
              <p className="muted-cell">
                {L(
                  "प्रमाणीकरण बाँकी नर्म्स छैनन्।",
                  "No norms are awaiting verification.",
                )}
              </p>
            )}
          </div>

          {reviewDraft && (
            <div className="modal-backdrop pn-review-backdrop print:hidden" onClick={closeReview}>
              <div className="modal pn-review-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-head">
                  <div>
                    <span className="section-eyebrow">{L("नर्म्स प्रमाणीकरण", "NORM VERIFICATION")}</span>
                    <h3>{reviewDraft.description}</h3>
                    <p>
                      {pendingNormToNormItem(reviewDraft).desc} ·{" "}
                      {L("प्रस्तावक", "Proposed by")}: {reviewDraft.proposed_by?.full_name || "—"}
                    </p>
                  </div>
                  <button type="button" className="icon-btn" onClick={closeReview} aria-label={L("बन्द गर्नुहोस्", "Close")}>
                    <X size={18} />
                  </button>
                </div>
                <div className="pn-review-body">
                  <div className="pn-form-grid">
                    <label className="field">
                      <span>{L("नर्म्स कोड", "Norm Code")}</span>
                      <input
                        value={reviewDraft.norm_code}
                        onChange={(e) => setReviewDraft({ ...reviewDraft, norm_code: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span>{L("वर्ग", "Category")}</span>
                      <select
                        value={reviewDraft.category}
                        onChange={(e) =>
                          setReviewDraft({
                            ...reviewDraft,
                            category: e.target.value as PendingNormCategory,
                          })
                        }
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field pn-form-wide">
                      <span>{L("कामको विवरण", "Work Description")}</span>
                      <input
                        value={reviewDraft.description}
                        onChange={(e) => setReviewDraft({ ...reviewDraft, description: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span>{L("एकाइ", "Unit")}</span>
                      <input
                        value={reviewDraft.unit}
                        onChange={(e) => setReviewDraft({ ...reviewDraft, unit: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span>{L("आधार परिमाण", "Base Quantity")}</span>
                      <input
                        type="text" inputMode="decimal"
                        min="0"
                        step="any"
                        value={reviewDraft.base_quantity || ""}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) =>
                          setReviewDraft({
                            ...reviewDraft,
                            base_quantity: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </label>
                    <label className="field pn-form-wide">
                      <span>{L("मास्टर स्पेसिफिकेसनसँग जोड्नुहोस् (वैकल्पिक)", "Link to Master Specification (optional)")}</span>
                      <select
                        value={reviewDraft.linked_spec_id ?? ""}
                        onChange={(e) =>
                          setReviewDraft({
                            ...reviewDraft,
                            linked_spec_id: e.target.value.trim() ? e.target.value : undefined,
                          })
                        }
                        aria-label={L("मास्टर स्पेसिफिकेसनसँग जोड्नुहोस् (वैकल्पिक)", "Link to Master Specification (optional)")}
                      >
                        <option value="">{L("— कुनै स्पेसिफिकेसन छैन —", "— No specification —")}</option>
                        {(Array.isArray(masterSpecifications) ? masterSpecifications : []).map((s) => (
                          <option key={s.spec_id} value={s.spec_id}>
                            {s.spec_id} — {s.clause_ref} — {s.category}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {renderResourceRows(reviewDraft, true, reviewLine)}

                  <div className="pn-preview">
                    <span>{L("गणना गरिएको एकाइ दर", "Calculated Unit Rate")}</span>
                    <b>
                      {L("रु.", "NRs.")} {fmt(unitRateOf(reviewDraft))}
                    </b>
                  </div>

                  <label className="field pn-reject-field">
                    <span>{L("अस्वीकृत टिप्पणी (वैकल्पिक)", "Rejection Remark (optional)")}</span>
                    <input
                      value={rejectRemark}
                      onChange={(e) => setRejectRemark(e.target.value)}
                      placeholder={L(
                        "अस्वीकृत गर्दा सब-इन्जिनियरले देख्ने कारण…",
                        "Reason the Sub-Engineer will see if rejected…",
                      )}
                    />
                  </label>
                </div>
                <div className="modal-actions pn-review-actions">
                  <button type="button" className="btn btn-outline" onClick={closeReview}>
                    {L("रद्द गर्नुहोस्", "Cancel")}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline pn-reject-btn"
                    disabled={busyId === reviewDraft.id}
                    onClick={() => void handleReject()}
                  >
                    <XCircle size={15} /> {L("अस्वीकृत गर्नुहोस्", "Reject")}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busyId === reviewDraft.id}
                    onClick={() => void handleApprove()}
                  >
                    <BadgeCheck size={15} />{" "}
                    {busyId === reviewDraft.id
                      ? L("प्रशोधन हुँदैछ…", "Processing…")
                      : L("स्वीकृत गरी लाइभ गर्नुहोस्", "Approve & Make Live")}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
