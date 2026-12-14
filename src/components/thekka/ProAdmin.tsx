import { useEffect, useState } from "react";
import { ShieldCheck, RefreshCw, Crown, Clock, Building2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllProfiles } from "./proStore";
import type { ContractorProfile, PlanType } from "./proTypes";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProAdminDrawer({ open, onOpenChange }: Props) {
  const [tenants, setTenants] = useState<ContractorProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [expiryDraft, setExpiryDraft] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    try {
      const rows = await fetchAllProfiles();
      setTenants(rows);
      const drafts: Record<string, string> = {};
      rows.forEach((r) => { drafts[r.id] = r.planExpiresAt ? r.planExpiresAt.slice(0, 10) : ""; });
      setExpiryDraft(drafts);
    } catch {
      toast.error("Could not load tenants.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) load();
  }, [open]);

  const setPlan = async (tenant: ContractorProfile, plan: PlanType) => {
    const expires = plan === "pro"
      ? (expiryDraft[tenant.id] ? new Date(expiryDraft[tenant.id] + "T00:00:00").toISOString() : new Date(Date.now() + 365 * 86400000).toISOString())
      : null;
    const { error } = await supabase
      .from("contractor_profiles")
      .update({ plan, plan_expires_at: expires, updated_at: new Date().toISOString() })
      .eq("id", tenant.id);
    if (error) {
      toast.error("Failed to update plan.");
      return;
    }
    toast.success(`${tenant.firmNameEn || tenant.email} → ${plan === "pro" ? "Annual Pro Plan activated" : "Trial"}`);
    load();
  };

  const toggleActive = async (tenant: ContractorProfile) => {
    const { error } = await supabase
      .from("contractor_profiles")
      .update({ is_active: !tenant.isActive, updated_at: new Date().toISOString() })
      .eq("id", tenant.id);
    if (error) {
      toast.error("Failed to update status.");
      return;
    }
    toast.success(tenant.isActive ? "Tenant deactivated." : "Tenant reactivated.");
    load();
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#0B1F3A]" /> Super Admin — Tenant Manager
          </SheetTitle>
          <SheetDescription>
            Platform owner only. Manage registered contractor companies, subscription expiry and plan activation.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-600">{tenants.length} registered contractor(s)</span>
            <Button size="sm" variant="outline" className="rounded-full" onClick={load} disabled={loading}>
              <RefreshCw className={loading ? "h-3.5 w-3.5 animate-spin mr-1.5" : "h-3.5 w-3.5 mr-1.5"} /> Refresh
            </Button>
          </div>

          {tenants.length === 0 && !loading && (
            <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
              No contractor tenants registered yet. Demo Sandbox users are stored locally on their device.
            </div>
          )}

          {tenants.map((t) => {
            const expired = t.plan === "pro" && t.planExpiresAt && new Date(t.planExpiresAt).getTime() < Date.now();
            return (
              <div key={t.id} className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-white shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[#0B1F3A] flex items-center gap-1.5 truncate">
                      <Building2 className="h-4 w-4 shrink-0" /> {t.firmNameEn || "Unnamed Company"}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{t.email} · Class {t.licenseClass} · PAN {t.panVatNo || "—"}</p>
                  </div>
                  <Badge className={t.plan === "pro" ? "bg-amber-500 text-white border-0 rounded-full shrink-0" : "bg-slate-200 text-slate-700 border-0 rounded-full shrink-0"}>
                    {t.plan === "pro" ? <><Crown className="h-3 w-3 mr-1" />PRO{expired ? " EXPIRED" : ""}</> : "TRIAL"}
                  </Badge>
                </div>

                <div className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <Input
                    type="date"
                    value={expiryDraft[t.id] || ""}
                    onChange={(e) => setExpiryDraft({ ...expiryDraft, [t.id]: e.target.value })}
                    className="rounded-xl h-9 text-sm"
                  />
                  <span className="text-xs text-slate-400 shrink-0">expiry</span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" className="rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold" onClick={() => setPlan(t, "pro")}>
                    <Crown className="h-3.5 w-3.5 mr-1" /> Activate Pro (1 Year)
                  </Button>
                  <Button size="sm" variant="outline" className="rounded-full" onClick={() => setPlan(t, "trial")}>
                    Set Trial
                  </Button>
                  <Button size="sm" variant={t.isActive ? "outline" : "default"} className="rounded-full" onClick={() => toggleActive(t)}>
                    {t.isActive ? "Deactivate" : "Reactivate"}
                  </Button>
                </div>
                {!t.isActive && <p className="text-xs font-semibold text-red-600 flex items-center gap-1"><X className="h-3 w-3" /> Tenant is deactivated</p>}
              </div>
            );
          })}
        </div>
      </SheetContent>
    </Sheet>
  );
}
