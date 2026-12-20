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
  const [metaDraft, setMetaDraft] = useState<{ deadline: string; quoted: string; note: string }>{ deadline: "", quoted: "", note: "" };
  const [deletePendingId, setDeletePendingId] = useState<string | null>(null);
  const [deletePendingTender, setDeletePendingTender] = useState<TenderRecord | null>(null);
    const [newTenderOpen, setNewTenderOpen] = useState(false);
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
    "draft": "bg-slate-100 text-slate-800",
    "submitted": "bg-blue-100 text-blue-800",
    "won": "bg-emerald-100 text-emerald-800",
    "lost": "bg-red-100 text-red-800",
    "cancelled": "bg-amber-100 text-amber-800",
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

  const handleCreateTender = () => {\n    if (!newTenderForm.projectName.trim()) {\n      setNewTenderError(np ? \"कामको नाम जरुरी छ।\" : \"Project name is required.\");\n      return;\n    }\n    onCreateTender(\n      newTenderForm.contractId.trim(),\n      newTenderForm.projectName.trim(),\n      newTenderForm.employerName.trim(),\n      newTenderForm.estimatedCost.trim(),\n      newTenderForm.mode,\n      newTenderForm.submissionDeadline || null\n    );\n    setNewTenderForm({ contractId: \"\", projectName: \"\", employerName: \"\", estimatedCost: \"\", mode: \"single\", submissionDeadline: \"\" });\n    setNewTenderError(\"\");\n    setNewTenderOpen(false);\n  };\n  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 bg-slate-900/50">
        <div className="bg-slate-800/40 rounded-lg p-3">
          <div className="text-xs text-slate-400 mb-1">{np ? "जम्मा ठेक्का" : "Total Tenders"}</div>
          <div className="text-2xl font-bold text-white">{tenders.length}</div>
        </div>
        <div className="bg-slate-800/40 rounded-lg p-3">
          <div className="text-xs text-slate-400 mb-1">{np ? "सक्रिय ठेक्का" : "Active Tender"}</div>
          <div className="text-sm text-slate-300 truncate">
            {activeTenderId
              ? tenders.find((t) => t.id === activeTenderId)?.projectName || "—"
              : np ? "कुनै ठेक्का चयन गरिएको छैन" : "No tender selected"}
          </div>
        </div>
        <div className="bg-slate-800/40 rounded-lg p-3">
          <div className="text-xs text-slate-400 mb-1">{np ? "अवस्था" : "Status"}</div>
          <div className="flex flex-wrap gap-1 text-xs">
            {[...TENDER_STATUSES].map((s) => (
              <Button
                key={s}
                variant={statusFilter === s ? "default" : "ghost"}
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={() => setStatusFilter(s as TenderStatus | "all")}
              >
                {s === "all" ? (np ? "सबै" : "All") : statusLabels[s as TenderStatus]}
              </Button>
            ))}
          </div>
        </div>
        <div className="bg-slate-800/40 rounded-lg p-3">
          <div className="text-xs text-slate-400 mb-1">{np ? "खोजी" : "Search"}</div>
          <div className="relative">
            <Input
              type="text"
              placeholder={np ? "ठेक्काको नाम, अनुबंध आईडि, निकाय..." : "Search by name, Contract ID, employer..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-slate-800/40 border-slate-700 text-white placeholder:text-slate-400"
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
            ? "bg-amber-500/10 border-amber-500/40 text-amber-200"
            : "bg-slate-800/50 border-slate-700/70 text-slate-300"
        )}>
          {guidanceText}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <Button
                      className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold h-12 text-sm"
                      onClick={() => { setNewTenderError(""); setNewTenderOpen(true); }}"
                      data-new-tender-cta
                    >
            <Plus className="h-4 w-4 mr-1.5" />
            {np ? "नयाँ ठेक्का तयार गर्ने" : "Create New Tender"}
          </Button>
          <Button
            className="rounded-xl bg-slate-800/60 hover:bg-slate-700/60 text-slate-200 font-bold h-12 text-sm border border-slate-600"
            onClick={() => activeTenderId && onOpenTender(activeTenderId)}
            disabled={!activeTenderId}
          >
            <LayoutDashboard className="h-4 w-4 mr-1.5" />
            {np ? "मेरो चालु ठेक्का" : "My Active Tender"}
          </Button>
          <Button
            className="rounded-xl bg-slate-800/60 hover:bg-slate-700/60 text-slate-200 font-bold h-12 text-sm border border-slate-600"
            onClick={onGoVault}
          >
            <FileText className="h-4 w-4 mr-1.5" />
            {np ? "मेरो कागजात" : "My Documents"}
          </Button>
          <Button
            className="rounded-xl bg-slate-800/60 hover:bg-slate-700/60 text-slate-200 font-bold h-12 text-sm border border-slate-600"
            onClick={onGoNepaliApplications}
          >
            <FileText className="h-4 w-4 mr-1.5" />
            {np ? "निवेदन तयार गर्ने" : "Prepare Application"}
          </Button>
          <Button
            className={cn(
              "rounded-xl font-bold h-12 text-sm border",
              urgentDeadlines.length > 0
                ? "bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-500/50"
                : "bg-slate-800/60 hover:bg-slate-700/60 text-slate-200 border-slate-600"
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
                    <h3 className="font-semibold text-lg text-white mb-1">{t.projectName || "—"}</h3>
                    <p className="text-sm text-slate-300 line-clamp-2 mb-2">{t.employerName || "—"}</p>
                    <div className="flex items-center gap-4 text-xs text-slate-400">
                      {t.submissionDeadline && (
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {new Date(t.submissionDeadline).toLocaleDateString()}
                        </span>
                      )}
                      {t.estimatedCost && (
                        <span className="font-mono">₨ {formatNumber(parseFloat(t.estimatedCost))}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 ml-4">
                    <Button
                      size="sm"
                      variant="ghost"
                      title={np ? "देखाउनुहोस्" : "View"}
                      className="rounded-full h-8 w-8 p-0"
                      onClick={() => onOpenTender(t.id)}
                    >
                      <LayoutDashboard className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title={np ? "एडिट गर्नुहोस्" : "Edit"}
                      className="rounded-full h-8 w-8 p-0"
                      onClick={() => onUpdateTenderMeta(t.id, {})}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title={np ? "ठेक्का छाप्नुहोस्" : "Print this tender"}
                      className="rounded-full h-8 px-2 text-slate-300 hover:text-white border-slate-700 hover:bg-slate-800/50"
                      onClick={() => onPrintTender(t.id)}
                    >
                      <Printer className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title={np ? "ठेक्का मेट्नुहोस्" : "Delete tender"}
                      className="rounded-full h-8 px-2 text-red-500 hover:bg-red-50"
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
              <div className="bg-slate-100 dark:bg-slate-800 rounded-lg p-3">
                <div className="font-medium text-base text-slate-900 dark:text-slate-100">{deletePendingTender.projectName || "—"}</div>
                {deletePendingTender.contractId && (
                  <div className="text-sm text-slate-600 dark:text-slate-400 mt-1">ID: {deletePendingTender.contractId}</div>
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
      <Dialog open={newTenderOpen} onOpenChange={(open) => { if (!open) { setNewTenderError(""); setNewTenderOpen(false); }}} className="bg-[#1e293b] border border-slate-700 text-slate-100">\n        <DialogContent className="sm:max-w-[500px] bg-[#1e293b] border-slate-700 text-slate-100">\n          <DialogHeader className="bg-[#1e293b] border-b border-slate-700 text-slate-100">\n            <DialogTitle className="text-xl font-medium text-slate-100">{np ? "नयाँ ठेक्का तयार गर्ने" : "Create New Tender"</DialogTitle>\n            <DialogDescription className="text-sm text-slate-400">नए ठेक्काको विवरण भएर जम्मा गर्नुहोस्।</DialogDescription>\n          </DialogHeader>\n          <DialogFooter className="bg-[#1e293b] border-t border-slate-700 text-slate-100 justify-between">\n            <Button variant="secondary" onClick={() => { setNewTenderError(""); setNewTenderOpen(false); }}>\n              {np ? "रद्द गर्नुहोस्" : "Cancel"}\n            </Button>\n            <Button variant="primary" onClick={handleCreateTender}>\n              {np ? "ठेका तयार गर्ने" : "Create Tender"}\n            </Button>\n          </DialogFooter>\n          <div className="p-4 space-y-4">\n            <div>\n              <label className="block text-sm font-medium text-slate-200 mb-1">{np ? "कामको नाम / Project Name" : "Project Name"} *</label>\n              <Input\n                value={newTenderForm.projectName}\n                onChange={(e) => setNewTenderForm({ ...newTenderForm, projectName: e.target.value })}\n                placeholder={np ? "ठेक्काको नाम" : "Tender name"}\n                className="w-full bg-slate-900 border border-slate-700 text-slate-100 rounded-md py-2 px-3 focus:outline-none focus:border-emerald-500"\n              />\n              {newTenderError && (\n                <p className="text-xs text-red-500 mt-1">{np ? "कामको नाम जरुरी छ।" : "Project name is required."}</p>\n              )}\n            </div>\n            <div>\n              <label className="block text-sm font-medium text-slate-200 mb-1">{np ? "ठेका नम्बर / Contract ID (IFB No.)" : "Contract ID (IFB No.)"}</label>\n              <Input\n                value={newTenderForm.contractId}\n                onChange={(e) => setNewTenderForm({ ...newTenderForm, contractId: e.target.value })}\n                placeholder={np ? "IFB नं." : "IFB No."}\n                className="w-full bg-slate-900 border border-slate-700 text-slate-100 rounded-md py-2 px-3 focus:outline-none focus:border-emerald-500"\n              />\n            </div>\n            <div>\n              <label className="block text-sm font-medium text-slate-200 mb-1">{np ? "कार्यालयको नाम / Procuring Entity" : "Procuring Entity"}</label>\n              <Input\n                value={newTenderForm.employerName}\n                onChange={(e) => setNewTenderForm({ ...newTenderForm, employerName: e.target.value })}\n                placeholder={np ? "कार्यालयको नाम" : "Employer name"}\n                className="w-full bg-slate-900 border border-slate-700 text-slate-100 rounded-md py-2 px-3 focus:outline-none focus:border-emerald-500"\n              />\n            </div>\n            <div>\n              <label className="block text-sm font-medium text-slate-200 mb-1">{np ? "अनुमानित लागत (रकम, रु.) / Estimated Cost (optional)" : "Estimated Cost (optional)"}</label>\n              <Input\n                type=\"number\"\n                value={newTenderForm.estimatedCost}\n                onChange={(e) => setNewTenderForm({ ...newTenderForm, estimatedCost: e.target.value })}\n                placeholder={np ? "वैकल्पिक" : "Optional"}\n                className="w-full bg-slate-900 border border-slate-700 text-slate-100 rounded-md py-2 px-3 focus:outline-none focus:border-emerald-500"\n              />\n            </div>\n            <div className="space-y-2">\n              <label className="block text-sm font-medium text-slate-200">{np ? "बोलपत्र प्रकार: एकल (Single) / संयुक्त उपक्रम (JV)" : "Tender Type: Single / JV"}</label>\n              <div className="flex space-x-4">\n                <Button\n                  variant={newTenderForm.mode === "single" ? "default" : "ghost"}\n                  size=\"sm\"\n                  onClick={() => setNewTenderForm({ ...newTenderForm, mode: "single" })}\n                >\n                  {np ? "एकल (Single)" : "Single"}\n                </Button>\n                <Button\n                  variant={newTenderForm.mode === "jv" ? "default" : "ghost"}\n                  size=\"sm\"\n                  onClick={() => setNewTenderForm({ ...newTenderForm, mode: "jv" })}\n                >\n                  {np ? "संयुक्त उपक्रम (JV)" : "JV"}\n                </Button>\n              </div>\n            </div>\n            <div>\n              <label className="block text-sm font-medium text-slate-200 mb-1">{np ? "पेश गर्ने अन्तिम मिति / Submission Deadline" : "Submission Deadline"}</label>\n              <Input\n                type=\"date\"\n                value={newTenderForm.submissionDeadline}\n                onChange={(e) => setNewTenderForm({ ...newTenderForm, submissionDeadline: e.target.value })}\n                className="w-full bg-slate-900 border border-slate-700 text-slate-100 rounded-md py-2 px-3 focus:outline-none focus:border-emerald-500"\n              />\n            </div>\n            <p className="text-xs text-slate-500/80">{np ? "ठेक्काको प्रकार र योग्यता सर्त आधिकारिक SBD/BDS अनुसार ठेक्का भित्र मिलाउन सकिनेछ।" : "Tender type and eligibility criteria according to official SBD/BDS."}</p>\n          </div>\n        </DialogContent>\n      </Dialog>
    </div>
  );
}