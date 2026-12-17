import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Award,
  BadgeCheck,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calculator,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Code2,
  Download,
  ExternalLink,
  Expand,
  FileText,
  FolderKanban,
  GraduationCap,
  HardHat,
  Landmark,
  Layers,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Printer,
  ReceiptText,
  RotateCw,
  Search,
  Send,
  Settings,
  Upload,
  User,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { navigateSpa } from "@/lib/spaNavigate";
import {
  fetchPortfolioCms,
  normalizePortfolioCms,
  savePortfolioCms,
  useSuperAdminSession,
  type PortfolioCmsData,
  type PortfolioGalleryImage,
  type PortfolioProject,
} from "@/portfolio/portfolioCms";
import { compressAndUploadPortfolioImage } from "@/lib/imageCompressor";
import { clearPrintClasses } from "@/lib/printCoordination";
import {
  PortfolioCmsDrawer,
  PortfolioCmsFab,
} from "@/portfolio/PortfolioCmsEditor";
import "@/portfolio/PortfolioSite.css";

const NAV_LINKS = [
  { href: "#about", label: "About" },
  { href: "#services", label: "Services" },
  { href: "#work", label: "Selected Work" },
  { href: "#experience", label: "Experience" },
  { href: "#faq", label: "FAQ" },
] as const;

/* Presentation-only icon maps (content itself comes from the CMS). */
const STAT_ICONS: LucideIcon[] = [Landmark, HardHat, BookOpen, Layers];
const SERVICE_ICONS: LucideIcon[] = [Calculator, Code2, HardHat, ClipboardList];
const TIMELINE_ICONS: LucideIcon[] = [GraduationCap, BookOpen, Briefcase, Code2];

const HERO_CREDENTIALS = [
  { icon: Landmark, label: "7+ Years · Local Government (स्थानीय तह)" },
  { icon: GraduationCap, label: "Diploma — Nepal Polytechnic Institute" },
  { icon: BookOpen, label: "BE Civil — Purbanchal University · 4th Year" },
] as const;

const NORMS = [
  { code: "DUDBC", label: "Building norms & district rates" },
  { code: "DoR", label: "Roads & equipment rates" },
  { code: "DWSSM", label: "Water supply & sanitation" },
  { code: "751+", label: "Official norms digitized in PMS" },
] as const;

const STACK = [
  "React",
  "TypeScript",
  "Supabase",
  "Realtime Sync",
  "RBAC Workflows",
  "A4 Print Engine",
  "SheetJS Excel",
  "Tailwind CSS",
] as const;

/* Content (marquee ribbon / services / timeline / FAQs) is CMS-driven —
   see `src/portfolio/portfolioCms.ts` defaults + `master_settings.portfolio_cms`. */

/* ------------------------------------------------------------------ */
/* Demo Rural Municipality PMS — Executive Dashboard showcase.         */
/* Renders the real screenshot at /pms-dashboard.png when Sudip drops  */
/* it into public/; until then (or if it fails to load) it falls back  */
/* to a high-fidelity miniature of the live dashboard UI.              */
/* ------------------------------------------------------------------ */

const PMS_DASHBOARD_IMG = "/pms-dashboard.png";
const PMS_DASHBOARD_ALT = "Demo Rural Municipality PMS Executive Dashboard";

const PMS_KPIS = [
  { label: "Total Projects", value: "128", sub: "All wards · F/Y 2083/084", tone: "blue" },
  { label: "Total Budget", value: "रु. 42.6 Cr", sub: "Approved estimates", tone: "emerald" },
  { label: "Running Bills", value: "36", sub: "In progress this F/Y", tone: "amber" },
] as const;

const PMS_BOQ_ROWS = [
  { item: "Earthwork excavation", unit: "cum", qty: "1,240", amount: "रु. 6,84,200" },
  { item: "RCC culvert — 1.5 m span", unit: "nos", qty: "04", amount: "रु. 18,42,000" },
  { item: "Retaining wall (stone masonry)", unit: "cum", qty: "386", amount: "रु. 11,27,540" },
] as const;

const PMS_WARD_BARS = [
  { ward: "वडा १", height: 62 },
  { ward: "वडा २", height: 84 },
  { ward: "वडा ३", height: 48 },
  { ward: "वडा ४", height: 96 },
  { ward: "वडा ५", height: 72 },
  { ward: "वडा ६", height: 56 },
  { ward: "वडा ७", height: 78 },
] as const;

const PMS_RECENT_PROJECTS = [
  { name: "Administrative Building & Access Road", ward: "वडा नं. ४", status: "Approved by CAO" },
  { name: "Road & Drainage Works", ward: "वडा नं. २", status: "Approved by CAO" },
  { name: "Water Supply Scheme", ward: "वडा नं. ७", status: "Approved by CAO" },
] as const;

function PmsDashboardMockup() {
  return (
    <div className="pf-pms-dash" aria-hidden>
      {/* Top dark-blue / slate header */}
      <div className="pf-pms-dash-topbar">
        <span className="pf-pms-dash-brand">
          <span className="pf-pms-dash-brand-icon">
            <Building2 size={15} />
          </span>
          <span className="pf-pms-dash-brand-text">
            <strong>नमूना गाउँपालिका</strong>
            <small>Demo Rural Municipality · PMS</small>
          </span>
        </span>
        <span className="pf-pms-dash-topbar-actions">
          <span className="pf-pms-dash-search">
            <Search size={13} /> Search projects…
          </span>
          <span className="pf-pms-dash-bell">
            <Bell size={15} />
            <i />
          </span>
          <span className="pf-pms-dash-avatar">SH</span>
        </span>
      </div>

      <div className="pf-pms-dash-body">
        {/* Left sidebar menu */}
        <div className="pf-pms-dash-side">
          <span className="pf-pms-dash-nav active">
            <LayoutDashboard size={14} /> Dashboard
          </span>
          <span className="pf-pms-dash-nav">
            <FolderKanban size={14} /> Projects
          </span>
          <span className="pf-pms-dash-nav">
            <ClipboardList size={14} /> Estimates
          </span>
          <span className="pf-pms-dash-nav">
            <ReceiptText size={14} /> Running Bills
          </span>
          <span className="pf-pms-dash-nav">
            <Settings size={14} /> Master Rates
          </span>
          <span className="pf-pms-dash-side-foot">
            <i /> Cloud Synced
          </span>
        </div>

        {/* Main dashboard */}
        <div className="pf-pms-dash-main">
          <div className="pf-pms-dash-title">
            <strong>Executive Dashboard</strong>
            <small>योजना व्यवस्थापन प्रणाली · F/Y 2083/084</small>
          </div>

          {/* KPI cards */}
          <div className="pf-pms-dash-kpis">
            {PMS_KPIS.map((kpi) => (
              <div key={kpi.label} className={`pf-pms-dash-kpi pf-pms-dash-kpi-${kpi.tone}`}>
                <small>{kpi.label}</small>
                <b>{kpi.value}</b>
                <span>{kpi.sub}</span>
              </div>
            ))}
          </div>

          {/* Projects by Ward bar chart */}
          <div className="pf-pms-dash-chart-card">
            <div className="pf-pms-dash-chart-head">
              <strong>Projects by Ward (वडा नं. १ – ७)</strong>
              <small>F/Y 2083/084</small>
            </div>
            <div className="pf-pms-dash-chart">
              {PMS_WARD_BARS.map((bar) => (
                <div key={bar.ward} className="pf-pms-dash-bar-col">
                  <span className="pf-pms-dash-bar" style={{ height: `${bar.height}%` }} />
                  <small>{bar.ward}</small>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Projects table */}
          <div className="pf-pms-dash-table-card">
            <div className="pf-pms-dash-table-head">
              <strong>Recent Projects</strong>
              <small>Latest approvals</small>
            </div>
            <table className="pf-pms-dash-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Ward</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {PMS_RECENT_PROJECTS.map((project) => (
                  <tr key={project.name}>
                    <td>{project.name}</td>
                    <td>{project.ward}</td>
                    <td>
                      <span className="pf-pms-dash-badge">{project.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function PmsDashboardShowcase({ className }: { className?: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <div className={className}>
      {imgFailed ? (
        <PmsDashboardMockup />
      ) : (
        <img
          src={PMS_DASHBOARD_IMG}
          alt={PMS_DASHBOARD_ALT}
          className="pf-pms-dash-img"
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Thekka Sathi Pro — Contractor Compliance & Bid SaaS showcase.       */
/* High-fidelity miniature of the live contractor dashboard:           */
/* qualification KPIs, Annual Compliance Vault pills, the PPMO e-GP    */
/* two-envelope checklist and the Section III shortfall/surplus bar.   */
/* ------------------------------------------------------------------ */

const THEKKA_KPIS = [
  { label: "Qualification", value: "PASS (100%)", sub: "All criteria met", tone: "emerald" },
  { label: "Best-3 AACT", value: "रु. 8.45 Cr", sub: "Avg. annual turnover", tone: "blue" },
  { label: "Bid Capacity", value: "रु. 24.8 Cr", sub: "Available headroom", tone: "amber" },
] as const;

const THEKKA_VAULT_PILLS = [
  "License Renewed ✅",
  "Tax Clearance ✅",
  "Audit FIN-1/2 ✅",
] as const;

const THEKKA_ENVELOPE_ITEMS = [
  { label: "Bid Security (Bid Bond)", envelope: "Envelope 1" },
  { label: "Power of Attorney", envelope: "Envelope 1" },
  { label: "JV Agreement (if applicable)", envelope: "Envelope 1" },
  { label: "Financial Proposal (BOQ)", envelope: "Envelope 2" },
  { label: "Rate Analysis & Price Schedule", envelope: "Envelope 2" },
] as const;

function ThekkaSathiMockup() {
  return (
    <div className="pf-thekka-dash" aria-hidden>
      {/* Top header */}
      <div className="pf-thekka-dash-topbar">
        <span className="pf-thekka-dash-brand">
          <span className="pf-thekka-dash-brand-icon">
            <HardHat size={15} />
          </span>
          <span className="pf-thekka-dash-brand-text">
            <strong>ठेक्का साथी Pro</strong>
            <small>Contractor Compliance &amp; Bid SaaS</small>
          </span>
        </span>
        <span className="pf-thekka-dash-topbar-actions">
          <span className="pf-thekka-dash-search">
            <Search size={13} /> Search tenders…
          </span>
          <span className="pf-thekka-dash-bell">
            <Bell size={15} />
            <i />
          </span>
          <span className="pf-thekka-dash-avatar">TS</span>
        </span>
      </div>

      <div className="pf-thekka-dash-body">
        {/* Left sidebar menu */}
        <div className="pf-thekka-dash-side">
          <span className="pf-thekka-dash-nav active">
            <LayoutDashboard size={14} /> Dashboard
          </span>
          <span className="pf-thekka-dash-nav">
            <FolderKanban size={14} /> Live Tenders
          </span>
          <span className="pf-thekka-dash-nav">
            <ClipboardList size={14} /> Bid Builder
          </span>
          <span className="pf-thekka-dash-nav">
            <ReceiptText size={14} /> Compliance Vault
          </span>
          <span className="pf-thekka-dash-nav">
            <Settings size={14} /> Company Profile
          </span>
          <span className="pf-thekka-dash-side-foot">
            <i /> Vault Synced
          </span>
        </div>

        {/* Main dashboard */}
        <div className="pf-thekka-dash-main">
          <div className="pf-thekka-dash-title">
            <strong>Contractor Dashboard</strong>
            <small>ठेक्का साथी Pro · PPMO e-GP Ready</small>
          </div>

          {/* KPI cards */}
          <div className="pf-thekka-dash-kpis">
            {THEKKA_KPIS.map((kpi) => (
              <div key={kpi.label} className={`pf-thekka-dash-kpi pf-thekka-dash-kpi-${kpi.tone}`}>
                <small>{kpi.label}</small>
                <b>{kpi.value}</b>
                <span>{kpi.sub}</span>
              </div>
            ))}
          </div>

          {/* Annual Compliance Vault */}
          <div className="pf-thekka-dash-vault-card">
            <div className="pf-thekka-dash-vault-head">
              <strong>Annual Compliance Vault</strong>
              <small>F/Y 2082/083</small>
            </div>
            <div className="pf-thekka-dash-vault-pills">
              {THEKKA_VAULT_PILLS.map((pill) => (
                <span key={pill} className="pf-thekka-dash-vault-pill">
                  {pill}
                </span>
              ))}
            </div>
          </div>

          {/* PPMO e-GP Two-Envelope Checklist */}
          <div className="pf-thekka-dash-check-card">
            <div className="pf-thekka-dash-check-head">
              <strong>PPMO e-GP Two-Envelope Checklist</strong>
              <small>10 + 4 items</small>
            </div>
            <ul className="pf-thekka-dash-check-list">
              {THEKKA_ENVELOPE_ITEMS.map((item) => (
                <li key={item.label}>
                  <BadgeCheck size={14} aria-hidden />
                  <span>{item.label}</span>
                  <em>{item.envelope}</em>
                </li>
              ))}
            </ul>
          </div>

          {/* Section III Shortfall / Surplus summary */}
          <div className="pf-thekka-dash-section3-card">
            <div className="pf-thekka-dash-section3-head">
              <strong>Section III — Qualification Summary</strong>
              <small>Shortfall / Surplus</small>
            </div>
            <div className="pf-thekka-dash-section3-bar" role="img" aria-label="Qualification surplus bar at 100 percent">
              <span className="pf-thekka-dash-section3-fill" />
            </div>
            <div className="pf-thekka-dash-section3-meta">
              <span>
                <i className="pf-thekka-dash-dot pf-thekka-dash-dot-ok" /> Surplus — all criteria exceeded
              </span>
              <b>100% PASS</b>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ThekkaSathiShowcase({ className }: { className?: string }) {
  return (
    <div className={className}>
      <ThekkaSathiMockup />
    </div>
  );
}

const EVALUATION_ROWS = [
  { name: "Bidder A", legal: "Pass", complete: "Pass", amount: "रु. 48,50,000" },
  { name: "Bidder B", legal: "Pass", complete: "Pass", amount: "रु. 47,20,000" },
  { name: "Bidder C", legal: "Fail", complete: "—", amount: "रु. 46,80,000" },
] as const;

function EvaluationMockup() {
  return (
    <div className="pf-eval-dash" aria-hidden>
      <div className="pf-eval-dash-topbar">
        <span className="pf-eval-dash-brand">
          <span className="pf-eval-dash-brand-icon">
            <ClipboardCheck size={15} />
          </span>
          <span className="pf-eval-dash-brand-text">
            <strong>सार्वजनिक खरिद मूल्याङ्कन प्रणाली</strong>
            <small>Bid &amp; Technical Evaluation · Single Envelope</small>
          </span>
        </span>
        <span className="pf-eval-dash-badge">L1 · Lowest Bidder</span>
      </div>
      <div className="pf-eval-dash-body">
        <div className="pf-eval-dash-table">
          <div className="pf-eval-dash-row pf-eval-dash-row-head">
            <span>Bidder</span>
            <span>Legal</span>
            <span>Completeness</span>
            <span>Evaluated Amount</span>
          </div>
          {EVALUATION_ROWS.map((row) => (
            <div key={row.name} className="pf-eval-dash-row">
              <span>{row.name}</span>
              <span className={row.legal === "Pass" ? "pf-eval-pass" : "pf-eval-fail"}>{row.legal}</span>
              <span className={row.complete === "Pass" ? "pf-eval-pass" : "pf-eval-fail"}>{row.complete}</span>
              <span>{row.amount}</span>
            </div>
          ))}
        </div>
        <div className="pf-eval-dash-foot">
          <span>
            <i className="pf-eval-dot pf-eval-dot-ok" /> Legal examination gates completeness
          </span>
          <b>BOQ · XLSX Import</b>
        </div>
      </div>
    </div>
  );
}

function EvaluationShowcase({ className }: { className?: string }) {
  return (
    <div className={className}>
      <EvaluationMockup />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Flagship Software Showcase — PMS vs ठेक्का साथी Pro, side by side.   */
/* Two equal cards (grid-cols-1 md:grid-cols-2 gap-6) with the live    */
/* dashboard mockups, key highlights and launch actions.               */
/* ------------------------------------------------------------------ */

const PMS_FLAGSHIP_HIGHLIGHTS = [
  "751+ Digitized Norms (DUDBC/DoR/DWSSM)",
  "24 Master Specifications",
  "Isolated User Committee & Contract Modes",
  "Running Bills (IPC)",
  "Hybrid Auto E-Sign",
  "Live Formula .xlsx Export",
] as const;

const THEKKA_FLAGSHIP_HIGHLIGHTS = [
  "PPMO SBD (Sept 2026) & 2083 Rules EQC Engine",
  "Bid Capacity (5×A)-B & JV Partner Gap Solver",
  "Annual 3-Milestone Compliance Vault with Mobile Camera Scanner",
  "Bilingual नेपाली सहज मोड + Voice Guide",
  "Auto-Populated Section IV Print Forms",
] as const;

const EVALUATION_FLAGSHIP_HIGHLIGHTS = [
  "Legal & Completeness Examination (Single Envelope)",
  "BOQ Import from Excel (.xlsx) with Rate Comparison",
  "Discount Handling & Lowest-Bidder Determination",
  "Print-Ready Evaluation Reports & Letters",
  "Local Browser Storage — No Server Needed",
] as const;

function FlagshipShowcase() {
  return (
    <section className="pf-flagship" aria-label="Flagship software showcase">
      <div className="pf-container">
        <div data-reveal>
          <p className="pf-eyebrow">Flagship Software</p>
          <h2 className="pf-section-title">Three systems. One engineering brain.</h2>
          <p className="pf-section-lead">
            Municipal GovTech for local governments, a commercial ConTech
            B2B SaaS for the contractors who build for them — and the bid
            evaluation workspace that scores their bids. All designed, built
            and maintained by Sudip Hayu.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Card 1 — PMS */}
          <article className="pf-flagship-card pf-flagship-card-pms" data-reveal>
            <div className="pf-flagship-visual">
              <PmsDashboardShowcase className="pf-pms-dash-frame pf-flagship-dash" />
            </div>
            <div className="pf-flagship-body">
              <p className="pf-flagship-tag">Municipal GovTech · For Rural Municipalities &amp; Local Governments</p>
              <h3>योजना व्यवस्थापन प्रणाली (PMS)</h3>
              <ul className="pf-flagship-list">
                {PMS_FLAGSHIP_HIGHLIGHTS.map((highlight) => (
                  <li key={highlight}>
                    <BadgeCheck size={16} aria-hidden /> {highlight}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="pf-btn pf-btn-dark pf-flagship-btn"
                onClick={() => navigateSpa("/pms")}
              >
                Launch PMS <ArrowRight size={17} aria-hidden />
              </button>
            </div>
          </article>

          {/* Card 2 — Thekka Sathi Pro */}
          <article className="pf-flagship-card pf-flagship-card-thekka" data-reveal style={{ transitionDelay: "120ms" }}>
            <div className="pf-flagship-visual">
              <ThekkaSathiShowcase className="pf-thekka-dash-frame pf-flagship-dash" />
            </div>
            <div className="pf-flagship-body">
              <p className="pf-flagship-tag">Contractor B2B SaaS · For Nepali Construction Contractors</p>
              <h3>ठेक्का साथी Pro (Thekka Sathi Pro)</h3>
              <ul className="pf-flagship-list">
                {THEKKA_FLAGSHIP_HIGHLIGHTS.map((highlight) => (
                  <li key={highlight}>
                    <BadgeCheck size={16} aria-hidden /> {highlight}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="pf-btn pf-btn-dark pf-flagship-btn pf-flagship-btn-thekka"
                onClick={() => navigateSpa("/thekka-sathi")}
              >
                Launch ठेक्का साथी Pro <ArrowRight size={17} aria-hidden />
              </button>
            </div>
          </article>

          {/* Card 3 — Bid & Technical Evaluation System */}
          <article className="pf-flagship-card pf-flagship-card-evaluation" data-reveal style={{ transitionDelay: "240ms" }}>
            <div className="pf-flagship-visual">
              <EvaluationShowcase className="pf-eval-dash-frame pf-flagship-dash" />
            </div>
            <div className="pf-flagship-body">
              <p className="pf-flagship-tag">Public Procurement · For Evaluation Committees &amp; Offices</p>
              <h3>Bid &amp; Technical Evaluation System</h3>
              <ul className="pf-flagship-list">
                {EVALUATION_FLAGSHIP_HIGHLIGHTS.map((highlight) => (
                  <li key={highlight}>
                    <BadgeCheck size={16} aria-hidden /> {highlight}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="pf-btn pf-btn-dark pf-flagship-btn"
                onClick={() => navigateSpa("/evaluation")}
              >
                Launch Bid Evaluation System <ArrowRight size={17} aria-hidden />
              </button>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

/* CMS image with graceful fallback — if the URL fails to load (deleted
   Storage object, typo'd URL), render the fallback instead of a broken
   image icon. `resetKey` re-arms the error state when the src changes. */
function CmsImage({
  src,
  alt,
  className,
  fallback,
  resetKey,
}: {
  src: string;
  alt: string;
  className?: string;
  fallback?: ReactNode;
  resetKey?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [resetKey, src]);
  if (!src || failed) return <>{fallback ?? null}</>;
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

/* Designed engineering placeholder shown while a real site photo hasn't
   been uploaded yet (or a CMS upload fails to load). Clean, high-contrast
   architectural card: subtle blueprint grid lines, a Lucide engineering
   icon and the caption of the photo that belongs here — never a broken
   <img> tag. `icon` lets each slot show its own trade (building, survey,
   road, water…). */
function FieldPhotoFallback({
  label,
  className,
  icon: Icon = HardHat,
}: {
  label: string;
  className?: string;
  icon?: LucideIcon;
}) {
  return (
    <span className={`pf-field-photo-fallback${className ? ` ${className}` : ""}`} aria-hidden>
      <span className="pf-field-photo-fallback-icon">
        <Icon size={26} />
      </span>
      {label.trim() && <span className="pf-field-photo-fallback-label">{label.trim()}</span>}
      <span className="pf-field-photo-fallback-path">Field photo · awaiting upload</span>
    </span>
  );
}

/* Pick a fitting engineering icon for a photo slot from its caption. */
function fieldPhotoIcon(caption: string): LucideIcon {
  const c = caption.toLowerCase();
  if (/survey|total station|topographic/.test(c)) return Landmark;
  if (/road|soling|earthwork|excavat|jcb/.test(c)) return Layers;
  if (/reservoir|water|river|hydraulic/.test(c)) return Layers;
  if (/retaining|foundation|rebar|reinforcement/.test(c)) return HardHat;
  if (/building|slab|formwork|structure|frame/.test(c)) return Building2;
  return HardHat;
}

/* ------------------------------------------------------------------ */
/* Field photo lightbox — full-size viewer for the gallery strip and   */
/* the project-card thumbnails, with prev/next navigation, keyboard    */
/* support (Esc / ← / →) and a graceful engineering placeholder tile   */
/* when a photo hasn't been uploaded yet.                              */
/* ------------------------------------------------------------------ */

type LightboxPhoto = PortfolioGalleryImage & { context: string };

function FieldPhotoLightbox({
  photos,
  index,
  onClose,
  onNavigate,
}: {
  photos: LightboxPhoto[];
  index: number;
  onClose: () => void;
  onNavigate: (index: number) => void;
}) {
  const photo = photos[index];
  const [imgFailed, setImgFailed] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setImgFailed(false);
  }, [photo?.src]);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onNavigate((index + 1) % photos.length);
      if (e.key === "ArrowLeft") onNavigate((index - 1 + photos.length) % photos.length);
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [index, photos.length, onClose, onNavigate]);

  if (!photo) return null;
  const showFallback = !photo.src || imgFailed;
  /* Captions are optional — a blank caption hides the caption bar
     completely so the photograph displays clean and full-bleed. */
  const captionText = photo.caption.trim();
  const hasCaption = captionText !== "";

  return (
    <div
      className="pf-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={hasCaption ? `Field photo — ${captionText}` : "Field photo"}
      onClick={onClose}
    >
      <div className="pf-lightbox" onClick={(e) => e.stopPropagation()}>
        <div className="pf-lightbox-toolbar">
          <span className="pf-lightbox-count">
            {index + 1} / {photos.length}
          </span>
          <span className="pf-lightbox-context">{photo.context}</span>
          <button
            type="button"
            ref={closeRef}
            className="pf-lightbox-close"
            onClick={onClose}
            aria-label="Close photo viewer"
          >
            <X size={19} />
          </button>
        </div>

        <div className="pf-lightbox-stage">
          {showFallback ? (
            <FieldPhotoFallback label={photo.caption} className="pf-field-photo-fallback-lg" icon={fieldPhotoIcon(photo.caption)} />
          ) : (
            <img
              src={photo.src}
              alt={photo.alt || photo.caption}
              className="pf-lightbox-img"
              onError={() => setImgFailed(true)}
            />
          )}
          {photos.length > 1 && (
            <>
              <button
                type="button"
                className="pf-lightbox-nav pf-lightbox-nav-prev"
                onClick={() => onNavigate((index - 1 + photos.length) % photos.length)}
                aria-label="Previous photo"
              >
                <ChevronLeft size={22} />
              </button>
              <button
                type="button"
                className="pf-lightbox-nav pf-lightbox-nav-next"
                onClick={() => onNavigate((index + 1) % photos.length)}
                aria-label="Next photo"
              >
                <ChevronRight size={22} />
              </button>
            </>
          )}
        </div>

        {hasCaption && (
          <div className="pf-lightbox-caption">
            <strong>{captionText}</strong>
            <span>Sudip Hayu · Civil Engineering field photography</span>
          </div>
        )}

        {photos.length > 1 && (
          <div className="pf-lightbox-thumbs" aria-label="All field photos">
            {photos.map((thumb, i) => (
              <button
                key={`${thumb.src}-${i}`}
                type="button"
                className={`pf-lightbox-thumb${i === index ? " active" : ""}`}
                onClick={() => onNavigate(i)}
                aria-label={thumb.caption.trim() ? `Show photo ${i + 1}: ${thumb.caption.trim()}` : `Show photo ${i + 1}`}
                aria-current={i === index ? "true" : undefined}
              >
                <CmsImage
                  src={thumb.src}
                  alt=""
                  resetKey={thumb.src}
                  fallback={<FieldPhotoFallback label={thumb.caption} className="pf-field-photo-fallback-sm" icon={fieldPhotoIcon(thumb.caption)} />}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* A4 BoQ / Rate Analysis sheet preview — pairs with the dashboard in the
   featured PMS showcase card. */
function PmsBoqSheetPreview() {
  return (
    <div className="pf-boq-sheet" aria-hidden>
      <div className="pf-boq-sheet-head">
        <strong>Bill of Quantities</strong>
        <span>Rate Analysis · A4</span>
      </div>
      <table className="pf-boq-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Unit</th>
            <th>Qty</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {PMS_BOQ_ROWS.map((row) => (
            <tr key={row.item}>
              <td>{row.item}</td>
              <td>{row.unit}</td>
              <td>{row.qty}</td>
              <td>{row.amount}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pf-boq-sheet-foot">
        <span>Abstract of Cost</span>
        <b>रु. 36,53,740</b>
      </div>
    </div>
  );
}

function scrollToSection(hash: string) {
  const el = document.querySelector(hash);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* Brand lockup — engineering monogram tile + name/role stack.
   The tile shows the initials of the CMS profile name (e.g. "SH" for
   Sudip Hayu) so the identity stays correct if the name is edited in
   the Website CMS. Used in both the sticky header and the footer. */
function BrandLockup({
  name,
  role,
  variant,
}: {
  name: string;
  role: string;
  variant: "header" | "footer";
}) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "SH";
  return (
    <>
      <span className={`pf-brand-mark pf-brand-mark-${variant}`} aria-hidden>
        {initials}
      </span>
      <span className="pf-brand-text">
        <span className="pf-brand-name">{name}</span>
        <span className="pf-brand-role">{role}</span>
      </span>
    </>
  );
}

/* Mobile quick-launch pills for PMS / ठेक्का साथी / Bid Evaluation — used in header dropdown and mobile nav */
function QuickLaunchPills({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <div className="pf-header-quicklaunch" role="group" aria-label="Quick launch">
      <button
        type="button"
        className="pf-btn pf-btn-dark pf-btn-sm"
        onClick={() => onNavigate("/pms")}
        title="Open the Project Management System"
      >
        PMS
      </button>
      <button
        type="button"
        className="pf-btn pf-btn-outline pf-btn-sm"
        onClick={() => onNavigate("/thekka-sathi")}
        title="Open Thekka Sathi — Bidding & Qualification Suite"
      >
        ठेक्का साथी
      </button>
      <button
        type="button"
        className="pf-btn pf-btn-outline pf-btn-sm"
        onClick={() => onNavigate("/evaluation")}
        title="Open the Bid & Technical Evaluation System"
      >
        Bid Evaluation
      </button>
    </div>
  );
}

/* Animated counter — counts up to `target` once `active` flips true. */
function AnimatedNumber({ target, suffix, active }: { target: number; suffix: string; active: boolean }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!active) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(target);
      return;
    }
    let raf = 0;
    const duration = 1400;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, target]);

  return (
    <>
      {display}
      {suffix}
    </>
  );
}

export default function PersonalWebsite() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("");
  const [cvOpen, setCvOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const [scrolled, setScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [statsActive, setStatsActive] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  /* Hero dual-system switcher: "pms" (Palika) or "thekka" (Contractor). */
  const [heroSystem, setHeroSystem] = useState<"pms" | "thekka">("pms");
  /* Super Admin quick-upload state for the About profile card. */
  const [aboutPhotoUploading, setAboutPhotoUploading] = useState(false);
  /* A clicked photo that isn't in the gallery list (e.g. a CMS-uploaded
     project primary) — prepended to the lightbox so it opens exactly. */
  const [lightboxExtra, setLightboxExtra] = useState<LightboxPhoto | null>(null);
  /* Super Admin login modal state. */
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const siteRef = useRef<HTMLDivElement>(null);

  /* ---- Website CMS (master_settings.portfolio_cms) ---- */
  const [cms, setCms] = useState<PortfolioCmsData>(() => normalizePortfolioCms(null));
  const [cmsEditorOpen, setCmsEditorOpen] = useState(false);
  const { isSuperAdmin } = useSuperAdminSession();
  const profile = cms.profile;
  /* Bottom dark ribbon: drop blank CMS lines. The track renders two
     identical groups so the -50% keyframe loop resets invisibly; the
     keyframes are injected inline in the ribbon markup below. */
  const marqueeItems = cms.marqueeItems.map((x) => x.trim()).filter(Boolean);

  /* Load live CMS content (falls back to rich defaults when unsaved). */
  useEffect(() => {
    let cancelled = false;
    void fetchPortfolioCms().then((data) => {
      if (!cancelled) setCms(data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /* Live updates: reflect Super Admin saves from any tab/device. */
  useEffect(() => {
    let channel: { unsubscribe: () => void } | undefined;
    let cancelled = false;
    void (async () => {
      const { supabase } = await import("@/lib/supabase");
      if (!supabase || cancelled) return;
      channel = supabase
        .channel("portfolio-cms-live")
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "master_settings", filter: "id=eq.global_config" },
          (payload) => {
            const next = (payload.new as Record<string, unknown> | null)?.portfolio_cms;
            if (next) setCms(normalizePortfolioCms(next));
          },
        )
        .subscribe();
    })();
    return () => {
      cancelled = true;
      channel?.unsubscribe();
    };
  }, []);

  /* Re-observe reveal targets + stat counters when CMS content swaps in. */
  useEffect(() => {
    const root = siteRef.current;
    if (!root) return;
    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("pf-revealed");
            revealObserver.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );
    root.querySelectorAll("[data-reveal]:not(.pf-revealed)").forEach((el) => revealObserver.observe(el));
    const statsEl = root.querySelector(".pf-stats-strip");
    let statsObserver: IntersectionObserver | undefined;
    if (statsEl && !statsActive) {
      statsObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            setStatsActive(true);
            statsObserver?.disconnect();
          }
        },
        { threshold: 0.35 },
      );
      statsObserver.observe(statsEl);
    }
    return () => {
      revealObserver.disconnect();
      statsObserver?.disconnect();
    };
  }, [cms, statsActive]);

  /* Highlight the nav link for the section currently in view. */
  useEffect(() => {
    const ids = NAV_LINKS.map((l) => l.href.slice(1));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveSection(`#${entry.target.id}`);
        }
      },
      { rootMargin: "-40% 0px -55% 0px", threshold: 0 }
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  /* The portfolio is a light, print-free page — make sure no PMS dark
     theme class or print marker leaks into it, and restore the PMS
     title/theme when leaving. */
  useEffect(() => {
    const prevTitle = document.title;
    document.title = "Sudip Hayu | Sub-Engineer & Software Developer";
    document.documentElement.classList.remove("dark");
    document.documentElement.dataset.ecTheme = "light";
    clearPrintClasses();
    return () => {
      document.title = prevTitle;
    };
  }, []);

  /* Dynamic browser tab title from Website CMS profile (updates live
     when Super Admin CMS name/designation changes). */
  useEffect(() => {
    document.title = `${profile.name || "Sudip Hayu"} | ${profile.designation || "Sub-Engineer & Software Developer"}`;
  }, [profile.name, profile.designation]);

  /* Header shadow + back-to-top visibility + scroll progress bar. */
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /* Scroll-reveal + stat counters are handled by the CMS-aware effect
     above (re-runs when live content swaps in). */

  /* Close the CV modal with Escape and lock body scroll while open. */
  useEffect(() => {
    if (!cvOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCvOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [cvOpen]);

  /* Keep the open FAQ index valid when CMS content changes length. */
  useEffect(() => {
    if (openFaq >= cms.faqs.length) setOpenFaq(cms.faqs.length ? 0 : -1);
  }, [cms.faqs.length, openFaq]);

  const goToSection = (hash: string) => {
      setMenuOpen(false);
      scrollToSection(hash);
    };
  
    const handleQuickLaunch = (path: string) => {
      setMenuOpen(false);
      navigateSpa(path);
    };

  const handleContactSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const subject = form.subject.trim() || `Website enquiry — ${profile.website}`;
    const body = [
      `Name: ${form.name.trim()}`,
      `Email: ${form.email.trim()}`,
      "",
      form.message.trim(),
    ].join("\n");
    const mailto = `mailto:${profile.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    /* Open in a hidden iframe so a missing mail handler doesn't navigate
       away or lose the typed message; keep the form filled on failure. */
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    iframe.src = mailto;
    document.body.appendChild(iframe);
    window.setTimeout(() => iframe.remove(), 4000);
    toast.success(`Opening your email app — your message is addressed to ${profile.email}.`);
  };

  /* Download CV: always open the built-in executive CV viewer — when
     Sudip has also uploaded a custom CV PDF in the CMS, the viewer
     offers an additional "Open Uploaded PDF" button alongside it. */
  const handleDownloadCv = () => {
    setCvOpen(true);
  };

  const openProjectLink = (project: PortfolioProject) => {
    const link = project.link.trim();
    if (!link) return;
    if (link.startsWith("/")) {
      navigateSpa(link);
    } else {
      window.open(link, "_blank", "noopener,noreferrer");
    }
  };

  /* Field gallery: Sudip's uploaded site photos (CMS-managed, unlimited).
     Clicking any tile — here or on a project card — opens the lightbox. */
  const galleryPhotos: LightboxPhoto[] = cms.gallery.map((photo) => ({
    ...photo,
    context: "Field Engineering & Site Supervision",
  }));

  /* Super Admin quick-upload on the About card: compress the chosen
     photo (~120–180 KB), upload it to the `project-media` bucket under
     `portfolio/`, then persist the new `profile.photoUrl` through the
     same `merge_master_settings` RPC (`p_key: 'portfolio_cms'`) the CMS
     editor uses — so PMS master data is never touched. The live site
     updates immediately via the realtime subscription above. */
  const handleAboutPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    setAboutPhotoUploading(true);
    try {
      const res = await compressAndUploadPortfolioImage(file, "profile-photo");
      const next: PortfolioCmsData = {
        ...cms,
        profile: { ...cms.profile, photoUrl: res.src },
      };
      const result = await savePortfolioCms(next);
      if (result.ok && result.data) {
        setCms(result.data);
        toast.success("Profile photo updated — the About section now shows it.");
      } else {
        toast.error(result.error || "Could not save the profile photo. Please try again.");
      }
    } catch {
      toast.error("Could not read that image file.");
    } finally {
      setAboutPhotoUploading(false);
    }
  };

  const openGalleryPhoto = (src: string, caption?: string, alt?: string) => {
    const idx = galleryPhotos.findIndex((p) => p.src === src);
    if (idx >= 0) {
      setLightboxExtra(null);
      setLightboxIndex(idx);
    } else {
      /* CMS-uploaded primary not in the gallery list — open it first. */
      setLightboxExtra({
        src,
        /* Captions are optional — a blank caption stays blank so the
           lightbox shows the clean full-bleed photo with no caption bar
           and no fallback text. */
        caption: caption?.trim() ?? "",
        alt: alt?.trim() || caption?.trim() || "",
        context: "Field Engineering & Site Supervision",
      });
      setLightboxIndex(0);
    }
  };

  /* Super Admin login handler */
  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginError("");
    setLoginLoading(true);
    try {
      const { supabase } = await import("@/lib/supabase");
      if (!supabase) {
        setLoginError("Supabase is not configured.");
        return;
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (error) {
        setLoginError(error.message);
        return;
      }
      const userEmail = data.user?.email?.toLowerCase();
      if (userEmail !== "sudiphayu@gmail.com") {
        setLoginError("Access restricted to Super Admin only.");
        await supabase.auth.signOut();
        return;
      }
      setLoginModalOpen(false);
      setLoginEmail("");
      setLoginPassword("");
      setCmsEditorOpen(true);
    } catch {
      setLoginError("An unexpected error occurred. Please try again.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSignOut = async () => {
    const { supabase } = await import("@/lib/supabase");
    if (supabase) {
      await supabase.auth.signOut();
    }
    setCmsEditorOpen(false);
  };

  const openLoginModal = () => {
    setLoginModalOpen(true);
  };

  return (
    <div className="pf-site w-full max-w-full overflow-x-hidden" ref={siteRef}>
      {/* Scroll progress */}
      <div className="pf-scroll-progress" aria-hidden>
        <span style={{ transform: `scaleX(${scrollProgress})` }} />
      </div>

      {/* ---------- Sticky minimalist header ---------- */}
            <header className={`pf-header${scrolled ? " pf-header-scrolled" : ""} print:hidden`}>
              <div className="pf-header-inner">
                <a
                  href="#top"
                  className="pf-brand"
                  aria-label={`${profile.name} — ${profile.designation}`}
                  onClick={(e) => {
                    e.preventDefault();
                    setMenuOpen(false);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  <BrandLockup name={profile.name} role={profile.tagline} variant="header" />
                </a>
      
                <nav className="pf-nav" aria-label="Website sections">
                  {NAV_LINKS.map((link) => (
                    <a
                      key={link.href}
                      href={link.href}
                      className={activeSection === link.href ? "active" : undefined}
                      aria-current={activeSection === link.href ? "true" : undefined}
                      onClick={(e) => {
                        e.preventDefault();
                        goToSection(link.href);
                      }}
                    >
                      {link.label}
                    </a>
                  ))}
                </nav>
      
                <div className="pf-header-actions">
                  {/* Desktop: Quick launch pills + talk button + admin lock */}
                  <div className="pf-header-desktop-actions hidden md:flex">
                    <QuickLaunchPills onNavigate={navigateSpa} />
                    <button
                      type="button"
                      className="pf-btn pf-btn-outline pf-btn-sm pf-talk-btn"
                      onClick={() => goToSection("#contact")}
                    >
                      Let&apos;s talk
                    </button>
                    {/* Super Admin lock button — opens login modal when not authenticated, opens CMS when authenticated */}
                    <button
                      type="button"
                      className="pf-btn pf-btn-ghost pf-btn-sm pf-admin-lock-btn"
                      onClick={isSuperAdmin ? () => setCmsEditorOpen(true) : openLoginModal}
                      title={isSuperAdmin ? "Open Website CMS" : "Super Admin login"}
                      aria-label={isSuperAdmin ? "Open Website CMS" : "Super Admin login"}
                    >
                      {isSuperAdmin ? <User size={18} aria-hidden /> : <Lock size={18} aria-hidden />}
                    </button>
                  </div>
      
                  {/* Mobile: hamburger menu only */}
                  <button
                    type="button"
                    className="pf-menu-btn md:hidden"
                    onClick={() => setMenuOpen((v) => !v)}
                    aria-expanded={menuOpen}
                    aria-label={menuOpen ? "Close menu" : "Open menu"}
                  >
                    {menuOpen ? <X size={20} /> : <Menu size={20} />}
                  </button>
                </div>
              </div>
      
              {menuOpen && (
                <nav className="pf-mobile-nav" aria-label="Website sections (mobile)">
                  {NAV_LINKS.map((link) => (
                    <a
                      key={link.href}
                      href={link.href}
                      className={activeSection === link.href ? "active" : undefined}
                      aria-current={activeSection === link.href ? "true" : undefined}
                      onClick={(e) => {
                        e.preventDefault();
                        goToSection(link.href);
                      }}
                    >
                      {link.label}
                    </a>
                  ))}
                  <div className="pf-mobile-actions">
                    <QuickLaunchPills onNavigate={handleQuickLaunch} />
                    <button
                      type="button"
                      className="pf-btn pf-btn-outline pf-btn-sm"
                      onClick={() => goToSection("#contact")}
                    >
                      Let&apos;s talk
                    </button>
                    {/* Super Admin lock in mobile menu */}
                    <button
                      type="button"
                      className="pf-btn pf-btn-ghost pf-btn-sm pf-admin-lock-btn"
                      onClick={isSuperAdmin ? () => { setMenuOpen(false); setCmsEditorOpen(true); } : () => { setMenuOpen(false); openLoginModal(); }}
                      title={isSuperAdmin ? "Open Website CMS" : "Super Admin login"}
                      aria-label={isSuperAdmin ? "Open Website CMS" : "Super Admin login"}
                    >
                      {isSuperAdmin ? <User size={18} aria-hidden /> : <Lock size={18} aria-hidden />}
                      <span>{isSuperAdmin ? "Website CMS" : "Super Admin"}</span>
                    </button>
                  </div>
                </nav>
              )}
            </header>

      <main id="top">
        {/* ---------- Hero (split) ---------- */}
                <section className="pf-hero">
                  <div className="pf-container">
                    <div className="pf-hero-split">
                      {/* Left — display typography + summary + CTAs */}
                      <div className="pf-hero-copy" data-reveal style={{ transitionDelay: "0ms" }}>
                        <p className="pf-overline pf-hero-anim" style={{ animationDelay: "0ms" }}>
                          <span className="pf-overline-dot" aria-hidden />
                          {profile.overline}
                        </p>
                        <h1 className="pf-hero-title pf-hero-anim" style={{ animationDelay: "90ms" }}>
                          {profile.designation.includes("&") ? (
                            <>
                              {profile.designation.split("&")[0].trim()}{" "}
                              <span className="pf-hero-title-accent">
                                &amp; {profile.designation.split("&").slice(1).join("&").trim()}
                              </span>
                            </>
                          ) : (
                            profile.designation
                          )}
                        </h1>
                        <p className="pf-hero-lead pf-hero-anim" style={{ animationDelay: "180ms" }}>
                          {profile.bio}
                        </p>
                        <div className="pf-hero-cta pf-hero-anim" style={{ animationDelay: "270ms" }}>
                          <button
                            type="button"
                            className="pf-btn pf-btn-dark"
                            onClick={handleDownloadCv}
                          >
                            <Download size={17} aria-hidden /> Download CV
                          </button>
                          <button
                            type="button"
                            className="pf-btn pf-btn-outline"
                            onClick={() => navigateSpa("/pms")}
                          >
                            Launch PMS <ArrowRight size={17} aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="pf-btn pf-btn-outline pf-btn-thekka"
                            onClick={() => navigateSpa("/thekka-sathi")}
                          >
                            Launch ठेक्का साथी Pro <ArrowRight size={17} aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="pf-btn pf-btn-outline"
                            onClick={() => navigateSpa("/evaluation")}
                          >
                            Launch Bid Evaluation <ArrowRight size={17} aria-hidden />
                          </button>
                        </div>
                        <ul className="pf-hero-creds pf-hero-anim" style={{ animationDelay: "360ms" }}>
                          {HERO_CREDENTIALS.map((cred) => (
                            <li key={cred.label}>
                              <cred.icon size={15} aria-hidden /> {cred.label}
                            </li>
                          ))}
                        </ul>
                      </div>
        
                      {/* Right — macOS-style browser frame with a dual-system switcher:
                          PMS (Palika) ⇄ Thekka Sathi Pro (Contractor) */}
                      <div className="pf-hero-visual" data-reveal style={{ transitionDelay: "120ms" }}>
                        <div className="pf-hero-switcher print:hidden" role="tablist" aria-label="Preview system">
                          <button
                            type="button"
                            role="tab"
                            aria-selected={heroSystem === "pms"}
                            className={`pf-hero-switch-tab${heroSystem === "pms" ? " active" : ""}`}
                            onClick={() => setHeroSystem("pms")}
                          >
                            🏛️ PMS (Palika)
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={heroSystem === "thekka"}
                            className={`pf-hero-switch-tab${heroSystem === "thekka" ? " active" : ""}`}
                            onClick={() => setHeroSystem("thekka")}
                          >
                            🏗️ ठेक्का साथी Pro (Contractor)
                          </button>
                        </div>
                        <button
                          type="button"
                          className="pf-browser"
                          onClick={() => navigateSpa(heroSystem === "pms" ? "/pms" : "/thekka-sathi")}
                          aria-label={
                            heroSystem === "pms"
                              ? "Open the Demo Rural Municipality PMS Executive Dashboard"
                              : "Open Thekka Sathi Pro — Contractor Compliance & Bid SaaS"
                          }
                        >
                          <span className="pf-browser-bar">
                            <span className="pf-browser-dots" aria-hidden>
                              <i />
                              <i />
                              <i />
                            </span>
                            <span className="pf-browser-nav" aria-hidden>
                              <RotateCw size={13} />
                            </span>
                            <span className="pf-browser-url">
                              <Lock size={12} aria-hidden />{" "}
                              {heroSystem === "pms"
                                ? "demo-pms.sudiphayu.com.np"
                                : "thekka-sathi.sudiphayu.com.np"}
                            </span>
                          </span>
                          {heroSystem === "pms" ? (
                            <PmsDashboardShowcase className="pf-pms-dash-frame" />
                          ) : (
                            <ThekkaSathiShowcase className="pf-thekka-dash-frame" />
                          )}
                        </button>
                        <span className="pf-hero-chip pf-hero-chip-live" aria-hidden>
                          <i /> Live System
                        </span>
                        <span className="pf-hero-chip pf-hero-chip-sync" aria-hidden>
                          <BadgeCheck size={15} /> Cloud Synced · Realtime
                        </span>
                        <p className="pf-hero-visual-caption">
                          {heroSystem === "pms"
                            ? "Live preview — Demo Rural Municipality PMS Executive Dashboard"
                            : "Live preview — Thekka Sathi Pro Contractor Compliance & Bid SaaS"}
                        </p>
                      </div>
                    </div>
        
                    {/* 4-column metrics bar */}
                    <dl className="pf-stats-strip">
                      {profile.stats.map((stat, i) => {
                        const StatIcon = STAT_ICONS[i % STAT_ICONS.length];
                        return (
                          <div key={`${stat.label}-${i}`} className="pf-stat">
                            <span className="pf-stat-icon" aria-hidden>
                              <StatIcon size={19} />
                            </span>
                            <dt>{stat.label}</dt>
                            <dd>
                              <AnimatedNumber target={stat.value} suffix={stat.suffix} active={statsActive} />
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  </div>
                </section>

        {/* ---------- Capability marquee (bottom dark ribbon) ---------- */}
        {/* Keyframes are injected inline so Tailwind's purge can never
            strip them; the track holds two identical groups so the -50%
            loop resets invisibly. Pauses on hover. */}
        <style>{`
          @keyframes portfolio-ribbon-scroll {
            0% { transform: translate3d(0, 0, 0); }
            100% { transform: translate3d(-50%, 0, 0); }
          }
          .portfolio-ribbon-track {
            display: flex;
            width: max-content;
            animation: portfolio-ribbon-scroll 28s linear infinite;
            will-change: transform;
          }
          .portfolio-ribbon-wrapper:hover .portfolio-ribbon-track {
            animation-play-state: paused;
          }
        `}</style>
        <div
          className="portfolio-ribbon-wrapper w-full max-w-full overflow-hidden bg-[#063730] text-white py-3 select-none print:hidden"
          role="img"
          aria-label={`Highlights: ${marqueeItems.join(", ")}`}
        >
          <div className="portfolio-ribbon-track" aria-hidden>
            {[0, 1].map((copy) => (
              <div
                key={`ribbon-copy-${copy}`}
                className="shrink-0 flex items-center gap-6 px-3 whitespace-nowrap"
              >
                {marqueeItems.map((item, i) => (
                  <span
                    key={`${item}-${i}`}
                    className="pf-marquee-item flex items-center whitespace-nowrap"
                  >
                    {item} <span className="pf-marquee-dot" />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* ---------- Norms & stack band ---------- */}
        <section className="pf-norms" aria-label="Engineering norms and technology stack">
          <div className="pf-container">
            <div className="pf-norms-grid">
              <div className="pf-norms-col" data-reveal>
                <p className="pf-norms-title">Standards I build to</p>
                <ul className="pf-norms-list">
                  {NORMS.map((norm) => (
                    <li key={norm.code}>
                      <strong>{norm.code}</strong>
                      <span>{norm.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="pf-norms-col" data-reveal style={{ transitionDelay: "120ms" }}>
                <p className="pf-norms-title">Technology stack</p>
                <ul className="pf-stack-list">
                  {STACK.map((tech) => (
                    <li key={tech}>{tech}</li>
                  ))}
                </ul>
                <p className="pf-norms-note">
                  The same stack powers the live PMS and ठेक्का साथी Pro —
                  open them below to see both running in production.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Flagship Software Showcase (PMS vs ठेक्का साथी Pro) ---------- */}
        <FlagshipShowcase />

        {/* ---------- About ---------- */}
        <section id="about" className="pf-section">
          <div className="pf-container pf-about-grid">
            <div className="pf-about-visual" data-reveal>
              <CmsImage
                src={profile.photoUrl}
                alt={`${profile.name} — ${profile.designation}`}
                resetKey={profile.photoUrl}
                fallback={
                  <span className="pf-about-photo-fallback" aria-hidden>
                    <span className="pf-about-photo-initials">
                      {profile.name
                        .split(/\s+/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((w) => w[0]?.toUpperCase() ?? "")
                        .join("") || "SH"}
                    </span>
                  </span>
                }
              />
              <div className="pf-about-badge" aria-hidden>
                <Award size={22} />
                <span>
                  <strong>7+ Years</strong>
                  <small>Local Gov Experience</small>
                </span>
              </div>
              {isSuperAdmin && (
                <label
                  className={`pf-about-photo-upload${aboutPhotoUploading ? " is-busy" : ""}`}
                  title="Upload or replace the profile photo (Super Admin)"
                >
                  {aboutPhotoUploading ? (
                    <Loader2 size={14} className="pf-about-photo-upload-spin" aria-hidden />
                  ) : (
                    <Upload size={14} aria-hidden />
                  )}
                  {aboutPhotoUploading
                    ? "Uploading…"
                    : profile.photoUrl
                      ? "Replace photo"
                      : "Upload photo"}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={handleAboutPhotoUpload}
                    disabled={aboutPhotoUploading}
                  />
                </label>
              )}
            </div>
            <div className="pf-about-copy" data-reveal style={{ transitionDelay: "120ms" }}>
              <p className="pf-eyebrow">About</p>
              <h2 className="pf-section-title">
                Engineering rigour, software craftsmanship.
              </h2>
              <p className="pf-about-narrative">{profile.aboutText1}</p>
              <p className="pf-about-narrative">{profile.aboutText2}</p>
              <div className="pf-about-cards">
                <div className="pf-about-card">
                  <span className="pf-about-card-icon" aria-hidden>
                    <GraduationCap size={18} />
                  </span>
                  <div>
                    <strong>Education</strong>
                    <p>
                      Diploma in Civil Engineering — Nepal Polytechnic Institute
                      (NPI) · BE Civil — Purbanchal University (4th year running)
                    </p>
                  </div>
                </div>
                <div className="pf-about-card">
                  <span className="pf-about-card-icon" aria-hidden>
                    <Building2 size={18} />
                  </span>
                  <div>
                    <strong>Experience</strong>
                    <p>
                      7+ years as a Local Government Sub-Engineer (स्थानीय तह) —
                      civil design, surveying, estimation, rate analysis,
                      running bills &amp; site supervision
                    </p>
                  </div>
                </div>
              </div>
              <ul className="pf-about-points">
                <li>Enterprise GovTech software — योजना व्यवस्थापन प्रणाली (PMS)</li>
                <li>Commercial ConTech B2B SaaS — ठेक्का साथी Pro (Thekka Sathi Pro)</li>
              </ul>
            </div>
          </div>
        </section>

        {/* ---------- Selected Work ---------- */}
        <section id="work" className="pf-section pf-section-soft">
          <div className="pf-container">
            <div data-reveal>
              <p className="pf-eyebrow">Selected Work</p>
              <h2 className="pf-section-title">
                Turning field experience into real outcomes
              </h2>
              <p className="pf-section-lead">
                From the survey peg to the signed bill — and the software that
                ties it all together.
              </p>
            </div>

            <div className="pf-work-grid">
              {cms.projects.map((project, i) => {
                const clickable = project.link.trim() !== "";
                const isFeatured = project.featured;
                return (
                  <article
                    key={project.id}
                    data-reveal
                    style={{ transitionDelay: `${(i % 2) * 120}ms` }}
                    className={`pf-work-card${isFeatured ? " pf-work-card-featured" : ""}`}
                    onClick={clickable ? () => openProjectLink(project) : undefined}
                    role={clickable ? "button" : undefined}
                    tabIndex={clickable ? 0 : undefined}
                    aria-label={clickable ? `Open ${project.title}` : undefined}
                    onKeyDown={
                      clickable
                        ? (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openProjectLink(project);
                            }
                          }
                        : undefined
                    }
                  >
                    <span className="pf-work-arrow" aria-hidden>
                      <ArrowUpRight size={20} />
                    </span>
                    {isFeatured ? (
                      <div
                      className={`pf-work-visual ${
                        project.id === "thekka-sathi"
                          ? "pf-work-visual-thekka"
                          : project.id === "bid-evaluation"
                            ? "pf-work-visual-evaluation"
                            : "pf-work-visual-pms"
                      }`}
                    >
                      <CmsImage
                        src={project.imageUrl}
                        alt={project.title}
                        resetKey={project.imageUrl}
                        fallback={
                          project.id === "thekka-sathi" ? (
                            <ThekkaSathiShowcase className="pf-thekka-dash-frame pf-thekka-dash-frame-featured" />
                          ) : project.id === "bid-evaluation" ? (
                            <EvaluationShowcase className="pf-eval-dash-frame pf-eval-dash-frame-featured" />
                          ) : (
                            <>
                              <PmsDashboardShowcase className="pf-pms-dash-frame pf-pms-dash-frame-featured" />
                              <PmsBoqSheetPreview />
                            </>
                          )
                        }
                      />
                    </div>
                    ) : (
                      <div className="pf-work-visual pf-work-visual-photo">
                        <button
                          type="button"
                          className="pf-work-photo-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            openGalleryPhoto(project.imageUrl, project.title, project.title);
                          }}
                          aria-label={`View field photo: ${project.title}`}
                          title="View full-size field photo"
                        >
                          <CmsImage
                            src={project.imageUrl}
                            alt={project.title}
                            resetKey={project.imageUrl}
                            fallback={<FieldPhotoFallback label={project.title} icon={fieldPhotoIcon(project.title)} />}
                          />
                          <span className="pf-work-photo-expand" aria-hidden>
                            <Expand size={16} />
                          </span>
                        </button>
                        {project.badge && (
                          <span className="pf-work-badge">{project.badge}</span>
                        )}
                      </div>
                    )}
                    <div className="pf-work-body">
                      <p className="pf-work-tag">{project.category}</p>
                      <h3>{project.title}</h3>
                      <p>{project.description}</p>
                      {project.meta && <p className="pf-work-meta">{project.meta}</p>}
                      {project.galleryImages.length > 0 && (
                        <div className="pf-work-thumbs" aria-label={`More field photos — ${project.title}`}>
                          {project.galleryImages.map((thumb) => (
                            <button
                              key={thumb.src}
                              type="button"
                              className="pf-work-thumb"
                              onClick={(e) => {
                                e.stopPropagation();
                                openGalleryPhoto(thumb.src, thumb.caption, thumb.alt);
                              }}
                              aria-label={thumb.caption.trim() ? `View field photo: ${thumb.caption.trim()}` : "View field photo"}
                              title={thumb.caption.trim() || undefined}
                            >
                              <CmsImage
                                src={thumb.src}
                                alt={thumb.alt || thumb.caption}
                                resetKey={thumb.src}
                                fallback={<FieldPhotoFallback label={thumb.caption} className="pf-field-photo-fallback-sm" icon={fieldPhotoIcon(thumb.caption)} />}
                              />
                            </button>
                          ))}
                        </div>
                      )}
                      {project.linkLabel && (
                        <span className="pf-work-link">
                          {project.linkLabel} <ArrowUpRight size={16} aria-hidden />
                        </span>
                      )}
                      {project.id === "thekka-sathi" && (
                        <button
                          type="button"
                          className="pf-btn pf-btn-dark pf-work-launch-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigateSpa("/thekka-sathi");
                          }}
                        >
                          Launch ठेक्का साथी Pro <ArrowUpRight size={16} aria-hidden />
                        </button>
                      )}
                      {project.id === "bid-evaluation" && (
                        <button
                          type="button"
                          className="pf-btn pf-btn-dark pf-work-launch-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigateSpa("/evaluation");
                          }}
                        >
                          Launch Bid Evaluation System <ArrowUpRight size={16} aria-hidden />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* ---------- Field Engineering & Site Supervision Gallery ---------- */}
            <div className="pf-field-gallery" data-reveal>
              <div className="pf-field-gallery-head">
                <div>
                  <p className="pf-eyebrow">Field Engineering &amp; Site Supervision Gallery</p>
                  <h3 className="pf-field-gallery-title">
                    Real sites. Real supervision. Click any photo to inspect it full-size.
                  </h3>
                </div>
                <p className="pf-field-gallery-note">
                  Sudip Hayu&apos;s own civil engineering field photography — foundation to
                  superstructure, reinforcement &amp; quality control, survey and road works.
                  {isSuperAdmin && " Upload or replace any photo from the Website CMS."}
                </p>
              </div>
              <div className="pf-field-gallery-grid">
                {galleryPhotos.map((photo, i) => (
                  <button
                    key={`${photo.src}-${i}`}
                    type="button"
                    className="pf-field-tile"
                    onClick={() => {
                      setLightboxExtra(null);
                      setLightboxIndex(i);
                    }}
                    aria-label={photo.caption.trim() ? `View field photo: ${photo.caption.trim()}` : "View field photo"}
                  >
                    <CmsImage
                      src={photo.src}
                      alt={photo.alt || photo.caption}
                      resetKey={photo.src}
                      fallback={<FieldPhotoFallback label={photo.caption} icon={fieldPhotoIcon(photo.caption)} />}
                    />
                    {photo.caption.trim() && (
                      <span className="pf-field-tile-caption">
                        <span>{photo.caption.trim()}</span>
                        <Expand size={15} aria-hidden />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Services ---------- */}
        <section id="services" className="pf-section">
          <div className="pf-container">
            <div data-reveal>
              <p className="pf-eyebrow">Services</p>
              <h2 className="pf-section-title">What I can do for your municipality</h2>
            </div>
            <div className="pf-services-grid">
              {cms.services.map((service, i) => {
                const ServiceIcon = SERVICE_ICONS[i % SERVICE_ICONS.length];
                return (
                  <article
                    key={`${service.num}-${i}`}
                    className="pf-service-card"
                    data-reveal
                    style={{ transitionDelay: `${i * 90}ms` }}
                  >
                    <div className="pf-service-head">
                      <span className="pf-service-icon" aria-hidden>
                        <ServiceIcon size={22} />
                      </span>
                      <p className="pf-service-num">{service.num}</p>
                    </div>
                    <h3>{service.title}</h3>
                    <p>{service.text}</p>
                    <ul className="pf-service-points">
                      {service.points.map((point) => (
                        <li key={point}>{point}</li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ---------- Experience ---------- */}
        <section id="experience" className="pf-section pf-section-soft">
          <div className="pf-container">
            <div data-reveal>
              <p className="pf-eyebrow">Experience</p>
              <h2 className="pf-section-title">Education &amp; experience</h2>
            </div>
            <ol className="pf-timeline">
              {cms.timeline.map((item, i) => {
                const TimelineIcon = TIMELINE_ICONS[i % TIMELINE_ICONS.length];
                return (
                  <li
                    key={`${item.title}-${i}`}
                    className="pf-timeline-item"
                    data-reveal
                    style={{ transitionDelay: `${i * 100}ms` }}
                  >
                    <span className="pf-timeline-icon" aria-hidden>
                      <TimelineIcon size={20} />
                    </span>
                    <p className="pf-timeline-period">{item.period}</p>
                    <div className="pf-timeline-body">
                      <div className="pf-timeline-head">
                        <h3>{item.title}</h3>
                      </div>
                      <p className="pf-timeline-org">{item.org}</p>
                      <p>{item.text}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* ---------- FAQ ---------- */}
        <section id="faq" className="pf-section">
          <div className="pf-container pf-faq-grid">
            <div className="pf-faq-intro" data-reveal>
              <p className="pf-eyebrow">FAQ</p>
              <h2 className="pf-section-title">Frequently asked questions</h2>
              <p className="pf-faq-intro-text">
                Municipal engineering, GovTech deployment, or a custom system
                for your office — start here, or email directly and I&apos;ll
                reply with next steps.
              </p>
              <div className="pf-faq-intro-actions">
                <a className="pf-btn pf-btn-dark" href={`mailto:${profile.email}`}>
                  <Mail size={16} aria-hidden /> {profile.email}
                </a>
                <button
                  type="button"
                  className="pf-btn pf-btn-outline"
                  onClick={() => navigateSpa("/pms")}
                >
                  Try the live PMS <ArrowUpRight size={16} aria-hidden />
                </button>
                <button
                  type="button"
                  className="pf-btn pf-btn-outline pf-btn-thekka"
                  onClick={() => navigateSpa("/thekka-sathi")}
                >
                  Try Thekka Sathi Pro <ArrowUpRight size={16} aria-hidden />
                </button>
                <button
                  type="button"
                  className="pf-btn pf-btn-outline"
                  onClick={() => navigateSpa("/evaluation")}
                >
                  Try Bid Evaluation <ArrowUpRight size={16} aria-hidden />
                </button>
              </div>
            </div>
            <div className="pf-faq-list">
              {cms.faqs.map((faq, i) => {
                const open = openFaq === i;
                return (
                  <div
                    key={`${faq.q}-${i}`}
                    className={`pf-faq-item${open ? " open" : ""}`}
                    data-reveal
                    style={{ transitionDelay: `${i * 80}ms` }}
                  >
                    <button
                      type="button"
                      className="pf-faq-question"
                      aria-expanded={open}
                      aria-controls={`pf-faq-panel-${i}`}
                      id={`pf-faq-button-${i}`}
                      onClick={() => setOpenFaq(open ? -1 : i)}
                    >
                      <span>{faq.q}</span>
                      <ChevronDown size={20} aria-hidden className="pf-faq-chevron" />
                    </button>
                    <div
                      className="pf-faq-panel"
                      id={`pf-faq-panel-${i}`}
                      role="region"
                      aria-labelledby={`pf-faq-button-${i}`}
                      hidden={!open}
                    >
                      <div className="pf-faq-panel-inner">
                        <p>{faq.a}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ---------- Contact / CTA ---------- */}
        <section id="contact" className="pf-section pf-contact-section">
          <div className="pf-container">
            <div className="pf-cta-banner" data-reveal>
              <CmsImage
                src={cms.gallery[0]?.src ?? ""}
                alt=""
                className="pf-cta-bg"
                resetKey={cms.gallery[0]?.src ?? ""}
                fallback={null}
              />
              <div className="pf-cta-copy">
                <p className="pf-eyebrow pf-eyebrow-light">Contact</p>
                <h2>Let&apos;s build together</h2>
                <p>
                  For local government infrastructure work, civil
                  engineering design, surveying and quantity estimation,
                  custom GovTech software for your office, or ठेक्का साथी Pro
                  for your contracting company — send a message or email
                  directly.
                </p>
                <ul className="pf-contact-details">
                  <li>
                    <Mail size={17} aria-hidden />
                    <a href={`mailto:${profile.email}`}>{profile.email}</a>
                  </li>
                  <li>
                    <MapPin size={17} aria-hidden /> {profile.location}
                  </li>
                </ul>
                <div className="pf-cta-actions">
                  <button
                    type="button"
                    className="pf-btn pf-btn-light"
                    onClick={handleDownloadCv}
                  >
                    <Download size={16} aria-hidden /> Download CV
                  </button>
                  <button
                    type="button"
                    className="pf-btn pf-btn-ghost-light"
                    onClick={() => navigateSpa("/pms")}
                  >
                    Open PMS <ArrowUpRight size={16} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="pf-btn pf-btn-ghost-light"
                    onClick={() => navigateSpa("/thekka-sathi")}
                  >
                    Open ठेक्का साथी Pro <ArrowUpRight size={16} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="pf-btn pf-btn-ghost-light"
                    onClick={() => navigateSpa("/evaluation")}
                  >
                    Open Bid Evaluation <ArrowUpRight size={16} aria-hidden />
                  </button>
                </div>
              </div>

              <form className="pf-contact-form" onSubmit={handleContactSubmit}>
                <label>
                  <span>Your name</span>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Full name"
                    autoComplete="name"
                  />
                </label>
                <label>
                  <span>Email address</span>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="you@example.com"
                    autoComplete="email"
                  />
                </label>
                <label>
                  <span>Subject</span>
                  <input
                    type="text"
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    placeholder="Estimation support, software, surveying…"
                  />
                </label>
                <label>
                  <span>Message</span>
                  <textarea
                    required
                    rows={4}
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    placeholder="Tell me about your project or requirement…"
                  />
                </label>
                <button type="submit" className="pf-btn pf-btn-light pf-form-submit">
                  <Send size={16} aria-hidden /> Send Message
                </button>
                <p className="pf-form-note">
                  Opens your email app addressed to {profile.email} — no
                  data is stored on this website.
                </p>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* ---------- Field photo lightbox ---------- */}
      {lightboxIndex !== null && (galleryPhotos.length > 0 || lightboxExtra) && (
        <FieldPhotoLightbox
          photos={lightboxExtra ? [lightboxExtra, ...galleryPhotos] : galleryPhotos}
          index={Math.min(lightboxIndex, (lightboxExtra ? galleryPhotos.length : galleryPhotos.length - 1))}
          onClose={() => {
            setLightboxIndex(null);
            setLightboxExtra(null);
          }}
          onNavigate={setLightboxIndex}
        />
      )}

      {/* ---------- Back to top ---------- */}
      <button
        type="button"
        className={`pf-back-top${scrolled ? " visible" : ""}`}
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        aria-label="Back to top"
        tabIndex={scrolled ? 0 : -1}
      >
        <ArrowUp size={19} />
      </button>

      {/* ---------- Super Admin Website CMS (super_admin only) ---------- */}
      {isSuperAdmin && (
        <>
          <PortfolioCmsFab onClick={() => setCmsEditorOpen(true)} />
          <PortfolioCmsDrawer
            open={cmsEditorOpen}
            initialData={cms}
            onClose={() => setCmsEditorOpen(false)}
            onSaved={(data) => setCms(data)}
            onSignOut={handleSignOut}
          />
        </>
      )}

      {/* ---------- Footer ---------- */}
      <footer className="pf-footer">
        <div className="pf-container pf-footer-inner">
          <a
            href="#top"
            className="pf-brand pf-brand-footer"
            aria-label={`${profile.name} — ${profile.designation}`}
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            <BrandLockup name={profile.name} role={profile.tagline} variant="footer" />
          </a>
          <p className="pf-footer-tagline">
            {profile.tagline} · {profile.location}
          </p>
          <nav className="pf-footer-links" aria-label="Footer">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => {
                  e.preventDefault();
                  goToSection(link.href);
                }}
              >
                {link.label}
              </a>
            ))}
            <button type="button" onClick={() => navigateSpa("/pms")}>
              PMS Portal
            </button>
            <button type="button" onClick={() => navigateSpa("/thekka-sathi")}>
              ठेक्का साथी Pro
            </button>
            <button type="button" onClick={() => navigateSpa("/evaluation")}>
              Bid Evaluation System
            </button>
          </nav>
          <p className="pf-footer-copy">
            © {new Date().getFullYear()} {profile.name} ·{" "}
            <a href={`mailto:${profile.email}`}>{profile.email}</a> · All
            rights reserved.
          </p>
        </div>
      </footer>

      {/* ---------- Super Admin Login Modal ---------- */}
      {loginModalOpen && (
        <div
          className="pf-login-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Super Admin Login"
          onClick={() => setLoginModalOpen(false)}
        >
          <div className="pf-login-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pf-login-header">
              <Lock size={24} aria-hidden />
              <h3>Super Admin Access</h3>
              <p>Sign in to edit the website content</p>
            </div>
            <form onSubmit={handleLogin} className="pf-login-form">
              <label>
                <span>Email</span>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="sudiphayu@gmail.com"
                  autoComplete="email"
                  disabled={loginLoading}
                />
              </label>
              <label>
                <span>Password</span>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  disabled={loginLoading}
                />
              </label>
              {loginError && (
                <p className="pf-login-error" role="alert">
                  {loginError}
                </p>
              )}
              <button type="submit" className="pf-btn pf-btn-dark pf-login-submit" disabled={loginLoading}>
                {loginLoading ? <Loader2 size={16} className="pf-cms-spin" aria-hidden /> : "Sign In"}
              </button>
            </form>
            <button
              type="button"
              className="pf-login-close"
              onClick={() => setLoginModalOpen(false)}
              aria-label="Close login modal"
              disabled={loginLoading}
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {/* ---------- CV modal ---------- */}
      {cvOpen && (
        <div
          className="pf-cv-backdrop print:block print:w-full print:overflow-visible"
          role="dialog"
          aria-modal="true"
          aria-label={`Curriculum Vitae — ${profile.name}`}
          onClick={() => setCvOpen(false)}
        >
          <div className="pf-cv-modal print:max-w-none" onClick={(e) => e.stopPropagation()}>
            <div className="pf-cv-toolbar">
              <span className="pf-cv-toolbar-title">
                <FileText size={17} aria-hidden /> Curriculum Vitae
              </span>
              <div className="pf-cv-toolbar-actions">
                {profile.cvUrl && (
                  <button
                    type="button"
                    className="pf-btn pf-btn-outline pf-cv-print-btn"
                    onClick={() => window.open(profile.cvUrl, "_blank", "noopener,noreferrer")}
                    title="Open the CV PDF uploaded in the Website CMS"
                  >
                    <ExternalLink size={15} aria-hidden /> Open Uploaded PDF
                  </button>
                )}
                <button
                  type="button"
                  className="pf-btn pf-btn-light pf-cv-print-btn"
                  onClick={() => window.print()}
                >
                  <Printer size={15} aria-hidden /> Print / Download PDF
                </button>
                <button
                  type="button"
                  className="pf-cv-close"
                  onClick={() => setCvOpen(false)}
                  aria-label="Close CV"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="pf-cv-sheet print:block print:w-full print:overflow-visible">
              <header className="pf-cv-head">
                <div className="pf-cv-head-text">
                  <h2>{profile.name.toUpperCase()}</h2>
                  <p className="pf-cv-subtitle">{profile.designation}</p>
                  <p className="pf-cv-meta">
                    {profile.email} <span aria-hidden>•</span> {profile.website}{" "}
                    <span aria-hidden>•</span> {profile.location}
                  </p>
                </div>
                {profile.photoUrl && (
                  <CmsImage
                    src={profile.photoUrl}
                    alt={`${profile.name} — ${profile.designation}`}
                    className="pf-cv-photo"
                    resetKey={profile.photoUrl}
                  />
                )}
              </header>

              <section>
                <h3>Professional Summary</h3>
                <p className="pf-cv-justify">{profile.bio}</p>
                <p className="pf-cv-justify">{profile.aboutText1}</p>
                <p className="pf-cv-justify">{profile.aboutText2}</p>
              </section>

              <section>
                <h3>Core Competencies</h3>
                <div className="pf-cv-competencies">
                  <div className="pf-cv-competency">
                    <h4>Civil &amp; Municipal Engineering</h4>
                    <ul>
                      <li>DUDBC / DoR / DWSSM Norms &amp; District Rate Schedules</li>
                      <li>Cost Estimation, Rate Analysis &amp; Abstract of Cost</li>
                      <li>Rural Roads, Drainage &amp; Earthwork</li>
                      <li>RCC Buildings &amp; Retaining Walls</li>
                      <li>Total Station Surveying &amp; Setting Out</li>
                      <li>Running Bills, Measurement &amp; Site Supervision</li>
                    </ul>
                  </div>
                  <div className="pf-cv-competency">
                    <h4>Software &amp; GovTech Systems</h4>
                    <ul>
                      <li>React, TypeScript &amp; Tailwind CSS</li>
                      <li>Supabase — PostgreSQL, Multi-Tenant RLS &amp; RPC</li>
                      <li>Multi-Role RBAC Workflows &amp; Approvals</li>
                      <li>Realtime Cloud Sync &amp; Non-Destructive Merging</li>
                      <li>Linked Excel &amp; A4 Print Engines</li>
                      <li>Enterprise GovTech — योजना व्यवस्थापन प्रणाली (PMS)</li>
                      <li>ConTech B2B SaaS — ठेक्का साथी Pro (PPMO Rule Engine)</li>
                    </ul>
                  </div>
                </div>
              </section>

              <section>
                <h3>Experience &amp; Key Systems</h3>
                <div className="pf-cv-role">
                  <div className="pf-cv-role-head">
                    <strong>Sub-Engineer — Local Government (स्थानीय तह), Nepal</strong>
                    <span>7+ Years</span>
                  </div>
                  <ul className="pf-cv-justify">
                    <li>
                      Municipal infrastructure planning, surveying, quantity &amp; cost
                      estimation, rate analysis, running bills and site supervision of
                      roads, buildings, culverts, retaining structures, drainage and
                      water-supply works — prepared to DUDBC / DoR / DWSSM norms and
                      district rate schedules.
                    </li>
                    <li>
                      Detailed estimates, BoQ, rate analysis and Abstract of Cost for
                      rural roads, buildings, drainage and water-supply schemes, with
                      measurement sheets, running &amp; final bills and completion
                      reporting for contract and user-committee execution modes.
                    </li>
                    <li>
                      Topographic survey with total station, alignment and level
                      setting-out, and day-to-day quality control — reinforcement,
                      formwork and concreting checked against drawing before every pour.
                    </li>
                  </ul>
                </div>
                <div className="pf-cv-role">
                  <div className="pf-cv-role-head">
                    <strong>
                      Architect &amp; Lead Developer — योजना व्यवस्थापन प्रणाली (Project
                      Management System - PMS)
                    </strong>
                    <span>GovTech</span>
                  </div>
                  <ul className="pf-cv-justify">
                    <li>
                      Designed and built the enterprise PMS used in production by
                      municipal offices — a 9-tab estimating workspace with master
                      rates &amp; norms, multi-role (Sub-Engineer · Engineer · CAO)
                      approval workflows, realtime cloud sync and non-destructive
                      master-data merging.
                    </li>
                    <li>
                      Print-perfect A4 government documents (estimates, BoQ, rate
                      analysis, running bills) and linked SheetJS Excel workbooks,
                      powered by React, TypeScript, Tailwind CSS and Supabase
                      PostgreSQL with RLS-guarded RPC writes.
                    </li>
                  </ul>
                </div>
                <div className="pf-cv-role">
                  <div className="pf-cv-role-head">
                    <strong>
                      Architect &amp; Lead Developer — ठेक्का साथी Pro (Thekka Sathi Pro)
                    </strong>
                    <span>ConTech B2B SaaS</span>
                  </div>
                  <ul className="pf-cv-justify">
                    <li>
                      Designed and built ठेक्का साथी Pro, a commercial ConTech B2B
                      SaaS for Nepali construction contractors — a PPMO procurement
                      math/rule engine implementing SBD (Sept 2026) &amp; 2083 Rules
                      EQC, bid capacity (5×A)-B with a JV partner gap solver, and
                      Section III shortfall/surplus qualification analysis.
                    </li>
                    <li>
                      Annual 3-milestone compliance vault with mobile camera
                      scanner, bilingual नेपाली सहज मोड + voice guide contractor UX,
                      and auto-populated Section IV print forms — secured with
                      Supabase multi-tenant RLS.
                    </li>
                  </ul>
                </div>
              </section>

              <section>
                <h3>Key Software Projects</h3>
                <div className="pf-cv-role">
                  <div className="pf-cv-role-head">
                    <strong>योजना व्यवस्थापन प्रणाली (PMS — Municipal GovTech)</strong>
                    <span>/pms</span>
                  </div>
                  <p className="pf-cv-justify">
                    Municipal GovTech for Rural Municipalities &amp; Local Governments:
                    751+ digitized DUDBC/DoR/DWSSM norms, 24 master specifications,
                    isolated User Committee &amp; Contract modes, IPC running bills,
                    hybrid auto e-sign and live-formula .xlsx export.
                  </p>
                </div>
                <div className="pf-cv-role">
                  <div className="pf-cv-role-head">
                    <strong>ठेक्का साथी Pro (Thekka Sathi Pro — Contractor B2B SaaS)</strong>
                    <span>/thekka-sathi</span>
                  </div>
                  <p className="pf-cv-justify">
                    Contractor B2B SaaS for Nepali construction contractors: PPMO SBD
                    (Sept 2026) &amp; 2083 Rules EQC engine, bid capacity (5×A)-B &amp;
                    JV partner gap solver, annual 3-milestone compliance vault with
                    mobile camera scanner, bilingual नेपाली सहज मोड + voice guide, and
                    auto-populated Section IV print forms.
                  </p>
                </div>
                <div className="pf-cv-role">
                  <div className="pf-cv-role-head">
                    <strong>Bid &amp; Technical Evaluation System (सार्वजनिक खरिद मूल्याङ्कन प्रणाली)</strong>
                    <span>/evaluation</span>
                  </div>
                  <p className="pf-cv-justify">
                    Single-envelope bid evaluation workspace for public procurement:
                    legal &amp; completeness examination, BOQ import from Excel,
                    bidder-wise rate comparison with discount handling, lowest-bidder
                    determination and print-ready evaluation reports &amp; letters.
                  </p>
                </div>
              </section>

              <section>
                <h3>Education</h3>
                <div className="pf-cv-edu">
                  <div className="pf-cv-edu-row">
                    <div>
                      <strong>Bachelor&apos;s in Civil Engineering (BE Civil)</strong>
                      <span className="pf-cv-edu-org">Purbanchal University</span>
                    </div>
                    <span className="pf-cv-edu-period">4th Year Running</span>
                  </div>
                  <div className="pf-cv-edu-row">
                    <div>
                      <strong>Diploma in Civil Engineering</strong>
                      <span className="pf-cv-edu-org">
                        Nepal Polytechnic Institute (NPI)
                      </span>
                    </div>
                    <span className="pf-cv-edu-period">Completed</span>
                  </div>
                </div>
              </section>

              {profile.stats.length > 0 && (
                <section>
                  <h3>Key Metrics</h3>
                  <ul>
                    {profile.stats.map((stat, i) => (
                      <li key={`${stat.label}-${i}`}>
                        <strong>
                          {stat.value}
                          {stat.suffix}
                        </strong>{" "}
                        — {stat.label}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
