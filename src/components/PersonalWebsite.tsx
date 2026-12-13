import { useEffect, useRef, useState, type FormEvent } from "react";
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
  ClipboardList,
  Code2,
  Download,
  FileText,
  FolderKanban,
  GraduationCap,
  HardHat,
  Landmark,
  Layers,
  LayoutDashboard,
  Lock,
  Mail,
  MapPin,
  Menu,
  Printer,
  ReceiptText,
  RotateCw,
  Search,
  Send,
  Settings,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { navigateSpa } from "@/lib/spaNavigate";
import {
  fetchPortfolioCms,
  normalizePortfolioCms,
  useSuperAdminSession,
  type PortfolioCmsData,
  type PortfolioProject,
} from "@/lib/portfolioCms";
import {
  PortfolioCmsDrawer,
  PortfolioCmsFab,
} from "@/components/PortfolioCmsEditor";
import "@/PortfolioSite.css";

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

const MARQUEE_ITEMS = [
  "Cost Estimation",
  "Rate Analysis",
  "Civil Engineering Design",
  "Surveying & Quantity Estimation",
  "GovTech Software",
  "Running Bills",
  "Site Supervision",
  "DUDBC · DoR · DWSSM Norms",
] as const;

/* Content (services / timeline / FAQs) is CMS-driven — see
   `src/lib/portfolioCms.ts` defaults + `master_settings.portfolio_cms`. */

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
  const siteRef = useRef<HTMLDivElement>(null);

  /* ---- Website CMS (master_settings.portfolio_cms) ---- */
  const [cms, setCms] = useState<PortfolioCmsData>(() => normalizePortfolioCms(null));
  const [cmsEditorOpen, setCmsEditorOpen] = useState(false);
  const { isSuperAdmin } = useSuperAdminSession();
  const profile = cms.profile;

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
    delete document.body.dataset.printTab;
    delete document.body.dataset.bundlePrint;
    delete document.body.dataset.billingPrint;
    return () => {
      document.title = prevTitle;
    };
  }, []);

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

  const goToSection = (hash: string) => {
    setMenuOpen(false);
    scrollToSection(hash);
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
    window.location.href = mailto;
    toast.success(`Opening your email app — your message is addressed to ${profile.email}.`);
    setForm({ name: "", email: "", subject: "", message: "" });
  };

  /* Download CV: uploaded PDF when set, otherwise the built-in CV page. */
  const handleDownloadCv = () => {
    if (profile.cvUrl) {
      window.open(profile.cvUrl, "_blank", "noopener,noreferrer");
    } else {
      setCvOpen(true);
    }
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

  return (
    <div className="pf-site" ref={siteRef}>
      {/* Scroll progress */}
      <div className="pf-scroll-progress" aria-hidden>
        <span style={{ transform: `scaleX(${scrollProgress})` }} />
      </div>

      {/* ---------- Sticky minimalist header ---------- */}
      <header className={`pf-header${scrolled ? " pf-header-scrolled" : ""}`}>
        <div className="pf-header-inner">
          <a
            href="#top"
            className="pf-brand"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            SUDIP HAYU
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
            <button
              type="button"
              className="pf-btn pf-btn-dark pf-btn-sm"
              onClick={() => navigateSpa("/pms")}
              title="Open the Project Management System"
            >
              PMS
            </button>
            <button
              type="button"
              className="pf-btn pf-btn-outline pf-btn-sm pf-talk-btn"
              onClick={() => goToSection("#contact")}
            >
              Let&apos;s talk
            </button>
            <button
              type="button"
              className="pf-menu-btn"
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
              <button
                type="button"
                className="pf-btn pf-btn-dark pf-btn-sm"
                onClick={() => {
                  setMenuOpen(false);
                  navigateSpa("/pms");
                }}
              >
                PMS
              </button>
              <button
                type="button"
                className="pf-btn pf-btn-outline pf-btn-sm"
                onClick={() => goToSection("#contact")}
              >
                Let&apos;s talk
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
              <div className="pf-hero-copy">
                <p className="pf-overline pf-hero-anim" style={{ animationDelay: "0ms" }}>
                  <span className="pf-overline-dot" aria-hidden />
                  {profile.overline}
                </p>
                <h1 className="pf-hero-title pf-hero-anim" style={{ animationDelay: "90ms" }}>
                  {profile.designation}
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
                </div>
                <ul className="pf-hero-creds pf-hero-anim" style={{ animationDelay: "360ms" }}>
                  {HERO_CREDENTIALS.map((cred) => (
                    <li key={cred.label}>
                      <cred.icon size={15} aria-hidden /> {cred.label}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Right — macOS-style browser frame with the live PMS dashboard */}
              <div className="pf-hero-visual pf-hero-anim" style={{ animationDelay: "360ms" }}>
                <button
                  type="button"
                  className="pf-browser"
                  onClick={() => navigateSpa("/pms")}
                  aria-label="Open the Demo Rural Municipality PMS Executive Dashboard"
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
                      <Lock size={12} aria-hidden /> demo-pms.sudiphayu.com.np
                    </span>
                  </span>
                  <PmsDashboardShowcase className="pf-pms-dash-frame" />
                </button>
                <span className="pf-hero-chip pf-hero-chip-live" aria-hidden>
                  <i /> Live System
                </span>
                <span className="pf-hero-chip pf-hero-chip-sync" aria-hidden>
                  <BadgeCheck size={15} /> Cloud Synced · Realtime
                </span>
                <p className="pf-hero-visual-caption">
                  Live preview — Demo Rural Municipality PMS Executive Dashboard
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

        {/* ---------- Capability marquee ---------- */}
        <div className="pf-marquee" aria-hidden>
          <div className="pf-marquee-track">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, i) => (
              <span key={i} className="pf-marquee-item">
                {item} <span className="pf-marquee-dot" />
              </span>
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
                  The same stack powers the live PMS — open it above to see it
                  running in production.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- About ---------- */}
        <section id="about" className="pf-section">
          <div className="pf-container pf-about-grid">
            <div className="pf-about-visual" data-reveal>
              {profile.photoUrl && (
                <img
                  src={profile.photoUrl}
                  alt={`${profile.name} — ${profile.designation}`}
                  loading="lazy"
                />
              )}
              <div className="pf-about-badge" aria-hidden>
                <Award size={22} />
                <span>
                  <strong>7+ Years</strong>
                  <small>Local Gov Experience</small>
                </span>
              </div>
            </div>
            <div className="pf-about-copy" data-reveal style={{ transitionDelay: "120ms" }}>
              <p className="pf-eyebrow">About</p>
              <h2 className="pf-section-title">
                Engineering rigour, software craftsmanship.
              </h2>
              <p>{profile.aboutText1}</p>
              <p>{profile.aboutText2}</p>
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
                      <div className="pf-work-visual pf-work-visual-pms">
                        {project.imageUrl ? (
                          <img src={project.imageUrl} alt={project.title} loading="lazy" />
                        ) : (
                          <>
                            <PmsDashboardShowcase className="pf-pms-dash-frame pf-pms-dash-frame-featured" />
                            <PmsBoqSheetPreview />
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="pf-work-visual pf-work-visual-photo">
                        {project.imageUrl && (
                          <img src={project.imageUrl} alt={project.title} loading="lazy" />
                        )}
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
                      {project.linkLabel && (
                        <span className="pf-work-link">
                          {project.linkLabel} <ArrowUpRight size={16} aria-hidden />
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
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
              </div>
            </div>
            <div className="pf-faq-list">
              {cms.faqs.map((faq, i) => {
                const open = openFaq === i;
                return (
                  <div
                    key={faq.q}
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
              <img
                className="pf-cta-bg"
                src="https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=1600&q=80"
                alt=""
                aria-hidden
                loading="lazy"
              />
              <div className="pf-cta-copy">
                <p className="pf-eyebrow pf-eyebrow-light">Contact</p>
                <h2>Let&apos;s build together</h2>
                <p>
                  For local government infrastructure work, civil
                  engineering design, surveying and quantity estimation, or
                  custom GovTech software for your office — send a message
                  or email directly.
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
          />
        </>
      )}

      {/* ---------- Footer ---------- */}
      <footer className="pf-footer">
        <div className="pf-container pf-footer-inner">
          <a
            href="#top"
            className="pf-brand pf-brand-footer"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            SUDIP HAYU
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
          </nav>
          <p className="pf-footer-copy">
            © {new Date().getFullYear()} {profile.name} ·{" "}
            <a href={`mailto:${profile.email}`}>{profile.email}</a> · All
            rights reserved.
          </p>
        </div>
      </footer>

      {/* ---------- CV modal ---------- */}
      {cvOpen && (
        <div
          className="pf-cv-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Curriculum Vitae — Sudip Hayu"
          onClick={() => setCvOpen(false)}
        >
          <div className="pf-cv-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pf-cv-toolbar">
              <span className="pf-cv-toolbar-title">
                <FileText size={17} aria-hidden /> Curriculum Vitae
              </span>
              <div className="pf-cv-toolbar-actions">
                <button
                  type="button"
                  className="pf-btn pf-btn-light pf-cv-print-btn"
                  onClick={() => window.print()}
                >
                  <Printer size={15} aria-hidden /> Print / Save PDF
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

            <div className="pf-cv-sheet">
              <header className="pf-cv-head">
                <h2>{profile.name}</h2>
                <p>{profile.designation} · {profile.location}</p>
                <p>
                  Civil Engineering (Diploma in Civil Engineering — Nepal
                  Polytechnic Institute (NPI) · Bachelor&apos;s in Civil
                  Engineering, BE Civil — Purbanchal University, 4th Year
                  Running) · 7+ Years in Local Government (स्थानीय तह) &amp;
                  GovTech Development, Nepal
                </p>
                <p className="pf-cv-meta">
                  {profile.email} · {profile.website} · {profile.location}
                </p>
              </header>

              <section>
                <h3>Professional Summary</h3>
                <p>
                  Sub-Engineer &amp; Software Developer with a strong Civil
                  Engineering foundation — Diploma in Civil Engineering
                  (completed) from Nepal Polytechnic Institute (NPI) and
                  Bachelor&apos;s in Civil Engineering (BE Civil, 4th year
                  running) at Purbanchal University — combined with 7+ years of
                  hands-on experience working as a Sub-Engineer in local
                  government (स्थानीय तह) in Nepal. Specializes in civil
                  engineering design, surveying and quantity estimation for
                  rural roads, buildings, culverts and retaining structures,
                  municipal infrastructure planning, quantity &amp; cost
                  estimation, rate analysis, running bills and site
                  supervision — and in enterprise GovTech software
                  development. That frontline local-government experience is
                  why he architected and built the योजना व्यवस्थापन प्रणाली
                  (Project Management System - PMS) to digitize and
                  streamline municipal project workflows, now used in
                  production by local governments across Nepal.
                </p>
              </section>

              <section>
                <h3>Core Expertise</h3>
                <ul>
                  <li>Local government (स्थानीय तह) infrastructure — planning, surveying, estimation &amp; site supervision</li>
                  <li>Civil engineering design, surveying &amp; quantity estimation — rural roads, buildings, culverts &amp; retaining structures</li>
                  <li>Municipal infrastructure &amp; cost estimation (roads, buildings, drainage, water supply)</li>
                  <li>Enterprise GovTech &amp; web software development (React, TypeScript, Supabase)</li>
                  <li>Rate analysis, Abstract of Cost, running bills &amp; completion reporting</li>
                  <li>Role-based systems, realtime cloud sync &amp; print-ready government documents</li>
                </ul>
              </section>

              <section>
                <h3>Education</h3>
                <ul>
                  <li>
                    <strong>Bachelor&apos;s in Civil Engineering (BE Civil)</strong>{" "}
                    — Purbanchal University · 4th Year Running: structural
                    design, transportation, hydraulics and construction
                    management.
                  </li>
                  <li>
                    <strong>Diploma in Civil Engineering</strong> — Nepal
                    Polytechnic Institute (NPI) · Completed: surveying,
                    estimation, drawing and construction practice.
                  </li>
                </ul>
              </section>

              <section>
                <h3>Experience Highlights</h3>
                <ul>
                  <li>
                    <strong>Sub-Engineer — Local Government (स्थानीय तह), Nepal · 7+ years</strong> —{" "}
                    municipal infrastructure planning, surveying, quantity &amp;
                    cost estimation, rate analysis, running bills and site
                    supervision of local-government infrastructure works to
                    DUDBC / DoR / DWSSM norms and district rate schedules.
                  </li>
                  <li>
                    <strong>Software Architect &amp; Developer</strong> — designed
                    and built the योजना व्यवस्थापन प्रणाली (Project Management
                    System - PMS) to digitize and streamline municipal project
                    workflows: a 9-tab estimating workspace with RBAC approvals,
                    realtime sync, A4 print engine and Excel export.
                  </li>
                  <li>
                    <strong>Civil Engineering Design, Surveying &amp; Quantity
                    Estimation</strong> — design, surveying and quantity
                    estimation for rural roads, buildings, culverts and
                    retaining structures, with rate analysis and site
                    supervision for municipal planning and execution.
                  </li>
                </ul>
              </section>

              <section>
                <h3>Featured Work</h3>
                <ul>
                  <li>योजना व्यवस्थापन प्रणाली (PMS) — live at sudiphayu.com.np/pms</li>
                  <li>DoR Equipment Rate Calculator — district-wise plant &amp; machinery rates</li>
                  <li>Linked Excel estimate workbooks generated from the estimating workspace</li>
                </ul>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
