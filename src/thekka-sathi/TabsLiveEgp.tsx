import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlarmClock, CalendarClock, CheckCircle2, ClipboardList, CloudUpload, ExternalLink,
  FileEdit, FolderOpen, HardDrive, Loader2, Plus, Radio, Search, Send, ShieldCheck, Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useUiLang, bi } from "./i18n";
import {
  blankTrackedTender, daysUntilDeadline, deadlineTone, deleteTrackedTenderRemote,
  fetchTrackedTenders, loadLocalTrackedTenders, saveLocalTrackedTenders, upsertTrackedTender,
  TRACKED_STATUS_LABELS,
  type TrackedTender, type TrackedTenderStatus,
} from "./trackedTenders";

/**
 * Live e-GP Tenders tab — Nepal e-GP (Bolpatra) quick access + "My Tracked
 * Tenders" Bid Tracker. Screen-only module feature; never printed.
 */

const BOLPATRA_PROJECTS_URL = "https://bolpatra.gov.np/projects";
const BOLPATRA_SEARCH_URL = "https://bolpatra.gov.np/egp/searchOpportunity";

const STATUS_OPTIONS: { value: TrackedTenderStatus; icon: typeof FileEdit; selectCls: string; badgeCls: string }[] = [
  { value: "preparing", icon: FileEdit, selectCls: "border-amber-300 bg-amber-50 text-amber-800", badgeCls: "bg-amber-100 text-amber-800 border-amber-200" },
  { value: "bid_security_ready", icon: ShieldCheck, selectCls: "border-indigo-300 bg-indigo-50 text-indigo-800", badgeCls: "bg-indigo-100 text-indigo-800 border-indigo-200" },
  { value: "submitted", icon: Send, selectCls: "border-emerald-300 bg-emerald-50 text-emerald-800", badgeCls: "bg-emerald-100 text-emerald-800 border-emerald-200" },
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
      <Badge variant="outline" data-testid="tracked-countdown-badge" className="rounded-full border-emerald-200 bg-emerald-100 text-emerald-800 text-[11px] font-bold">
        <CheckCircle2 className="h-3 w-3 mr-1" />
        {bi(lang, "पेस भयो ✓", "Submitted ✓")}
      </Badge>
    );
  }
  if (days === null) {
    return (
      <Badge variant="outline" data-testid="tracked-countdown-badge" className="rounded-full border-slate-200 bg-slate-100 text-slate-500 text-[11px] font-bold">
        {bi(lang, "म्याद तोकिएको छैन", "No deadline set")}
      </Badge>
    );
  }
  if (tone === "overdue") {
    return (
      <Badge variant="outline" data-testid="tracked-countdown-badge" className="rounded-full border-red-200 bg-red-100 text-red-700 text-[11px] font-bold">
        <AlarmClock className="h-3 w-3 mr-1" />
        {bi(lang, `बन्द · ${Math.abs(days)} दिन अघि`, `Closed ${Math.abs(days)}d ago`)}
      </Badge>
    );
  }
  if (days === 0) {
    return (
      <Badge variant="outline" data-testid="tracked-countdown-badge" className="rounded-full border-red-300 bg-red-600 text-white text-[11px] font-bold animate-pulse">
        <AlarmClock className="h-3 w-3 mr-1" />
        {bi(lang, "आज अन्तिम मिति!", "Deadline TODAY!")}
      </Badge>
    );
  }
  if (tone === "warn") {
    return (
      <Badge variant="outline" data-testid="tracked-countdown-badge" className="rounded-full border-amber-300 bg-amber-500 text-white text-[11px] font-bold">
        <AlarmClock className="h-3 w-3 mr-1" />
        {bi(lang, `${days} दिन बाँकी`, `${days} day${days === 1 ? "" : "s"} left`)}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" data-testid="tracked-countdown-badge" className="rounded-full border-emerald-200 bg-emerald-100 text-emerald-800 text-[11px] font-bold">
      <CalendarClock className="h-3 w-3 mr-1" />
      {bi(lang, `${days} दिन बाँकी`, `${days} days left`)}
    </Badge>
  );
}

interface Props {
  profileId: string | null;
  userId: string | null;
  isDemo: boolean;
}

export function LiveEgpTab({ profileId, userId, isDemo }: Props) {
  const lang = useUiLang();
  const np = lang === "np";
  const [items, setItems] = useState<TrackedTender[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncState, setSyncState] = useState<"synced" | "local" | "syncing" | "error">(isDemo ? "local" : "synced");
  const [form, setForm] = useState({ contractId: "", projectTitle: "", procuringEntity: "", submissionDeadline: "", status: "preparing" as TrackedTenderStatus, notes: "" });
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      let list = loadLocalTrackedTenders();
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
    saveLocalTrackedTenders(next);
  };

  const syncOne = async (t: TrackedTender) => {
    if (isDemo) return;
    setSyncState("syncing");
    try {
      const saved = await upsertTrackedTender(t);
      setItems((prev) => {
        const next = prev.map((x) => (x.id === t.id ? saved : x));
        saveLocalTrackedTenders(next);
        return next;
      });
      setSyncState("synced");
    } catch {
      setSyncState("error");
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
    t.submissionDeadline = form.submissionDeadline || null;
    t.status = form.status;
    t.notes = form.notes.trim();
    persist([t, ...items]);
    setForm({ contractId: "", projectTitle: "", procuringEntity: "", submissionDeadline: "", status: "preparing", notes: "" });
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
    const rank = (t: TrackedTender) => (t.status === "submitted" ? 1 : 0);
    return [...items].sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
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
      return d !== null && d >= 0 && d <= 7;
    }).length;
    const submitted = items.filter((t) => t.status === "submitted").length;
    return { total: items.length, closingSoon, submitted };
  }, [items]);

  const inputCls = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100";
  const labelCls = "block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1";

  return (
    <div data-testid="live-egp-tab" className="space-y-5">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
            </span>
            <Radio className="h-5 w-5 text-indigo-600" />
            {bi(lang, "लाइभ e-GP ठेक्काहरू", "Live e-GP Tenders")}
          </h2>
          <p className="mt-1 text-sm text-slate-500 max-w-2xl">
            {bi(
              lang,
              "Bolpatra मा नयाँ ठेक्का खोज्नुहोस्, मनपरेको IFB/Contract ID यहाँ ट्र्याक गर्नुहोस् — म्यादको उल्टो गिन्ती (countdown) आफैं देखिन्छ।",
              "Find live tenders on Bolpatra, track the IFB / Contract ID here — the deadline countdown updates automatically.",
            )}
          </p>
        </div>
        <Badge variant="outline" className={cn(
          "rounded-full text-[11px] font-bold px-2.5 py-1",
          syncState === "synced" && "border-emerald-200 bg-emerald-50 text-emerald-700",
          syncState === "local" && "border-slate-200 bg-slate-100 text-slate-600",
          syncState === "syncing" && "border-indigo-200 bg-indigo-50 text-indigo-700",
          syncState === "error" && "border-red-200 bg-red-50 text-red-700",
        )}>
          {syncState === "syncing"
            ? <><Loader2 className="h-3 w-3 mr-1 animate-spin" />{bi(lang, "क्लाउड सिङ्क हुँदैछ…", "Syncing to cloud…")}</>
            : syncState === "error"
              ? <><CloudUpload className="h-3 w-3 mr-1" />{bi(lang, "क्लाउड असफल — स्थानीयमा राखियो", "Cloud failed — kept locally")}</>
              : isDemo
                ? <><HardDrive className="h-3 w-3 mr-1" />{bi(lang, "Demo Sandbox — यो डिभाइसमा सेभ", "Demo Sandbox — saved on this device")}</>
                : <><CloudUpload className="h-3 w-3 mr-1" />{bi(lang, "क्लाउडमा सिङ्क भयो", "Synced to cloud")}</>}
        </Badge>
      </div>

      {/* ── Nepal e-GP (Bolpatra) Quick Access ─────────────────────── */}
      <section aria-label={bi(lang, "Bolpatra छिटो पहुँच", "Nepal e-GP (Bolpatra) Quick Access")} className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
        <h3 className="text-sm font-extrabold text-slate-900">
          {bi(lang, "नेपाल e-GP (Bolpatra) छिटो पहुँच", "Nepal e-GP (Bolpatra) Quick Access")}
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          {bi(lang, "बाह्य लिङ्कहरू नयाँ ट्याबमा खुल्छन् — तपाईंको ठेक्का साथी कार्यक्षेत्र यहीँ रहन्छ।", "External links open in a new tab — your Thekka Sathi workspace stays right here.")}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <a
            href={BOLPATRA_PROJECTS_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="bolpatra-projects-card"
            className="group flex items-start gap-3.5 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 transition-all hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-indigo-50 hover:shadow-md"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm">
              <FolderOpen className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[15px] font-extrabold text-slate-900">
                {bi(lang, "सबै सक्रिय परियोजनाहरू", "All Active Projects")}
                <ExternalLink className="h-3.5 w-3.5 text-indigo-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-600">
                {bi(lang, "Bolpatra मा प्रकाशित सबै लाइभ परियोजनाहरू हेर्नुहोस् — पालिका र कार्यालयहरूका नयाँ IFB हरू।", "Browse every live project published on Bolpatra — fresh IFBs from Palikas and government offices.")}
              </span>
              <span className="mt-1.5 block truncate font-mono text-[11px] font-semibold text-indigo-600">bolpatra.gov.np/projects</span>
            </span>
          </a>

          <a
            href={BOLPATRA_SEARCH_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="bolpatra-search-card"
            className="group flex items-start gap-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 transition-all hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-emerald-50 hover:shadow-md"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
              <Search className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[15px] font-extrabold text-slate-900">
                {bi(lang, "e-GP गृह / ठेक्का खोज्नुहोस्", "e-GP Home / Search Tenders")}
                <ExternalLink className="h-3.5 w-3.5 text-emerald-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-600">
                {bi(lang, "खुला अवसरहरू र IFB हरू खोज्नुहोस्, म्याद र कागजातहरू जाँच्नुहोस्, अनि मनपरेको ठेक्का तल ट्र्याक गर्नुहोस्।", "Search open opportunities and IFBs, check deadlines and documents, then track the ones you like below.")}
              </span>
              <span className="mt-1.5 block truncate font-mono text-[11px] font-semibold text-emerald-600">bolpatra.gov.np/egp/searchOpportunity</span>
            </span>
          </a>
        </div>
      </section>

      {/* ── My Tracked Tenders (Bid Tracker) ───────────────────────── */}
      <section aria-label={bi(lang, "मेरा ट्र्याक गरिएका ठेक्काहरू", "My Tracked Tenders")} className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <ClipboardList className="h-4 w-4 text-indigo-600" />
            {bi(lang, "मेरा ट्र्याक गरिएका ठेक्काहरू (Bid Tracker)", "My Tracked Tenders (Bid Tracker)")}
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="rounded-full border-slate-200 bg-slate-50 text-slate-700 text-[11px] font-bold">
              {bi(lang, "जम्मा", "Total")} {stats.total}
            </Badge>
            <Badge variant="outline" className={cn("rounded-full text-[11px] font-bold", stats.closingSoon > 0 ? "border-amber-300 bg-amber-100 text-amber-800" : "border-slate-200 bg-slate-50 text-slate-500")}>
              <AlarmClock className="h-3 w-3 mr-1" />
              {bi(lang, "७ दिनभित्र बन्द हुने", "Closing ≤7d")} {stats.closingSoon}
            </Badge>
            <Badge variant="outline" className="rounded-full border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-bold">
              <Send className="h-3 w-3 mr-1" />
              {bi(lang, "पेस भएको", "Submitted")} {stats.submitted}
            </Badge>
          </div>
        </div>

        {/* Add form */}
        <form data-testid="tracked-tender-form" onSubmit={handleAdd} className="mt-4 rounded-2xl border border-dashed border-indigo-300 bg-indigo-50/40 p-4">
          <p className="text-[12px] font-bold text-indigo-900">
            {bi(lang, "+ Bolpatra मा भेटेको ठेक्का छिटो थप्नुहोस्", "+ Quickly log a tender you found on Bolpatra")}
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="tt-contract-id" className={labelCls}>{bi(lang, "IFB / Contract ID *", "IFB / Contract ID *")}</label>
              <input
                id="tt-contract-id"
                data-testid="tracked-contract-id"
                value={form.contractId}
                onChange={(e) => setForm((f) => ({ ...f, contractId: e.target.value }))}
                placeholder="e.g. GRM/NCB/Works/2082-83/07"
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
              <label htmlFor="tt-deadline" className={labelCls}>{bi(lang, "Bid Submission Deadline", "Bid Submission Deadline")}</label>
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
              <label htmlFor="tt-status" className={labelCls}>{bi(lang, "Status", "Status")}</label>
              <select
                id="tt-status"
                data-testid="tracked-status"
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as TrackedTenderStatus }))}
                className={cn(inputCls, statusMeta(form.status).selectCls, "font-semibold")}
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>{bi(lang, TRACKED_STATUS_LABELS[s.value].np, TRACKED_STATUS_LABELS[s.value].en)}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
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
                className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
              >
                {adding ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Plus className="h-4 w-4 mr-1.5" />}
                {bi(lang, "ठेक्का ट्र्याक गर्नुहोस्", "Track Tender")}
              </Button>
            </div>
          </div>
        </form>

        {/* List */}
        {loading ? (
          <div className="flex items-center justify-center py-10 text-slate-500 text-sm">
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
            {bi(lang, "ट्र्याक गरिएका ठेक्काहरू लोड हुँदैछन्…", "Loading tracked tenders…")}
          </div>
        ) : sorted.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-8 text-center">
            <ClipboardList className="h-8 w-8 mx-auto text-slate-300" />
            <p className="mt-2 text-sm font-bold text-slate-700">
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
                    overdue ? "border-red-200 bg-red-50/60" : "border-slate-200 bg-white hover:border-slate-300",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[14px] font-extrabold text-slate-900">{t.projectTitle}</span>
                      <Badge variant="outline" className={cn("rounded-full text-[10.5px] font-bold", meta.badgeCls)}>
                        <StatusIcon className="h-3 w-3 mr-1" />
                        {bi(lang, TRACKED_STATUS_LABELS[t.status].np, TRACKED_STATUS_LABELS[t.status].en)}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-[12px] font-medium text-slate-500">
                      <span className="font-mono font-semibold text-slate-700">{t.contractId}</span>
                      {t.procuringEntity && <> · {t.procuringEntity}</>}
                    </p>
                    {t.notes && <p className="mt-0.5 text-[12px] text-slate-500">{t.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                    <CountdownBadge tender={t} />
                    <span className="text-[11px] font-medium text-slate-400">
                      {t.submissionDeadline
                        ? <>{bi(lang, "म्याद", "Deadline")}: <span className="font-mono font-semibold text-slate-600">{t.submissionDeadline}</span></>
                        : bi(lang, "म्याद तोकिएको छैन", "No deadline")}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label className="sr-only" htmlFor={`tt-status-${t.id}`}>
                      {bi(lang, "स्थिति बदल्नुहोस्", "Change status")}
                    </label>
                    <select
                      id={`tt-status-${t.id}`}
                      data-testid="tracked-row-status"
                      value={t.status}
                      onChange={(e) => handleStatusChange(t.id, e.target.value as TrackedTenderStatus)}
                      className={cn("rounded-xl border px-2.5 py-1.5 text-[12px] font-bold focus:outline-none focus:ring-2 focus:ring-indigo-100", meta.selectCls)}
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
                      className="h-8 w-8 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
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
