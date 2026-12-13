import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Calculator,
  CheckCircle2,
  Compass,
  Download,
  FileText,
  FolderKanban,
  GraduationCap,
  HardHat,
  Landmark,
  Mail,
  Map,
  MapPin,
  Menu,
  Printer,
  Send,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { navigateSpa } from "@/lib/spaNavigate";
import "@/PortfolioSite.css";

const NAV_LINKS = [
  { href: "#about", label: "About" },
  { href: "#services", label: "Services" },
  { href: "#experience", label: "Experience" },
  { href: "#projects", label: "Projects" },
  { href: "#contact", label: "Contact" },
] as const;

const SERVICES = [
  {
    icon: Landmark,
    title: "Municipal Infrastructure & Cost Estimation",
    text: "Planning, detailed estimation and supervision of roads, buildings, drainage and water-supply works for local governments — aligned with DUDBC, DoR and DWSSM norms and district rate schedules.",
    points: ["Detailed estimates & rate analysis", "Abstract of Cost, running bills & completion", "Contract & user-committee execution modes"],
  },
  {
    icon: Map,
    title: "Geomatics, Surveying & GIS Mapping",
    text: "Ground surveying, topographic mapping and GIS-based planning that give every municipal project an accurate spatial foundation — from alignment surveys to ward-level asset mapping.",
    points: ["Topographic & alignment surveys", "GIS mapping and spatial data management", "Ward-level infrastructure inventories"],
  },
  {
    icon: Building2,
    title: "Enterprise GovTech & Web Software",
    text: "Production government web systems built with React, TypeScript and Supabase — role-based access, realtime cloud sync, print-ready official documents and linked Excel workbooks.",
    points: ["Multi-role systems (Sub-Engineer · Engineer · CAO)", "Realtime sync with non-destructive data merging", "Print-perfect government documents & Excel export"],
  },
] as const;

const TIMELINE = [
  {
    icon: GraduationCap,
    period: "Education",
    title: "Bachelor in Geomatics Engineering",
    org: "Geomatics & surveying engineering — land surveying, photogrammetry, remote sensing and GIS.",
    text: "Academic foundation in spatial measurement and mapping that underpins a career spanning field survey, municipal infrastructure and geospatial software.",
  },
  {
    icon: HardHat,
    period: "7+ Years · Local Government (स्थानीय तह), Nepal",
    title: "Sub-Engineer — Local Government Infrastructure",
    org: "Municipal infrastructure planning, estimation & site supervision",
    text: "7+ years of hands-on experience as a Sub-Engineer in local government (स्थानीय तह) in Nepal — municipal infrastructure planning, surveying, quantity & cost estimation, rate analysis, running bills and site supervision of roads, buildings, drainage and water-supply works, prepared to DUDBC / DoR / DWSSM norms and district rate schedules.",
  },
  {
    icon: FolderKanban,
    period: "GovTech Software Development",
    title: "Designer & Developer — योजना व्यवस्थापन प्रणाली (PMS)",
    org: "Enterprise GovTech systems",
    text: "That frontline local-government engineering experience is exactly why he architected and built the योजना व्यवस्थापन प्रणाली (Project Management System - PMS) — to digitize and streamline municipal project workflows: 9-tab estimating workspace, RBAC workflow approvals, debounced realtime cloud sync, A4 print engine and SheetJS Excel export, used in production by municipal offices.",
  },
] as const;

const PROJECTS = [
  {
    icon: FolderKanban,
    tag: "Flagship System",
    title: "योजना व्यवस्थापन प्रणाली (PMS)",
    text: "A complete municipal project lifecycle platform — executive dashboard, 9-tab estimating workspace, master rates & norms, workflow approvals, print engine and SheetJS Excel export. Live for office staff.",
    meta: "React · TypeScript · Supabase · Realtime sync",
    action: "Launch PMS →",
    onAction: () => navigateSpa("/pms"),
  },
  {
    icon: Calculator,
    tag: "Estimation Systems",
    title: "Municipal Infrastructure & Road/Building Estimation",
    text: "Detailed cost estimates, rate analysis and billing documents for roads, buildings and drainage works — prepared to DUDBC / DoR norms and district rate schedules for contract and user-committee modes.",
    meta: "DUDBC · DoR · District rate schedules",
    action: "See Services",
    onAction: () => scrollToSection("#services"),
  },
  {
    icon: Map,
    tag: "Surveying & Mapping",
    title: "Surveying & GIS Mapping Works",
    text: "Topographic and alignment surveys, GIS mapping and ward-level spatial inventories that give municipal projects an accurate foundation for planning, estimation and asset management.",
    meta: "Topographic survey · GIS · Spatial data",
    action: "See Experience",
    onAction: () => scrollToSection("#experience"),
  },
] as const;

function scrollToSection(hash: string) {
  const el = document.querySelector(hash);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

export default function PersonalWebsite() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("");
  const [cvOpen, setCvOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });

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
                <MapPin size={14} aria-hidden /> Nepal · Engineering &amp; Software
              </p>
              <h1>
                Sudip Hayu
                <span>Sub-Engineer &amp; Software Developer</span>
                <span className="pf-hero-subtitle">
                  7+ Years of Experience in Local Government Infrastructure &amp;
                  GovTech Development, Nepal
                </span>
              </h1>
              <p className="pf-hero-lead">
                I build the infrastructure — and the software that manages it. With
                7+ years of hands-on experience as a Sub-Engineer in local
                government (स्थानीय तह) in Nepal — municipal infrastructure
                planning, surveying, quantity &amp; cost estimation, rate
                analysis, running bills and site supervision — I architected and
                built the योजना व्यवस्थापन प्रणाली (Project Management System -
                PMS) to digitize and streamline municipal project workflows.
              </p>
              <div className="pf-hero-cta">
                <button
                  type="button"
                  className="pf-btn pf-btn-primary"
                  onClick={() => setCvOpen(true)}
                >
                  <Download size={17} aria-hidden /> Download CV
                </button>
                <a
                  href="#contact"
                  className="pf-btn pf-btn-ghost"
                  onClick={(e) => {
                    e.preventDefault();
                    goToSection("#contact");
                  }}
                >
                  Get in Touch <ArrowRight size={17} aria-hidden />
                </a>
              </div>
              <ul className="pf-hero-points">
                <li>
                  <CheckCircle2 size={16} aria-hidden /> 7+ years as a Local Government
                  Sub-Engineer (स्थानीय तह)
                </li>
                <li>
                  <CheckCircle2 size={16} aria-hidden /> Surveying, estimation, rate analysis,
                  running bills &amp; site supervision
                </li>
                <li>
                  <CheckCircle2 size={16} aria-hidden /> Geomatics, surveying &amp; GIS mapping
                </li>
                <li>
                  <CheckCircle2 size={16} aria-hidden /> Enterprise GovTech software — योजना
                  व्यवस्थापन प्रणाली (PMS)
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
                Sudip Hayu is a Sub-Engineer &amp; Software Developer based in
                Nepal, with 7+ years of hands-on experience working as a
                Sub-Engineer in local government (स्थानीय तह). Trained as a
                Geomatics Engineer (Bachelor in Geomatics Engineering), his work
                spans the full life of a public project — municipal infrastructure
                planning, surveying and GIS mapping, quantity &amp; cost
                estimation against DUDBC / DoR / DWSSM norms, rate analysis,
                running bills, site supervision, and completion reporting for
                local governments.
              </p>
              <p>
                That real-world local government engineering experience is exactly
                why he architected and built the योजना व्यवस्थापन प्रणाली
                (Project Management System - PMS): to digitize and streamline
                municipal project workflows. Alongside field engineering, he
                designs and builds the digital tools his office relies on —
                secure multi-role systems with realtime cloud synchronisation,
                non-destructive master-data merging, and print-perfect government
                documents. The PMS on this site is one of those systems — built,
                maintained and used in production.
              </p>
              <div className="pf-stats">
                <div>
                  <b>7+</b>
                  <span>Years as a Local Government Sub-Engineer (स्थानीय तह)</span>
                </div>
                <div>
                  <b>9</b>
                  <span>Workspace tabs — estimate to completion</span>
                </div>
                <div>
                  <b>3</b>
                  <span>Roles — Sub-Engineer · Engineer · CAO</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Services ---------- */}
        <section id="services" className="pf-section">
          <div className="pf-container">
            <p className="pf-section-eyebrow">Services</p>
            <h2 className="pf-section-title">Core services &amp; expertise</h2>
            <div className="pf-services">
              {SERVICES.map((service) => (
                <article key={service.title} className="pf-card">
                  <span className="pf-card-icon">
                    <service.icon size={22} aria-hidden />
                  </span>
                  <h3>{service.title}</h3>
                  <p>{service.text}</p>
                  <ul className="pf-card-points">
                    {service.points.map((point) => (
                      <li key={point}>
                        <CheckCircle2 size={15} aria-hidden /> {point}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Education & Experience ---------- */}
        <section id="experience" className="pf-section pf-section-alt">
          <div className="pf-container">
            <p className="pf-section-eyebrow">Experience</p>
            <h2 className="pf-section-title">Education &amp; experience</h2>
            <ol className="pf-timeline">
              {TIMELINE.map((item) => (
                <li key={item.title} className="pf-timeline-item">
                  <span className="pf-timeline-icon">
                    <item.icon size={20} aria-hidden />
                  </span>
                  <div className="pf-timeline-body">
                    <p className="pf-timeline-period">{item.period}</p>
                    <h3>{item.title}</h3>
                    <p className="pf-timeline-org">{item.org}</p>
                    <p>{item.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- Featured projects ---------- */}
        <section id="projects" className="pf-section">
          <div className="pf-container">
            <p className="pf-section-eyebrow">Projects</p>
            <h2 className="pf-section-title">Featured projects</h2>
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
          </div>
        </section>

        {/* ---------- Contact ---------- */}
        <section id="contact" className="pf-section pf-section-alt">
          <div className="pf-container pf-contact-grid">
            <div className="pf-contact-info">
              <p className="pf-section-eyebrow">Contact</p>
              <h2>Let’s build something durable.</h2>
              <p>
                For local government infrastructure work, estimation support,
                surveying or GIS mapping, or custom GovTech software for your
                office — send a message below or email directly. For the live
                योजना व्यवस्थापन प्रणाली (Project Management System - PMS), use
                the PMS portal.
              </p>
              <ul className="pf-contact-details">
                <li>
                  <Mail size={17} aria-hidden />
                  <a href="mailto:sudiphayu@gmail.com">sudiphayu@gmail.com</a>
                </li>
                <li>
                  <MapPin size={17} aria-hidden /> Nepal
                </li>
                <li>
                  <FolderKanban size={17} aria-hidden />
                  <button type="button" onClick={() => navigateSpa("/pms")}>
                    Project Management System (PMS) →
                  </button>
                </li>
              </ul>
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
                  rows={5}
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  placeholder="Tell me about your project or requirement…"
                />
              </label>
              <button type="submit" className="pf-btn pf-btn-primary pf-form-submit">
                <Send size={16} aria-hidden /> Send Message
              </button>
              <p className="pf-form-note">
                Opens your email app addressed to sudiphayu@gmail.com — no data is
                stored on this website.
              </p>
            </form>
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
          <p>Sub-Engineer &amp; Software Developer · Nepal</p>
          <p className="pf-footer-links">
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
          </p>
          <p className="pf-footer-copy">
            © {new Date().getFullYear()} Sudip Hayu. All rights reserved.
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
                  className="pf-btn pf-btn-primary pf-cv-print-btn"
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
                  7+ Years of Experience in Local Government Infrastructure &amp;
                  GovTech Development, Nepal
                </p>
                <p className="pf-cv-meta">
                  sudiphayu@gmail.com · sudiphayu.com.np · Nepal
                </p>
              </header>

              <section>
                <h3>Professional Summary</h3>
                <p>
                  Sub-Engineer &amp; Software Developer with 7+ years of hands-on
                  experience working as a Sub-Engineer in local government
                  (स्थानीय तह) in Nepal, and a Bachelor in Geomatics Engineering.
                  Specializes in municipal infrastructure planning, surveying,
                  quantity &amp; cost estimation, rate analysis, running bills and
                  site supervision — and in enterprise GovTech software
                  development. That frontline local-government experience is why
                  he architected and built the योजना व्यवस्थापन प्रणाली (Project
                  Management System - PMS) to digitize and streamline municipal
                  project workflows, now used in production by local governments
                  across Nepal.
                </p>
              </section>

              <section>
                <h3>Core Expertise</h3>
                <ul>
                  <li>Local government (स्थानीय तह) infrastructure — planning, surveying, estimation &amp; site supervision</li>
                  <li>Municipal infrastructure &amp; cost estimation (roads, buildings, drainage, water supply)</li>
                  <li>Geomatics, topographic surveying &amp; GIS mapping</li>
                  <li>Enterprise GovTech &amp; web software development (React, TypeScript, Supabase)</li>
                  <li>Rate analysis, Abstract of Cost, running bills &amp; completion reporting</li>
                  <li>Role-based systems, realtime cloud sync &amp; print-ready government documents</li>
                </ul>
              </section>

              <section>
                <h3>Education</h3>
                <p>
                  <strong>Bachelor in Geomatics Engineering</strong> — surveying,
                  photogrammetry, remote sensing and GIS.
                </p>
              </section>

              <section>
                <h3>Experience Highlights</h3>
                <ul>
                  <li>
                    <strong>Sub-Engineer — Local Government (स्थानीय तह), Nepal · 7+ years</strong> —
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
                    <strong>Surveying &amp; GIS</strong> — topographic/alignment
                    surveys and ward-level spatial inventories for municipal
                    planning and asset management.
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
