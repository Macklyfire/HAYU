import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Bell,
  Building2,
  ChevronDown,
  ClipboardList,
  Download,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Mail,
  MapPin,
  Menu,
  Printer,
  ReceiptText,
  Search,
  Send,
  Settings,
  X,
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

const STATS = [
  { value: 7, suffix: "+", label: "Years in Local Government" },
  { value: 100, suffix: "+", label: "Infrastructure Projects Estimated" },
  { value: 751, suffix: "+", label: "Official Norms Digitized" },
  { value: 24, suffix: "", label: "Master Specifications Integrated" },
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

const SERVICES = [
  {
    num: "01.",
    title: "Cost Estimation & Rate Analysis",
    text: "Detailed estimates, rate analysis and Abstract of Cost for roads, buildings, drainage and water-supply works — prepared to DUDBC, DoR and DWSSM norms and district rate schedules.",
    points: ["Detailed estimates & BoQ", "Rate analysis & AoC", "District rate schedules"],
  },
  {
    num: "02.",
    title: "GovTech & Web Applications",
    text: "Production government web systems with React, TypeScript and Supabase — role-based access, realtime cloud sync, print-ready official documents and linked Excel workbooks.",
    points: ["Multi-role systems & approvals", "Realtime cloud sync", "A4 print & Excel export"],
  },
  {
    num: "03.",
    title: "Civil Engineering Design, Surveying & Quantity Estimation",
    text: "Civil engineering design, surveying and quantity estimation for rural roads, buildings, culverts and retaining structures — with rate analysis and site supervision from first survey to final bill.",
    points: ["Rural roads, buildings & culverts", "Retaining structures & drainage", "Rate analysis & site supervision"],
  },
  {
    num: "04.",
    title: "Site Supervision & Billing",
    text: "Site supervision, measurement, running bills and completion reporting for contract and user-committee execution modes — from first estimate to final bill.",
    points: ["Running & final bills", "Measurement sheets", "Completion reporting"],
  },
] as const;

const TIMELINE = [
  {
    period: "Education · 4th Year Running",
    title: "Bachelor's in Civil Engineering (BE Civil)",
    org: "Purbanchal University — 4th year running",
    text: "Advanced civil engineering studies at Purbanchal University — structural design, transportation, hydraulics and construction management — building on a completed Diploma in Civil Engineering from Nepal Polytechnic Institute (NPI) and 7+ years of practical local-government engineering experience.",
  },
  {
    period: "Education · Completed",
    title: "Diploma in Civil Engineering",
    org: "Nepal Polytechnic Institute (NPI) — completed",
    text: "Completed diploma at Nepal Polytechnic Institute (NPI) providing the practical foundation in surveying, estimation, drawing and construction practice that underpins a career as a Sub-Engineer in local government (स्थानीय तह) — roads, buildings, culverts, retaining structures, drainage and water-supply works.",
  },
  {
    period: "7+ Years · Local Government (स्थानीय तह), Nepal",
    title: "Sub-Engineer — Local Government Infrastructure",
    org: "Municipal infrastructure planning, estimation & site supervision",
    text: "7+ years of hands-on experience as a Sub-Engineer in local government (स्थानीय तह) in Nepal — municipal infrastructure planning, surveying, quantity & cost estimation, rate analysis, running bills and site supervision of roads, buildings, drainage and water-supply works, prepared to DUDBC / DoR / DWSSM norms and district rate schedules.",
  },
  {
    period: "GovTech Software Development",
    title: "Designer & Developer — योजना व्यवस्थापन प्रणाली (PMS)",
    org: "Enterprise GovTech systems",
    text: "That frontline local-government engineering experience is exactly why he architected and built the योजना व्यवस्थापन प्रणाली (Project Management System - PMS) — to digitize and streamline municipal project workflows: 9-tab estimating workspace, RBAC workflow approvals, debounced realtime cloud sync, A4 print engine and SheetJS Excel export, used in production by municipal offices.",
  },
] as const;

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
  { label: "Total Projects", value: "128", sub: "All wards · F/Y 2083/084" },
  { label: "Total Budget", value: "रु. 42.6 Cr", sub: "Approved estimates" },
  { label: "Running Bills", value: "36", sub: "In progress this F/Y" },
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
              <div key={kpi.label} className="pf-pms-dash-kpi">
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

  /* Header shadow + back-to-top visibility once the page is scrolled. */
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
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
        {/* ---------- Hero ---------- */}
        <section className="pf-hero">
          <div className="pf-container pf-hero-inner">
            <p className="pf-overline pf-hero-anim" style={{ animationDelay: "0ms" }}>
              <span className="pf-overline-dot" aria-hidden />
              CIVIL ENGINEERING / LOCAL GOVERNMENT / GOVTECH
            </p>
            <h1 className="pf-hero-title pf-hero-anim" style={{ animationDelay: "90ms" }}>
              Practical engineering &amp; smart digital systems for local
              governments.
            </h1>
            <p className="pf-hero-lead pf-hero-anim" style={{ animationDelay: "180ms" }}>
              I&apos;m <strong>Sudip Hayu</strong>, a Sub-Engineer with{" "}
              <strong>7+ years of hands-on experience in Local Government
              (स्थानीय तह) in Nepal</strong>, a Diploma in Civil Engineering
              from Nepal Polytechnic Institute (NPI) and a Bachelor&apos;s in
              Civil Engineering (BE Civil, 4th year running) at Purbanchal
              University, and the creator of enterprise municipal software —
              including the योजना व्यवस्थापन प्रणाली (Project Management
              System - PMS) used in production by municipal offices.
            </p>
            <div className="pf-hero-cta pf-hero-anim" style={{ animationDelay: "270ms" }}>
              <button
                type="button"
                className="pf-btn pf-btn-dark"
                onClick={() => setCvOpen(true)}
              >
                <Download size={17} aria-hidden /> Download CV
              </button>
              <a
                href="#work"
                className="pf-btn pf-btn-outline"
                onClick={(e) => {
                  e.preventDefault();
                  goToSection("#work");
                }}
              >
                Explore Selected Work <ArrowRight size={17} aria-hidden />
              </a>
            </div>

            {/* Hero visual — PMS workspace preview over a survey contour field */}
            <div className="pf-hero-panel pf-hero-anim" style={{ animationDelay: "360ms" }} aria-hidden>
              <svg
                className="pf-hero-contours"
                viewBox="0 0 1200 420"
                preserveAspectRatio="xMidYMid slice"
                focusable="false"
              >
                <g fill="none" stroke="#0f766e" strokeOpacity="0.16" strokeWidth="1.5">
                  <path d="M-40 320 C 200 240, 340 380, 560 300 S 980 180, 1260 260" />
                  <path d="M-40 260 C 220 180, 360 320, 580 240 S 1000 120, 1260 200" />
                  <path d="M-40 200 C 240 120, 380 260, 600 180 S 1020 60, 1260 140" />
                  <path d="M-40 140 C 260 60, 400 200, 620 120 S 1040 0, 1260 80" />
                  <path d="M-40 380 C 200 300, 340 440, 560 360 S 980 240, 1260 320" />
                </g>
                <g fill="#0f766e" fillOpacity="0.35">
                  <circle cx="180" cy="150" r="4" />
                  <circle cx="420" cy="300" r="4" />
                  <circle cx="760" cy="120" r="4" />
                  <circle cx="1020" cy="280" r="4" />
                </g>
              </svg>
              <div className="pf-window">
                <div className="pf-window-bar">
                  <span />
                  <span />
                  <span />
                  <em>Project Management System — Executive Dashboard</em>
                </div>
                <PmsDashboardShowcase className="pf-pms-dash-frame" />
              </div>
            </div>

            {/* 4-column metrics bar */}
            <dl className="pf-stats-strip">
              {STATS.map((stat) => (
                <div key={stat.label} className="pf-stat">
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

        {/* ---------- About ---------- */}
        <section id="about" className="pf-section">
          <div className="pf-container pf-about-grid">
            <div data-reveal>
              <p className="pf-eyebrow">About</p>
              <h2 className="pf-section-title">
                Engineering rigour, software craftsmanship.
              </h2>
            </div>
            <div className="pf-about-copy" data-reveal style={{ transitionDelay: "120ms" }}>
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
              <ul className="pf-about-points">
                <li>7+ years as a Local Government Sub-Engineer (स्थानीय तह)</li>
                <li>Diploma in Civil Engineering — Nepal Polytechnic Institute (NPI) · BE Civil — Purbanchal University (4th year running)</li>
                <li>Civil design, surveying, estimation, rate analysis, running bills &amp; site supervision</li>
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
                    Launch Live PMS <ArrowUpRight size={16} aria-hidden />
                  </span>
                </div>
              </article>

              {/* Roads, culverts & buildings */}
              <article className="pf-work-card" data-reveal>
                <span className="pf-work-arrow" aria-hidden>
                  <ArrowUpRight size={20} />
                </span>
                <div className="pf-work-visual" aria-hidden>
                  <svg viewBox="0 0 560 260" preserveAspectRatio="xMidYMid slice" focusable="false">
                    <rect width="560" height="260" fill="#eef2ef" />
                    <path d="M0 190 C 140 150, 260 210, 400 160 S 520 130, 560 140" fill="none" stroke="#0e1b18" strokeWidth="5" strokeLinecap="round" />
                    <path d="M0 205 C 140 165, 260 225, 400 175 S 520 145, 560 155" fill="none" stroke="#0f766e" strokeWidth="2.5" strokeDasharray="10 8" />
                    <g stroke="#0e1b18" strokeWidth="3" fill="none">
                      <path d="M250 205 v34 M310 205 v34" />
                      <path d="M238 239 h84" />
                    </g>
                    <path d="M238 239 q42 18 84 0" fill="none" stroke="#0f766e" strokeWidth="3" />
                    <g fill="#0e1b18">
                      <circle cx="120" cy="168" r="5" />
                      <circle cx="280" cy="188" r="5" />
                      <circle cx="460" cy="148" r="5" />
                    </g>
                    <g stroke="#0f766e" strokeOpacity="0.5" strokeWidth="1.5" fill="none">
                      <path d="M0 90 C 160 50, 320 110, 560 60" />
                      <path d="M0 60 C 180 20, 340 80, 560 30" />
                    </g>
                    <rect x="392" y="52" width="86" height="52" rx="8" fill="#ffffff" stroke="#d8ded9" />
                    <path d="M402 92 l14-18 12 12 10-14 12 20" fill="none" stroke="#0f766e" strokeWidth="2.5" />
                  </svg>
                </div>
                <div className="pf-work-body">
                  <p className="pf-work-tag">Estimation &amp; Supervision</p>
                  <h3>Rural Road, Culvert &amp; Building Estimation Works</h3>
                  <p>
                    7+ years of survey, design, quantity estimation, and site
                    supervision across local government wards — roads,
                    culverts, buildings, drainage and water-supply works to
                    DUDBC / DoR norms.
                  </p>
                  <p className="pf-work-meta">DUDBC · DoR · District rate schedules</p>
                </div>
              </article>

              {/* Civil Engineering Design, Surveying & Quantity Estimation */}
              <article className="pf-work-card" data-reveal style={{ transitionDelay: "120ms" }}>
                <span className="pf-work-arrow" aria-hidden>
                  <ArrowUpRight size={20} />
                </span>
                <div className="pf-work-visual" aria-hidden>
                  <svg viewBox="0 0 560 260" preserveAspectRatio="xMidYMid slice" focusable="false">
                    <rect width="560" height="260" fill="#eef2ef" />
                    <g fill="none" stroke="#0f766e" strokeWidth="1.8">
                      <path d="M60 210 C 140 120, 220 190, 300 110 S 440 60, 510 90" strokeOpacity="0.55" />
                      <path d="M40 240 C 140 150, 240 220, 330 140 S 460 90, 530 120" strokeOpacity="0.4" />
                      <path d="M80 180 C 160 90, 240 160, 320 80 S 450 30, 500 60" strokeOpacity="0.7" />
                      <path d="M100 150 C 180 60, 260 130, 340 50" strokeOpacity="0.85" />
                    </g>
                    <g stroke="#0e1b18" strokeOpacity="0.25">
                      <path d="M0 65 H560 M0 130 H560 M0 195 H560" />
                      <path d="M140 0 V260 M280 0 V260 M420 0 V260" />
                    </g>
                    <g fill="#0e1b18">
                      <circle cx="180" cy="150" r="5" />
                      <circle cx="340" cy="80" r="5" />
                      <circle cx="300" cy="170" r="5" />
                    </g>
                    <path d="M180 150 L340 80 L300 170 Z" fill="none" stroke="#0e1b18" strokeWidth="2" strokeDasharray="6 5" />
                    <g>
                      <path d="M452 118 c-14 0-24 10-24 22 0 16 24 34 24 34 s24-18 24-34 c0-12-10-22-24-22z" fill="#0f766e" />
                      <circle cx="452" cy="140" r="8" fill="#ffffff" />
                    </g>
                  </svg>
                </div>
                <div className="pf-work-body">
                  <p className="pf-work-tag">Design, Survey &amp; Estimation</p>
                  <h3>Civil Engineering Design, Surveying &amp; Quantity Estimation</h3>
                  <p>
                    Civil engineering design, surveying and quantity
                    estimation for rural roads, buildings, culverts and
                    retaining structures — with rate analysis and site
                    supervision that give municipal projects an accurate,
                    buildable foundation.
                  </p>
                  <p className="pf-work-meta">Rural roads · Buildings · Culverts · Retaining structures</p>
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
                  <p className="pf-service-num">{service.num}</p>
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
                  <p className="pf-timeline-period">{item.period}</p>
                  <div className="pf-timeline-body">
                    <h3>{item.title}</h3>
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
          <div className="pf-container pf-faq-wrap">
            <div data-reveal>
              <p className="pf-eyebrow">FAQ</p>
              <h2 className="pf-section-title">Frequently asked questions</h2>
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
