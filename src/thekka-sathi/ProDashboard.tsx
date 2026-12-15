import { useMemo, useState } from "react";
import {
  CalendarClock, CheckCircle2, XCircle, AlertTriangle, Plus, Trash2, FolderOpen,
  Zap, Handshake, TrendingUp, TrendingDown, ShieldCheck, FileText, ChevronRight,
  Trophy, Send, FileEdit, Ban, Clock,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { ContractorProfile, TenderRecord, LicenseRenewalStatus, TaxEvidenceType, AuditStatus, TenderStatus } from "./proTypes";
import { complianceHealth, planStatus, isSubscriptionLocked, tenderDeadlineInfo, TENDER_STATUS_LABELS } from "./proTypes";
import type { PartnerEqc, EqcSettings } from "./types";
import { parseMoney, fmt } from "./types";
import { calcCombined } from "./calc";

interface Props {
  profile: ContractorProfile;
  onProfileChange: (p: ContractorProfile) => void;
  partners: PartnerEqc[];
  tenders: TenderRecord[];
  activeTenderId: string | null;
  onCreateTender: (contractId: string, projectName: string, employerName: string, estimatedCost: string, mode: "single" | "jv", submissionDeadline?: string | null) => void;
  onOpenTender: (id: string) => void;
  onDeleteTender: (id: string) => void;
  onUpdateTenderMeta: (id: string, patch: Partial<TenderRecord>) => void;
  onGoVault: () => void;
  onGoWorkspace: () => void;
}

export function ProDashboard({
  profile, onProfileChange, partners, tenders, activeTenderId,
  onCreateTender, onOpenTender, onDeleteTender, onUpdateTenderMeta, onGoVault, onGoWorkspace,
}: Props) {
  const health = complianceHealth(profile);
  const planExpired = isSubscriptionLocked(profile);
  const [annualOpen, setAnnualOpen] = useState(false);
  const [draft, setDraft] = useState<ContractorProfile>(profile);
  const [newContractId, setNewContractId] = useState("");
  const [newProject, setNewProject] = useState("");
  const [newEmployer, setNewEmployer] = useState("");
  const [newEstimate, setNewEstimate] = useState("");
  const [newMode, setNewMode] = useState<"single" | "jv">("single");
  const [newDeadline, setNewDeadline] = useState("");
  const [statusFilter, setStatusFilter] = useState<TenderStatus | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingMetaId, setEditingMetaId] = useState<string | null>(null);
  const [metaDraft, setMetaDraft] = useState<{ deadline: string; quoted: string; note: string }>({ deadline: "", quoted: "", note: "" });

  const openAnnual = () => {
    setDraft(profile);
    setAnnualOpen(true);
  };

  const saveAnnual = () => {
    onProfileChange(draft);
    setAnnualOpen(false);
    toast.success("Annual compliance updated — banner refreshed!");
  };

  const handleCreate = () => {
    if (planExpired) {
      toast.error("Pro plan expired — renew to create new tenders.");
      return;
    }
    if (!newContractId.trim() || !newProject.trim() || !newEmployer.trim()) {
      toast.error("Contract ID, Project Name and Employer Name are required.");
      return;
    }
    onCreateTender(newContractId.trim(), newProject.trim(), newEmployer.trim(), newEstimate.trim(), newMode, newDeadline || null);
    setNewContractId(""); setNewProject(""); setNewEmployer(""); setNewEstimate(""); setNewDeadline("");
    toast.success("Tender created — Master Profile auto-synced!");
  };

  const bannerStyle =
    health.worst === "expired" ? "bg-red-600 text-white" :
    health.worst === "missing" ? "bg-slate-700 text-white" :
    health.worst === "warn" ? "bg-amber-500 text-white" :
    "bg-emerald-600 text-white";

  const plan = planStatus(profile);

  const pipeline = useMemo(() => {
    const counts: Record<TenderStatus, number> = { draft: 0, submitted: 0, won: 0, lost: 0, cancelled: 0 };
    let pipelineValue = 0;
    let wonValue = 0;
    tenders.forEach((t) => {
      const s = (t.status || "draft") as TenderStatus;
      counts[s] = (counts[s] || 0) + 1;
      const v = parseMoney(t.quotedAmount) || parseMoney(t.estimatedCost);
      if (s === "draft" || s === "submitted") pipelineValue += v;
      if (s === "won") wonValue += v;
    });
    const decided = counts.won + counts.lost;
    const winRate = decided > 0 ? Math.round((counts.won / decided) * 100) : null;
    return { counts, pipelineValue, wonValue, winRate };
  }, [tenders]);

  const visibleTenders = tenders.filter((t) => {
    if (statusFilter !== "all" && (t.status || "draft") !== statusFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return [t.projectName, t.contractId, t.employerName].some((f) => (f || "").toLowerCase().includes(q));
  });

  const openMetaEditor = (t: TenderRecord) => {
    setEditingMetaId(t.id);
    setMetaDraft({ deadline: t.submissionDeadline || "", quoted: t.quotedAmount || "", note: t.resultNote || "" });
  };

  const saveMeta = (t: TenderRecord) => {
    onUpdateTenderMeta(t.id, {
      submissionDeadline: metaDraft.deadline || null,
      quotedAmount: metaDraft.quoted.trim(),
      resultNote: metaDraft.note.trim(),
    });
    setEditingMetaId(null);
    toast.success("Tender updated.");
  };

  return (
    <div className="space-y-5">
      {plan.expired && (
        <div className="rounded-3xl bg-red-600 text-white p-4 shadow-lg flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <p className="text-sm font-bold">Your Annual Pro Plan has EXPIRED — renew to keep cloud sync, unlimited tenders and print/export. Your vault data is safe and read-only until renewal.</p>
          </div>
          <Badge className="bg-white text-red-700 border-0 rounded-full font-bold">{plan.label}</Badge>
        </div>
      )}
      {plan.suspended && (
        <div className="rounded-3xl bg-red-600 text-white p-4 shadow-lg flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <p className="text-sm font-bold">Your account has been SUSPENDED by the Super Admin — contact support to reactivate. Print/export is locked.</p>
          </div>
          <Badge className="bg-white text-red-700 border-0 rounded-full font-bold">{plan.label}</Badge>
        </div>
      )}
      {!plan.expired && plan.daysLeft !== null && plan.daysLeft <= 30 && (
        <div className="rounded-3xl bg-amber-500 text-white p-4 shadow-lg flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 shrink-0" />
            <p className="text-sm font-bold">Pro Plan expires in {plan.daysLeft} day(s) ({profile.planExpiresAt?.slice(0, 10)}) — renew before it lapses.</p>
          </div>
          <Badge className="bg-white text-amber-700 border-0 rounded-full font-bold">{plan.label}</Badge>
        </div>
      )}
      {/* Annual Compliance Health Banner */}
      <div className={cn("rounded-3xl p-5 shadow-lg", bannerStyle)}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5" />
              <h2 className="font-extrabold text-lg">Annual Compliance Health — {health.score}%</h2>
            </div>
            <p className="text-sm opacity-90 mt-1">License Renewal · Tax Clearance/Extension · Annual Audit — updated only 3× a year.</p>
          </div>
          <Button
            className="rounded-full bg-white text-[#0B1F3A] hover:bg-slate-100 font-bold shadow"
            onClick={openAnnual}
          >
            <Zap className="h-4 w-4 mr-1.5" /> 1-Click Annual Update
          </Button>
        </div>
        <div className="grid sm:grid-cols-3 gap-3 mt-4">
          {health.items.map((item) => (
            <div key={item.key} className="rounded-2xl bg-white/15 border border-white/25 p-3 backdrop-blur-sm">
              <div className="flex items-center gap-1.5 font-bold text-sm">
                {item.status === "ok" && <CheckCircle2 className="h-4 w-4 text-emerald-200" />}
                {item.status === "warn" && <AlertTriangle className="h-4 w-4 text-amber-200" />}
                {item.status === "expired" && <XCircle className="h-4 w-4 text-red-200" />}
                {item.status === "missing" && <AlertTriangle className="h-4 w-4 text-slate-200" />}
                {item.label}
              </div>
              <p className="text-xs mt-1 opacity-95">{item.detail}</p>
              <p className="text-xs mt-1 font-medium">{item.message}</p>
              {item.docWarning && (
                <p className="text-[11px] mt-1.5 font-bold bg-red-700/80 text-white rounded-lg px-2 py-1 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3 shrink-0" /> {item.docWarning}
                </p>
              )}
              {item.hasDoc && (
                <p className="text-[11px] mt-1.5 font-bold bg-emerald-700/80 text-white rounded-lg px-2 py-1 flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3 shrink-0" /> PDF uploaded &amp; previewable in Vault
                </p>
              )}
              {item.daysLeft !== null && (
                <Badge className={cn("mt-2 rounded-full border-0", item.daysLeft < 0 ? "bg-red-700 text-white" : item.daysLeft <= 30 ? "bg-amber-600 text-white" : "bg-emerald-700 text-white")}>
                  {item.daysLeft < 0 ? `${Math.abs(item.daysLeft)} days overdue` : `${item.daysLeft} days remaining`}
                </Badge>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Pipeline stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <button onClick={() => setStatusFilter("all")} className={cn("rounded-3xl border p-4 text-left shadow-sm transition-all", statusFilter === "all" ? "border-[#0B1F3A] bg-blue-50" : "border-slate-200 bg-white hover:border-slate-300")}>
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">All Tenders</p>
          <p className="text-2xl font-extrabold text-[#0B1F3A] mt-1">{tenders.length}</p>
          <p className="text-xs text-slate-500 mt-0.5">Pipeline NRs. {fmt(pipeline.pipelineValue)}</p>
        </button>
        <button onClick={() => setStatusFilter("draft")} className={cn("rounded-3xl border p-4 text-left shadow-sm transition-all", statusFilter === "draft" ? "border-slate-500 bg-slate-50" : "border-slate-200 bg-white hover:border-slate-300")}>
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><FileEdit className="h-3.5 w-3.5" /> Draft</p>
          <p className="text-2xl font-extrabold text-slate-700 mt-1">{pipeline.counts.draft}</p>
          <p className="text-xs text-slate-500 mt-0.5">In preparation</p>
        </button>
        <button onClick={() => setStatusFilter("submitted")} className={cn("rounded-3xl border p-4 text-left shadow-sm transition-all", statusFilter === "submitted" ? "border-indigo-500 bg-indigo-50" : "border-slate-200 bg-white hover:border-slate-300")}>
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><Send className="h-3.5 w-3.5" /> Submitted</p>
          <p className="text-2xl font-extrabold text-indigo-700 mt-1">{pipeline.counts.submitted}</p>
          <p className="text-xs text-slate-500 mt-0.5">Awaiting result</p>
        </button>
        <button onClick={() => setStatusFilter("won")} className={cn("rounded-3xl border p-4 text-left shadow-sm transition-all", statusFilter === "won" ? "border-emerald-500 bg-emerald-50" : "border-slate-200 bg-white hover:border-slate-300")}>
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><Trophy className="h-3.5 w-3.5" /> Won</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">{pipeline.counts.won}</p>
          <p className="text-xs text-slate-500 mt-0.5">NRs. {fmt(pipeline.wonValue)}{pipeline.winRate !== null ? ` · ${pipeline.winRate}% win rate` : ""}</p>
        </button>
        <button onClick={() => setStatusFilter("lost")} className={cn("rounded-3xl border p-4 text-left shadow-sm transition-all", statusFilter === "lost" ? "border-red-400 bg-red-50" : "border-slate-200 bg-white hover:border-slate-300")}>
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><Ban className="h-3.5 w-3.5" /> Lost / Cancelled</p>
          <p className="text-2xl font-extrabold text-red-600 mt-1">{pipeline.counts.lost + pipeline.counts.cancelled}</p>
          <p className="text-xs text-slate-500 mt-0.5">{pipeline.counts.lost} lost · {pipeline.counts.cancelled} cancelled</p>
        </button>
      </div>

      <div className="grid lg:grid-cols-5 gap-5">
        {/* Create Tender */}
        <Card className="lg:col-span-2 rounded-3xl border-slate-200 shadow-sm h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base"><Plus className="h-5 w-5 text-[#0B1F3A]" /> New Tender — Auto-Sync from Vault</CardTitle>
            <p className="text-xs text-slate-500">Enter just 3 fields. Your Master Profile (FIN, EXP, ELI-3, LIT-1) pulls in instantly.</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600">Contract ID *</Label>
              <Input value={newContractId} onChange={(e) => setNewContractId(e.target.value)} placeholder="e.g. NCB/Works/2082-01" className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600">Project Name *</Label>
              <Input value={newProject} onChange={(e) => setNewProject(e.target.value)} placeholder="e.g. Road Improvement, Pokhara" className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600">Employer Name *</Label>
              <Input value={newEmployer} onChange={(e) => setNewEmployer(e.target.value)} placeholder="e.g. Department of Roads" className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600">Estimated Cost (NRs.)</Label>
              <Input value={newEstimate} onChange={(e) => setNewEstimate(e.target.value)} placeholder="e.g. 45000000" className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600">Submission Deadline (AD)</Label>
              <Input type="date" value={newDeadline} onChange={(e) => setNewDeadline(e.target.value)} className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-600">Bidding Mode</Label>
              <div className="flex gap-2">
                <button
                  onClick={() => setNewMode("single")}
                  className={cn("flex-1 rounded-xl border py-2 text-xs font-bold", newMode === "single" ? "bg-[#0B1F3A] text-white border-[#0B1F3A]" : "bg-white text-slate-600 border-slate-200")}
                >
                  Single Entity
                </button>
                <button
                  onClick={() => setNewMode("jv")}
                  className={cn("flex-1 rounded-xl border py-2 text-xs font-bold flex items-center justify-center gap-1", newMode === "jv" ? "bg-[#0B1F3A] text-white border-[#0B1F3A]" : "bg-white text-slate-600 border-slate-200")}
                >
                  <Handshake className="h-3.5 w-3.5" /> JV (up to 3)
                </button>
              </div>
            </div>
            <Button className="w-full rounded-xl bg-[#0B1F3A] hover:bg-[#12305c] text-white font-bold disabled:opacity-50" onClick={handleCreate} disabled={planExpired}>
              <Zap className="h-4 w-4 mr-2" /> {planExpired ? "Plan Expired — Renew to Create" : "Create & Auto-Evaluate"}
            </Button>
            <Button variant="outline" className="w-full rounded-xl" onClick={onGoVault}>
              <FileText className="h-4 w-4 mr-2" /> Open Master Vault
            </Button>
          </CardContent>
        </Card>

        {/* Tender List */}
        <Card className="lg:col-span-3 rounded-3xl border-slate-200 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base"><FolderOpen className="h-5 w-5 text-[#0B1F3A]" /> My Tenders ({visibleTenders.length}{statusFilter !== "all" ? ` of ${tenders.length}` : ""})</CardTitle>
            {statusFilter !== "all" && (
              <button className="text-xs font-semibold text-[#0B1F3A] hover:underline" onClick={() => setStatusFilter("all")}>Show all tenders</button>
            )}
            <div className="mt-2">
              <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search project, contract ID or employer…" className="rounded-xl h-9 text-sm" />
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {tenders.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                No tenders yet. Create your first tender — qualification is evaluated instantly from your vault.
              </div>
            )}
            {tenders.length > 0 && visibleTenders.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                {searchQuery.trim()
                  ? `No tenders match “${searchQuery.trim()}”.`
                  : `No tenders with status “${TENDER_STATUS_LABELS[statusFilter as TenderStatus]}” yet.`}
              </div>
            )}
            {visibleTenders.map((t) => {
              const q = tenderQualification(t, partners, profile);
              const dl = tenderDeadlineInfo(t);
              const st = (t.status || "draft") as TenderStatus;
              const isEditing = editingMetaId === t.id;
              return (
              <div
                key={t.id}
                className={cn(
                  "rounded-2xl border p-3.5 transition-all",
                  t.id === activeTenderId ? "border-[#0B1F3A] bg-blue-50/60 shadow-sm" : "border-slate-200 bg-white hover:border-slate-300"
                )}
              >
                <div className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-[#0B1F3A] truncate">{t.projectName || "Untitled Tender"}</span>
                      <Badge variant="outline" className="rounded-full text-[10px]">{t.biddingMode === "jv" ? "JV" : "Single"}</Badge>
                      <Badge className={cn("rounded-full border-0 text-[10px] font-bold",
                        st === "won" ? "bg-emerald-600 text-white" :
                        st === "submitted" ? "bg-indigo-600 text-white" :
                        st === "lost" ? "bg-red-100 text-red-700" :
                        st === "cancelled" ? "bg-slate-200 text-slate-600" :
                        "bg-slate-100 text-slate-600")}>
                        {TENDER_STATUS_LABELS[st]}
                      </Badge>
                      {t.id === activeTenderId && <Badge className="rounded-full bg-[#0B1F3A] text-white text-[10px]">ACTIVE</Badge>}
                      {q.allPass ? (
                        <Badge className="rounded-full bg-emerald-600 text-white border-0 text-[10px] font-bold">✓ QUALIFIED</Badge>
                      ) : (
                        <Badge className="rounded-full bg-red-100 text-red-700 border-red-200 text-[10px] font-bold">{q.passCount}/{q.total} · {q.total - q.passCount} अपुग</Badge>
                      )}
                      {dl.tone !== "none" && (
                        <Badge className={cn("rounded-full border-0 text-[10px] font-bold",
                          dl.tone === "overdue" ? "bg-red-600 text-white" :
                          dl.tone === "warn" ? "bg-amber-500 text-white" :
                          "bg-emerald-100 text-emerald-800")}>
                          <Clock className="h-3 w-3 mr-1" />{dl.label}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-1">{t.contractId} · {t.employerName}{t.estimatedCost ? ` · NRs. ${fmt(parseMoney(t.estimatedCost))}` : ""}{t.quotedAmount ? ` · Quoted NRs. ${fmt(parseMoney(t.quotedAmount))}` : ""}</p>
                    {t.resultNote && <p className="text-xs text-slate-400 truncate mt-0.5 italic">{t.resultNote}</p>}
                  </div>
                  <Button size="sm" className="rounded-full bg-[#0B1F3A] hover:bg-[#12305c] text-white shrink-0" onClick={() => onOpenTender(t.id)}>
                    Open <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
                  </Button>
                  <Button size="sm" variant="ghost" className="rounded-full text-red-500 hover:bg-red-50 shrink-0" onClick={() => onDeleteTender(t.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>

                {/* Status pipeline actions */}
                <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-3 border-t border-slate-100">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wide mr-1">Status:</span>
                  {st !== "submitted" && st !== "won" && (
                    <button className="rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold px-3 py-1.5 flex items-center gap-1" onClick={() => { onUpdateTenderMeta(t.id, { status: "submitted" }); toast.success("Marked as Submitted."); }}>
                      <Send className="h-3 w-3" /> Mark Submitted
                    </button>
                  )}
                  {st !== "won" && (
                    <button className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-3 py-1.5 flex items-center gap-1" onClick={() => { onUpdateTenderMeta(t.id, { status: "won" }); toast.success("Congratulations — tender WON! 🏆"); }}>
                      <Trophy className="h-3 w-3" /> Mark Won
                    </button>
                  )}
                  {st !== "lost" && (
                    <button className="rounded-full bg-white border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-bold px-3 py-1.5" onClick={() => { onUpdateTenderMeta(t.id, { status: "lost" }); toast.success("Marked as Lost."); }}>
                      Mark Lost
                    </button>
                  )}
                  {st !== "draft" && (
                    <button className="rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-bold px-3 py-1.5" onClick={() => { onUpdateTenderMeta(t.id, { status: "draft" }); toast.success("Moved back to Draft."); }}>
                      Back to Draft
                    </button>
                  )}
                  <button className="rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-bold px-3 py-1.5 ml-auto" onClick={() => (isEditing ? setEditingMetaId(null) : openMetaEditor(t))}>
                    {isEditing ? "Close" : "Deadline / Quote / Note"}
                  </button>
                </div>

                {isEditing && (
                  <div className="mt-3 rounded-2xl bg-slate-50 border border-slate-200 p-3 grid sm:grid-cols-3 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-slate-500">Submission Deadline</Label>
                      <Input type="date" value={metaDraft.deadline} onChange={(e) => setMetaDraft({ ...metaDraft, deadline: e.target.value })} className="rounded-xl h-9 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-slate-500">Quoted Amount (NRs.)</Label>
                      <Input value={metaDraft.quoted} onChange={(e) => setMetaDraft({ ...metaDraft, quoted: e.target.value })} placeholder="e.g. 42000000" className="rounded-xl h-9 text-sm" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-slate-500">Result Note</Label>
                      <Input value={metaDraft.note} onChange={(e) => setMetaDraft({ ...metaDraft, note: e.target.value })} placeholder="e.g. L1 — waiting LoA" className="rounded-xl h-9 text-sm" />
                    </div>
                    <div className="sm:col-span-3 flex justify-end gap-2">
                      <Button size="sm" variant="outline" className="rounded-full" onClick={() => setEditingMetaId(null)}>Cancel</Button>
                      <Button size="sm" className="rounded-full bg-[#0B1F3A] hover:bg-[#12305c] text-white font-bold" onClick={() => saveMeta(t)}>Save</Button>
                    </div>
                  </div>
                )}
              </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Qualification & Shortfall Report for active tender */}
      <ActiveTenderReport
        profile={profile}
        partners={partners}
        tenders={tenders}
        activeTenderId={activeTenderId}
        onGoWorkspace={onGoWorkspace}
      />

      {/* 1-Click Annual Update Modal */}
      <Dialog open={annualOpen} onOpenChange={setAnnualOpen}>
        <DialogContent className="rounded-3xl max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><CalendarClock className="h-5 w-5 text-[#0B1F3A]" /> 1-Click Annual Update</DialogTitle>
            <DialogDescription>Touch this only 3 times a year — Shrawan (license), Ashoj/Poush (tax), post-audit (financials).</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3">
              <p className="font-bold text-sm text-[#0B1F3A]">1 · License Renewal</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Fiscal Year</Label>
                  <Input value={draft.licenseRenewalFy} onChange={(e) => setDraft({ ...draft, licenseRenewalFy: e.target.value })} placeholder="2082/83" className="rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Status</Label>
                  <select value={draft.licenseRenewalStatus} onChange={(e) => setDraft({ ...draft, licenseRenewalStatus: e.target.value as LicenseRenewalStatus })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
                    <option>Renewed</option><option>Pending</option><option>Expired</option>
                  </select>
                </div>
                <div className="space-y-1.5 col-span-2">
                  <Label className="text-xs font-semibold text-slate-600">License Expiry Date (AD)</Label>
                  <Input type="date" value={draft.licenseExpiryDate} onChange={(e) => setDraft({ ...draft, licenseExpiryDate: e.target.value })} className="rounded-xl" />
                </div>
              </div>
              <p className="text-[11px] text-slate-400">Upload the Renewed License &amp; Renewal Receipt PDF in Vault Step 2 (Stage 1) — the banner only turns green when the actual PDF is on file.</p>
            </div>
            <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3">
              <p className="font-bold text-sm text-[#0B1F3A]">2 · Tax Clearance / Extension</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">FY</Label>
                  <Input value={draft.taxClearanceFy} onChange={(e) => setDraft({ ...draft, taxClearanceFy: e.target.value })} placeholder="2081/82" className="rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Evidence</Label>
                  <select value={draft.taxEvidenceType} onChange={(e) => setDraft({ ...draft, taxEvidenceType: e.target.value as TaxEvidenceType })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
                    <option>Tax Clearance Certificate</option>
                    <option>Tax Return Submission Evidence</option>
                    <option>IRD Time Extension (म्याद थप)</option>
                  </select>
                </div>
                <div className="space-y-1.5 col-span-2">
                  <Label className="text-xs font-semibold text-slate-600">Expiry Date (AD)</Label>
                  <Input type="date" value={draft.taxExpiryDate} onChange={(e) => setDraft({ ...draft, taxExpiryDate: e.target.value })} className="rounded-xl" />
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3">
              <p className="font-bold text-sm text-[#0B1F3A]">3 · Annual Audit</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Latest Audited FY</Label>
                  <Input value={draft.auditFy} onChange={(e) => setDraft({ ...draft, auditFy: e.target.value })} placeholder="2081/82" className="rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600">Status</Label>
                  <select value={draft.auditStatus} onChange={(e) => setDraft({ ...draft, auditStatus: e.target.value as AuditStatus })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
                    <option>Audited &amp; Updated</option><option>Pending Audit</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="rounded-full" onClick={() => setAnnualOpen(false)}>Cancel</Button>
            <Button className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold" onClick={saveAnnual}>
              <CheckCircle2 className="h-4 w-4 mr-1.5" /> Update Compliance
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface Row {
  label: string;
  required: string;
  yours: string;
  pass: boolean;
  surplus?: number;
  shortfall?: number;
  solver?: string;
}

function tenderQualification(t: TenderRecord, partners: PartnerEqc[], profile: ContractorProfile): { passCount: number; total: number; allPass: boolean } {
  const settings: EqcSettings = t.settings;
  const est = parseMoney(t.estimatedCost);
  const combined = calcCombined(partners, settings, est, 0);
  const eachPct = parseMoney(settings.eachPartnerPct) || 25;
  const onePct = parseMoney(settings.onePartnerPct) || 40;
  const minAact = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.aact)) : 0;
  const minFin3 = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.fin3Total)) : 0;
  const minBidCap = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.bidCapacity)) : 0;
  const checks: boolean[] = [
    profile.licenseRenewalStatus === "Renewed",
    !!profile.taxClearanceFy,
    combined.perPartner.every((c) => c.netWorthPass),
    combined.perPartner.every((c) => c.runningPass),
    combined.perPartner.every((c) => c.litPass),
    combined.combinedAact >= combined.requiredAact && minAact >= (combined.requiredAact * eachPct) / 100 && combined.maxAact >= (combined.requiredAact * onePct) / 100,
    combined.combinedFin3 >= combined.requiredCashFlow && minFin3 >= (combined.requiredCashFlow * eachPct) / 100 && combined.maxFin3 >= (combined.requiredCashFlow * onePct) / 100,
    combined.combinedBidCapacity >= combined.requiredBidCapacity && minBidCap >= (combined.requiredBidCapacity * eachPct) / 100 && combined.maxBidCapacity >= (combined.requiredBidCapacity * onePct) / 100,
    combined.maxExpEscalated >= combined.expOneRequired && combined.perPartner.every((c) => c.expRatePass),
  ];
  if (settings.complexWork) checks.push(combined.minExpEachEscalated >= combined.expEachRequired);
  if (settings.multiLot) {
    checks.push(
      combined.combinedAact >= combined.multiLotAactRequired &&
      combined.maxExpEscalated >= combined.multiLotExpRequired &&
      combined.combinedFin3 >= combined.multiLotCashRequired &&
      combined.combinedBidCapacity >= combined.multiLotBidCapRequired
    );
  }
  const passCount = checks.filter(Boolean).length;
  return { passCount, total: checks.length, allPass: passCount === checks.length };
}

function ActiveTenderReport({
  profile, partners, tenders, activeTenderId, onGoWorkspace,
}: {
  profile: ContractorProfile;
  partners: PartnerEqc[];
  tenders: TenderRecord[];
  activeTenderId: string | null;
  onGoWorkspace: () => void;
}) {
  const tender = tenders.find((t) => t.id === activeTenderId) || null;

  const rows = useMemo<Row[]>(() => {
    if (!tender) return [];
    const settings: EqcSettings = tender.settings;
    const est = parseMoney(tender.estimatedCost);
    const combined = calcCombined(partners, settings, est, 0);
    const out: Row[] = [];

    const moneyRow = (label: string, required: number, yours: number, solverLabel: string) => {
      const diff = yours - required;
      out.push({
        label,
        required: fmt(required),
        yours: fmt(yours),
        pass: diff >= 0,
        surplus: diff >= 0 ? diff : undefined,
        shortfall: diff < 0 ? Math.abs(diff) : undefined,
        solver: diff < 0 ? `JV partner needs ${solverLabel} of at least NRs. ${fmt(Math.abs(diff))} to cover the exact shortfall.` : undefined,
      });
    };

    // Eligibility / compliance from profile
    out.push({
      label: "License Renewal (FY current)",
      required: "Renewed",
      yours: profile.licenseRenewalStatus === "Renewed" ? `Renewed · FY ${profile.licenseRenewalFy}` : profile.licenseRenewalStatus,
      pass: profile.licenseRenewalStatus === "Renewed",
      solver: profile.licenseRenewalStatus !== "Renewed" ? "Renew your business license (Shrawan/Ashoj window) — JV partners cannot cure this." : undefined,
    });
    const taxDays = profile.taxExpiryDate ? Math.round((new Date(profile.taxExpiryDate + "T00:00:00").getTime() - new Date().setHours(0,0,0,0)) / 86400000) : null;
    out.push({
      label: "Tax Clearance / Extension (म्याद थप)",
      required: "Valid evidence",
      yours: `${profile.taxEvidenceType} · FY ${profile.taxClearanceFy}${taxDays !== null ? ` · ${taxDays}d left` : ""}`,
      pass: !!profile.taxClearanceFy && (taxDays === null || taxDays >= 0),
      solver: !profile.taxClearanceFy ? "Obtain Tax Clearance Certificate or IRD म्याद थप up to Poush end." : undefined,
    });

    // Running contracts < 5 — per-partner (ELI-3 saturation is per firm)
    const runningPass = combined.perPartner.every((c) => c.runningPass);
    const runningDetail = combined.perPartner.map((c, i) => `P${i + 1}: ${c.activeRunning}`).join(" · ");
    out.push({
      label: "Running Contracts < 5 (ELI-3 saturation)",
      required: "< 5 active per partner",
      yours: runningDetail || "—",
      pass: runningPass,
      solver: !runningPass ? "Complete or hand over running contracts — JV partners cannot cure the 5-contract cap." : undefined,
    });

    // Litigation — per-partner % of own net worth (LIT-1)
    const litPass = combined.perPartner.every((c) => c.litPass);
    const litDetail = combined.perPartner.map((c, i) => `P${i + 1}: ${c.litPct.toFixed(1)}%`).join(" · ");
    out.push({
      label: "Pending Litigation ≤ Limit (LIT-1)",
      required: `≤ ${settings.litThresholdPct || "50"}% of Net Worth (each partner)`,
      yours: litDetail || "—",
      pass: litPass,
      solver: !litPass ? "Settle pending claims or increase Net Worth via retained earnings." : undefined,
    });

    // Net worth positive — every partner (FIN-1)
    const nwPass = combined.perPartner.every((c) => c.netWorthPass);
    const nwDetail = combined.perPartner.map((c, i) => `P${i + 1}: ${fmt(c.netWorthLatest)}`).join(" · ");
    const worstNw = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.netWorthLatest)) : 0;
    out.push({
      label: "Positive Net Worth (FIN-1)",
      required: "> 0 (each partner)",
      yours: nwDetail || "—",
      pass: nwPass,
      surplus: nwPass ? worstNw : undefined,
      shortfall: !nwPass ? Math.abs(worstNw) + 1 : undefined,
      solver: !nwPass ? `JV partner needs Net Worth above NRs. ${fmt(Math.abs(worstNw) + 1)}.` : undefined,
    });

    // AACT / Cash flow / Bid capacity — combined + each% + one% (PPMO JV rules)
    const eachPct = parseMoney(settings.eachPartnerPct) || 25;
    const onePct = parseMoney(settings.onePartnerPct) || 40;
    const minOf = (vals: number[]) => (vals.length ? Math.min(...vals) : 0);
    const maxOf = (vals: number[]) => (vals.length ? Math.max(...vals) : 0);
    const jvRow = (label: string, required: number, combinedVal: number, perVals: number[], solverLabel: string) => {
      const minV = minOf(perVals);
      const maxV = maxOf(perVals);
      const eachReq = (required * eachPct) / 100;
      const oneReq = (required * onePct) / 100;
      const pass = combinedVal >= required && minV >= eachReq && maxV >= oneReq;
      const gaps: string[] = [];
      if (combinedVal < required) gaps.push(`combined short by NRs. ${fmt(required - combinedVal)}`);
      if (minV < eachReq) gaps.push(`each-partner (${eachPct}%) short by NRs. ${fmt(eachReq - minV)}`);
      if (maxV < oneReq) gaps.push(`one-partner (${onePct}%) short by NRs. ${fmt(oneReq - maxV)}`);
      out.push({
        label,
        required: `NRs. ${fmt(required)} · Each ${eachPct}% NRs. ${fmt(eachReq)} · One ${onePct}% NRs. ${fmt(oneReq)}`,
        yours: `Combined NRs. ${fmt(combinedVal)} · Min NRs. ${fmt(minV)} · Max NRs. ${fmt(maxV)}`,
        pass,
        surplus: pass ? combinedVal - required : undefined,
        shortfall: !pass ? Math.max(required - combinedVal, eachReq - minV, oneReq - maxV) : undefined,
        solver: !pass ? `JV partner needs ${solverLabel} — ${gaps.join("; ")}.` : undefined,
      });
    };
    jvRow("10-Year Best-3 AACT (FIN-2)", combined.requiredAact, combined.combinedAact, combined.perPartner.map((c) => c.aact), "AACT (best-3 average turnover)");
    jvRow("Cash Flow / Liquid Assets (FIN-3)", combined.requiredCashFlow, combined.combinedFin3, combined.perPartner.map((c) => c.fin3Total), "liquid assets + credit line");
    jvRow("Bid Capacity = (5×A) − B (FIN-5)", combined.requiredBidCapacity, combined.combinedBidCapacity, combined.perPartner.map((c) => c.bidCapacity), "bid capacity (5×A − B)");
    // Specific experience
    moneyRow("Specific Experience 40%/60% (EXP)", combined.expOneRequired, combined.maxExpEscalated, "specific experience (participation-adjusted)");
    // Complex work each partner 10%
    if (settings.complexWork) {
      const eachReq = combined.expEachRequired;
      const eachBest = combined.perPartner.length ? Math.min(...combined.perPartner.map((c) => c.expEachBestEscalated)) : 0;
      moneyRow("Complex Work — Each Partner 10%", eachReq, eachBest, "specific experience per partner");
    }
    // Key activities 80%
    const ratePass = combined.perPartner.every((c) => c.expRatePass);
    out.push({
      label: "Key Activities ≥ 80% Production Rate",
      required: "≥ 80%",
      yours: ratePass ? "PASS (all ≥80%)" : "FAIL (some <80%)",
      pass: ratePass,
      solver: !ratePass ? "Add a completed contract with key-activity production ≥80% in your EXP vault." : undefined,
    });
    // Personnel & equipment (presence check)
    const hasPersonnel = tender.personnel.some((r) => r.name?.trim() || r.role?.trim());
    const hasEquipment = tender.equipment.some((r) => r.item?.trim() || r.description?.trim());
    out.push({
      label: "Personnel & Equipment (PER/EQU)",
      required: "Named staff + machinery",
      yours: `${hasPersonnel ? "Staff ✓" : "Staff ✗"} · ${hasEquipment ? "Machinery ✓" : "Machinery ✗"}`,
      pass: hasPersonnel && hasEquipment,
      solver: !hasPersonnel || !hasEquipment ? "Complete PER-1/PER-2 and EQU in the Forms tab." : undefined,
    });

    return out;
  }, [tender, partners, profile]);

  if (!tender) {
    return (
      <Card className="rounded-3xl border-dashed border-slate-300 shadow-sm">
        <CardContent className="p-6 text-center text-sm text-slate-500">
          <ShieldCheck className="h-8 w-8 mx-auto mb-2 text-slate-300" />
          Open a tender above to see the instant <strong>के-के पुग्यो / के-के पुगेन</strong> Qualification &amp; Shortfall Report.
        </CardContent>
      </Card>
    );
  }

  const passCount = rows.filter((r) => r.pass).length;
  const shortfalls = rows.filter((r) => !r.pass);

  return (
    <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
      <CardHeader className="bg-[#0B1F3A] text-white pb-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-5 w-5 text-emerald-300" />
          के-के पुग्यो / के-के पुगेन — Qualification &amp; Shortfall Report
        </CardTitle>
        <p className="text-xs text-slate-300">
          {tender.projectName} · {tender.contractId} · {tender.employerName} — auto-evaluated from your Master Vault
        </p>
        <div className="flex items-center gap-2 mt-2">
          <Badge className={cn("rounded-full border-0", shortfalls.length === 0 ? "bg-emerald-500 text-white" : "bg-red-500 text-white")}>
            {shortfalls.length === 0 ? `FULLY QUALIFIED (${passCount}/${rows.length})` : `${passCount}/${rows.length} PASS — ${shortfalls.length} SHORTFALL(S)`}
          </Badge>
          <Button size="sm" variant="outline" className="rounded-full bg-white/10 border-white/30 text-white hover:bg-white/20" onClick={onGoWorkspace}>
            Open Full Workspace <ChevronRight className="h-3.5 w-3.5 ml-1" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-xs text-slate-500 border-b border-slate-200">
                <th className="px-4 py-2.5 font-semibold">PPMO Section III Criterion</th>
                <th className="px-4 py-2.5 font-semibold">Required</th>
                <th className="px-4 py-2.5 font-semibold">Your Profile Value</th>
                <th className="px-4 py-2.5 font-semibold">Result</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className={cn("border-b border-slate-100", r.pass ? "bg-white" : "bg-red-50/60")}>
                  <td className="px-4 py-2.5 font-medium text-slate-800">{r.label}</td>
                  <td className="px-4 py-2.5 text-slate-600">{r.required}</td>
                  <td className="px-4 py-2.5 text-slate-800 font-medium">{r.yours}</td>
                  <td className="px-4 py-2.5">
                    {r.pass ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-xs">
                        <TrendingUp className="h-3.5 w-3.5" /> पुग{r.surplus !== undefined ? ` +${fmt(r.surplus)}` : ""}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-700 font-bold text-xs">
                        <TrendingDown className="h-3.5 w-3.5" /> अपुग{r.shortfall !== undefined ? ` −${fmt(r.shortfall)}` : ""}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {shortfalls.length > 0 && (
          <div className="p-4 bg-amber-50 border-t border-amber-200">
            <h4 className="font-bold text-sm text-amber-900 flex items-center gap-2 mb-2">
              <Handshake className="h-4 w-4" /> JV Partner Gap Solver — exact minimums to cure each shortfall
            </h4>
            <ul className="space-y-1.5">
              {shortfalls.map((r, i) => (
                <li key={i} className="text-sm text-amber-900 flex gap-2">
                  <span className="font-bold shrink-0">{r.label}:</span>
                  <span>{r.solver || "See workspace Evaluation tab for details."}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
