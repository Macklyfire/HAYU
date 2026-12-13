import { useRef, useState } from "react";
import { Camera, Trash2, ImagePlus, RefreshCw } from "lucide-react";
import { clampContingencyPct, normalizeProjectDetail, type ProjectDetail, type SummaryOfCost, type ExecutionMode } from "@/lib/estimate";
import { formatMoney, formatNum, type Precision } from "@/lib/format";
import { buildWardOptions, formatDisplayProjectCode, normalizeTotalWards, normalizeWardLocation, UNASSIGNED_WARD_VALUE } from "@/lib/projects";
import type { Language } from "@/lib/translations";
import { compressAndUploadImage, formatFileSize, dataUrlByteSize, PHOTO_MAX_DIMENSION } from "@/lib/imageCompressor";
import { agreementPlaceholderFor, type MunicipalityProfile } from "@/lib/municipality";

type Props = {
  detail: ProjectDetail;
  onChange: (patch: Partial<ProjectDetail>) => void;
  /** Allocated budget (NRs.) — edited here, stored on the portfolio record. */
  allocatedBudget: number;
  onBudgetChange: (v: number) => void;
  /** Ward location (stored on the portfolio record / project.location). */
  wardLocation: string;
  onWardChange: (v: string) => void;
  totalWards: number;
  precision: Precision;
  language: Language;
  onNotify: (msg: string) => void;
  /** Contingency % (synced with Tab 4 AOC) — editable here, default 4%. */
  contingencyPct: number;
  onContingencyChange: (pct: number) => void;
  /** Live Summary of Cost figures for the auto-calculated public contribution. */
  summary?: SummaryOfCost;
  /** Active project id — used to build the Supabase Storage path for photos. */
  projectId?: string;
  /** Human-readable project code (`projects.project_code`) — editable here in Tab 1. */
  projectCode?: string;
  /** Persist a project-code edit (stored on the portfolio record; id untouched). */
  onProjectCodeChange?: (code: string) => void;
  /** Execution mode — contract hides People's Participation and shows contractor
      fields; user_committee shows जनसहभागिता and UC fields. Defaults from language. */
  executionMode?: ExecutionMode;
  /** Palika profile (Settings) — drives the agreement-number example placeholder. */
  municipality?: MunicipalityProfile | null;
};

const PHOTO_SLOTS: Array<{ key: "pre" | "mid" | "final"; ne: string; en: string }> = [
  { key: "pre", ne: "काम सुरु हुनु अघिको फोटो", en: "Pre-Project Photo" },
  { key: "mid", ne: "काम चलिरहेको फोटो", en: "Mid-Project Photo" },
  { key: "final", ne: "सम्पन्न पछिको फोटो", en: "Final Photo" },
];

/**
 * Tab 1 — योजना विवरण (Project Detail):
 * budget & funding split, location / committee-contractor / dates,
 * project scope, and three optional progress-photo upload boxes.
 * The approval workflow bar itself is rendered by Index.tsx (WorkflowBar).
 */
export default function ProjectDetailPanel({
  detail,
  onChange,
  allocatedBudget,
  onBudgetChange,
  wardLocation,
  onWardChange,
  totalWards,
  precision,
  language,
  onNotify,
  contingencyPct,
  onContingencyChange,
  summary,
  projectId,
  projectCode,
  onProjectCodeChange,
  executionMode,
  municipality,
}: Props) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const isContract = (executionMode ?? (ne ? "user_committee" : "contract")) === "contract";
  const money = (n: number) => formatMoney(n, precision);
  const safeDetail = normalizeProjectDetail(detail);
  const wardOptions = buildWardOptions(normalizeTotalWards(totalWards));
  /* Strict ward dropdown: legacy free-text / empty values display as
     "Unassigned / वडा नतोकिएको" until a valid ward (1..totalWards) is picked.
     The stored value is only overwritten when the user changes the select. */
  const normalizedWard = normalizeWardLocation(wardLocation, totalWards);
  const isUnassignedWard = normalizedWard === UNASSIGNED_WARD_VALUE;
  /* Project code input shows only the clean human-readable code — a raw
     internal timestamp/UUID id stored in project_code is never surfaced
     here (it reads as empty until a real code is entered). */
  const displayProjectCode = formatDisplayProjectCode(projectCode);
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [uploadingSlot, setUploadingSlot] = useState<"pre" | "mid" | "final" | null>(null);
  const [photoSizes, setPhotoSizes] = useState<Partial<Record<"pre" | "mid" | "final", number>>>({});

  const handlePhoto = async (slot: "pre" | "mid" | "final", file: File | undefined) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      onNotify(L("फोटो धेरै ठूलो छ (अधिकतम 15 MB)", "Photo is too large (max 15 MB)"));
      return;
    }
    setUploadingSlot(slot);
    try {
      const res = await compressAndUploadImage(file, {
        maxWidth: PHOTO_MAX_DIMENSION,
        folder: `projects/${projectId || "unassigned"}/photos`,
        baseName: `${slot}-photo`,
      });
      onChange({ photos: { ...safeDetail.photos, [slot]: res.src } });
      setPhotoSizes((s) => ({ ...s, [slot]: res.sizeBytes }));
      onNotify(
        res.uploaded
          ? L(`फोटो अपलोड भयो (${formatFileSize(res.sizeBytes)})`, `Photo uploaded (${formatFileSize(res.sizeBytes)})`)
          : L(`फोटो सुरक्षित भयो — ${formatFileSize(res.sizeBytes)} (स्थानीय)`, `Photo saved locally — ${formatFileSize(res.sizeBytes)}`)
      );
    } catch {
      onNotify(L("फोटो पढ्न सकिएन", "Could not read photo"));
    } finally {
      setUploadingSlot(null);
    }
  };

  return (
    <div className="gov-detail">
      {/* ---- Project Code (योजना कोड) ---- */}
      <section className="gov-detail-card">
        <h3>{L("योजना कोड", "Project Code")}</h3>
        <div className="gov-detail-grid">
          <label className="field">
            <span>{L("योजना कोड", "Project Code")}</span>
            <input
              id="project-code-input"
              value={displayProjectCode}
              placeholder="e.g. PRJ-083/84-001"
              onChange={(e) => onProjectCodeChange?.(e.target.value)}
            />
            <small className="gov-field-hint">
              {displayProjectCode
                ? L("यो कोड ड्यासबोर्ड र प्रिन्टमा देखिन्छ।", "This code appears on the dashboard and in print.")
                : L("कोड नतोकिएको — माथिको कोड नतोकिएको बटनबाट यहाँ आउनुभयो।", "Code pending — you arrived here from the Code Pending pill above.")}
            </small>
          </label>
        </div>
      </section>

      {/* ---- Budget & Funding Split ---- */}
      <section className="gov-detail-card">
        <h3>{L("बजेट तथा कोष विभाजन", "Budget & Funding Split")}</h3>
        <div className="gov-detail-grid">
          <label className="field">
            <span>{L("सरकार/पालिका अनुदान (रु.)", "Government / Municipality Grant (NRs.)")}</span>
            <input
              type="text" inputMode="decimal"
              min="0"
              step="any"
              value={allocatedBudget || ""}
              placeholder="—"
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => onBudgetChange(Number(String(e.target.value).replace(/,/g, "")) || 0)}
            />
            <small className="gov-field-hint">
              {L("कुल विनियोजित बजेट", "Total Allocated Budget")}: रु. {money(allocatedBudget)}
            </small>
          </label>
          {!isContract && (
          <label className="field">
            <span>{L("जनसहभागिता / उपभोक्ता समितिबाट (रु.)", "Public Contribution / User Committee (NRs.)")}</span>
            <input
              type="text"
              readOnly
              value={`NRs. ${money(summary?.publicParticipation ?? 0)}`}
              aria-label={L("जनसहभागिता रकम (स्वतः गणना)", "Public contribution amount (auto-calculated)")}
            />
            <small className="gov-field-hint">
              {L("स्वतः गणना: कुल लागत − खुद गाउँपालिका अनुदान", "Auto-calculated: Total Cost − Net Municipality Grant")} ={" "}
              <b>{formatNum(summary?.publicParticipationPct ?? 0, 2)}%</b>
            </small>
          </label>
          )}
          <label className="field">
            <span>{L("कन्टिन्जेन्सी %", "Contingency %")}</span>
            <input
              type="text" inputMode="decimal"
              min="0"
              max="20"
              step="any"
              value={contingencyPct || ""}
              placeholder="—"
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => onContingencyChange(clampContingencyPct(Number(String(e.target.value).replace(/,/g, "")) || 0))}
            />
            <small className="gov-field-hint">
              {L("पूर्वनिर्धारित ४% — Tab 4 (लागत अनुमान) सँग सिङ्क हुन्छ।", "Default 4% — synced with Tab 4 (Cost Estimate).")}
            </small>
          </label>
          <label className="field">
            <span>{L("बजेट शीर्षक / खर्च कोड", "Budget Head & Expense Code")}</span>
            <input
              value={safeDetail.budgetHead}
              placeholder="e.g. 31112 — Building Construction"
              onChange={(e) => onChange({ budgetHead: e.target.value })}
            />
          </label>
        </div>
      </section>

      {/* ---- Location, Committee/Contractor & Dates ---- */}
      <section className="gov-detail-card">
        <h3>{L("स्थान, समिति/व्यवसायी र मितिहरू", "Location, Committee/Contractor & Dates")}</h3>
        <div className="gov-detail-grid">
          <label className="field">
            <span>{L("वडा नं.", "Ward No.")}</span>
            <select
              value={normalizedWard}
              onChange={(e) => onWardChange(e.target.value)}
              aria-label={L("वडा नं.", "Ward No.")}
            >
              {wardOptions.map((w) => (
                <option key={w} value={w}>{w}</option>
              ))}
              <option value={UNASSIGNED_WARD_VALUE}>{UNASSIGNED_WARD_VALUE}</option>
            </select>
            {isUnassignedWard && (
              <small className="gov-field-hint">
                {L(
                  "मान्य वडा छान्नुहोस् — पुरानो स्वतन्त्र पाठ यसमा देखाइँदैन।",
                  "Select a valid ward — legacy free-text is not shown here.",
                )}
              </small>
            )}
          </label>
          <label className="field">
            <span>{L("टोल / बस्ती", "Tole / Settlement")}</span>
            <input
              value={safeDetail.tole}
              placeholder={L("टोलको नाम", "Settlement name")}
              onChange={(e) => onChange({ tole: e.target.value })}
            />
          </label>
          {isContract ? (
            <>
              <label className="field wide">
                <span>{L("निर्माण व्यवसायी / निर्माण कम्पनीको नाम", "Name of Contractor / Construction Firm")}</span>
                <input
                  value={safeDetail.contractorName || safeDetail.committeeOrContractor}
                  placeholder={L("निर्माण व्यवसायीको नाम", "Contractor / firm name")}
                  onChange={(e) => onChange({ contractorName: e.target.value, committeeOrContractor: e.target.value })}
                />
              </label>
              <label className="field">
                <span>{L("सम्झौता नं.", "Contract / Agreement No.")}</span>
                <input
                  value={safeDetail.contractAgreementNo}
                  placeholder={agreementPlaceholderFor(municipality)}
                  onChange={(e) => onChange({ contractAgreementNo: e.target.value })}
                />
              </label>
              <label className="field">
                <span>{L("सम्झौता रकम (रु.)", "Agreement Amount (NRs.)")}</span>
                <input
                  type="text" inputMode="decimal"
                  min="0"
                  step="any"
                  value={safeDetail.agreementAmount || ""}
                  placeholder="—"
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => onChange({ agreementAmount: Number(String(e.target.value).replace(/,/g, "")) || 0 })}
                />
              </label>
              <label className="field">
                <span>{L("सम्पन्न गर्नुपर्ने मिति", "Intended Completion Date")}</span>
                <input
                  value={safeDetail.intendedCompletionDate}
                  placeholder="DD/MM/YYYY"
                  onChange={(e) => onChange({ intendedCompletionDate: e.target.value })}
                />
              </label>
              <label className="field wide">
                <span>{L("जमानत / बीमा विवरण", "Performance Bond / Insurance Info")}</span>
                <input
                  value={safeDetail.performanceBondInfo}
                  placeholder={L("जमानत नं. / बीमा कम्पनी", "Bond No. / Insurance company")}
                  onChange={(e) => onChange({ performanceBondInfo: e.target.value })}
                />
              </label>
            </>
          ) : (
            <>
              <label className="field wide">
                <span>{L("उपभोक्ता समितिको नाम", "User Committee Name")}</span>
                <input
                  value={safeDetail.ucName || safeDetail.committeeOrContractor}
                  placeholder={L("उपभोक्ता समितिको नाम", "User committee name")}
                  onChange={(e) => onChange({ ucName: e.target.value, committeeOrContractor: e.target.value })}
                />
              </label>
              <label className="field wide">
                <span>{L("अध्यक्ष / कोषाध्यक्षको नाम", "Chairperson / Treasurer Name")}</span>
                <input
                  value={safeDetail.ucChairTreasurer}
                  placeholder={L("अध्यक्ष / कोषाध्यक्षको नाम", "Chairperson / Treasurer name")}
                  onChange={(e) => onChange({ ucChairTreasurer: e.target.value })}
                />
              </label>
            </>
          )}
          <label className="field">
            <span>{L("सम्झौता मिति", "Agreement Date")}</span>
            <input
              value={safeDetail.agreementDate}
              placeholder="DD/MM/YYYY"
              onChange={(e) => onChange({ agreementDate: e.target.value })}
            />
          </label>
          <label className="field">
            <span>{L("सुरु मिति", "Start Date")}</span>
            <input
              value={safeDetail.startDate}
              placeholder="DD/MM/YYYY"
              onChange={(e) => onChange({ startDate: e.target.value })}
            />
          </label>
          <label className="field">
            <span>{L("सम्पन्न मिति", "Completion Date")}</span>
            <input
              value={safeDetail.completionDate}
              placeholder="DD/MM/YYYY"
              onChange={(e) => onChange({ completionDate: e.target.value })}
            />
          </label>
          <label className="field wide">
            <span>{L("कार्य विवरण (Project Scope)", "Project Scope")}</span>
            <textarea
              rows={3}
              value={safeDetail.scope}
              placeholder={L("योजनाको कार्य विवरण लेख्नुहोस्…", "Describe the project scope…")}
              onChange={(e) => onChange({ scope: e.target.value })}
            />
          </label>
        </div>
      </section>

      {/* ---- Progress Photos (Optional) ---- */}
      <section className="gov-detail-card">
        <h3>
          <Camera size={15} /> {L("प्रगति फोटोहरू (ऐच्छिक)", "Progress Photos (Optional)")}
        </h3>
        <div className="gov-photo-grid">
          {PHOTO_SLOTS.map((slot) => {
            const src = safeDetail.photos[slot.key];
            const busy = uploadingSlot === slot.key;
            const sizeBytes = photoSizes[slot.key] ?? dataUrlByteSize(src);
            return (
              <div className="gov-photo-box" key={slot.key}>
                <span className="gov-photo-label">{ne ? slot.ne : slot.en}</span>
                {busy ? (
                  <div className="gov-photo-empty gov-photo-uploading" role="status">
                    <RefreshCw size={22} className="spin-once" />
                    <span>{L("Compressing & Uploading…", "Compressing & Uploading…")}</span>
                    <small>{L("फोटो सानो बनाउँदैछ…", "Shrinking photo…")}</small>
                  </div>
                ) : src ? (
                  <div className="gov-photo-preview">
                    <img src={src} alt={ne ? slot.ne : slot.en} />
                    <span
                      className="media-size-badge gov-photo-size"
                      title={
                        String(src ?? "").startsWith("data:")
                          ? L("यसै डिभाइसमा सुरक्षित (compressed)", "Stored on this device (compressed)")
                          : L("Supabase Storage मा सुरक्षित", "Stored in Supabase Storage")
                      }
                    >
                      {formatFileSize(sizeBytes)}
                      {String(src ?? "").startsWith("data:") ? "" : " · Cloud"}
                    </span>
                    <div className="gov-photo-actions print:hidden">
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => fileRefs.current[slot.key]?.click()}
                      >
                        <ImagePlus size={14} /> {L("बदल्नुहोस्", "Replace")}
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline gov-photo-remove"
                        onClick={() => {
                          onChange({ photos: { ...safeDetail.photos, [slot.key]: "" } });
                          setPhotoSizes((s) => ({ ...s, [slot.key]: 0 }));
                        }}
                      >
                        <Trash2 size={14} /> {L("हटाउनुहोस्", "Remove")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="gov-photo-empty print:hidden"
                    onClick={() => fileRefs.current[slot.key]?.click()}
                  >
                    <Camera size={22} />
                    <span>{L("फोटो अपलोड गर्नुहोस्", "Upload photo")}</span>
                    <small>{L(`स्वतः compress हुन्छ (max ${PHOTO_MAX_DIMENSION}px)`, `Auto-compressed (max ${PHOTO_MAX_DIMENSION}px)`)}</small>
                  </button>
                )}
                <input
                  ref={(el) => {
                    fileRefs.current[slot.key] = el;
                  }}
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg"
                  className="file-input"
                  onChange={(e) => {
                    void handlePhoto(slot.key, e.target.files?.[0]);
                    e.currentTarget.value = "";
                  }}
                />
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
