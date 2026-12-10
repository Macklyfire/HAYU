import { useRef } from "react";
import { Camera, Trash2, Upload } from "lucide-react";
import {
  clampContingencyPct,
  type ProjectDetail,
  type SummaryOfCost,
} from "@/lib/estimate";
import { formatMoney, formatNum, type Precision } from "@/lib/format";
import { resizeImageToDataUrl } from "@/lib/letterhead";

type PhotoSlot = "pre" | "mid" | "final";

type Props = {
  detail: ProjectDetail;
  onChange: (patch: Partial<ProjectDetail>) => void;
  /** Standardized ward options (वडा नं. १ … + Municipal Level) from Admin total wards. */
  wardOptions: string[];
  /** Current allocated budget (NRs.) — the Grant field edits this. */
  allocatedBudget: number;
  onAllocatedBudgetChange: (value: number) => void;
  /** Live Summary of Cost figures (public contribution amount + %). */
  summary: SummaryOfCost;
  precision: Precision;
  onNotify?: (msg: string) => void;
};

const PHOTO_SLOTS: Array<{ key: PhotoSlot; ne: string; en: string }> = [
  { key: "pre", ne: "सुरु गर्नु अघिको फोटो", en: "Pre-Project Photo" },
  { key: "mid", ne: "कार्यरत अवस्थाको फोटो", en: "Mid-Project Photo" },
  { key: "final", ne: "सम्पन्न पछिको फोटो", en: "Final Completion Photo" },
];

const num = (v: string): number => {
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

export default function ProjectDetailTab({
  detail,
  onChange,
  wardOptions,
  allocatedBudget,
  onAllocatedBudgetChange,
  summary,
  precision,
  onNotify,
}: Props) {
  const money = (n: number) => formatMoney(n, precision);
  const fileRefs = useRef<Record<PhotoSlot, HTMLInputElement | null>>({ pre: null, mid: null, final: null });

  const handlePhoto = async (slot: PhotoSlot, file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 1024);
      onChange({ photos: { ...detail.photos, [slot]: dataUrl } });
      onNotify?.("फोटो सुरक्षित भयो (Photo saved)");
    } catch {
      onNotify?.("फोटो पढ्न सकिएन (Could not read photo)");
    }
  };

  return (
    <div className="suite-panel print-area project-detail-panel" data-print-area="detail">
      <div className="panel-heading">
        <div>
          <div className="section-eyebrow">STEP 1 · योजना विवरण</div>
          <h2>१. योजना विवरण (Project Detail)</h2>
          <p>बजेट विभाजन, स्थान तथा समयरेखा — यो विवरण यस योजनाका लागि मात्र सुरक्षित हुन्छ। (Budget breakdown, location & timeline — saved per project.)</p>
        </div>
      </div>

      {/* ---------- Budget Breakdown ---------- */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">क</span>
            <div>
              <h3>बजेट विभाजन (Budget Breakdown)</h3>
              <p className="print:hidden">Grant vs Public Participation — Summary of Cost (Tab 4) सँग स्वतः मिल्छ।</p>
            </div>
          </div>
        </div>
        <div className="detail-grid">
          <label className="field">
            <span>सरकार/पालिका अनुदान (Grant NRs.)</span>
            <input
              type="number"
              min="0"
              step="any"
              value={allocatedBudget || ""}
              placeholder="0"
              onChange={(e) => onAllocatedBudgetChange(num(e.target.value))}
            />
            <small className="field-hint">कुल विनियोजित बजेट (Allocated Budget) — Summary of Cost को आधार।</small>
          </label>
          <label className="field">
            <span>जनसहभागिता / उपभोक्ता समितिबाट (Public Contribution NRs.)</span>
            <input type="text" readOnly value={`NRs. ${money(summary.publicParticipation)}`} aria-label="Public contribution amount (auto-calculated)" />
            <small className="field-hint">
              स्वतः गणना: कुल लागत − खुद गाउँपालिका अनुदान = <b>{formatNum(summary.publicParticipationPct, 2)}%</b>
            </small>
          </label>
          <label className="field">
            <span>कन्टिन्जेन्सी % (Contingency %)</span>
            <input
              type="number"
              min="0"
              max="20"
              step="any"
              value={detail.contingencyPct}
              onChange={(e) => onChange({ contingencyPct: clampContingencyPct(num(e.target.value)) })}
            />
            <small className="field-hint">पूर्वनिर्धारित ४% — Tab 4 (लागत अनुमान) सँग सिङ्क हुन्छ।</small>
          </label>
          <label className="field">
            <span>बजेट शीर्षक / खर्च कोड (Budget Head & Expense Code)</span>
            <input
              value={detail.budgetHead}
              placeholder="उदा. 31112 — भवन निर्माण (Building Construction)"
              onChange={(e) => onChange({ budgetHead: e.target.value })}
            />
          </label>
        </div>
      </div>

      {/* ---------- Location & Timeline ---------- */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">ख</span>
            <div>
              <h3>स्थान तथा समयरेखा (Location & Timeline)</h3>
              <p className="print:hidden">वडा सूची Admin ले सेट गरेको कुल वडा संख्याबाट स्वतः तयार हुन्छ।</p>
            </div>
          </div>
        </div>
        <div className="detail-grid">
          <label className="field">
            <span>वडा नं. (Ward No.)</span>
            <select value={detail.wardNo} onChange={(e) => onChange({ wardNo: e.target.value })}>
              <option value="">वडा छान्नुहोस्… (Select ward…)</option>
              {wardOptions.map((w) => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>टोल / बस्ती (Tole / Settlement)</span>
            <input value={detail.tole} placeholder="उदा. ग्वालटार बजार (Gwaltar Bazaar)" onChange={(e) => onChange({ tole: e.target.value })} />
          </label>
          <label className="field wide">
            <span>उपभोक्ता समिति / ठेकेदारको नाम (User Committee / Contractor Name)</span>
            <input value={detail.committeeOrContractor} placeholder="उदा. ग्वालटार उपभोक्ता समिति / निर्माण व्यवसायीको नाम" onChange={(e) => onChange({ committeeOrContractor: e.target.value })} />
          </label>
          <label className="field">
            <span>सम्झौता मिति (Contract Date)</span>
            <input value={detail.agreementDate} placeholder="DD/MM/YYYY" onChange={(e) => onChange({ agreementDate: e.target.value })} />
          </label>
          <label className="field">
            <span>सुरु मिति (Start Date)</span>
            <input value={detail.startDate} placeholder="DD/MM/YYYY" onChange={(e) => onChange({ startDate: e.target.value })} />
          </label>
          <label className="field">
            <span>सम्पन्न मिति (End Date)</span>
            <input value={detail.completionDate} placeholder="DD/MM/YYYY" onChange={(e) => onChange({ completionDate: e.target.value })} />
          </label>
          <label className="field wide">
            <span>कार्य विवरण (Scope of Work)</span>
            <textarea rows={3} value={detail.scope} placeholder="योजनाको कार्यक्षेत्र / विवरण लेख्नुहोस्…" onChange={(e) => onChange({ scope: e.target.value })} />
          </label>
        </div>
      </div>

      {/* ---------- Progress Photos ---------- */}
      <div className="report-section print-section">
        <div className="report-title">
          <div>
            <span className="report-letter print:hidden">ग</span>
            <div>
              <h3>प्रगति फोटोहरू (Project Progress Photos)</h3>
              <p className="print:hidden">ऐच्छिक — कार्य सम्पन्न प्रतिवेदनका लागि (Optional — for completion reporting).</p>
            </div>
          </div>
        </div>
        <div className="detail-photos">
          {PHOTO_SLOTS.map((slot) => {
            const src = detail.photos[slot.key];
            return (
              <div key={slot.key} className="detail-photo-card">
                <div className="detail-photo-head">
                  <Camera size={15} />
                  <b>{slot.ne}</b>
                  <small>({slot.en})</small>
                </div>
                {src ? (
                  <div className="detail-photo-preview">
                    <img src={src} alt={slot.en} />
                    <div className="detail-photo-actions print:hidden">
                      <button type="button" className="btn btn-outline" onClick={() => fileRefs.current[slot.key]?.click()}>
                        <Upload size={14} /> परिवर्तन (Replace)
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline detail-photo-remove"
                        onClick={() => onChange({ photos: { ...detail.photos, [slot.key]: "" } })}
                      >
                        <Trash2 size={14} /> हटाउनुहोस् (Remove)
                      </button>
                    </div>
                  </div>
                ) : (
                  <button type="button" className="detail-photo-empty print:hidden" onClick={() => fileRefs.current[slot.key]?.click()}>
                    <Upload size={20} />
                    <span>फोटो अपलोड गर्नुहोस् (Upload Photo)</span>
                    <small>JPG / PNG — स्वतः कम्प्रेस हुन्छ</small>
                  </button>
                )}
                {src && <div className="detail-photo-print-only"><img src={src} alt={slot.en} /></div>}
                <input
                  ref={(el) => { fileRefs.current[slot.key] = el; }}
                  type="file"
                  accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                  className="file-input"
                  aria-label={`${slot.en} upload`}
                  onChange={(e) => {
                    void handlePhoto(slot.key, e.target.files?.[0]);
                    e.currentTarget.value = "";
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
