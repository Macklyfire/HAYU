import { useState, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Edit,
  Trash2,
  Printer,
  Calendar,
  Search,
  Plus,
  FileText,
} from "lucide-react";
import type { TenderRecord, TenderStatus } from "./proTypes";
import { tenderDeadlineInfo } from "./proTypes";
import { formatNum as formatNumber } from "@/lib/format";

// Runtime status values matching TenderStatus type definition
const TENDER_STATUSES: TenderStatus[] = ["draft", "submitted", "won", "lost", "cancelled"];
import { useUiLang } from "./i18n";

interface ProDashboardProps {
  profile: any;
  onProfileChange: (p: any) => void;
  partners: any[];
  tenders: TenderRecord[];
  activeTenderId: string | null;
  onCreateTender: (contractId: string, projectName: string, employerName: string, estimatedCost: string, mode: "single" | "jv", submissionDeadline?: string | null) => void;
  onOpenTender: (id: string) => void;
  onDeleteTender: (id: string) => void;
  onUpdateTenderMeta: (id: string, patch: Partial<TenderRecord>) => void;
  onGoVault: () => void;
  onGoWorkspace: () => void;
  onGoForms: () => void;
  onGoNepaliApplications: () => void;
  onPrintTender: (id: string) => void;
  userId: string | null;
  isDemo: boolean;
}

export function ProDashboard({
  profile,
  onProfileChange,
  partners,
  tenders,
  activeTenderId,
  onCreateTender,
  onOpenTender,
  onDeleteTender,
  onUpdateTenderMeta,
  onGoVault,
  onGoWorkspace,
  onGoForms,
  onGoNepaliApplications,
  onPrintTender,
  userId,
  isDemo,
}: ProDashboardProps) {
  const lang = useUiLang();
  const np = lang === "np";

  const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState<TenderStatus | "all">("all");
    const [editingMetaId, setEditingMetaId] = useState<string | null>(null);
    const [metaDraft, setMetaDraft] = useState<{ deadline: string; quoted: string; note: string }>({ deadline: "", quoted: "", note: "" });
    const [deletePendingId, setDeletePendingId] = useState<string | null>(null);
    const [deletePendingTender, setDeletePendingTender] = useState<TenderRecord | null>(null);
    const [newTenderOpen, setNewTenderOpen] = useState(false);
    const [editingTender, setEditingTender] = useState<TenderRecord | null>(null);
    const [editForm, setEditForm] = useState<{ contractId: string; projectName: string; employerName: string; estimatedCost: string; status: TenderStatus; submissionDeadline: string }>({ contractId: "", projectName: "", employerName: "", estimatedCost: "", status: "draft", submissionDeadline: "" });
    const [toast, setToast] = useState<{ show: boolean; message: string; lang: "np" | "en" }>({ show: false, message: "", lang: "np" });
  const [newTenderError, setNewTenderError] = useState("");
  const [newTenderForm, setNewTenderForm] = useState<{ contractId: string; projectName: string; employerName: string; estimatedCost: string; mode: "single" | "jv"; submissionDeadline: string }>({ contractId: "", projectName: "", employerName: "", estimatedCost: "", mode: "single", submissionDeadline: "" });

  const filteredTenders = useMemo(() => {
    return tenders.filter((t) => {
      const matchesSearch =
        t.projectName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.contractId?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.employerName?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === "all" || t.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [tenders, searchQuery, statusFilter]);

  const urgentDeadlinesInfo = useMemo(() => {
    const activeDrafts = tenders.filter((t) => t.status === "draft" && t.submissionDeadline);
    const withInfo = activeDrafts.map((t) => {
      const info = tenderDeadlineInfo(t);
      return { t, info };
    });
    const valid = withInfo.filter((item) => item.info.daysLeft !== null && !Number.isNaN(item.info.daysLeft));
    return valid.sort((a, b) => (a.info.daysLeft ?? 0) - (b.info.daysLeft ?? 0));
  }, [tenders]);

  const urgentDeadlines = urgentDeadlinesInfo.filter((item) => (item.info.daysLeft ?? 999) <= 7);
  const nearestDeadline = urgentDeadlinesInfo[0] ?? null;
  const profileIncomplete = !(profile?.firmNameEn?.trim() || profile?.firmNameNp?.trim()) || !profile?.panVatNo?.trim();
  const guidanceText = profileIncomplete
    ? (np ? "पहिले 'मेरो कागजात' मा गएर फर्मको नाम र PAN/VAT विवरण पूरा गर्नुहोस्।" : "Complete your firm name and PAN/VAT details in My Documents first.")
    : tenders.length === 0
      ? (np ? "सुरु गर्न 'नयाँ ठेक्का तयार गर्ने' थिच्नुहोस्।" : "Click 'Create New Tender' to get started.")
      : urgentDeadlines.length > 0 && nearestDeadline
        ? (nearestDeadline.info.daysLeft ?? 0) < 0
          ? (np ? `सावधान: ${urgentDeadlines.length} ठेक्काको म्याद सकिएको वा नजिक छ।` : `Alert: ${urgentDeadlines.length} tender deadline(s) overdue or due soon.`)
          : (nearestDeadline.info.daysLeft ?? 0) === 0
            ? (np ? `आज अन्तिम म्याद: ${nearestDeadline.t.projectName || nearestDeadline.t.contractId || "ठेक्का"}` : `Due today: ${nearestDeadline.t.projectName || nearestDeadline.t.contractId || "Tender"}`)
            : (np ? `सबैभन्दा नजिकको म्याद: ${nearestDeadline.info.daysLeft} दिन बाँकी (${nearestDeadline.t.submissionDeadline})` : `Nearest deadline: ${nearestDeadline.info.daysLeft} day(s) left (${nearestDeadline.t.submissionDeadline})`)
        : activeTenderId
          ? (np ? "तयारी जारी राख्न 'मेरो चालु ठेक्का' खोल्नुहोस्।" : "Open 'My Active Tender' to continue preparing.")
          : (np ? "काम सुरु गर्न तलको सूचीबाट कुनै ठेक्का खोल्नुहोस्।" : "Open a tender from the list below to continue.");

  const statusColors: Record<TenderStatus, string> = {
      "draft": "bg-slate-800 text-slate-300",
      "submitted": "bg-blue-900/50 text-blue-300",
      "won": "bg-emerald-900/50 text-emerald-300",
      "lost": "bg-red-900/50 text-red-300",
      "cancelled": "bg-amber-900/50 text-amber-300",
    };
  
  const statusLabels: Record<TenderStatus, string> = {
    "draft": np ? "मस्यौदा" : "Draft",
    "submitted": np ? "पेस गरिएको" : "Submitted",
    "won": np ? "जीतियो" : "Won",
    "lost": np ? "हारियो" : "Lost",
    "cancelled": np ? "रद्द गरिएको" : "Cancelled",
  };

  const handleDelete = (id: string) => {
    setDeletePendingId(id);
    const tender = tenders.find((t) => t.id === id);
    setDeletePendingTender(tender || null);
  };

  const handleConfirmDelete = () => {
    if (deletePendingId) {
      onDeleteTender(deletePendingId);
      setDeletePendingId(null);
      setDeletePendingTender(null);
    }
  };

  const handleCancelDelete = () => {
    setDeletePendingId(null);
    setDeletePendingTender(null);
  };

  const handleCreateTender = () => {
    if (!newTenderForm.projectName.trim()) {
      setNewTenderError(np ? "कृपया कामको नाम लेख्नुहोस्।" : "Please enter the project name.");
      return;
    }
    onCreateTender(
      newTenderForm.contractId.trim(),
      newTenderForm.projectName.trim(),
      newTenderForm.employerName.trim(),
      newTenderForm.estimatedCost.trim(),
      newTenderForm.mode,
      newTenderForm.submissionDeadline || null,
    );
    setNewTenderForm({ contractId: "", projectName: "", employerName: "", estimatedCost: "", mode: "single", submissionDeadline: "" });
    setNewTenderError("");
    setNewTenderOpen(false);
  };

  const handleCloseNewTender = () => {
      setNewTenderError("");
      setNewTenderOpen(false);
    };
  
    const handleSaveEdit = () => {
      if (!editForm.projectName.trim()) {
        setToast({ show: true, message: np ? "कृपया कामको नाम लिख्नुहोस्" : "Please enter the project name", lang: lang });
        return;
      }
      const updatedFields = {
        contractId: editForm.contractId.trim(),
        projectName: editForm.projectName.trim(),
        employerName: editForm.employerName.trim(),
        estimatedCost: editForm.estimatedCost.trim(),
        status: editForm.status,
        submissionDeadline: editForm.submissionDeadline || undefined,
      };
      onUpdateTenderMeta(editingTender!.id, updatedFields);
      setToast({ show: true, message: np ? "ठेक्का विवरण अपडेट भयो / Tender details updated" : "Tender details updated / ठेक्का विवरण अपडेट भयो", lang: lang });
      setEditingTender(null);
      setEditForm({ contractId: "", projectName: "", employerName: "", estimatedCost: "", status: "draft", submissionDeadline: "" });
    };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Edit Tender Dialog */}
      <Dialog open={!!editingTender} onOpenChange={(open) => { if (!open) setEditingTender(null); }}>
        <DialogContent className="sm:max-w-[500px] bg-[#1e293b] border border-slate-700 text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-100">{np ? "ठेक्का विवरण सच्याउनुहोस्" : "Edit Tender Details"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-slate-300">{np ? "कामको नाम" : "Project Name"}</Label>
              <Input value={editForm.projectName} onChange={(e) => setEditForm({...editForm, projectName: e.target.value})} className="bg-slate-900 border-slate-700" />
            </div>
            <div>
              <Label className="text-slate-300">{np ? "ठेक्का नम्बर" : "Contract ID"}</Label>
              <Input value={editForm.contractId} onChange={(e) => setEditForm({...editForm, contractId: e.target.value})} className="bg-slate-900 border-slate-700" />
            </div>
            <div>
              <Label className="text-slate-300">{np ? "कार्यालयको नाम" : "Employer Name"}</Label>
              <Input value={editForm.employerName} onChange={(e) => setEditForm({...editForm, employerName: e.target.value})} className="bg-slate-900 border-slate-700" />
            </div>
            <div>
              <Label className="text-slate-300">{np ? "अनुमानित लागत" : "Estimated Cost"}</Label>
              <Input value={editForm.estimatedCost} onChange={(e) => setEditForm({...editForm, estimatedCost: e.target.value})} className="bg-slate-900 border-slate-700" />
            </div>
            <div>
              <Label className="text-slate-300">{np ? "अवस्था" : "Status"}</Label>
              <Select value={editForm.status} onValueChange={(v: TenderStatus) => setEditForm({...editForm, status: v})}>
                <SelectTrigger className="bg-slate-900 border-slate-700"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TENDER_STATUSES.map(s => <SelectItem key={s} value={s}>{statusLabels[s]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-slate-300">{np ? "अन्तिम मिति" : "Submission Deadline"}</Label>
              <Input type="date" value={editForm.submissionDeadline} onChange={(e) => setEditForm({...editForm, submissionDeadline: e.target.value})} className="bg-slate-900 border-slate-700" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingTender(null)}>{np ? "रद्द" : "Cancel"}</Button>
            <Button onClick={handleSaveEdit} className="bg-emerald-500">{np ? "सेभ गर्नुहोस्" : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Header Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 bg-slate-900/50">
        <div className="bg-slate-800/40 rounded-lg p-3">
          <div className="text-xs text-slate-300 mb-1">{np ? "जम्मा ठेक्का" : "Total Tenders"}</div>
          <div className="text-2xl font-bold text-slate-100">{tenders.length}</div>
        </div>
        <div className="bg-slate-800/40 rounded-lg p-3">
          <div className="text-xs text-slate-300 mb-1">{np ? "सक्रिय ठेक्का" : "Active Tender"}</div>
          <div className="text-sm text-slate-300 truncate">
            {activeTenderId
              ? tenders.find((t) => t.id === activeTenderId)?.projectName || "—"
              : np ? "कुनै ठेक्का चयन गरिएको छैन" : "No tender selected"}
          </div>
        </div>
        <div className="bg-slate-800/40 rounded-lg p-3">
          <div className="text-xs text-slate-300 mb-1">{np ? "अवस्था" : "Status"}</div>
          <div className="flex flex-wrap gap-1 text-xs">
            <Button
              key="all"
              variant={statusFilter === "all" ? "default" : "outline"}
              size="sm"
              className={cn(
                "h-6 px-2 text-xs font-medium transition-all",
                statusFilter === "all"
                  ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm"
                  : "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white"
              )}
              onClick={() => setStatusFilter("all")}
            >
              {np ? "सबै" : "All"}
            </Button>
            {[...TENDER_STATUSES].map((s) => (
              <Button
                key={s}
                variant={statusFilter === s ? "default" : "outline"}
                size="sm"
                className={cn(
                  "h-6 px-2 text-xs font-medium transition-all",
                  statusFilter === s
                    ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm"
                    : "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white"
                )}
                onClick={() => setStatusFilter(s)}
              >
                {statusLabels[s]}
              </Button>
            ))}
          </div>
        </div>
        <div className="bg-slate-800/40 rounded-lg p-3">
          <div className="text-xs text-slate-300 mb-1">{np ? "खोजी" : "Search"}</div>
          <div className="relative">
            <Input
              type="text"
              placeholder={np ? "ठेक्काको नाम, अनुबंध आईडि, निकाय..." : "Search by name, Contract ID, employer..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400"
            />
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          </div>
        </div>
      </div>

      {/* Quick Actions - D-Class Contractor Dashboard */}
      <div className="px-4 pb-2 space-y-2.5">
        <div className={cn(
          "rounded-xl border px-3.5 py-2.5 text-xs font-medium",
          urgentDeadlines.length > 0
            ? "bg-amber-500/10 border-amber-700/40 text-amber-200"
            : "bg-slate-900/50 border-slate-700 text-slate-300"
        )}>
          {guidanceText}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <Button
            className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold h-12 text-sm"
            onClick={() => { setNewTenderError(""); setNewTenderOpen(true); }}
            data-new-tender-cta
          >
            <Plus className="h-4 w-4 mr-1.5" />
            {np ? "नयाँ ठेक्का तयार गर्ने" : "Create New Tender"}
          </Button>
          <Button
            className="rounded-xl bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white font-bold h-12 text-sm"
            onClick={() => activeTenderId && onOpenTender(activeTenderId)}
            disabled={!activeTenderId}
          >
            <LayoutDashboard className="h-4 w-4 mr-1.5" />
            {np ? "मेरो चालु ठेक्का" : "My Active Tender"}
          </Button>
          <Button
            className="rounded-xl bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white font-bold h-12 text-sm"
            onClick={onGoVault}
          >
            <FileText className="h-4 w-4 mr-1.5" />
            {np ? "मेरो कागजात" : "My Documents"}
          </Button>
          <Button
            className="rounded-xl bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white font-bold h-12 text-sm"
            onClick={onGoNepaliApplications}
          >
            <FileText className="h-4 w-4 mr-1.5" />
            {np ? "निवेदन तयार गर्ने" : "Prepare Application"}
          </Button>
          <Button
            className={cn(
              "rounded-xl font-bold h-12 text-sm border",
              urgentDeadlines.length > 0
                ? "bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-700"
                : "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white"
            )}
            onClick={() => nearestDeadline && onOpenTender(nearestDeadline.t.id)}
            disabled={!nearestDeadline}
          >
            <Calendar className="h-4 w-4 mr-1.5 shrink-0" />
            <span className="truncate">{np ? "म्याद सकिन लागेका काम" : "Upcoming Deadlines"}</span>
            {urgentDeadlines.length > 0 && (
              <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                {urgentDeadlines.length}
              </span>
            )}
          </Button>
        </div>
      </div>

      {/* Tenders List */}
      <div className="flex-1 overflow-y-auto p-4">
        {filteredTenders.length === 0 ? (
          <div className="text-center py-12 text-slate-500">
            {np ? "कुनै ठेक्का फेला पारिएन" : "No tenders found"}
          </div>
        ) : (
          <div className="grid gap-4">
            {filteredTenders.map((t) => (
              <div
                key={t.id}
                className={cn(
                                  "bg-slate-800/40 rounded-xl p-4 border border-slate-700/50 hover:bg-slate-800/60 transition-colors",
                                  t.status === "submitted" && "border-blue-500/50",
                                  t.status === "won" && "border-emerald-500/50"
                                )}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <Badge variant="outline" className={cn("text-xs", statusColors[t.status])}>
                        {statusLabels[t.status]}
                      </Badge>
                      <span className="text-xs text-slate-400">ID: {t.contractId || "—"}</span>
                    </div>
                    <h3 className="font-semibold text-lg text-slate-100 mb-1">{t.projectName || "—"}</h3>
                    <p className="text-sm text-slate-300 line-clamp-2 mb-2">{t.employerName || "—"}</p>
                    <div className="flex items-center gap-4 text-xs text-slate-400">
                      {t.submissionDeadline && (
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {new Date(t.submissionDeadline).toLocaleDateString()}
                        </span>
                      )}
                      {t.estimatedCost && (
                        <span className="font-mono text-slate-200">₨ {formatNumber(parseFloat(t.estimatedCost))}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 ml-4">
                    <Button
                      size="sm"
                      variant="ghost"
                      title="देखाउनुहोस् / View"
                      className="rounded-full h-8 w-8 p-0 bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white transition-colors"
                      onClick={() => onOpenTender(t.id)}
                    >
                      <LayoutDashboard className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="विवरण सच्याउनुहोस् / Edit Details"
                      className="rounded-full h-8 w-8 p-0 bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white transition-colors"
                      onClick={() => {
                        setEditForm({
                          contractId: t.contractId || "",
                          projectName: t.projectName || "",
                          employerName: t.employerName || "",
                          estimatedCost: t.estimatedCost || "",
                          status: t.status,
                          submissionDeadline: t.submissionDeadline || "",
                        });
                        setEditingTender(t);
                      }}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="ठेक्का छाप्नुहोस् / Print"
                      className="rounded-full h-8 px-2 bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white transition-colors"
                      onClick={() => onPrintTender(t.id)}
                    >
                      <Printer className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="मेट्नुहोस् / Delete"
                      className="rounded-full h-8 px-2 bg-slate-900 text-red-400 border border-red-700 hover:bg-red-900/30 hover:text-red-300 transition-colors"
                      onClick={() => handleDelete(t.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deletePendingId} onOpenChange={(open) => { if (!open) handleCancelDelete(); }}>
        <DialogContent className="sm:max-width-[400px]">
          <DialogHeader>
            <DialogTitle>{np ? "ठेक्का मेट्नुहयोस्?" : "Delete Tender?"}</DialogTitle>
            <DialogDescription>
              {np ? "यो कार्य पुनरावृत्ति गर्न सकिदैन।" : "This action cannot be undone."}
            </DialogDescription>
          </DialogHeader>
          {deletePendingTender && (
            <div className="py-4">
              <div className="bg-slate-900 rounded-lg border border-slate-700 p-3">
                <div className="font-medium text-base text-slate-100">{deletePendingTender.projectName || "—"}</div>
                {deletePendingTender.contractId && (
                  <div className="text-sm text-slate-400 mt-1">ID: {deletePendingTender.contractId}</div>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={handleCancelDelete}>
              {np ? "रद्द गर्नुहोस्" : "Cancel"}
            </Button>
            <Button variant="destructive" onClick={handleConfirmDelete}>
              {np ? "मेट्नुहोस्" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create New Tender Dialog */}
      <Dialog
        open={newTenderOpen}
        onOpenChange={(open) => {
          if (!open) handleCloseNewTender();
        }}
      >
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto bg-[#1e293b] border border-slate-700 text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-100">
              {np ? "नयाँ ठेक्का तयार गर्ने" : "Create New Tender"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              {np
                ? "आधारभूत ठेक्का विवरण भर्नुहोस्। बाँकी विवरण ठेक्का भित्रबाट पूरा गर्न सकिन्छ।"
                : "Enter basic tender details. You can complete the rest inside the tender workspace."}
            </DialogDescription>
          </DialogHeader>

          <form
          onSubmit={(e) => {
            e.preventDefault();
            handleCreateTender();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-200 mb-1">
              {np ? "कामको नाम" : "Project Name"} <span className="text-red-400">*</span>
            </label>
            <Input
              value={newTenderForm.projectName}
              onChange={(e) => {
                setNewTenderForm({ ...newTenderForm, projectName: e.target.value });
                if (newTenderError && e.target.value.trim()) setNewTenderError("");
              }}
              placeholder={np ? "जस्तै: वडा नं. ३ सडक स्तरोन्नति कार्य" : "e.g., Ward No. 3 Road Upgrading Work"}
              className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400"
            />
            {newTenderError && (
              <p className="text-xs text-red-400 mt-1">{newTenderError}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-200 mb-1">
              {np ? "ठेक्का नम्बर (IFB / Contract ID)" : "Contract ID (IFB No.)"}
            </label>
            <Input
              value={newTenderForm.contractId}
              onChange={(e) => setNewTenderForm({ ...newTenderForm, contractId: e.target.value })}
              placeholder={np ? "जस्तै: W-01/2082-83" : "e.g., W-01/2082-83"}
              className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-200 mb-1">
              {np ? "कार्यालयको नाम" : "Procuring Entity (Employer)"}
            </label>
            <Input
              value={newTenderForm.employerName}
              onChange={(e) => setNewTenderForm({ ...newTenderForm, employerName: e.target.value })}
              placeholder={np ? "सम्बन्धित कार्यालय वा पालिकाको नाम" : "Office or municipality name"}
              className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-200 mb-1">
              {np ? "अनुमानित लागत (रु., वैकल्पिक)" : "Estimated Cost (NRs., optional)"}
            </label>
            <Input
              type="text"
              inputMode="decimal"
              value={newTenderForm.estimatedCost}
              onChange={(e) => setNewTenderForm({ ...newTenderForm, estimatedCost: e.target.value })}
              placeholder={np ? "वैकल्पिक — पछि पनि राख्न सकिन्छ" : "Optional — can be added later"}
              className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-200">
              {np ? "बोलपत्र प्रकार" : "Bidding Mode"}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={newTenderForm.mode === "single" ? "default" : "outline"}
                className={cn(
                  "font-semibold",
                  newTenderForm.mode === "single"
                    ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm"
                    : "bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white",
                )}
                onClick={() => setNewTenderForm({ ...newTenderForm, mode: "single" })}
              >
                {np ? "एकल (Single)" : "Single"}
              </Button>
              <Button
                type="button"
                variant={newTenderForm.mode === "jv" ? "default" : "outline"}
                className={cn(
                  "font-semibold",
                  newTenderForm.mode === "jv"
                    ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm"
                    : "bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white",
                )}
                onClick={() => setNewTenderForm({ ...newTenderForm, mode: "jv" })}
              >
                {np ? "संयुक्त उपक्रम (JV)" : "JV"}
              </Button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-200 mb-1">
              {np ? "पेश गर्ने अन्तिम मिति (वैकल्पिक)" : "Submission Deadline (optional)"}
            </label>
            <Input
              type="date"
              value={newTenderForm.submissionDeadline}
              onChange={(e) => setNewTenderForm({ ...newTenderForm, submissionDeadline: e.target.value })}
              className="bg-slate-900 border-slate-700 text-slate-100"
            />
          </div>

          <p className="text-[11px] leading-relaxed text-slate-400 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2">
            {np
              ? "ठेक्काको प्रकार र योग्यता सर्त आधिकारिक SBD/BDS अनुसार ठेक्का भित्र मिलाउन सकिनेछ।"
              : "Tender type and qualification requirements should be aligned with the official SBD/BDS inside the workspace."}
          </p>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleCloseNewTender}
              className="bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800 hover:text-white"
            >
              {np ? "रद्द गर्नुहोस्" : "Cancel"}
            </Button>
            <Button
              type="submit"
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold border-emerald-400 shadow-sm"
            >
              {np ? "ठेक्का तयार गर्नुहोस्" : "Create Tender"}
            </Button>
          </DialogFooter>
        </form>
        </DialogContent>
      </Dialog>
      
          {/* Edit Tender Details Modal */}
          <Dialog open={!!editingTender} onOpenChange={setEditingTender}>
            <DialogContent className="max-w-2xl bg-[#1e293b] border-slate-700 text-slate-100">
              <DialogHeader>
                <DialogTitle className="text-xl font-semibold">विवरण सच्याउनुहोस् / Edit Tender Details</DialogTitle>
                <DialogDescription className="text-slate-400">
                  ठेक्का विवरण सम्पादन गर्नुहोस् / Edit tender information
                </DialogDescription>
              </DialogHeader>
              {editingTender && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const updatedFields = {
                      contractId: contractIdInput.value,
                      projectName: projectNameInput.value,
                      employerName: employerNameInput.value,
                      estimatedCost: estimatedCostInput.value,
                      status: statusSelect.value,
                      submissionDeadline: submissionDeadlineInput.value,
                    };
                    onUpdateTenderMeta(editingTender.id, updatedFields);
                    setEditingTender(null);
                    toast({
                      title: { en: "Tender details updated", ne: "ठेक्का विवरण अपडेट भयो" },
                      description: { en: "Tender details have been updated successfully", ne: "ठेक्का विवरण सफलतापूर्वक अपडेट भयो" },
                      variant: "default",
                    });
                  }}
                >
                  <DialogHeader className="pb-2">
                    <DialogTitle className="text-xl font-semibold">विवरण सच्याउनुहोस् / Edit Tender Details</DialogTitle>
                    <DialogDescription className="text-slate-400">
                      ठेक्का विवरण सम्पादन गर्नुहोस् / Edit tender information
                    </DialogDescription>
                  </DialogHeader>
      
                  <div className="grid gap-4 md:grid-cols-2 space-y-4">
                    <div>
                      <Label className="block text-sm font-medium text-slate-300 mb-1">
                        ठेक्का नम्बर / Contract ID
                      </Label>
                      <Input
                        ref={(c) => (contractIdInput = c)}
                        id="contractId"
                        name="contractId"
                        defaultValue={editingTender?.contractId ?? ""}
                        className="bg-slate-900 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <Label className="block text-sm font-medium text-slate-300 mb-1">
                        परियोजनाको नाम / Project Name
                      </Label>
                      <Input
                        ref={(c) => (projectNameInput = c)}
                        id="projectName"
                        name="projectName"
                        defaultValue={editingTender?.projectName ?? ""}
                        className="bg-slate-900 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <Label className="block text-sm font-medium text-slate-300 mb-1">
                        नियोक्ताको नाम / Employer Name
                      </Label>
                      <Input
                        ref={(c) => (employerNameInput = c)}
                        id="employerName"
                        name="employerName"
                        defaultValue={editingTender?.employerName ?? ""}
                        className="bg-slate-900 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <Label className="block text-sm font-medium text-slate-300 mb-1">
                        अनुमानित खर्च / Estimated Cost
                      </Label>
                      <Input
                        ref={(c) => (estimatedCostInput = c)}
                        id="estimatedCost"
                        name="estimatedCost"
                        type="text"
                        inputMode="decimal"
                        defaultValue={editingTender?.estimatedCost ?? ""}
                        className="bg-slate-900 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <Label className="block text-sm font-medium text-slate-300 mb-1">
                        स्थिती / Status
                      </Label>
                      <Select
                        ref={(c) => (statusSelect = c)}
                        name="status"
                        value={editingTender?.status ?? ""}
                        onValueChange={(v) => {
                          setEditingTender({ ...editingTender!, status: v as any });
                        }}
                      >
                        <SelectTrigger
                          className="bg-slate-900 border-slate-700 text-slate-100 focus:border-blue-500 focus:ring-blue-500"
                        >
                          <SelectValue placeholder="छान्नुहोस् / Select" />
                        </SelectTrigger>
                        <SelectContent className="bg-slate-800 border-slate-700 text-slate-100">
                          {TENDER_STATUSES.map((s) => (
                            <SelectItem key={s} value={s}>
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="block text-sm font-medium text-slate-300 mb-1">
                        पेश गर्ने अन्तिम मिति / Submission Deadline
                      </Label>
                      <Input
                        ref={(c) => (submissionDeadlineInput = c)}
                        id="submissionDeadline"
                        name="submissionDeadline"
                        type="date"
                        defaultValue={editingTender?.submissionDeadline ?? ""}
                        className="bg-slate-900 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:ring-blue-500"
                      />
                    </div>
                  </div>
      
                  <DialogFooter className="flex justify-end gap-2 border-t border-slate-700 pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEditingTender(null)}
                      className="bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
                    >
                      {np ? "रद्द गर्नुहोस्" : "Cancel"}
                    </Button>
                    <Button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white">
                      {np ? "सेभ गर्नुहोस्" : "Save Changes"}
                    </Button>
                  </DialogFooter>
                </form>
              )}
            </DialogContent>
          </Dialog>
      
          </div>
        );
      }