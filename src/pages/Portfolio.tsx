import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Calculator,
  CheckCircle2,
  Cloud,
  Code2,
  Compass,
  FileSpreadsheet,
  FolderKanban,
  HardHat,
  Landmark,
  Mail,
  MapPin,
  Menu,
  Printer,
  Route,
  ShieldCheck,
  X,
} from "lucide-react";
import { navigateSpa } from "@/lib/spaNavigate";
import "@/PortfolioSite.css";

const NAV_LINKS = [
  { href: "#about", label: "About" },
  { href: "#expertise", label: "Engineering & Software Expertise" },
  { href: "#projects", label: "Featured Projects" },
  { href: "#contact", label: "Contact" },
] as const;

const EXPERTISE = [
  {
    icon: Landmark,
    title: "Municipal Infrastructure Engineering",
    text: "Planning, estimation and supervision of roads, buildings, drainage and water-supply works for local governments — aligned with DUDBC, DoR and DWSSM norms and district rate schedules.",
  },
  {
    icon: Calculator,
    title: "Cost Estimation & Rate Analysis",
    text: "Detailed estimates, rate analysis, Abstract of Cost, running bills and completion statements prepared to official formats for contract and user-committee execution modes.",
  },
  {
    icon: Code2,
    title: "Enterprise Software Development",
    text: "Production web systems built with React, TypeScript and Supabase — role-based access, realtime cloud sync, print-ready government documents and linked Excel workbooks.",
  },
  {
    icon: ShieldCheck,
    title: "Systems, Security & Data Integrity",
    text: "Non-destructive JSONB merge rules, debounced auto-sync and audit-friendly workflows that keep office-wide master data safe while teams work concurrently.",
  },
] as const;

const PROJECTS = [
  {
    icon: FolderKanban,
    tag: "Flagship System",
    title: "Project Management System (PMS)",
    text: "A complete municipal project lifecycle platform — portfolio dashboard, 9-tab estimating workspace, master rates & norms, workflow approvals, print engine and SheetJS Excel export. Live for office staff at /pms.",
    meta: "React · TypeScript · Supabase · Realtime sync",
    action: "Open PMS",
    onAction: () => navigateSpa("/pms"),
  },
  {
    icon: Calculator,
    tag: "Engineering Tool",
    title: "DoR Equipment Rate Calculator",
    text: "District-wise plant & machinery hourly-rate analysis for DoR norms, with one-click application of computed rates into the master rate library.",
    meta: "DoR 2075 norms · District schedules",
    action: "View Calculator",
    onAction: () => navigateSpa("/dor-equipment"),
  },
  {
    icon: FileSpreadsheet,
    tag: "Productivity",
    title: "Linked Excel Estimate Workbooks",
    text: "Formula-linked multi-sheet workbooks (Summary, District Rates, Rate Analysis, Quantity Estimate, AoC, BoQ) generated directly from the estimating workspace.",
    meta: "SheetJS · Live Excel formulas",
    action: "See Expertise",
    onAction: () => scrollToSection("#expertise"),
  },
] as const;

function scrollToSection(hash: string) {
  const el = document.querySelector(hash);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

export default function Portfolio() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("");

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
    document.title = "Sudip Hayu — Municipal Engineer & Software Developer | Nepal";
    document.documentElement.classList.remove("dark");
    document.documentElement.dataset.ecTheme = "light";
    delete document.body.dataset.printTab;
    delete document.body.dataset.bundlePrint;
    delete document.body.dataset.billingPrint;
    return () => {
      document.title = prevTitle;
    };
  }, []);

  const goToSection = (hash: string) => {
    setMenuOpen(false);
    scrollToSection(hash);
  };

  return (
    <div className="pf-site">
      {/* ---------- Sticky header ---------- */}
      <header className="pf-header">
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
            <span className="pf-brand-mark" aria-hidden>
              <Compass size={20} />
            </span>
            <span className="pf-brand-text">
              <strong>Sudip Hayu</strong>
              <small>sudiphayu.com.np</small>
            </span>
          </a>

          <nav className="pf-nav" aria-label="Portfolio sections">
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
              className="pf-pms-btn"
              onClick={() => navigateSpa("/pms")}
              title="Open the Project Management System"
            >
              PMS <ArrowUpRight size={16} aria-hidden />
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
          <nav className="pf-mobile-nav" aria-label="Portfolio sections (mobile)">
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
            <button
              type="button"
              className="pf-pms-btn pf-pms-btn-mobile"
              onClick={() => {
                setMenuOpen(false);
                navigateSpa("/pms");
              }}
            >
              PMS <ArrowUpRight size={16} aria-hidden />
            </button>
          </nav>
        )}
      </header>

      <main id="top">
        {/* ---------- Hero ---------- */}
        <section className="pf-hero">
          <div className="pf-container pf-hero-grid">
            <div className="pf-hero-copy">
              <p className="pf-eyebrow">
                <MapPin size={14} aria-hidden /> Nepal · Municipal Engineering &amp; Software
              </p>
              <h1>
                Sudip Hayu
                <span>Municipal Engineer &amp; Software Developer</span>
              </h1>
              <p className="pf-hero-lead">
                I build the infrastructure — and the software that manages it. From
                district-rate cost estimates and government billing documents to
                secure, realtime web systems used every day by municipal offices
                across Nepal.
              </p>
              <div className="pf-hero-cta">
                <button
                  type="button"
                  className="pf-btn pf-btn-primary"
                  onClick={() => navigateSpa("/pms")}
                >
                  Open PMS Portal <ArrowRight size={17} aria-hidden />
                </button>
                <a
                  href="#projects"
                  className="pf-btn pf-btn-ghost"
                  onClick={(e) => {
                    e.preventDefault();
                    goToSection("#projects");
                  }}
                >
                  View Featured Projects
                </a>
              </div>
              <ul className="pf-hero-points">
                <li>
                  <CheckCircle2 size={16} aria-hidden /> Civil &amp; municipal infrastructure
                  engineering
                </li>
                <li>
                  <CheckCircle2 size={16} aria-hidden /> Enterprise web applications with
                  Supabase
                </li>
                <li>
                  <CheckCircle2 size={16} aria-hidden /> Government-standard estimates, bills
                  &amp; prints
                </li>
              </ul>
            </div>

            {/* Decorative product preview — pure CSS mock of the PMS workspace */}
            <div className="pf-hero-visual" aria-hidden>
              <div className="pf-mock">
                <div className="pf-mock-bar">
                  <span />
                  <span />
                  <span />
                  <em>Project Management System</em>
                </div>
                <div className="pf-mock-body">
                  <div className="pf-mock-side">
                    <span className="pf-mock-logo">
                      <Building2 size={16} />
                    </span>
                    <span className="active" />
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="pf-mock-main">
                    <div className="pf-mock-title">
                      <strong>Executive Dashboard</strong>
                      <small>Ward-wise portfolio · F/Y 2083/084</small>
                    </div>
                    <div className="pf-mock-cards">
                      <div>
                        <small>Active Projects</small>
                        <b>Ward Portfolio</b>
                      </div>
                      <div>
                        <small>Cloud Sync</small>
                        <b>Realtime</b>
                      </div>
                      <div>
                        <small>Print Engine</small>
                        <b>A4 Ready</b>
                      </div>
                    </div>
                    <div className="pf-mock-rows">
                      <span>
                        <i /> Administrative Building &amp; Access Road
                      </span>
                      <span>
                        <i /> Road &amp; Drainage Works
                      </span>
                      <span>
                        <i /> Water Supply Scheme
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- About ---------- */}
        <section id="about" className="pf-section pf-section-alt">
          <div className="pf-container pf-about-grid">
            <div>
              <p className="pf-section-eyebrow">About</p>
              <h2>Engineering rigour, software craftsmanship.</h2>
            </div>
            <div className="pf-about-copy">
              <p>
                Sudip Hayu is a Municipal Engineer and Software Developer based in
                Nepal, working at the intersection of public infrastructure and
                modern web technology. His day-to-day work spans the full life of
                a public project — survey and planning, detailed cost estimation
                against DUDBC / DoR / DWSSM norms, tender documentation, running
                bills, and completion reporting for local governments.
              </p>
              <p>
                Alongside field engineering, he designs and builds the digital
                tools his office relies on: secure multi-role systems with
                realtime cloud synchronisation, non-destructive master-data
                merging, and print-perfect government documents. The Project
                Management System on this site is one of those systems — built,
                maintained and used in production.
              </p>
              <div className="pf-stats">
                <div>
                  <b>9</b>
                  <span>Workspace tabs — estimate to completion</span>
                </div>
                <div>
                  <b>3</b>
                  <span>Roles — Sub-Engineer · Engineer · CAO</span>
                </div>
                <div>
                  <b>100%</b>
                  <span>Cloud-synced master rates &amp; norms</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Expertise ---------- */}
        <section id="expertise" className="pf-section">
          <div className="pf-container">
            <p className="pf-section-eyebrow">Engineering &amp; Software Expertise</p>
            <h2 className="pf-section-title">Two disciplines, one standard of care.</h2>
            <div className="pf-cards">
              {EXPERTISE.map((item) => (
                <article key={item.title} className="pf-card">
                  <span className="pf-card-icon">
                    <item.icon size={22} aria-hidden />
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Featured projects ---------- */}
        <section id="projects" className="pf-section pf-section-alt">
          <div className="pf-container">
            <p className="pf-section-eyebrow">Featured Projects</p>
            <h2 className="pf-section-title">Selected work</h2>
            <div className="pf-projects">
              {PROJECTS.map((project) => (
                <article key={project.title} className="pf-project">
                  <div className="pf-project-head">
                    <span className="pf-card-icon">
                      <project.icon size={22} aria-hidden />
                    </span>
                    <span className="pf-project-tag">{project.tag}</span>
                  </div>
                  <h3>{project.title}</h3>
                  <p>{project.text}</p>
                  <p className="pf-project-meta">{project.meta}</p>
                  <button
                    type="button"
                    className="pf-project-link"
                    onClick={() => project.onAction()}
                  >
                    {project.action} <ArrowRight size={15} aria-hidden />
                  </button>
                </article>
              ))}
            </div>

            <div className="pf-workflow">
              <h3>
                <Route size={18} aria-hidden /> How a project flows through the PMS
              </h3>
              <ol>
                <li>
                  <HardHat size={16} aria-hidden />
                  <span>
                    <b>Estimate</b> — BOQ, rate analysis &amp; Abstract of Cost
                  </span>
                </li>
                <li>
                  <ShieldCheck size={16} aria-hidden />
                  <span>
                    <b>Verify</b> — Engineer checks, CAO approves (RBAC workflow)
                  </span>
                </li>
                <li>
                  <Printer size={16} aria-hidden />
                  <span>
                    <b>Print</b> — Bid book &amp; billing bundles, A4-ready
                  </span>
                </li>
                <li>
                  <Cloud size={16} aria-hidden />
                  <span>
                    <b>Sync</b> — Debounced realtime cloud backup for the office
                  </span>
                </li>
              </ol>
            </div>
          </div>
        </section>

        {/* ---------- Contact ---------- */}
        <section id="contact" className="pf-section">
          <div className="pf-container pf-contact">
            <p className="pf-section-eyebrow">Contact</p>
            <h2>Let’s build something durable.</h2>
            <p>
              For municipal engineering work, estimation support, or custom
              software for your office — reach out by email. For the live
              Project Management System, use the PMS portal.
            </p>
            <div className="pf-contact-actions">
              <a className="pf-btn pf-btn-primary" href="mailto:sudiphayu@gmail.com">
                <Mail size={17} aria-hidden /> sudiphayu@gmail.com
              </a>
              <button
                type="button"
                className="pf-btn pf-btn-ghost"
                onClick={() => navigateSpa("/pms")}
              >
                Go to PMS Portal <ArrowRight size={17} aria-hidden />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* ---------- Footer ---------- */}
      <footer className="pf-footer">
        <div className="pf-container pf-footer-inner">
          <div className="pf-brand pf-brand-footer">
            <span className="pf-brand-mark" aria-hidden>
              <Compass size={18} />
            </span>
            <span className="pf-brand-text">
              <strong>Sudip Hayu</strong>
              <small>sudiphayu.com.np</small>
            </span>
          </div>
          <p>
            Municipal Engineer &amp; Software Developer · Nepal
          </p>
          <p className="pf-footer-links">
            <a
              href="#about"
              onClick={(e) => {
                e.preventDefault();
                goToSection("#about");
              }}
            >
              About
            </a>
            <a
              href="#expertise"
              onClick={(e) => {
                e.preventDefault();
                goToSection("#expertise");
              }}
            >
              Expertise
            </a>
            <a
              href="#projects"
              onClick={(e) => {
                e.preventDefault();
                goToSection("#projects");
              }}
            >
              Projects
            </a>
            <button type="button" onClick={() => navigateSpa("/pms")}>
              PMS Portal
            </button>
          </p>
          <p className="pf-footer-copy">
            © {new Date().getFullYear()} Sudip Hayu. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
