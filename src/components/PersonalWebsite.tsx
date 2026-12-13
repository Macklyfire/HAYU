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
import "@/PortfolioSite.css";

const NAV_LINKS = [
  { href: "#about", label: "About" },
  { href: "#services", label: "Services" },
  { href: "#work", label: "Selected Work" },
  { href: "#experience", label: "Experience" },
  { href: "#faq", label: "FAQ" },
] as const;

const STATS: {
  value: number;
  suffix: string;
  label: string;
  icon: LucideIcon;
}[] = [
  { value: 7, suffix: "+", label: "Years in Local Government", icon: Landmark },
  { value: 100, suffix: "+", label: "Infrastructure Projects Estimated", icon: HardHat },
  { value: 751, suffix: "+", label: "Official Norms Digitized", icon: BookOpen },
  { value: 24, suffix: "", label: "Master Specifications Integrated", icon: Layers },
];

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

const SERVICES: {
  num: string;
  icon: LucideIcon;
  title: string;
  text: string;
  points: string[];
}[] = [
  {
    num: "01.",
    icon: Calculator,
    title: "Cost Estimation & Rate Analysis",
    text: "Detailed estimates, rate analysis and Abstract of Cost for roads, buildings, drainage and water-supply works — prepared to DUDBC, DoR and DWSSM norms and district rate schedules.",
    points: ["Detailed estimates & BoQ", "Rate analysis & AoC", "District rate schedules"],
  },
  {
    num: "02.",
    icon: Code2,
    title: "GovTech & Web Applications",
    text: "Production government web systems with React, TypeScript and Supabase — role-based access, realtime cloud sync, print-ready official documents and linked Excel workbooks.",
    points: ["Multi-role systems & approvals", "Realtime cloud sync", "A4 print & Excel export"],
  },
  {
    num: "03.",
    icon: HardHat,
    title: "Civil Engineering Design, Surveying & Quantity Estimation",
    text: "Civil engineering design, surveying and quantity estimation for rural roads, buildings, culverts and retaining structures — with rate analysis and site supervision from first survey to final bill.",
    points: ["Rural roads, buildings & culverts", "Retaining structures & drainage", "Rate analysis & site supervision"],
  },
  {
    num: "04.",
    icon: ClipboardList,
    title: "Site Supervision & Billing",
    text: "Site supervision, measurement, running bills and completion reporting for contract and user-committee execution modes — from first estimate to final bill.",
    points: ["Running & final bills", "Measurement sheets", "Completion reporting"],
  },
];

const TIMELINE: {
  period: string;
  title: string;
  org: string;
  text: string;
  icon: LucideIcon;
  tag: string;
}[] = [
  {
    period: "Education · 4th Year Running",
    title: "Bachelor's in Civil Engineering (BE Civil)",
    org: "Purbanchal University — 4th year running",
    text: "Advanced civil engineering studies at Purbanchal University — structural design, transportation, hydraulics and construction management — building on a completed Diploma in Civil Engineering from Nepal Polytechnic Institute (NPI) and 7+ years of practical local-government engineering experience.",
    icon: GraduationCap,
    tag: "BE Civil · In Progress",
  },
  {
    period: "Education · Completed",
    title: "Diploma in Civil Engineering",
    org: "Nepal Polytechnic Institute (NPI) — completed",
    text: "Completed diploma at Nepal Polytechnic Institute (NPI) providing the practical foundation in surveying, estimation, drawing and construction practice that underpins a career as a Sub-Engineer in local government (स्थानीय तह) — roads, buildings, culverts, retaining structures, drainage and water-supply works.",
    icon: BookOpen,
    tag: "Diploma · Completed",
  },
  {
    period: "7+ Years · Local Government (स्थानीय तह), Nepal",
    title: "Sub-Engineer — Local Government Infrastructure",
    org: "Municipal infrastructure planning, estimation & site supervision",
    text: "7+ years of hands-on experience as a Sub-Engineer in local government (स्थानीय तह) in Nepal — municipal infrastructure planning, surveying, quantity & cost estimation, rate analysis, running bills and site supervision of roads, buildings, drainage and water-supply works, prepared to DUDBC / DoR / DWSSM norms and district rate schedules.",
    icon: Briefcase,
    tag: "7+ Years · Sub-Engineer",
  },
  {
    period: "GovTech Software Development",
    title: "Designer & Developer — योजना व्यवस्थापन प्रणाली (PMS)",
    org: "Enterprise GovTech systems",
    text: "That frontline local-government engineering experience is exactly why he architected and built the योजना व्यवस्थापन प्रणाली (Project Management System - PMS) — to digitize and streamline municipal project workflows: 9-tab estimating workspace, RBAC workflow approvals, debounced realtime cloud sync, A4 print engine and SheetJS Excel export, used in production by municipal offices.",
    icon: Code2,
    tag: "Flagship · Live System",
  },
];

const FAQS = [
  {
    q: "Can you provide engineering consultation for municipal projects?",
    a: "Yes. With 7+ years as a Local Government Sub-Engineer (स्थानीय तह) in Nepal, I can support municipal infrastructure planning, surveying, detailed cost estimation, rate analysis, running bills and site supervision — for roads, buildings, drainage and water-supply works, prepared to DUDBC / DoR / DWSSM norms and district rate schedules. Email sudiphayu@gmail.com with your project details to start a conversation.",
  },
  {
    q: "Can the PMS be demonstrated or deployed for our municipality?",
    a: "Yes — the योजना व्यवस्थापन प्रणाली (Project Management System - PMS) on this website is the live system. Open the PMS portal to explore the executive dashboard, 9-tab estimating workspace, master rates & norms, workflow approvals, A4 print engine and Excel export. For a guided demo or deployment for your municipality or office, get in touch by email and we can arrange a walkthrough.",
  },
  {
    q: "Do you build custom web applications for local governments?",
    a: "Yes. Alongside field engineering, I design and build enterprise GovTech web systems with React, TypeScript and Supabase — secure multi-role access (Sub-Engineer · Engineer · CAO), realtime cloud synchronisation, non-destructive master-data merging, and print-perfect government documents with linked Excel workbooks.",
  },
  {
    q: "What civil engineering design and surveying work do you offer?",
    a: "With a Diploma in Civil Engineering (completed, Nepal Polytechnic Institute — NPI) and a Bachelor's in Civil Engineering (BE Civil, 4th year running, Purbanchal University), I offer civil engineering design, surveying and quantity estimation for rural roads, buildings, culverts and retaining structures — including rate analysis and site supervision. Share your ward or project details by email to discuss scope and timelines.",
  },
] as const;

/* ------------------------------------------------------------------ */
/* Golanjor Rural Municipality PMS — Executive Dashboard showcase.     */
/* Renders the real screenshot at /pms-dashboard.png when Sudip drops  */
/* it into public/; until then (or if it fails to load) it falls back  */
/* to a high-fidelity miniature of the live dashboard UI.              */
/* ------------------------------------------------------------------ */

const PMS_DASHBOARD_IMG = "/pms-dashboard.png";
const PMS_DASHBOARD_ALT = "Golanjor Rural Municipality PMS Executive Dashboard";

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
            <strong>गोलन्जोर गाउँपालिका</strong>
            <small>Golanjor Rural Municipality · PMS</small>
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

  /* Scroll-reveal: fade/slide `[data-reveal]` elements in as they enter
     the viewport (once). Also triggers the hero stat counters. */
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
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
    );
    root.querySelectorAll("[data-reveal]").forEach((el) => revealObserver.observe(el));

    const statsEl = root.querySelector(".pf-stats-strip");
    let statsObserver: IntersectionObserver | undefined;
    if (statsEl) {
      statsObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            setStatsActive(true);
            statsObserver?.disconnect();
          }
        },
        { threshold: 0.35 }
      );
      statsObserver.observe(statsEl);
    }
    return () => {
      revealObserver.disconnect();
      statsObserver?.disconnect();
    };
  }, []);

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
    const subject = form.subject.trim() || "Website enquiry — sudiphayu.com.np";
    const body = [
      `Name: ${form.name.trim()}`,
      `Email: ${form.email.trim()}`,
      "",
      form.message.trim(),
    ].join("\n");
    const mailto = `mailto:sudiphayu@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = mailto;
    toast.success("Opening your email app — your message is addressed to sudiphayu@gmail.com.");
    setForm({ name: "", email: "", subject: "", message: "" });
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
                  CIVIL ENGINEERING / LOCAL GOVERNMENT / GOVTECH
                </p>
                <h1 className="pf-hero-title pf-hero-anim" style={{ animationDelay: "90ms" }}>
                  Sub-Engineer &amp; <span className="pf-hero-title-accent">GovTech</span> Developer
                </h1>
                <p className="pf-hero-lead pf-hero-anim" style={{ animationDelay: "180ms" }}>
                  I&apos;m <strong>Sudip Hayu</strong> —{" "}
                  <strong>7+ years in Local Government (स्थानीय तह) in Nepal</strong>,
                  Diploma in Civil Engineering (Nepal Polytechnic Institute) and
                  Bachelor&apos;s in Civil Engineering (Purbanchal University, 4th
                  Year Running). I build the municipal infrastructure — and the
                  enterprise software, the योजना व्यवस्थापन प्रणाली (PMS), that
                  plans, estimates and bills it.
                </p>
                <div className="pf-hero-cta pf-hero-anim" style={{ animationDelay: "270ms" }}>
                  <button
                    type="button"
                    className="pf-btn pf-btn-dark"
                    onClick={() => setCvOpen(true)}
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
                  aria-label="Open the Golanjor Rural Municipality PMS Executive Dashboard"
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
                      <Lock size={12} aria-hidden /> golanjor-pms.sudiphayu.com.np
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
                  Live preview — Golanjor Rural Municipality PMS Executive Dashboard
                </p>
              </div>
            </div>

            {/* 4-column metrics bar */}
            <dl className="pf-stats-strip">
              {STATS.map((stat) => (
                <div key={stat.label} className="pf-stat">
                  <span className="pf-stat-icon" aria-hidden>
                    <stat.icon size={19} />
                  </span>
                  <dt>{stat.label}</dt>
                  <dd>
                    <AnimatedNumber target={stat.value} suffix={stat.suffix} active={statsActive} />
                  </dd>
                </div>
              ))}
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
              <img
                src="https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&w=1000&q=80"
                alt="Civil engineer reviewing plans at a construction site in Nepal"
                loading="lazy"
              />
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
              <p>
                Sudip Hayu is a Sub-Engineer &amp; Software Developer based in
                Nepal, with 7+ years of hands-on experience working as a
                Sub-Engineer in local government (स्थानीय तह). With a Diploma
                in Civil Engineering (completed) from Nepal Polytechnic
                Institute (NPI) and a Bachelor&apos;s in Civil Engineering
                (BE Civil, 4th year running) at Purbanchal University, his work
                spans the full life of a public project — civil engineering
                design, surveying and quantity estimation for rural roads,
                buildings, culverts and retaining structures, quantity &amp;
                cost estimation against DUDBC / DoR / DWSSM norms, rate
                analysis, running bills, site supervision, and completion
                reporting for local governments.
              </p>
              <p>
                That real-world local government engineering experience is
                exactly why he architected and built the योजना व्यवस्थापन
                प्रणाली (Project Management System - PMS): to digitize and
                streamline municipal project workflows. Alongside field
                engineering, he designs and builds the digital tools his
                office relies on — secure multi-role systems with realtime
                cloud synchronisation, non-destructive master-data merging,
                and print-perfect government documents. The PMS on this site
                is one of those systems — built, maintained and used in
                production.
              </p>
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
              {/* Featured: PMS */}
              <article
                data-reveal
                className="pf-work-card pf-work-card-featured"
                onClick={() => navigateSpa("/pms")}
                role="button"
                tabIndex={0}
                aria-label="Open the Project Management System (PMS)"
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigateSpa("/pms");
                  }
                }}
              >
                <span className="pf-work-arrow" aria-hidden>
                  <ArrowUpRight size={20} />
                </span>
                <div className="pf-work-visual pf-work-visual-pms">
                  <PmsDashboardShowcase className="pf-pms-dash-frame pf-pms-dash-frame-featured" />
                  <PmsBoqSheetPreview />
                </div>
                <div className="pf-work-body">
                  <p className="pf-work-tag">Flagship System · GovTech</p>
                  <h3>योजना व्यवस्थापन प्रणाली (Project Management System - PMS)</h3>
                  <p>
                    Complete municipal cost estimation, rate analysis, AoC,
                    BoQ, running bill, A4 print &amp; live Excel engine —
                    the enterprise system built from 7+ years of frontline
                    local-government engineering, live for office staff.
                  </p>
                  <p className="pf-work-meta">
                    React · TypeScript · Supabase · Realtime sync
                  </p>
                  <span className="pf-work-link">
                    Launch Live System <ArrowUpRight size={16} aria-hidden />
                  </span>
                </div>
              </article>

              {/* Municipal Road, Culvert & Retaining Structure Works */}
              <article className="pf-work-card" data-reveal>
                <span className="pf-work-arrow" aria-hidden>
                  <ArrowUpRight size={20} />
                </span>
                <div className="pf-work-visual pf-work-visual-photo">
                  <img
                    src="https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1200&q=80"
                    alt="Mountain road and civil infrastructure construction"
                    loading="lazy"
                  />
                  <span className="pf-work-badge">7+ Years Field Supervision &amp; Estimation</span>
                </div>
                <div className="pf-work-body">
                  <p className="pf-work-tag">Estimation &amp; Supervision</p>
                  <h3>Municipal Road, Culvert &amp; Retaining Structure Works</h3>
                  <p>
                    7+ years of survey, design, quantity estimation, and site
                    supervision across local government wards — rural roads,
                    culverts, retaining structures, drainage and water-supply
                    works to DUDBC / DoR norms.
                  </p>
                  <p className="pf-work-meta">DUDBC · DoR · District rate schedules</p>
                </div>
              </article>

              {/* Public Building & Community Infrastructure Design */}
              <article className="pf-work-card" data-reveal style={{ transitionDelay: "120ms" }}>
                <span className="pf-work-arrow" aria-hidden>
                  <ArrowUpRight size={20} />
                </span>
                <div className="pf-work-visual pf-work-visual-photo">
                  <img
                    src="https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1200&q=80"
                    alt="Architectural and structural engineering design of a public building"
                    loading="lazy"
                  />
                  <span className="pf-work-badge">Quantity, Rate Analysis &amp; BBS</span>
                </div>
                <div className="pf-work-body">
                  <p className="pf-work-tag">Design, Survey &amp; Estimation</p>
                  <h3>Public Building &amp; Community Infrastructure Design</h3>
                  <p>
                    Civil engineering design, surveying and quantity
                    estimation for public buildings and community
                    infrastructure — with rate analysis, bar bending schedules
                    and site supervision that give municipal projects an
                    accurate, buildable foundation.
                  </p>
                  <p className="pf-work-meta">Buildings · BBS · Rate analysis · Site supervision</p>
                </div>
              </article>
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
              {SERVICES.map((service, i) => (
                <article
                  key={service.num}
                  className="pf-service-card"
                  data-reveal
                  style={{ transitionDelay: `${i * 90}ms` }}
                >
                  <div className="pf-service-head">
                    <span className="pf-service-icon" aria-hidden>
                      <service.icon size={22} />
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
              ))}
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
              {TIMELINE.map((item, i) => (
                <li
                  key={item.title}
                  className="pf-timeline-item"
                  data-reveal
                  style={{ transitionDelay: `${i * 100}ms` }}
                >
                  <span className="pf-timeline-icon" aria-hidden>
                    <item.icon size={20} />
                  </span>
                  <p className="pf-timeline-period">{item.period}</p>
                  <div className="pf-timeline-body">
                    <div className="pf-timeline-head">
                      <h3>{item.title}</h3>
                      <span className="pf-timeline-tag">{item.tag}</span>
                    </div>
                    <p className="pf-timeline-org">{item.org}</p>
                    <p>{item.text}</p>
                  </div>
                </li>
              ))}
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
                <a className="pf-btn pf-btn-dark" href="mailto:sudiphayu@gmail.com">
                  <Mail size={16} aria-hidden /> sudiphayu@gmail.com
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
              {FAQS.map((faq, i) => {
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
                    <a href="mailto:sudiphayu@gmail.com">sudiphayu@gmail.com</a>
                  </li>
                  <li>
                    <MapPin size={17} aria-hidden /> Nepal
                  </li>
                </ul>
                <div className="pf-cta-actions">
                  <button
                    type="button"
                    className="pf-btn pf-btn-light"
                    onClick={() => setCvOpen(true)}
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
                  Opens your email app addressed to sudiphayu@gmail.com — no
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
            Sub-Engineer &amp; Software Developer · Nepal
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
            © {new Date().getFullYear()} Sudip Hayu ·{" "}
            <a href="mailto:sudiphayu@gmail.com">sudiphayu@gmail.com</a> · All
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
                <h2>Sudip Hayu</h2>
                <p>Sub-Engineer &amp; Software Developer · Nepal</p>
                <p>
                  Civil Engineering (Diploma in Civil Engineering — Nepal
                  Polytechnic Institute (NPI) · Bachelor&apos;s in Civil
                  Engineering, BE Civil — Purbanchal University, 4th Year
                  Running) · 7+ Years in Local Government (स्थानीय तह) &amp;
                  GovTech Development, Nepal
                </p>
                <p className="pf-cv-meta">
                  sudiphayu@gmail.com · sudiphayu.com.np · Nepal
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
