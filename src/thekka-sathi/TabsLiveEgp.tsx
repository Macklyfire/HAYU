import { accountScope, DEMO_SCOPE } from "./browserStorage";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlarmClock, CalendarClock, CheckCircle2, ClipboardList, CloudUpload, ExternalLink,
  FileEdit, FilePlus2, FolderOpen, HardDrive, Lightbulb, Link2, Loader2, LogIn, Megaphone, Plus, Radio, Send, ShieldCheck, Sparkles, Trash2, Users,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useUiLang, bi } from "./i18n";
import {
  blankTrackedTender, daysUntilDeadline, deadlineTone, deleteTrackedTenderRemote,
  fetchTrackedTenders, loadLocalTrackedTenders, saveLocalTrackedTenders, upsertTrackedTender,
  PROCUREMENT_TYPE_OPTIONS, TRACKED_STATUS_LABELS,
  type ProcurementType, type TrackedTender, type TrackedTenderStatus,
} from "./trackedTenders";

/**
 * Live e-GP & Bid Tracker tab — Nepal e-GP (Bolpatra) quick access banner
 * + "My Bid Tracker" (Supabase `tracked_tenders`, filtered by user_id).
 * Screen-only module feature; never printed.
 */

const BOLPATRA_PROJECTS_URL = "https://bolpatra.gov.np/projects";
const BOLPATRA_NOTICES_URL = "https://bolpatra.gov.np/notices";
const BOLPATRA_DASHBOARD_URL = "https://bolpatra.gov.np/dashboard";

const BOLPATRA_PROJECT_URL_PREFIX = "https://bolpatra.gov.np/projects/";

const BOLPATRA_AUTOFILL_ENDPOINT = "/api/fetch-bolpatra";

interface BolpatraAutoFillData {
  contract_id?: string;
  project_title?: string;
  procuring_entity?: string;
  submission_deadline?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NEPALI_DIGITS: Record<string, string> = {
  "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
  "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
};

function toArabicDigits(s: string): string {
  return s.replace(/[०-९]/g, (d) => NEPALI_DIGITS[d] || d);
}

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

/** Parse a Nepali e-GP date string into YYYY-MM-DD. Handles YYYY-MM-DD,
 *  DD/MM/YYYY, Month DD YYYY, and DD Month YYYY (incl. Nepali digits). */
function parseNepaliDate(raw: string): string | null {
  let s = toArabicDigits(raw.trim());
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = s.match(/^([A-Za-z]+)\s+(\d{1,2})[,]?\s+(\d{4})$/);
  if (m) {
    const mo = MONTHS[m[1].toLowerCase().slice(0, 3)];
    if (mo) return `${m[3]}-${mo}-${m[2].padStart(2, "0")}`;
  }
  m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (m) {
    const mo = MONTHS[m[2].toLowerCase().slice(0, 3)];
    if (mo) return `${m[3]}-${mo}-${m[1].padStart(2, "0")}`;
  }
  return null;
}

interface ParsedBolpatraData {
  contractId?: string;
  projectTitle?: string;
  procuringEntity?: string;
  submissionDeadline?: string;
  bolpatraUrl?: string;
}

/** Smart parser for copied Nepal e-GP (bolpatra.gov.np) tender text.
 *  Extracts Contract ID / IFB No., Project Title, Procuring Entity and
 *  Submission Deadline from common Bolpatra labels and patterns. */
function parseBolpatraText(text: string): ParsedBolpatraData {
  const result: ParsedBolpatraData = {};
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  const joined = lines.join(" ");

  // Extract Bolpatra project URL for notes (never used as Contract ID).
  const urlMatch = text.match(/https:\/\/bolpatra\.gov\.np\/projects\/[^\s"'>)]+/);
  if (urlMatch) result.bolpatraUrl = urlMatch[0];

  // ── Contract ID / IFB No. ──
  const contractIdPatterns = [
    /(?:IFB\s*No\.?|Contract\s*ID|Identification\s*No\.?|Tender\s*ID|Reference\s*No\.?)\s*[:=]?\s*([^\n,;|]+)/i,
  ];
  for (const pat of contractIdPatterns) {
    const m = joined.match(pat);
    if (m) {
      const val = m[1].trim().split(/\s+/)[0];
      if (val && !UUID_RE.test(val)) {
        result.contractId = val;
        break;
      }
    }
  }
  if (!result.contractId) {
    const codePat = /([A-Za-z0-9]+(?:\/[A-Za-z0-9]+)*\/(?:NCB|SQ|ICB|Sealed\s*Quotation|Consulting)\/[^\s,;|]+)/i;
    const m = joined.match(codePat);
    if (m) {
      const val = m[1].trim();
      if (!UUID_RE.test(val)) result.contractId = val;
    }
  }
  if (!result.contractId) {
    const fyPat = /([A-Za-z0-9]+(?:\/[A-Za-z0-9]+)*\/\d{2}\/\d{2}[^\s,;|]*)/i;
    const m = joined.match(fyPat);
    if (m) {
      const val = m[1].trim();
      if (!UUID_RE.test(val)) result.contractId = val;
    }
  }

  // ── Project Title ──
  const titlePatterns = [
    /(?:Project\s*Name|Contract\s*Name|Name\s*of\s*Work|Title)\s*[:=]?\s*([^\n]+)/i,
  ];
  for (const pat of titlePatterns) {
    const m = joined.match(pat);
    if (m) {
      let val = m[1].trim().split(/\n/)[0].trim();
      const generic = /^(public procurement|nepal e-?gp|e-gp|tender|bid)$/i;
      if (val && !generic.test(val)) {
        result.projectTitle = val;
        break;
      }
    }
  }

  // ── Procuring Entity ──
  const entityPatterns = [
    /(?:Public\s*Entity|Procuring\s*Entity|Employer)\s*[:=]?\s*([^\n]+)/i,
  ];
  for (const pat of entityPatterns) {
    const m = joined.match(pat);
    if (m) {
      let val = m[1].trim().split(/\n/)[0].trim();
      if (val) {
        result.procuringEntity = val;
        break;
      }
    }
  }
  if (!result.procuringEntity) {
    const entityKeywords = /Municipality|Rural Municipality|Ministry|Department|Office|Division|गाउँपालिका|नगरपालिका|मन्त्रालय|कार्यालय/i;
    for (const line of lines) {
      if (entityKeywords.test(line)) {
        let val = line.replace(/^(?:Public\s*Entity|Procuring\s*Entity|Employer)\s*[:=]?\s*/i, "").trim();
        if (val) {
          result.procuringEntity = val;
          break;
        }
      }
    }
  }

  // ── Submission Deadline ──
  const deadlinePatterns = [
    /(?:Submission\s*Deadline|Last\s*Date\s*of\s*Bid\s*Submission|Bid\s*Submission\s*Date|Deadline)\s*[:=]?\s*([^\n]+)/i,
  ];
  for (const pat of deadlinePatterns) {
    const m = joined.match(pat);
    if (m) {
      const parsed = parseNepaliDate(m[1]);
      if (parsed) {
        result.submissionDeadline = parsed;
        break;
      }
    }
  }

  return result;
}

const STATUS_OPTIONS: { value: TrackedTenderStatus; icon: typeof FileEdit; selectCls: string; badgeCls: string }[] = [
  { value: "preparing", icon: FileEdit, selectCls: "border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800", badgeCls: "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white" },
  { value: "bid_security_ready", icon: ShieldCheck, selectCls: "border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800", badgeCls: "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white" },
  { value: "jv_agreement_done", icon: Users, selectCls: "border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800", badgeCls: "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white" },
  { value: "submitted", icon: Send, selectCls: badgeActiveCls, badgeCls: badgeActiveCls },
];

function statusMeta(status: TrackedTenderStatus) {
  return STATUS_OPTIONS.find((s) => s.value === status) || STATUS_OPTIONS[0];
}

function CountdownBadge({ tender }: { tender: TrackedTender }) {
  const lang = useUiLang();
  const days = daysUntilDeadline(tender.submissionDeadline);
  const tone = deadlineTone(days);

  if (tender.status === "submitted") {
    return (
      <Badge variant="outline" data-testid="tracked-countdown-badge" className="rounded-full border-emerald-600 bg-slate-900 text-emerald-300 text-[11px] font-bold">
        <CheckCircle2 className="h-3 w-3 mr-1" />
        {bi(lang, "पेस भयो ✓", "Submitted ✓")}
      </Badge>
    );
  }
  if (days === null) {
    return (
      <Badge variant="outline" data-testid="tracked-countdown-badge" className="rounded-full border-slate-600 bg-slate-900 text-slate-400 text-[11px] font-bold">
        {bi(lang, "म्याद तोकिएको छैन", "No deadline set")}
      </Badge>
    );
  }
  if (tone === "overdue") {
    return (
      <Badge variant="outline" data-testid="tracked-countdown-badge" className="rounded-full border-slate-600 bg-slate-900 text-slate-400 text-[11px] font-bold">
        <AlarmClock className="h-3 w-3 mr-1" />
        {bi(lang, "म्याद सकियो (Expired)", "Expired")}
      </Badge>
    );
  }
  if (days === 0) {
    return (
      <Badge variant="outline" data-testid="tracked-countdown-badge" className="rounded-full border-red-600 bg-red-950/60 text-red-200 text-[11px] font-bold animate-pulse">
        <AlarmClock className="h-3 w-3 mr-1" />
        {bi(lang, "आज अन्तिम मिति!", "Deadline TODAY!")}
      </Badge>
    );
  }
  if (tone === "warn") {
    return (
      <Badge variant="outline" data-testid="tracked-countdown-badge" className="rounded-full border-red-600 bg-red-950/60 text-red-200 text-[11px] font-bold">
        <AlarmClock className="h-3 w-3 mr-1" />
        {bi(lang, `${days} दिन बाँकी`, `${days} Day${days === 1 ? "" : "s"} Left`)}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" data-testid="tracked-countdown-badge" className="rounded-full border-emerald-600 bg-slate-900 text-emerald-300 text-[11px] font-bold">
      <CalendarClock className="h-3 w-3 mr-1" />
      {bi(lang, `${days} दिन बाँकी`, `${days} Days Left`)}
    </Badge>
  );
}

interface Props {
  profileId: string | null;
  userId: string | null;
  isDemo: boolean;
  /** Pre-fill the document generator (Contract ID / Project / Entity) and
   *  jump to the Section IV forms tab. Wired in Main.tsx. */
  onCreateBidDocs?: (t: TrackedTender) => void;
  /** One-click import: create a new workspace tender pre-filled with the
   *  tracked tender's details (or open existing if duplicate contractId). */
  onCreateTender?: (contractId: string, projectName: string, employerName: string, estimatedCost: string, mode: "single" | "jv", submissionDeadline?: string | null) => void;
}

export function LiveEgpTab({ profileId, userId, isDemo, onCreateBidDocs, onCreateTender }: Props) {
  const lang = useUiLang();
  const [items, setItems] = useState<TrackedTender[]>([]);
  const [loading, setLoading] = useState(true);
  const scope = isDemo ? DEMO_SCOPE : accountScope(userId!);
  const [syncState, setSyncState] = useState<"synced" | "local" | "syncing" | "error">(isDemo ? "local" : "synced");
  const [form, setForm] = useState({ contractId: "", projectTitle: "", procuringEntity: "", procurementType: "NCB" as ProcurementType, submissionDeadline: "", status: "preparing" as TrackedTenderStatus, notes: "" });
  const [adding, setAdding] = useState(false);
  const [bolpatraText, setBolpatraText] = useState("");
  const [bolpatraUrl, setBolpatraUrl] = useState("");
  const [autoFilling, setAutoFilling] = useState(false);
  const [autoFillNote, setAutoFillNote] = useState<{ tone: "success" | "warn"; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      let list = loadLocalTrackedTenders(scope);
      if (!isDemo) {
        try {
          const remote = await fetchTrackedTenders(profileId, userId);
          if (remote.length) list = remote;
        } catch {
          if (!cancelled) setSyncState("error");
        }
      }
      if (!cancelled) {
        setItems(list);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [profileId, userId, isDemo]);

  const persist = (next: TrackedTender[]) => {
    setItems(next);
    saveLocalTrackedTenders(scope, next);
  };

  const syncOne = async (t: TrackedTender) => {
    if (isDemo) return;
    setSyncState("syncing");
    try {
      const saved = await upsertTrackedTender(t);
      setItems((prev) => {
        const next = prev.map((x) => (x.id === t.id ? saved : x));
        saveLocalTrackedTenders(scope, next);
        return next;
      });
      setSyncState("synced");
    } catch {
      setSyncState("error");
    }
  };

  /**
   * Bolpatra Link Auto-Fetch: POST the pasted project URL to the serverless
   * route (/api/fetch-bolpatra) and pour whatever it extracted into the
   * form below — the contractor reviews, tops up anything missing, then
   * clicks "+ Track Tender". Partial or failed extraction never blocks
   * manual entry; it just leaves a subtle note.
   */
  const handleAutoFill = async () => {
    const url = bolpatraUrl.trim();
    if (!url.startsWith(BOLPATRA_PROJECT_URL_PREFIX)) {
      setAutoFillNote({
        tone: "warn",
        text: bi(lang, "कृपया Bolpatra project URL टाँस्नुहोस् (https://bolpatra.gov.np/projects/… बाट सुरु हुने)।", "Please paste a Bolpatra project URL (starting with https://bolpatra.gov.np/projects/…)."),
      });
      return;
    }
    setAutoFilling(true);
    setAutoFillNote(null);
    try {
      const res = await fetch(BOLPATRA_AUTOFILL_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const payload = (await res.json().catch(() => null)) as
        | { success?: boolean; message?: string; data?: BolpatraAutoFillData }
        | null;

      if (!payload?.success || !payload.data) {
        setAutoFillNote({
          tone: "warn",
          text: bi(
            lang,
            "यो पेजबाट स्वतः निकाल्न सकिएन — तलका खाली ठाउँहरू आफैं भर्नुहोस्।",
            "Could not auto-extract from this page — please fill the remaining fields manually below.",
          ),
        });
        toast.warning(
          bi(
            lang,
            "Auto-Fill असफल — तलका खाली ठाउँहरू आफैं भर्नुहोस्।",
            "Auto-Fill couldn't read this page — please fill the remaining fields manually.",
          ),
        );
        return;
      }

      const data = payload.data;
      const filled: string[] = [];
      const nextForm = { ...form };
      if (data.contract_id) { nextForm.contractId = data.contract_id; filled.push(bi(lang, "Contract ID", "Contract ID")); }
      if (data.project_title) { nextForm.projectTitle = data.project_title; filled.push(bi(lang, "Project Title", "Project Title")); }
      if (data.procuring_entity) { nextForm.procuringEntity = data.procuring_entity; filled.push(bi(lang, "Procuring Entity", "Procuring Entity")); }
      if (data.submission_deadline) { nextForm.submissionDeadline = data.submission_deadline; filled.push(bi(lang, "Deadline", "Deadline")); }
      setForm(nextForm);

      const totalFields = 4;
      if (filled.length === 0) {
        setAutoFillNote({
          tone: "warn",
          text: bi(
            lang,
            "यो पेजबाट केही निकाल्न सकिएन — तलका खाली ठाउँहरू आफैं भर्नुहोस्।",
            "Nothing could be auto-extracted from this page — please fill the fields manually below.",
          ),
        });
        toast.warning(
          bi(
            lang,
            "Auto-Fill ले केही भेट्टाएन — तलका खाली ठाउँहरू आफैं भर्नुहोस्।",
            "Auto-Fill found nothing on this page — please fill the fields manually.",
          ),
        );
      } else if (filled.length < totalFields) {
        setAutoFillNote({
          tone: "warn",
          text: bi(
            lang,
            `आंशिक Auto-Fill: ${filled.join(", ")} भेटियो — बाँकी खाली ठाउँहरू आफैं भर्नुहोस्।`,
            `Partial auto-fill: found ${filled.join(", ")} — please fill the remaining fields manually.`,
          ),
        });
        toast.success(
          bi(
            lang,
            `Auto-Fill: ${filled.join(", ")} भरियो — बाँकी आफैं भर्नुहोस्।`,
            `Auto-Fill filled ${filled.join(", ")} — please complete the rest.`,
          ),
        );
      } else {
        setAutoFillNote({
          tone: "success",
          text: bi(
            lang,
            "Auto-Fill पूरा भयो — तलका विवरणहरू जाँच गरेर \\\"+ Track Tender\\\" थिच्नुहोस्।",
            "Auto-Fill complete — review the details below and click \\\"+ Track Tender\\\".",
          ),
        });
        toast.success(
          bi(
            lang,
            "Bolpatra बाट सबै विवरण Auto-Fill भयो — जाँच गरेर Track Tender थिच्नुहोस्।",
            "Auto-Filled from Bolpatra — review below, then click Track Tender.",
          ),
        );
      }
    } catch {
      setAutoFillNote({
        tone: "warn",
        text: bi(
          lang,
          "Auto-Fill असफल भयो (नेटवर्क/सर्भर) — तलका खाली ठाउँहरू आफैं भर्नुहोस्।",
          "Auto-Fill failed (network/server) — please fill the fields manually below.",
        ),
      });
      toast.warning(
        bi(
          lang,
          "Auto-Fill असफल — तलका खाली ठाउँहरू आफैं भर्नुहोस्।",
          "Auto-Fill failed — please fill the fields manually below.",
        ),
      );
    } finally {
      setAutoFilling(false);
    }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.contractId.trim() || !form.projectTitle.trim()) {
      toast.error(bi(lang, "IFB/Contract ID र Project Title अनिवार्य छ।", "IFB / Contract ID and Project Title are required."));
      return;
    }
    setAdding(true);
    const t = blankTrackedTender(profileId, userId);
    t.contractId = form.contractId.trim();
    t.projectTitle = form.projectTitle.trim();
    t.procuringEntity = form.procuringEntity.trim();
    t.procurementType = form.procurementType;
    t.submissionDeadline = form.submissionDeadline || null;
    t.status = form.status;
    t.notes = form.notes.trim();
    persist([t, ...items]);
    setForm({ contractId: "", projectTitle: "", procuringEntity: "", procurementType: "NCB", submissionDeadline: "", status: "preparing", notes: "" });
    setBolpatraUrl("");
    setAutoFillNote(null);
    await syncOne(t);
    setAdding(false);
    toast.success(bi(lang, "ठेक्का ट्र्याकरमा थपियो — म्याद नजिकिँदै जाँदा रङ बदलिन्छ।", "Tender added to tracker — the badge turns red as the deadline nears."));
  };

  const handleStatusChange = (id: string, status: TrackedTenderStatus) => {
    const updated = items.find((x) => x.id === id);
    if (!updated) return;
    const next = items.map((x) => (x.id === id ? { ...x, status, updatedAt: new Date().toISOString() } : x));
    persist(next);
    void syncOne({ ...updated, status, updatedAt: new Date().toISOString() });
  };

  const handleDelete = async (t: TrackedTender) => {
    const ok = window.confirm(
      bi(lang, `यो ट्र्याक गरिएको ठेक्का मेटाउने? (${t.contractId})`, `Remove this tracked tender? (${t.contractId})`),
    );
    if (!ok) return;
    persist(items.filter((x) => x.id !== t.id));
    if (!isDemo) {
      try { await deleteTrackedTenderRemote(t.id); } catch { /* local removal retained */ }
    }
    toast.success(bi(lang, "ट्र्याक गरिएको ठेक्का मेटाइयो।", "Tracked tender removed."));
  };

  const sorted = useMemo(() => {
    // Nearest submission_deadline first (no-deadline entries last).
    return [...items].sort((a, b) => {
      const da = a.submissionDeadline ? new Date(a.submissionDeadline + "T00:00:00").getTime() : Number.MAX_SAFE_INTEGER;
      const db = b.submissionDeadline ? new Date(b.submissionDeadline + "T00:00:00").getTime() : Number.MAX_SAFE_INTEGER;
      if (da !== db) return da - db;
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });
  }, [items]);

  const stats = useMemo(() => {
    const closingSoon = items.filter((t) => {
      if (t.status === "submitted") return false;
      const d = daysUntilDeadline(t.submissionDeadline);
      return d !== null && d >= 0 && d <= 5;
    }).length;
    const submitted = items.filter((t) => t.status === "submitted").length;
    return { total: items.length, closingSoon, submitted };
  }, [items]);

  // Dark-mode form control classes
  const inputCls = "w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-900/40";
  const labelCls = "block text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-1";
  const selectCls = "w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-900/40 font-semibold";
  const badgeActiveCls = "rounded-full border-emerald-500 bg-emerald-500 text-slate-950 font-bold shadow-sm";
  const badgeInactiveCls = "rounded-full border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white";

  return (
    <div data-testid="live-egp-tab" className="space-y-5">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-100">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
            </span>
            <Radio className="h-5 w-5 text-indigo-400" />
            {bi(lang, "लाइभ e-GP र बिड ट्र्याकर", "Live e-GP & Bid Tracker")}
          </h2>
          <p className="mt-1 text-sm text-slate-400 max-w-2xl">
            {bi(
              lang,
              "Bolpatra मा नयाँ ठेक्का खोज्नुहोस्, मनपरेको Contract ID यहाँ ट्र्याक गर्नुहोस् — म्यादको उल्टो गिन्ती (countdown) आफैं देखिन्छ।",
              "Find live tenders on Bolpatra, track the Contract ID here — the deadline countdown updates automatically.",
            )}
          </p>
        </div>
        <Badge variant="outline" className={cn(
          "rounded-full text-[11px] font-bold px-2.5 py-1",
          syncState === "synced" && badgeActiveCls,
          syncState === "local" && badgeInactiveCls,
          syncState === "syncing" && "rounded-full border-indigo-600 bg-slate-900 text-indigo-200",
          syncState === "error" && "rounded-full border-red-600 bg-red-950/60 text-red-200",
        )}>
          {syncState === "synced"
            ? <><CloudUpload className="h-3 w-3 mr-1" />{bi(lang, "क्लाउडमा सिङ्क भयो", "Synced to cloud")}</>
            : syncState === "local"
              ? <><HardDrive className="h-3 w-3 mr-1" />{bi(lang, "स्थानीयमा सेभ भयो", "Saved locally")}</>
              : syncState === "syncing"
                ? <><Loader2 className="h-3 w-3 mr-1 animate-spin" />{bi(lang, "क्लाउड सिङ्क हुँदैछ…", "Syncing to cloud…")}</>
                : <><CloudUpload className="h-3 w-3 mr-1" />{bi(lang, "क्लाउड असफल — स्थानीयमा राखियो", "Cloud failed — kept locally")}</>}
        </Badge>
      </div>

      {/* ── Nepal e-GP (Bolpatra) Quick Access Banner ──────────────── */}
      <section aria-label={bi(lang, "Bolpatra छिटो पहुँच", "Nepal e-GP (Bolpatra) Quick Access")} className="rounded-3xl border border-slate-700 bg-slate-900/60 p-4 sm:p-5 shadow-xl">
        <h3 className="text-sm font-extrabold text-slate-100">
          {bi(lang, "नेपाल e-GP (Bolpatra) छिटो पहुँच", "Nepal e-GP (Bolpatra) Quick Access")}
        </h3>
        <p className="text-xs text-slate-400 mt-0.5">
          {bi(lang, "बाह्य लिङ्कहरू नयाँ ट्याबमा खुल्छन् — तपाईंको ठेक्का साथी कार्यक्षेत्र यहीँ रहन्छ।", "External links open in a new tab — your Thekka Sathi workspace stays right here.")}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <a
            href={BOLPATRA_PROJECTS_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="bolpatra-projects-card"
            className="group flex items-start gap-3.5 rounded-2xl border border-slate-700 bg-slate-800/60 p-4 transition-all hover:-translate-y-0.5 hover:border-emerald-500/50 hover:bg-slate-800 hover:shadow-lg"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-900/60 text-emerald-300 shadow-sm">
              <FolderOpen className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[15px] font-extrabold text-slate-100">
                {bi(lang, "प्रकाशित परियोजनाहरू", "Published Projects")}
                <ExternalLink className="h-3.5 w-3.5 text-emerald-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-400">
                {bi(lang, "पालिका र सरकारी कार्यालयहरूले प्रकाशित गरेका सबै लाइभ ठेक्काहरू (IFB) हेर्नुहोस्।", "Browse all live tenders (IFBs) published by Palikas and government offices.")}
              </span>
              <span className="mt-1.5 block truncate font-mono text-[11px] font-semibold text-emerald-400">bolpatra.gov.np/projects</span>
            </span>
          </a>

          <a
            href={BOLPATRA_NOTICES_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="bolpatra-notices-card"
            className="group flex items-start gap-3.5 rounded-2xl border border-slate-700 bg-slate-800/60 p-4 transition-all hover:-translate-y-0.5 hover:border-amber-500/50 hover:bg-slate-800 hover:shadow-lg"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-900/60 text-amber-300 shadow-sm">
              <Megaphone className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[15px] font-extrabold text-slate-100">
                {bi(lang, "प्रकाशित सूचनाहरू", "Published Notices")}
                <ExternalLink className="h-3.5 w-3.5 text-amber-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-400">
                {bi(lang, "आधिकारिक खरिद सूचनाहरू, संशोधनहरू र म्याद विस्तारहरू जाँच गर्नुहोस्।", "Check official procurement notices, corrigenda, and deadline extensions.")}
              </span>
              <span className="mt-1.5 block truncate font-mono text-[11px] font-semibold text-amber-400">bolpatra.gov.np/notices</span>
            </span>
          </a>

          <a
            href={BOLPATRA_DASHBOARD_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="bolpatra-dashboard-card"
            className="group flex items-start gap-3.5 rounded-2xl border border-slate-700 bg-slate-800/60 p-4 transition-all hover:-translate-y-0.5 hover:border-indigo-500/50 hover:bg-slate-800 hover:shadow-lg sm:col-span-2 lg:col-span-1"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-900/60 text-indigo-300 shadow-sm">
              <LogIn className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[15px] font-extrabold text-slate-100">
                {bi(lang, "बिडर साइन इन (e-GP लगइन)", "Bidder Sign In (e-GP Login)")}
                <ExternalLink className="h-3.5 w-3.5 text-indigo-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-400">
                {bi(lang, "बिड तयार गरी पेस गर्न आफ्नो नेपाल e-GP बिडर खातामा सिधै साइन इन गर्नुहोस्।", "Sign in directly to your Nepal e-GP bidder account to prepare and submit bids.")}
              </span>
              <span className="mt-1.5 block truncate font-mono text-[11px] font-semibold text-indigo-400">bolpatra.gov.np/dashboard</span>
            </span>
          </a>
        </div>

        {/* Quick tip */}
        <div data-testid="bolpatra-tip-box" className="mt-4 flex items-start gap-3 rounded-2xl border border-sky-500/40 bg-sky-950/60 px-4 py-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
            <Lightbulb className="h-4 w-4" />
          </span>
          <p className="text-[12.5px] leading-relaxed text-sky-200">
            <span className="font-extrabold">{bi(lang, "छिटो सुझाव: ", "Quick tip: ")}</span>
            {bi(
              lang,
              "Bolpatra बाट Contract ID र Deadline (म्याद) कपी गरेर तलको Bid Tracker मा लग गर्नुहोस् — countdown badge ले म्याद नजिकिँदै गएको देखाउँछ, ताकि तपाईं कहिल्यै म्याद नछुटाउनुहोस्।",
              "Copy the Contract ID and Deadline from Bolpatra and log it in the Bid Tracker below — the countdown badge turns red as the deadline nears, so you never miss a submission.",
            )}
          </p>
        </div>
      </section>

      {/* ── My Bid Tracker (Supabase tracked_tenders) ──────────────── */}
      <section aria-label={bi(lang, "मेरो बिड ट्र्याकर", "My Bid Tracker")} className="rounded-3xl border border-slate-700 bg-slate-900/60 p-4 sm:p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-100">
            <ClipboardList className="h-4 w-4 text-indigo-400" />
            {bi(lang, "मेरो बिड ट्र्याकर (My Bid Tracker)", "My Bid Tracker")}
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="rounded-full border-slate-700 bg-slate-800 text-slate-200 text-[11px] font-bold">
              {bi(lang, "जम्मा", "Total")} {stats.total}
            </Badge>
            <Badge variant="outline" className={cn(
              "rounded-full text-[11px] font-bold",
              stats.closingSoon > 0
                ? "border-red-600 bg-red-950/60 text-red-200"
                : "border-slate-700 bg-slate-800 text-slate-400",
            )}>
              <AlarmClock className="h-3 w-3 mr-1" />
              {bi(lang, "५ दिनभित्र बन्द हुने", "Closing ≤5d")} {stats.closingSoon}
            </Badge>
            <Badge variant="outline" className="rounded-full border-emerald-600 bg-slate-800 text-emerald-300 text-[11px] font-bold">
              <Send className="h-3 w-3 mr-1" />
              {bi(lang, "पेस भएको", "Submitted")} {stats.submitted}
            </Badge>
          </div>
        </div>

        {/* Add form */}
        <form data-testid="tracked-tender-form" onSubmit={handleAdd} className="mt-4 rounded-2xl border border-slate-700 bg-slate-800/60 p-4">
          <p className="text-[12px] font-bold text-indigo-300">
            {bi(lang, "+ नयाँ ठेक्का ट्र्याक गर्नुहोस्", "+ Track New Tender")}
          </p>

          {/* ── Bolpatra Link Auto-Fetch ─────────────────────────────── */}
          <div data-testid="bolpatra-autofill-bar" className="mt-3 rounded-2xl border border-slate-700 bg-slate-800/60 p-3 shadow-sm">
            <label htmlFor="tt-bolpatra-url" className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">
              <Link2 className="h-3.5 w-3.5" />
              {bi(lang, "Bolpatra Project URL टाँस्नुहोस् (Auto-Fill)", "Paste Bolpatra Project URL (Auto-Fill)")}
            </label>
            <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
              <input
                id="tt-bolpatra-url"
                data-testid="bolpatra-url-input"
                type="url"
                inputMode="url"
                value={bolpatraUrl}
                onChange={(e) => { setBolpatraUrl(e.target.value); setAutoFillNote(null); }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAutoFill();
                  }
                }}
                placeholder="https://bolpatra.gov.np/projects/..."
                disabled={autoFilling}
                className={cn(inputCls, "font-mono text-[12.5px]")}
              />
              <Button
                type="button"
                data-testid="bolpatra-autofill-btn"
                onClick={() => void handleAutoFill()}
                disabled={autoFilling}
                className="shrink-0 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold"
              >
                {autoFilling
                  ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  : <Sparkles className="h-4 w-4 mr-1.5" />}
                {autoFilling
                  ? bi(lang, "पढ्दैछ…", "Fetching…")
                  : bi(lang, "Auto-Fill", "Auto-Fill")}
              </Button>
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
              {bi(
                lang,
                "Bolpatra project पेजको लिङ्क टाँस्नुहोस् — Contract ID, शीर्षक, कार्यालय र म्याद तलको फारममा आफैं भरिन्छ।",
                "Paste a Bolpatra project page link — Contract ID, title, office and deadline fill in below automatically.",
              )}
            </p>
            {autoFillNote && (
              <p
                data-testid="bolpatra-autofill-note"
                role="status"
                className={cn(
                  "mt-2 rounded-xl px-3 py-2 text-[12px] font-semibold leading-snug border-sky-500/40 bg-sky-950/60 text-sky-200",
                )}
              >
                {autoFillNote.text}
              </p>
            )}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="tt-contract-id" className={labelCls}>{bi(lang, "Contract ID *", "Contract ID *")}</label>
              <input
                id="tt-contract-id"
                data-testid="tracked-contract-id"
                value={form.contractId}
                onChange={(e) => setForm((f) => ({ ...f, contractId: e.target.value }))}
                placeholder="e.g. GRM/SIN/WORKS/NCB/01/083/084"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="tt-project-title" className={labelCls}>{bi(lang, "Project Title *", "Project Title *")}</label>
              <input
                id="tt-project-title"
                data-testid="tracked-project-title"
                value={form.projectTitle}
                onChange={(e) => setForm((f) => ({ ...f, projectTitle: e.target.value }))}
                placeholder={bi(lang, "जस्तै: सडक कालोपत्रे कार्य", "e.g. Road blacktopping works")}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="tt-entity" className={labelCls}>{bi(lang, "Procuring Entity (Palika/Office)", "Procuring Entity (Palika/Office)")}</label>
              <input
                id="tt-entity"
                data-testid="tracked-entity"
                value={form.procuringEntity}
                onChange={(e) => setForm((f) => ({ ...f, procuringEntity: e.target.value }))}
                placeholder={bi(lang, "जस्तै: गोलन्जोर गाउँपालिका", "e.g. Golanjor Rural Municipality")}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="tt-deadline" className={labelCls}>{bi(lang, "Submission Deadline", "Submission Deadline")}</label>
              <input
                id="tt-deadline"
                data-testid="tracked-deadline"
                type="date"
                value={form.submissionDeadline}
                onChange={(e) => setForm((f) => ({ ...f, submissionDeadline: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="tt-procurement-type" className={labelCls}>{bi(lang, "Procurement Type", "Procurement Type")}</label>
              <select
                id="tt-procurement-type"
                data-testid="tracked-procurement-type"
                value={form.procurementType}
                onChange={(e) => setForm((f) => ({ ...f, procurementType: e.target.value as ProcurementType }))}
                className={selectCls}
              >
                {PROCUREMENT_TYPE_OPTIONS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tt-status" className={labelCls}>{bi(lang, "Status", "Status")}</label>
              <select
                id="tt-status"
                data-testid="tracked-status"
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as TrackedTenderStatus }))}
                className={cn(selectCls, statusMeta(form.status).selectCls)}
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>{bi(lang, TRACKED_STATUS_LABELS[s.value].np, TRACKED_STATUS_LABELS[s.value].en)}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-1">
              <label htmlFor="tt-notes" className={labelCls}>{bi(lang, "Notes (ऐच्छिक)", "Notes (optional)")}</label>
              <input
                id="tt-notes"
                data-testid="tracked-notes"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder={bi(lang, "जस्तै: Bid security NRs. 1,50,000 — बैंकमा आवेदन दिइयो", "e.g. Bid security NRs. 1,50,000 — applied at bank")}
                className={inputCls}
              />
            </div>
            <div className="flex items-end">
              <Button
                type="submit"
                data-testid="tracked-add-btn"
                disabled={adding}
                className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold"
              >
                {adding ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Plus className="h-4 w-4 mr-1.5" />}
                {bi(lang, "+ नयाँ ठेक्का ट्र्याक गर्नुहोस्", "+ Track New Tender")}
              </Button>
            </div>
          </div>
        </form>

        {/* List */}
        {loading ? (
          <div className="flex items-center justify-center py-10 text-slate-400 text-sm">
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
            {bi(lang, "ट्र्याक गरिएका ठेक्काहरू लोड हुँदैछन्…", "Loading tracked tenders…")}
          </div>
        ) : sorted.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-slate-700 bg-slate-800/60 px-4 py-8 text-center">
            <ClipboardList className="h-8 w-8 mx-auto text-slate-600" />
            <p className="mt-2 text-sm font-bold text-slate-300">
              {bi(lang, "अहिलेसम्म कुनै ठेक्का ट्र्याक गरिएको छैन", "No tenders tracked yet")}
            </p>
            <p className="mt-1 text-[12.5px] text-slate-500 max-w-md mx-auto">
              {bi(
                lang,
                "माथिका Bolpatra लिङ्कहरूबाट ठेक्का खोज्नुहोस्, त्यसपछि IFB/Contract ID, शीर्षक र म्याद यहाँ थप्नुहोस् — countdown badge ले म्याद नजिकिँदै गएको देखाउँछ।",
                "Open a Bolpatra link above to find a tender, then add its IFB / Contract ID, title and deadline here — the countdown badge turns red as the deadline approaches.",
              )}
            </p>
          </div>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {sorted.map((t) => {
              const meta = statusMeta(t.status);
              const StatusIcon = meta.icon;
              const days = daysUntilDeadline(t.submissionDeadline);
              const overdue = days !== null && days < 0 && t.status !== "submitted";
              return (
                <li
                  key={t.id}
                  data-testid="tracked-tender-row"
                  data-contract-id={t.contractId}
                  className={cn(
                    "flex flex-col gap-3 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:gap-4",
                    overdue ? "border-red-600 bg-red-950/30" : "border-slate-700 bg-slate-900/60 hover:border-slate-600",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[14px] font-extrabold text-slate-100">{t.projectTitle}</span>
                      <Badge variant="outline" className={cn("rounded-full text-[10.5px] font-bold", meta.badgeCls)}>
                        <StatusIcon className="h-3 w-3 mr-1" />
                        {bi(lang, TRACKED_STATUS_LABELS[t.status].np, TRACKED_STATUS_LABELS[t.status].en)}
                      </Badge>
                      <Badge variant="outline" className="rounded-full border-slate-700 bg-slate-800 text-slate-300 text-[10.5px] font-bold">
                        {t.procurementType || "NCB"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-[12px] font-medium text-slate-400">
                      <span className="font-mono font-semibold text-slate-200">{t.contractId}</span>
                      {t.procuringEntity && <> · {t.procuringEntity}</>}
                    </p>
                    {t.notes && <p className="mt-0.5 text-[12px] text-slate-500">{t.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                    <CountdownBadge tender={t} />
                    <span className="text-[11px] font-medium text-slate-500">
                      {t.submissionDeadline
                        ? <>{bi(lang, "म्याद", "Deadline")}: <span className="font-mono font-semibold text-slate-300">{t.submissionDeadline}</span></>
                        : bi(lang, "म्याद तोकिएको छैन", "No deadline")}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      data-testid="tracked-create-docs-btn"
                      onClick={() => onCreateBidDocs?.(t)}
                      className="rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-[12px] font-bold px-3 py-1.5 h-8"
                    >
                      <FilePlus2 className="h-3.5 w-3.5 mr-1.5" />
                      {bi(lang, "बिड कागजात बनाउनुहोस्", "Create Bid Docs")}
                    </Button>
                    <Button
                      type="button"
                      data-testid="tracked-open-workspace-btn"
                      onClick={() => onCreateTender?.(
                        t.contractId,
                        t.projectTitle,
                        t.procuringEntity,
                        "", // estimatedCost not tracked in Live e-GP tracker
                        "single", // mode not tracked; default to single
                        t.submissionDeadline || null
                      )}
                      className="rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-[12px] font-bold px-3 py-1.5 h-8"
                    >
                      <FolderOpen className="h-3.5 w-3.5 mr-1.5" />
                      {bi(lang, "बोलपत्र तयार गर्नुहोस्", "Open in Workspace")}
                    </Button>
                    <label className="sr-only" htmlFor={`tt-status-${t.id}`}>
                      {bi(lang, "स्थिति बदल्नुहोस्", "Change status")}
                    </label>
                    <select
                      id={`tt-status-${t.id}`}
                      data-testid="tracked-row-status"
                      value={t.status}
                      onChange={(e) => handleStatusChange(t.id, e.target.value as TrackedTenderStatus)}
                      className={cn("rounded-xl border px-2.5 py-1.5 text-[12px] font-bold focus:outline-none focus:ring-2 focus:ring-emerald-900/40", meta.selectCls)}
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s.value} value={s.value}>{bi(lang, TRACKED_STATUS_LABELS[s.value].np, TRACKED_STATUS_LABELS[s.value].en)}</option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      data-testid="tracked-delete-btn"
                      aria-label={bi(lang, "ट्र्याक हटाउनुहोस्", "Remove tracked tender")}
                      title={bi(lang, "हटाउनुहोस्", "Remove")}
                      onClick={() => void handleDelete(t)}
                      className="h-8 w-8 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-950/30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}