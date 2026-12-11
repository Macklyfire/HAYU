import { useMemo, useState } from "react";
import { Copy, Lock, Pencil, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { MASTER_LOCK_TOOLTIP } from "@/lib/auth";
import { formatNum, DEFAULT_PRECISION, type Precision } from "@/lib/format";
import { OFFICIAL_CODE_BY_REF } from "@/data/norms";
import NormsImporter from "./NormsImporter";
import "./NormsManager.css";

type Norm = { id: string; sheet: 1 | 2; desc: string; unit: string; resources: Record<string, number>; nrmId?: string; dorCode?: string; nameNe?: string };
type Props = { norms: Norm[]; rates: Record<string, number>; resourceLabel: (key: string) => string; resourceCategory?: (key: string) => "material" | "labour" | "equipment"; precision?: Precision; isAdmin?: boolean; onSave: (norm: Norm) => void; onDuplicate: (norm: Norm) => void; onReset: () => void };

const safeResources = (norm: Norm | null | undefined): Record<string, number> =>
  norm?.resources && typeof norm.resources === "object" ? norm.resources : {};

const rate = (norm: Norm, rates: Record<string, number>) =>
  Object.entries(safeResources(norm)).reduce(
    (sum, [key, coefficient]) => sum + (Number(coefficient) || 0) * (Number(rates?.[key]) || 0),
    0,
  );

const splitDescription = (desc: string) => {
  const s = String(desc ?? "");
  const match = s.match(/^Norms\s+(.+?)\s+[—–-]\s+(.+)$/);
  return match ? { code: match[1], work: match[2] } : { code: "", work: s };
};

export default function NormsManager({ norms, rates, resourceLabel, resourceCategory, precision = DEFAULT_PRECISION, isAdmin = false, onSave, onDuplicate, onReset }: Props) {
  const categoryOf = (key: string) =>
    resourceCategory ? resourceCategory(key) : key.endsWith("_md") ? "labour" : key.endsWith("_hr") ? "equipment" : "material";
  const [filter, setFilter] = useState<"all" | 1 | 2>("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Norm | null>(null);
  const [draft, setDraft] = useState<Norm | null>(null);
  const [code, setCode] = useState("");
  const [nrmId, setNrmId] = useState("");
  const [dorCode, setDorCode] = useState("");
  const [newResource, setNewResource] = useState("");

  const safeRates = rates && typeof rates === "object" ? rates : {};
  const resources = useMemo(() => Object.keys(safeRates), [safeRates]);
  const safeNorms = Array.isArray(norms) ? norms.filter((n) => !!n && typeof n === "object") : [];
  const officialOf = (n: Norm) => OFFICIAL_CODE_BY_REF[splitDescription(n.desc).code ? `Norms ${splitDescription(n.desc).code}` : ""];
  const filtered = safeNorms.filter((n) => {
    if (filter !== "all" && n.sheet !== filter) return false;
    const official = officialOf(n);
    const haystack = `${String(n.desc ?? "")} ${String(n.unit ?? "")} ${n.nrmId || official?.nrmId || ""} ${n.dorCode || official?.dorCode || ""} ${n.nameNe || official?.nameNe || ""}`.toLowerCase();
    return haystack.includes(search.toLowerCase());
  });

  const open = (norm: Norm) => {
    if (!isAdmin) return;
    setEditing(norm);
    setDraft({ ...norm, resources: { ...safeResources(norm) } });
    setCode(splitDescription(norm.desc).code);
    const official = officialOf(norm);
    setNrmId(norm.nrmId || official?.nrmId || "");
    setDorCode(norm.dorCode || official?.dorCode || "");
    setNewResource("");
  };
  const close = () => {
    setEditing(null);
    setDraft(null);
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
    close();
  };
  const duplicate = (norm: Norm) => {
    if (!isAdmin) return;
    const parts = splitDescription(norm.desc);
    onDuplicate({
      ...norm,
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      desc: `Norms ${parts.code || "Custom"} — ${parts.work} (Copy)`,
      resources: { ...safeResources(norm) },
    });
  };

  const draftResources = draft ? safeResources(draft) : {};

  return (
    <section className="norms-manager">
      <div className="norms-manager-head">
        <div>
          <span className="section-eyebrow">MASTER RATES & NORMS DATABASE</span>
          <h2>नर्म्स परिमार्जन / सम्पादन <small>(Edit Norms Coefficients)</small></h2>
          <p>सम्पादन गरिएका गुणांकहरू बचत गरेपछि सबै BOQ लागत तथा स्रोत परिमाण पुनः गणना हुन्छन्।</p>
        </div>
        {isAdmin ? (
          <button className="btn btn-outline" onClick={() => { if (confirm("Restore all original Golanjor norms?")) onReset(); }}>
            <RotateCcw size={15} /> पुरानो नर्म्स कायम गर्नुहोस् (Reset Default Norms)
          </button>
        ) : (
          <span className="norms-locked-badge" title={MASTER_LOCK_TOOLTIP}><Lock size={13} /> Read-Only</span>
        )}
      </div>

      <NormsImporter isAdmin={isAdmin} />

      <div className="norms-tools print:hidden">
        <div className="norms-filters">
          <button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>सबै (All)</button>
          <button className={filter === 1 ? "active" : ""} onClick={() => setFilter(1)}>भवन निर्माण (Building)</button>
          <button className={filter === 2 ? "active" : ""} onClick={() => setFilter(2)}>सडक तथा संरक्षण (Road)</button>
        </div>
        <label className="norm-search">
          <Search size={15} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="NRM / DOR कोड वा विवरण खोज्नुहोस्… (e.g. NRM514)" />
        </label>
      </div>

      <div className="table-wrap norms-table-wrap">
        <table className="report-table norms-table">
          <thead>
            <tr>
              <th>Norms No.</th>
              <th>NRM ID / DOR·DUDBC Code</th>
              <th>कामको विवरण (Description)</th>
              <th>एकाइ</th>
              <th>स्रोत सारांश (Materials · Labour · Equipment)</th>
              <th className="num">Calculated Unit Rate (NRs.)</th>
              <th className="print:hidden">कार्य</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((norm) => {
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
                  <td className="norm-code">{parts.code || "Custom"}</td>
                  <td className="norm-official-codes">
                    {shownNrm && <span className="norm-nrm-badge">{shownNrm}</span>}
                    {shownDor && <span className="norm-dor-badge">{shownDor}</span>}
                    {!shownNrm && !shownDor && <span className="muted-cell">—</span>}
                  </td>
                  <td><span className="norm-work" title={parts.work}>{parts.work}</span></td>
                  <td>{norm.unit}</td>
                  <td>
                    <div className="norm-summary">
                      <span>{mats} सामग्री</span>
                      <span>{labour} श्रम</span>
                      <span>{equipment} उपकरण</span>
                    </div>
                  </td>
                  <td className="num norm-rate">{formatNum(rate(norm, safeRates), precision)}</td>
                  <td className="print:hidden">
                    {isAdmin ? (
                      <div className="norm-actions">
                        <button className="btn btn-outline" onClick={() => open(norm)}><Pencil size={13} /> सम्पादन</button>
                        <button className="icon-btn" title="Duplicate (कपी)" onClick={() => duplicate(norm)}><Copy size={14} /></button>
                      </div>
                    ) : (
                      <span className="norms-locked-badge" title={MASTER_LOCK_TOOLTIP}><Lock size={12} /> Read-Only</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {!filtered.length && (
              <tr><td colSpan={7} className="muted-cell">खोजसँग मिल्ने नर्म्स भेटिएन।</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="norms-count print:hidden">
        {filtered.length} / {safeNorms.length} नर्म्स
        {!isAdmin && (
          <span className="norms-locked-note" title={MASTER_LOCK_TOOLTIP}> · <Lock size={11} /> {MASTER_LOCK_TOOLTIP}</span>
        )}
      </div>

      {draft && editing && isAdmin && (
        <div className="modal-backdrop norm-editor-backdrop print:hidden" onClick={close}>
          <div className="modal norm-editor-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="section-eyebrow">NORMS COEFFICIENT EDITOR</span>
                <h3>नर्म्स गुणांक सम्पादन (Edit Norm)</h3>
                <p>{editing.desc}</p>
              </div>
              <button className="icon-btn" onClick={close} aria-label="Close (बन्द गर्नुहोस्)"><X size={18} /></button>
            </div>

            <div className="norm-form-grid">
              <label className="field">
                <span>Norms No.</span>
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
                <span>Category (क्षेत्र)</span>
                <select value={draft.sheet} onChange={(e) => setDraft({ ...draft, sheet: Number(e.target.value) as 1 | 2 })}>
                  <option value={1}>Building (भवन निर्माण)</option>
                  <option value={2}>Road (सडक तथा संरक्षण)</option>
                </select>
              </label>
              <label className="field norm-work-field">
                <span>Work Description (कामको विवरण)</span>
                <input value={splitDescription(draft.desc).work} onChange={(e) => setDraft({ ...draft, desc: `Norms ${code} — ${e.target.value}` })} />
              </label>
              <label className="field">
                <span>Unit (एकाइ)</span>
                <select value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })}>
                  {["Cum", "Sqm", "Tonne", "Rm", "No"].map((unit) => <option key={unit}>{unit}</option>)}
                </select>
              </label>
            </div>

            <div className="coefficient-heading">
              <div>
                <h4>स्रोत प्रति एकाइ गुणांक (Resource Coefficients)</h4>
                <span>प्रति १ एकाइ आवश्यक परिमाण</span>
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
                  <option value="">+ स्रोत थप्नुहोस् (Add Resource to Norm)</option>
                  {resources.filter((key) => draftResources[key] === undefined).map((key) => (
                    <option key={key} value={key}>{resourceLabel(key)} — रु. {formatNum(safeRates[key] || 0, precision)}</option>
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
                    <small>{categoryOf(key) === "labour" ? "Man-days · श्रम-दिन" : categoryOf(key) === "equipment" ? "Hours · घण्टा" : "Material · सामग्री"}</small>
                  </div>
                  <label>
                    <span>प्रति १ एकाइ</span>
                    <input
                      type="number"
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
                    title="Delete (×)"
                    aria-label="Delete resource (स्रोत हटाउनुहोस्)"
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
                <div className="empty-coefficients">कुनै स्रोत छैन। माथिको सूचीबाट स्रोत थप्नुहोस्।</div>
              )}
            </div>

            <div className="norm-preview">
              <span>लाइभ गणना गरिएको एकाइ दर (Live Unit Rate)</span>
              <b>रु. {formatNum(rate(draft, safeRates), precision)}</b>
            </div>

            <div className="modal-actions">
              <button className="btn btn-outline" onClick={close}>रद्द गर्नुहोस्</button>
              <button className="btn btn-primary" onClick={save}>परिवर्तन सेभ गर्नुहोस् (Save Norm)</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
export type { Norm };
