/* ------------------------------------------------------------------ */
/* Portfolio Website CMS — `master_settings.portfolio_cms`             */
/*                                                                     */
/* All customizable content for the public portfolio at `/` lives in   */
/* the single shared `master_settings` row (id='global_config') under  */
/* the `portfolio_cms` JSONB column. Public visitors read it (RLS     */
/* allows public SELECT); only the Super Admin                          */
/* (sudiphayu@gmail.com / role 'super_admin') can write it.            */
/*                                                                     */
/* CRITICAL STORAGE RULE: every save goes through                      */
/* `supabase.rpc('merge_master_settings', { p_key: 'portfolio_cms',    */
/* p_value })` — the RPC shallow-merges ONLY the portfolio_cms column, */
/* so `rates`, `norms`, `specifications`, `pending_norms`,             */
/* `totalWards` and `municipality` are NEVER overwritten. A            */
/* single-column fallback (UPDATE portfolio_cms only) is used if the   */
/* RPC is unavailable. When nothing is saved yet (or reads are         */
/* restricted), the rich defaults below render the site exactly as     */
/* built.                                                              */
/* ------------------------------------------------------------------ */

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { isSuperAdminEmail } from "@/lib/auth";
import {
  PROJECT_MEDIA_BUCKET,
  blobToDataUrl,
} from "@/lib/imageCompressor";

/** Single shared master_settings row key (matches cloudSync MASTER_ID). */
export const PORTFOLIO_CMS_ROW_ID = "global_config";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type PortfolioStat = { value: number; suffix: string; label: string };

export type PortfolioGalleryImage = {
  src: string;
  caption: string;
  alt: string;
};

export type PortfolioProject = {
  id: string;
  title: string;
  category: string;
  description: string;
  meta: string;
  /** "" (no link), "/pms" (internal SPA route) or an external URL. */
  link: string;
  linkLabel: string;
  imageUrl: string;
  badge: string;
  featured: boolean;
  /** Secondary field photos shown as thumbnails under the primary image. */
  galleryImages: PortfolioGalleryImage[];
};

export type PortfolioService = {
  num: string;
  title: string;
  text: string;
  points: string[];
};

export type PortfolioTimelineItem = {
  period: string;
  title: string;
  org: string;
  text: string;
};

export type PortfolioFaq = { q: string; a: string };

export type PortfolioProfile = {
  name: string;
  designation: string;
  tagline: string;
  overline: string;
  bio: string;
  aboutText1: string;
  aboutText2: string;
  email: string;
  location: string;
  website: string;
  photoUrl: string;
  cvUrl: string;
  stats: PortfolioStat[];
};

export type PortfolioCmsData = {
  profile: PortfolioProfile;
  /** Bottom dark capability ribbon (marquee) highlights, in loop order. */
  marqueeItems: string[];
  projects: PortfolioProject[];
  /** The 10 real site photos in the Field Engineering gallery strip. */
  gallery: PortfolioGalleryImage[];
  services: PortfolioService[];
  timeline: PortfolioTimelineItem[];
  faqs: PortfolioFaq[];
};

/* ------------------------------------------------------------------ */
/* Real field photography — Sudip Hayu's own civil engineering site    */
/* photos. There are NO local files and NO stock-photo URLs: every     */
/* photo is uploaded from the browser via the Super Admin Website CMS  */
/* (auto-compressed, then stored in Supabase Storage `project-media`   */
/* under `portfolio/`). Until a real photo is uploaded, `src` stays    */
/* empty and the site renders a clean engineering placeholder tile     */
/* (grid lines + Lucide icon) instead of a broken image. The captions  */
/* below describe exactly what belongs in each slot.                   */
/* ------------------------------------------------------------------ */

export const FIELD_PHOTO = {
  buildingComplete: "",
  buildingStructure: "",
  buildingSlabFormwork: "",
  buildingFoundation: "",
  riverFoundationRebar: "",
  retainingWallRebar: "",
  reservoirTank: "",
  totalStationSurvey: "",
  stoneSolingRoad: "",
  roadExcavationJcb: "",
} as const;

/** The 10 field-photo slots, in gallery order (empty src until uploaded). */
export const FIELD_PHOTOS: PortfolioGalleryImage[] = [
  {
    src: FIELD_PHOTO.buildingComplete,
    caption: "Completed multi-storey RCC public building — handover-ready superstructure",
    alt: "Completed multi-storey RCC public and institutional building",
  },
  {
    src: FIELD_PHOTO.buildingStructure,
    caption: "RCC frame rising storey by storey — columns, beams and slab casting under site supervision",
    alt: "RCC building frame under construction with formwork and scaffolding",
  },
  {
    src: FIELD_PHOTO.buildingSlabFormwork,
    caption: "Slab formwork and reinforcement fixing — BBS checked before every pour",
    alt: "Slab formwork and steel reinforcement being fixed on site",
  },
  {
    src: FIELD_PHOTO.buildingFoundation,
    caption: "Foundation excavation and footing reinforcement — from the first peg to superstructure",
    alt: "Building foundation excavation with footing reinforcement",
  },
  {
    src: FIELD_PHOTO.riverFoundationRebar,
    caption: "River-side foundation reinforcement — dense rebar cage tied and checked for quality",
    alt: "Steel reinforcement cage for a river foundation structure",
  },
  {
    src: FIELD_PHOTO.retainingWallRebar,
    caption: "RCC retaining wall reinforcement — structural steel fixed to drawing before concreting",
    alt: "RCC retaining wall reinforcement steelwork on site",
  },
  {
    src: FIELD_PHOTO.reservoirTank,
    caption: "Water reservoir tank structure — shuttering, reinforcement and curing supervision",
    alt: "Water reservoir tank under construction",
  },
  {
    src: FIELD_PHOTO.totalStationSurvey,
    caption: "Topographic survey with total station — setting out alignment and levels",
    alt: "Topographic survey being carried out with a total station",
  },
  {
    src: FIELD_PHOTO.stoneSolingRoad,
    caption: "Stone soling road upgrading — hand-packed soling over prepared subgrade",
    alt: "Stone soling being laid on a rural road under upgrading",
  },
  {
    src: FIELD_PHOTO.roadExcavationJcb,
    caption: "Road earthwork excavation — formation cutting and widening with JCB support",
    alt: "JCB excavator carrying out road earthwork excavation",
  },
];

/** Legacy stock-photo URLs and broken local file paths must never render
    again — any previously saved CMS payload still pointing at a stock CDN
    or a local file path is upgraded to an empty src, which renders the
    designed engineering placeholder until Sudip uploads a real photo
    from the browser (Website CMS → Supabase Storage). */
const isUnusableMediaUrl = (url: string): boolean =>
  /images\.unsplash\.com/i.test(url) || url.trim().startsWith("/projects/");

/** Map a persisted project id onto its current default slot. */
const PROJECT_ID_ALIASES: Record<string, string> = {
  "municipal-works": "retaining-hydraulic",
  "public-building": "building-infrastructure",
};

/* ------------------------------------------------------------------ */
/* Defaults — match Sudip Hayu's current profile exactly               */
/* ------------------------------------------------------------------ */

export const DEFAULT_PORTFOLIO_CMS: PortfolioCmsData = {
  profile: {
    name: "Sudip Hayu",
    designation: "Sub-Engineer & Software Developer",
    tagline: "Sub-Engineer & GovTech + ConTech Developer",
    overline: "CIVIL ENGINEERING / LOCAL GOVERNMENT / GOVTECH",
    bio: "I'm Sudip Hayu — 7+ years in Local Government (स्थानीय तह) in Nepal, Diploma in Civil Engineering (Nepal Polytechnic Institute) and Bachelor's in Civil Engineering (Purbanchal University, 4th Year Running). I build the municipal infrastructure — and the enterprise software that plans, estimates, bills and wins it: the योजना व्यवस्थापन प्रणाली (PMS) for rural municipalities, and ठेक्का साथी Pro, the contractor B2B SaaS for Nepali construction companies.",
    aboutText1:
      "Sudip Hayu is a Sub-Engineer & Software Developer based in Nepal, with 7+ years of hands-on experience working as a Sub-Engineer in local government (स्थानीय तह). With a Diploma in Civil Engineering from Nepal Polytechnic Institute (NPI) and a Bachelor's in Civil Engineering (BE Civil, 4th year running) at Purbanchal University, his work spans the full life of a public project — civil engineering design, surveying and quantity estimation for rural roads, buildings, culverts and retaining structures, quantity & cost estimation against DUDBC / DoR / DWSSM norms, rate analysis, running bills, site supervision, and completion reporting for local governments.",
    aboutText2:
      "That real-world local government engineering experience is exactly why he architected and built the योजना व्यवस्थापन प्रणाली (Project Management System - PMS): to digitize and streamline municipal project workflows. Alongside field engineering, he designs and builds the digital tools his office relies on — secure multi-role systems with real-time cloud synchronization, non-destructive master-data merging, and print-perfect government documents. Alongside the PMS, he built ठेक्का साथी Pro — a commercial ConTech B2B SaaS for Nepali contractors with a PPMO procurement rule engine, bid-capacity math, an annual compliance vault and bilingual नेपाली सहज मोड UX. Both systems on this site are built, maintained and used in production.",
    email: "sudiphayu@gmail.com",
    location: "Nepal",
    website: "sudiphayu.com.np",
    photoUrl: "",
    cvUrl: "",
    stats: [
      { value: 7, suffix: "+", label: "Years in Local Government" },
      { value: 100, suffix: "+", label: "Infrastructure Projects Estimated" },
      { value: 751, suffix: "+", label: "Official Norms Digitized" },
      { value: 24, suffix: "", label: "Master Specifications Integrated" },
      { value: 2, suffix: "", label: "Flagship Systems — PMS & ठेक्का साथी Pro" },
    ],
  },
  marqueeItems: [
    "COST ESTIMATION",
    "RATE ANALYSIS",
    "योजना व्यवस्थापन प्रणाली (PMS)",
    "ठेक्का साथी Pro (THEKKA SATHI PRO)",
    "BID & TECHNICAL EVALUATION SYSTEM",
    "PPMO SBD & E-GP COMPLIANCE",
    "BID CAPACITY & EQC ENGINE",
    "JV PARTNER GAP SOLVER",
    "GOVTECH + CONTECH SOFTWARE",
    "RUNNING BILLS & IPC",
    "DUDBC • DOR • DWSSM NORMS",
    "नेपाली सहज मोड",
  ],
  projects: [
    {
      id: "pms",
      title: "योजना व्यवस्थापन प्रणाली (PMS — Municipal GovTech)",
      category: "Flagship System · Municipal GovTech",
      description:
        "Complete municipal GovTech for Rural Municipalities & Local Governments — 751+ digitized DUDBC/DoR/DWSSM norms, 24 master specifications, isolated User Committee & Contract modes, IPC running bills, hybrid auto e-sign and live-formula .xlsx export, built from 7+ years of frontline local-government engineering.",
      meta: "React · TypeScript · Supabase · 751+ Norms · IPC · E-Sign · .xlsx",
      link: "/pms",
      linkLabel: "Launch PMS",
      imageUrl: "",
      badge: "",
      featured: true,
      galleryImages: [],
    },
    {
      id: "thekka-sathi",
      title: "ठेक्का साथी Pro (Thekka Sathi Pro — Contractor B2B SaaS)",
      category: "Flagship System · Contractor B2B SaaS",
      description:
        "Commercial ConTech B2B SaaS for Nepali construction contractors — PPMO SBD (Sept 2026) & 2083 Rules EQC engine, bid capacity (5×A)-B with JV partner gap solver, annual 3-milestone compliance vault with mobile camera scanner, bilingual नेपाली सहज मोड + voice guide, and auto-populated Section IV print forms that keep every e-GP bid audit-ready.",
      meta: "React · TypeScript · Supabase · PPMO SBD · EQC · Bid Capacity (5×A)-B",
      link: "/thekka-sathi",
      linkLabel: "Launch ठेक्का साथी Pro",
      imageUrl: "",
      badge: "",
      featured: true,
      galleryImages: [],
    },
    {
      id: "bid-evaluation",
      title: "Bid & Technical Evaluation System (सार्वजनिक खरिद मूल्याङ्कन प्रणाली)",
      category: "Flagship System · Bid Evaluation",
      description:
        "Single-envelope bid evaluation workspace for public procurement — legal & completeness examination, BOQ import from Excel, bidder-wise rate comparison with discount handling, lowest-bidder determination and print-ready evaluation reports & letters, all saved locally in the browser.",
      meta: "React · TypeScript · XLSX BOQ Import · Legal & Completeness Checks · Print Reports",
      link: "/evaluation",
      linkLabel: "Launch Bid Evaluation System",
      imageUrl: "",
      badge: "",
      featured: true,
      galleryImages: [],
    },
    {
      id: "building-infrastructure",
      title: "Multi-Story RCC Public & Institutional Building Construction",
      category: "Building Infrastructure",
      description:
        "Foundation-to-superstructure execution of a multi-storey RCC public building — footing and column reinforcement, slab formwork, BBS checking and day-to-day site supervision from the first excavation to handover.",
      meta: "RCC frame · BBS · Slab formwork · Site supervision",
      link: "",
      linkLabel: "",
      imageUrl: FIELD_PHOTO.buildingComplete,
      badge: "Foundation → Superstructure · BBS & Supervision",
      featured: false,
      galleryImages: [
        {
          src: FIELD_PHOTO.buildingFoundation,
          caption: "Foundation excavation & footing reinforcement",
          alt: "Building foundation excavation with footing reinforcement",
        },
        {
          src: FIELD_PHOTO.buildingStructure,
          caption: "RCC frame rising storey by storey",
          alt: "RCC building frame under construction",
        },
        {
          src: FIELD_PHOTO.buildingSlabFormwork,
          caption: "Slab formwork & reinforcement fixing",
          alt: "Slab formwork and steel reinforcement fixing",
        },
      ],
    },
    {
      id: "retaining-hydraulic",
      title: "RCC Retaining Walls, River Foundation & Water Reservoir Tank",
      category: "Retaining & Hydraulic Structures",
      description:
        "Structural reinforcement and quality control for RCC retaining walls, a river-side foundation and a water reservoir tank — rebar cages tied to drawing, cover and spacing checked before every pour.",
      meta: "Retaining walls · River foundation · Reservoir tank · QC",
      link: "",
      linkLabel: "",
      imageUrl: FIELD_PHOTO.retainingWallRebar,
      badge: "Structural Reinforcement & Quality Control",
      featured: false,
      galleryImages: [
        {
          src: FIELD_PHOTO.riverFoundationRebar,
          caption: "River foundation reinforcement cage",
          alt: "Steel reinforcement cage for a river foundation",
        },
        {
          src: FIELD_PHOTO.reservoirTank,
          caption: "Water reservoir tank structure",
          alt: "Water reservoir tank under construction",
        },
      ],
    },
    {
      id: "rural-roads-survey",
      title: "Topographic Survey, Earthwork & Stone Soling Road Upgrading",
      category: "Rural Roads & Surveying",
      description:
        "Topographic survey with total station, earthwork formation cutting and stone soling upgrading of rural roads — alignment, levels and quantities set out and supervised on the ground.",
      meta: "Total station survey · Earthwork · Stone soling",
      link: "",
      linkLabel: "",
      imageUrl: FIELD_PHOTO.totalStationSurvey,
      badge: "Survey · Earthwork · Stone Soling",
      featured: false,
      galleryImages: [
        {
          src: FIELD_PHOTO.roadExcavationJcb,
          caption: "Road earthwork excavation with JCB",
          alt: "JCB excavator carrying out road earthwork excavation",
        },
        {
          src: FIELD_PHOTO.stoneSolingRoad,
          caption: "Stone soling road upgrading",
          alt: "Stone soling being laid on a rural road",
        },
      ],
    },
  ],
  gallery: FIELD_PHOTOS.map((photo) => ({ ...photo })),
  services: [
    {
      num: "01.",
      title: "Cost Estimation & Rate Analysis",
      text: "Detailed estimates, rate analysis and Abstract of Cost for roads, buildings, drainage and water-supply works — prepared to DUDBC, DoR and DWSSM norms and district rate schedules.",
      points: ["Detailed estimates & BoQ", "Rate analysis & AoC", "District rate schedules"],
    },
    {
      num: "02.",
      title: "GovTech & ConTech Web Applications",
      text: "Production government and contractor web systems with React, TypeScript and Supabase — role-based access, realtime cloud sync, print-ready official documents and linked Excel workbooks. Flagship builds: the योजना व्यवस्थापन प्रणाली (PMS) for municipalities and ठेक्का साथी Pro, a ConTech B2B SaaS with a PPMO procurement rule engine and bilingual Nepali/English contractor UX.",
      points: ["Multi-role systems & approvals", "Realtime cloud sync", "A4 print & Excel export", "PPMO EQC & bid-capacity engine"],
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
  ],
  timeline: [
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
      period: "GovTech & ConTech Software Development",
      title: "Designer & Developer — PMS & ठेक्का साथी Pro",
      org: "Municipal PMS engineering · ConTech B2B SaaS architecture",
      text: "That frontline local-government engineering experience is exactly why he architected and built the योजना व्यवस्थापन प्रणाली (PMS) — to digitize and streamline municipal project workflows: 9-tab estimating workspace, RBAC workflow approvals, debounced realtime cloud sync, A4 print engine and SheetJS Excel export, used in production by municipal offices. Alongside Municipal PMS engineering, he designed and built ठेक्का साथी Pro — a commercial ConTech B2B SaaS for Nepali contractors with a PPMO procurement math/rule engine (SBD Sept 2026 & 2083 Rules EQC, bid capacity (5×A)-B, JV partner gap solver), bilingual Nepali/English contractor UX (नेपाली सहज मोड + voice guide), an annual compliance vault with mobile camera scanner, and Supabase multi-tenant RLS security.",
    },
  ],
  faqs: [
    {
      q: "Can you provide engineering consultation for municipal projects?",
      a: "Yes. With 7+ years as a Local Government Sub-Engineer (स्थानीय तह) in Nepal, I can support municipal infrastructure planning, surveying, detailed cost estimation, rate analysis, running bills and site supervision — for roads, buildings, drainage and water-supply works, prepared to DUDBC / DoR / DWSSM norms and district rate schedules. Email sudiphayu@gmail.com with your project details to start a conversation.",
    },
    {
      q: "Can the PMS be demonstrated or deployed for our municipality?",
      a: "Yes — the योजना व्यवस्थापन प्रणाली (PMS) on this website is the live system. Open the PMS portal to explore the executive dashboard, 9-tab estimating workspace, 751+ digitized DUDBC/DoR/DWSSM norms, 24 master specifications, isolated User Committee & Contract modes, IPC running bills, hybrid auto e-sign, A4 print engine and live-formula .xlsx export. For a guided demo or deployment for your municipality or office, get in touch by email and we can arrange a walkthrough.",
    },
    {
      q: "Do you build custom web applications for local governments and contractors?",
      a: "Yes. Alongside field engineering, I design and build enterprise GovTech and ConTech web systems with React, TypeScript and Supabase — secure multi-role access (Sub-Engineer · Engineer · CAO), realtime cloud synchronisation, non-destructive master-data merging, and print-perfect government documents with linked Excel workbooks. For contractors, ठेक्का साथी Pro adds a PPMO SBD (Sept 2026) & 2083 Rules EQC engine, bid-capacity (5×A)-B math with a JV partner gap solver, an annual compliance vault and bilingual नेपाली सहज मोड UX.",
    },
    {
      q: "What civil engineering design and surveying work do you offer?",
      a: "With a Diploma in Civil Engineering (completed, Nepal Polytechnic Institute — NPI) and a Bachelor's in Civil Engineering (BE Civil, 4th year running, Purbanchal University), I offer civil engineering design, surveying and quantity estimation for rural roads, buildings, culverts and retaining structures — including rate analysis and site supervision. Share your ward or project details by email to discuss scope and timelines.",
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Normalization — coerce any persisted payload into a safe shape,     */
/* falling back field-by-field to the defaults above.                  */
/* ------------------------------------------------------------------ */

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const str = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : fallback;

const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const strList = (v: unknown, fallback: string[]): string[] => {
  if (Array.isArray(v)) {
    const list = v.map((x) => (typeof x === "string" ? x : "")).filter((x) => x.trim() !== "");
    return list.length ? list : fallback;
  }
  if (typeof v === "string" && v.trim()) {
    return v.split("\n").map((x) => x.trim()).filter(Boolean);
  }
  return fallback;
};

const newId = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Coerce a persisted gallery list, falling back per-slot to the defaults. */
const normalizeGalleryImages = (
  raw: unknown,
  fallback: PortfolioGalleryImage[],
): PortfolioGalleryImage[] => {
  if (!Array.isArray(raw) || raw.length === 0) {
    return fallback.map((g) => ({ ...g }));
  }
  return raw.map((g, i) => {
    const o = isRecord(g) ? g : {};
    const fb = fallback[i] ?? fallback[fallback.length - 1] ?? { src: "", caption: "", alt: "" };
    const src = str(o.src, fb.src);
    /* Captions are optional: a saved blank caption stays blank (clean
       full-bleed photo, no caption bar) — only a missing/non-string
       caption falls back to the default slot's caption. */
    const caption = typeof o.caption === "string" ? o.caption : fb.caption;
    return {
      src: isUnusableMediaUrl(src) ? "" : src,
      caption,
      alt: str(o.alt, fb.alt) || caption || fb.alt,
    };
  });
};

export const normalizePortfolioCms = (raw: unknown): PortfolioCmsData => {
  const d = DEFAULT_PORTFOLIO_CMS;
  const root = isRecord(raw) ? raw : {};
  const profileRaw = isRecord(root.profile) ? root.profile : {};

  const statsRaw = Array.isArray(profileRaw.stats) ? profileRaw.stats : [];
  const stats: PortfolioStat[] =
    statsRaw.length > 0
      ? statsRaw.map((s, i) => {
          const o = isRecord(s) ? s : {};
          const fb = d.profile.stats[i] ?? { value: 0, suffix: "", label: "" };
          return {
            value: num(o.value, fb.value),
            suffix: str(o.suffix, fb.suffix),
            label: str(o.label, fb.label),
          };
        })
      : d.profile.stats.map((s) => ({ ...s }));

  const profile: PortfolioProfile = {
    name: str(profileRaw.name, d.profile.name) || d.profile.name,
    designation: str(profileRaw.designation, d.profile.designation),
    tagline: str(profileRaw.tagline, d.profile.tagline),
    overline: str(profileRaw.overline, d.profile.overline),
    bio: str(profileRaw.bio, d.profile.bio),
    aboutText1: str(profileRaw.aboutText1, d.profile.aboutText1),
    aboutText2: str(profileRaw.aboutText2, d.profile.aboutText2),
    email: str(profileRaw.email, d.profile.email) || d.profile.email,
    location: str(profileRaw.location, d.profile.location),
    website: str(profileRaw.website, d.profile.website),
    photoUrl: (() => {
      const url = str(profileRaw.photoUrl, d.profile.photoUrl);
      return isUnusableMediaUrl(url) ? "" : url;
    })(),
    cvUrl: str(profileRaw.cvUrl, d.profile.cvUrl),
    stats,
  };

  const projectsRaw = Array.isArray(root.projects) ? root.projects : [];
  const projects: PortfolioProject[] =
    projectsRaw.length > 0
      ? projectsRaw.map((p, i) => {
          const o = isRecord(p) ? p : {};
          const rawId = str(o.id, "");
          /* Legacy ids (municipal-works / public-building) map onto the
             new real-photo project slots so saved CMS content upgrades
             to the field photography instead of keeping stock photos. */
          const fb =
            d.projects.find((p) => p.id === (PROJECT_ID_ALIASES[rawId] ?? rawId)) ??
            d.projects[i] ??
            d.projects[d.projects.length - 1];
          const imageUrl = str(o.imageUrl, fb.imageUrl);
          return {
            id: rawId || fb.id || newId("project"),
            title: str(o.title, fb.title),
            category: str(o.category, fb.category),
            description: str(o.description, fb.description),
            meta: str(o.meta, fb.meta),
            link: str(o.link, fb.link),
            linkLabel: str(o.linkLabel, fb.linkLabel),
            imageUrl: isUnusableMediaUrl(imageUrl) ? "" : imageUrl,
            badge: str(o.badge, fb.badge),
            featured: o.featured === true || fb.featured === true ? o.featured === true : false,
            galleryImages: normalizeGalleryImages(o.galleryImages, fb.galleryImages),
          };
        })
      : d.projects.map((p) => ({ ...p, galleryImages: p.galleryImages.map((g) => ({ ...g })) }));

  /* Thekka Sathi Pro is a flagship system showcased alongside PMS — if a
     previously saved CMS payload predates it, inject the default card so
     both systems always appear in Selected Work. */
  if (!projects.some((p) => p.id === "thekka-sathi")) {
    const thekka = d.projects.find((p) => p.id === "thekka-sathi");
    if (thekka) {
      const pmsIndex = projects.findIndex((p) => p.id === "pms");
      const insertAt = pmsIndex >= 0 ? pmsIndex + 1 : 0;
      projects.splice(insertAt, 0, {
        ...thekka,
        galleryImages: thekka.galleryImages.map((g) => ({ ...g })),
      });
    }
  }

  /* Bid & Technical Evaluation System — same injection pattern: saved
     payloads that predate it gain the default card after Thekka Sathi. */
  if (!projects.some((p) => p.id === "bid-evaluation")) {
    const evaluation = d.projects.find((p) => p.id === "bid-evaluation");
    if (evaluation) {
      const thekkaIndex = projects.findIndex((p) => p.id === "thekka-sathi");
      const insertAt = thekkaIndex >= 0 ? thekkaIndex + 1 : projects.length;
      projects.splice(insertAt, 0, {
        ...evaluation,
        galleryImages: evaluation.galleryImages.map((g) => ({ ...g })),
      });
    }
  }

  /* Flagship upgrades for previously saved payloads: untouched old
     defaults (and stale PMS/Thekka card copy) are upgraded in place to
     the current defaults so both systems always feature ठेक्का साथी Pro
     alongside PMS — custom Super Admin edits are preserved. */
  const OLD_BIO =
    "I'm Sudip Hayu — 7+ years in Local Government (स्थानीय तह) in Nepal, Diploma in Civil Engineering (Nepal Polytechnic Institute) and Bachelor's in Civil Engineering (Purbanchal University, 4th Year Running). I build the municipal infrastructure — and the enterprise software, the योजना व्यवस्थापन प्रणाली (PMS), that plans, estimates and bills it.";
  if (profile.bio === OLD_BIO) profile.bio = d.profile.bio;
  if (profile.tagline === "Sub-Engineer & GovTech Developer") {
    profile.tagline = d.profile.tagline;
  }
  /* Fifth stat — the dual flagship count — appended to saved payloads
     that predate it (only when the 4-stat default shape is intact). */
  if (
    profile.stats.length === 4 &&
    profile.stats[2]?.label === "Official Norms Digitized" &&
    !profile.stats.some((s) => s.label.includes("ठेक्का साथी"))
  ) {
    profile.stats.push({ ...d.profile.stats[4] });
  }
  const OLD_ABOUT_TEXT_2 =
    "That real-world local government engineering experience is exactly why he architected and built the योजना व्यवस्थापन प्रणाली (Project Management System - PMS): to digitize and streamline municipal project workflows. Alongside field engineering, he designs and builds the digital tools his office relies on — secure multi-role systems with real-time cloud synchronization, non-destructive master-data merging, and print-perfect government documents. The PMS on this site is one of those systems — built, maintained and used in production.";
  if (profile.aboutText2 === OLD_ABOUT_TEXT_2) profile.aboutText2 = d.profile.aboutText2;

  const pmsDefault = d.projects.find((p) => p.id === "pms");
  const pmsProject = projects.find((p) => p.id === "pms");
  if (pmsDefault && pmsProject && !pmsProject.description.includes("751+")) {
    pmsProject.title = pmsDefault.title;
    pmsProject.category = pmsDefault.category;
    pmsProject.description = pmsDefault.description;
    pmsProject.meta = pmsDefault.meta;
    pmsProject.link = pmsDefault.link;
    pmsProject.linkLabel = pmsDefault.linkLabel;
  }
  const thekkaDefault = d.projects.find((p) => p.id === "thekka-sathi");
  const thekkaProject = projects.find((p) => p.id === "thekka-sathi");
  if (
    thekkaDefault &&
    thekkaProject &&
    (!thekkaProject.description.includes("PPMO SBD") ||
      thekkaProject.linkLabel === "Launch Thekka Sathi")
  ) {
    thekkaProject.title = thekkaDefault.title;
    thekkaProject.category = thekkaDefault.category;
    thekkaProject.description = thekkaDefault.description;
    thekkaProject.meta = thekkaDefault.meta;
    thekkaProject.link = thekkaDefault.link;
    thekkaProject.linkLabel = thekkaDefault.linkLabel;
  }

  const gallery = normalizeGalleryImages(root.gallery, d.gallery);

  const servicesRaw = Array.isArray(root.services) ? root.services : [];
  const services: PortfolioService[] =
    servicesRaw.length > 0
      ? servicesRaw.map((s, i) => {
          const o = isRecord(s) ? s : {};
          const fb = d.services[i] ?? d.services[d.services.length - 1];
          return {
            num: str(o.num, fb.num) || `${String(i + 1).padStart(2, "0")}.`,
            title: str(o.title, fb.title),
            text: str(o.text, fb.text),
            points: strList(o.points, fb.points),
          };
        })
      : d.services.map((s) => ({ ...s, points: [...s.points] }));

  const timelineRaw = Array.isArray(root.timeline) ? root.timeline : [];
  const timeline: PortfolioTimelineItem[] =
    timelineRaw.length > 0
      ? timelineRaw.map((t, i) => {
          const o = isRecord(t) ? t : {};
          const fb = d.timeline[i] ?? d.timeline[d.timeline.length - 1];
          return {
            period: str(o.period, fb.period),
            title: str(o.title, fb.title),
            org: str(o.org, fb.org),
            text: str(o.text, fb.text),
          };
        })
      : d.timeline.map((t) => ({ ...t }));

  const faqsRaw = Array.isArray(root.faqs) ? root.faqs : [];
  const faqs: PortfolioFaq[] =
    faqsRaw.length > 0
      ? faqsRaw.map((f, i) => {
          const o = isRecord(f) ? f : {};
          const fb = d.faqs[i] ?? d.faqs[d.faqs.length - 1];
          return { q: str(o.q, fb.q), a: str(o.a, fb.a) };
        })
      : d.faqs.map((f) => ({ ...f }));

  /* Designer & Developer / Experience upgrade: a saved timeline that
     predates ठेक्का साथी Pro gets the combined PMS + ठेक्का साथी Pro
     entry (period preserved); if the entry is missing entirely, the
     default is appended so Experience always features both systems. */
  const designerDefault = d.timeline.find((t) => t.title.includes("Designer & Developer"));
  const designerItem = timeline.find((t) => t.title.includes("Designer & Developer"));
  if (designerDefault && designerItem && !designerItem.text.includes("ठेक्का साथी")) {
    designerItem.title = designerDefault.title;
    designerItem.org = designerDefault.org;
    designerItem.text = designerDefault.text;
  } else if (designerDefault && !designerItem) {
    timeline.push({ ...designerDefault });
  }

  /* GovTech service upgrade (02.) — add the ConTech/ठेक्का साथी Pro angle. */
  const govtechDefault = d.services.find((s) => s.num === "02.");
  const govtechService = services.find((s) => s.num === "02." || s.title.includes("GovTech"));
  if (govtechDefault && govtechService && !govtechService.text.includes("ठेक्का साथी")) {
    govtechService.title = govtechDefault.title;
    govtechService.text = govtechDefault.text;
    govtechService.points = [...govtechDefault.points];
  }

  /* FAQ upgrades — PMS demo answer gains the 751+ norms detail and the
     custom-apps answer gains the ठेक्का साथी Pro ConTech angle. */
  const pmsFaqDefault = d.faqs.find((f) => f.q.includes("Can the PMS be demonstrated"));
  const pmsFaq = faqs.find((f) => f.q.includes("Can the PMS be demonstrated"));
  if (pmsFaqDefault && pmsFaq && !pmsFaq.a.includes("751+")) {
    pmsFaq.a = pmsFaqDefault.a;
  }
  const customFaqDefault = d.faqs.find((f) => f.q.includes("custom web applications"));
  const customFaq = faqs.find((f) => f.q.includes("custom web applications"));
  if (customFaqDefault && customFaq && !customFaq.a.includes("ठेक्का साथी")) {
    customFaq.q = customFaqDefault.q;
    customFaq.a = customFaqDefault.a;
  }

  /* Bottom dark ribbon highlights — previously saved payloads predate
     this field, so they fall back to the updated defaults (Civil/PMS +
     Thekka Sathi Pro) instead of keeping the old hardcoded labels.
     Blank lines from the CMS textarea are dropped so the loop never
     renders empty gaps. */
  const marqueeItems = strList(root.marqueeItems, [...d.marqueeItems])
    .map((x) => x.trim())
    .filter(Boolean);
  /* Marquee upgrade: saved ribbons that predate the dual-system items
     get the current defaults so both PMS and ठेक्का साथी Pro scroll by. */
  const marqueeNeedsUpgrade =
    !marqueeItems.some((x) => x.includes("ठेक्का साथी")) ||
    !marqueeItems.some((x) => x.includes("योजना व्यवस्थापन")) ||
    !marqueeItems.some((x) => x.includes("EVALUATION"));
  const marqueeFinal = marqueeNeedsUpgrade ? [...d.marqueeItems] : marqueeItems;

  return { profile, marqueeItems: marqueeFinal, projects, gallery, services, timeline, faqs };
};

/* ------------------------------------------------------------------ */
/* Cloud read / write                                                  */
/* ------------------------------------------------------------------ */

/**
 * Read `master_settings.portfolio_cms` and normalize it over the rich
 * defaults. Any failure (not configured, RLS-restricted, column missing,
 * empty payload) resolves to the defaults so the public site always
 * renders beautifully.
 */
export const fetchPortfolioCms = async (): Promise<PortfolioCmsData> => {
  if (!supabase) return normalizePortfolioCms(null);
  try {
    const { data, error } = await supabase
      .from("master_settings")
      .select("portfolio_cms")
      .eq("id", PORTFOLIO_CMS_ROW_ID)
      .maybeSingle();
    if (error || !data) return normalizePortfolioCms(null);
    return normalizePortfolioCms((data as Record<string, unknown>).portfolio_cms);
  } catch {
    return normalizePortfolioCms(null);
  }
};

export type SavePortfolioCmsResult = {
  ok: boolean;
  error?: string;
  data?: PortfolioCmsData;
};

/**
 * Persist portfolio content via the `merge_master_settings` RPC with
 * `p_key: 'portfolio_cms'` — the RPC shallow-merges ONLY that column, so
 * rates / norms / specifications / pending_norms / totalWards /
 * municipality are never touched. If the RPC is unavailable, falls back
 * to a single-column UPDATE of `portfolio_cms` only (same guarantee).
 * Super Admin only (enforced server-side by the RPC guard + RLS).
 */
export const savePortfolioCms = async (
  data: PortfolioCmsData,
): Promise<SavePortfolioCmsResult> => {
  const normalized = normalizePortfolioCms(data);
  if (!supabase) return { ok: false, error: "Supabase is not configured." };
  try {
    const { error } = await supabase.rpc("merge_master_settings", {
      p_key: "portfolio_cms",
      p_value: normalized,
    });
    if (!error) return { ok: true, data: normalized };
    /* Single-column fallback — updates ONLY portfolio_cms. */
    const { error: fallbackError } = await supabase
      .from("master_settings")
      .update({ portfolio_cms: normalized })
      .eq("id", PORTFOLIO_CMS_ROW_ID);
    if (!fallbackError) return { ok: true, data: normalized };
    return {
      ok: false,
      error:
        fallbackError.message ||
        error.message ||
        "Could not save website content. Please sign in as Super Admin and try again.",
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Network error while saving.",
    };
  }
};

/* ------------------------------------------------------------------ */
/* Media uploads — existing `project-media` bucket under `portfolio/`  */
/* ------------------------------------------------------------------ */

/**
 * Upload the CV PDF to `project-media/portfolio/cv/` and return its public
 * URL. Falls back to a data URL for small PDFs when Storage is
 * unavailable (offline), mirroring the image pipeline.
 */
export const uploadPortfolioPdf = async (file: File): Promise<string> => {
  if (!supabase) throw new Error("Supabase is not configured.");
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const safe =
    file.name
      .toLowerCase()
      .replace(/\.pdf$/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "cv";
  const path = `portfolio/cv/${safe}-${stamp}.pdf`;
  const { error } = await supabase.storage
    .from(PROJECT_MEDIA_BUCKET)
    .upload(path, file, {
      contentType: "application/pdf",
      cacheControl: "3600",
      upsert: true,
    });
  if (!error) {
    const { data } = supabase.storage.from(PROJECT_MEDIA_BUCKET).getPublicUrl(path);
    if (data?.publicUrl) return data.publicUrl;
  }
  if (file.size <= 8 * 1024 * 1024) return blobToDataUrl(file);
  throw new Error(error?.message || "PDF upload failed.");
};

/* ------------------------------------------------------------------ */
/* Super Admin session detection (client-side gate for edit controls;  */
/* the RPC + RLS remain the server-side enforcement).                  */
/* ------------------------------------------------------------------ */

export function useSuperAdminSession(): { isSuperAdmin: boolean; userEmail: string | null } {
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;

    const check = async (email: string | null | undefined, userId?: string) => {
      if (!email) {
        if (!cancelled) {
          setIsSuperAdmin(false);
          setUserEmail(null);
        }
        return;
      }
      let superAdmin = isSuperAdminEmail(email);
      if (!superAdmin && userId && supabase) {
        try {
          const { data } = await supabase
            .from("user_profiles")
            .select("role")
            .eq("id", userId)
            .maybeSingle();
          superAdmin = (data as { role?: string } | null)?.role === "super_admin";
        } catch {
          /* keep email-based result */
        }
      }
      if (!cancelled) {
        setIsSuperAdmin(superAdmin);
        setUserEmail(email);
      }
    };

    void supabase.auth.getSession().then(({ data }) =>
      check(data.session?.user?.email, data.session?.user?.id),
    );
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      void check(session?.user?.email, session?.user?.id);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  return { isSuperAdmin, userEmail };
}
