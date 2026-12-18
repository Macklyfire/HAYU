import { useEffect, useState } from "react";
import {
  ShieldCheck, RefreshCw, Crown, Clock, Building2, X, AlertTriangle,
  Mail, Phone, Banknote, Landmark, BadgeCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllProfiles } from "./proStore";
import { DailyCronCard } from "./DailyCronCard";
import { SystemHealthCard } from "./SystemHealthCard";
import type { ContractorProfile, PlanType, SubscriptionStatus } from "./proTypes";
import { planStatus } from "./proTypes";
import { useUiLang } from "./i18n";
import {
  computeExpiryItems, buildReminderMessage, buildReminderSubject,
  whatsappUrl, smsUrl, mailtoUrl, statusBadgeClass, statusLabel, normalizeNepaliPhone,
} from "./expiryReminders";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  className?: string;
}

export function ProAdminDrawer({ open, onOpenChange, className }: Props) {
  const lang = useUiLang();
  const np = lang === "np";
  const [tenants, setTenants] = useState<ContractorProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [expiryDraft, setExpiryDraft] = useState<Record<string, string>>({});
  const [statusDraft, setStatusDraft] = useState<Record<string, SubscriptionStatus>>({});

  const load = async () => {
    setLoading(true);
    try {
      const rows = await fetchAllProfiles();
      setTenants(rows);
      const drafts: Record<string, string> = {};
      const statuses: Record<string, SubscriptionStatus> = {};
      rows.forEach((r) => {
        drafts[r.id] = r.subscriptionExpiresAt ? r.subscriptionExpiresAt.slice(0, 10) : "";
        statuses[r.id] = r.subscriptionStatus;
      });
      setExpiryDraft(drafts);
      setStatusDraft(statuses);
    } catch {
      toast.error(np ? "कम्पनीहरू लोड गर्न सकिएन।" : "Could not load tenants.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) load();
  }, [open]);

  const addDays = (days: number) => new Date(Date.now() + days * 86400000).toISOString();

  const setPlan = async (tenant: ContractorProfile, plan: PlanType) => {
    // Trial clears the expiry (open-ended); paid plans use the admin-chosen
    // expiry date when set, otherwise +365 days from now.
    const expires = plan === "trial"
      ? null
      : (expiryDraft[tenant.id] ? new Date(expiryDraft[tenant.id] + "T00:00:00").toISOString() : addDays(365));
    const status: SubscriptionStatus = "active";
    const { error } = await supabase
      .from("contractor_profiles")
      .update({
        plan,
        subscription_status: status,
        subscription_expires_at: expires,
        plan_expires_at: expires,
        updated_at: new Date().toISOString(),
      })
      .eq("id", tenant.id);
    if (error) {
      toast.error(np ? "प्लान अपडेट गर्न असफल।" : "Failed to update plan.");
      return;
    }
    const planLabel = plan === "annual_pro" ? "Annual Pro Plan" : plan === "pro" ? "Pro Plan" : plan === "basic" ? "Basic Plan" : "Trial";
    toast.success(`${tenant.firmNameEn || tenant.email} → ${planLabel}`);
    load();
  };

  const extendSubscription = async (tenant: ContractorProfile, days: number) => {
    const base = tenant.subscriptionExpiresAt || tenant.planExpiresAt || new Date().toISOString();
    const current = new Date(base).getTime() > Date.now() ? new Date(base) : new Date();
    const newExpires = new Date(current.getTime() + days * 86400000).toISOString();
    const { error } = await supabase
      .from("contractor_profiles")
      .update({
        subscription_expires_at: newExpires,
        plan_expires_at: newExpires,
        subscription_status: "active",
        updated_at: new Date().toISOString(),
      })
      .eq("id", tenant.id);
    if (error) {
      toast.error(np ? "सदस्यता बढाउन असफल।" : "Failed to extend subscription.");
      return;
    }
    toast.success(np ? `${tenant.firmNameEn || tenant.email} को सदस्यता ${days} दिन बढाइयो` : `${tenant.firmNameEn || tenant.email} extended by ${days} day(s)`);
    load();
  };

  const toggleActive = async (tenant: ContractorProfile) => {
    const { error } = await supabase
      .from("contractor_profiles")
      .update({ is_active: !tenant.isActive, updated_at: new Date().toISOString() })
      .eq("id", tenant.id);
    if (error) {
      toast.error(np ? "स्थिति अपडेट गर्न असफल।" : "Failed to update status.");
      return;
    }
    toast.success(tenant.isActive ? (np ? "कम्पनी निष्क्रिय गरियो।" : "Tenant deactivated.") : (np ? "कम्पनी पुनः सक्रिय गरियो।" : "Tenant reactivated."));
    load();
  };

  const setSuspended = async (tenant: ContractorProfile, suspended: boolean) => {
    const { error } = await supabase
      .from("contractor_profiles")
      .update({ subscription_status: suspended ? "suspended" : "active", updated_at: new Date().toISOString() })
      .eq("id", tenant.id);
    if (error) {
      toast.error(np ? "सदस्यता स्थिति अपडेट गर्न असफल।" : "Failed to update subscription status.");
      return;
    }
    toast.success(np ? `${tenant.firmNameEn || tenant.email} ${suspended ? "निलम्बन गरियो" : "पुनः सक्रिय गरियो"}` : `${tenant.firmNameEn || tenant.email} ${suspended ? "suspended" : "reactivated"}`);
    load();
  };

  /** 1-click Approve / Revoke (is_approved) — controls workspace access. */
  const toggleApproval = async (tenant: ContractorProfile) => {
    const next = !tenant.isApproved;
    const { error } = await supabase
      .from("contractor_profiles")
      .update({ is_approved: next, updated_at: new Date().toISOString() })
      .eq("id", tenant.id);
    if (error) {
      toast.error(np ? "स्वीकृति अपडेट गर्न असफल।" : "Failed to update approval.");
      return;
    }
    toast.success(
      next
        ? (np ? `${tenant.firmNameEn || tenant.email} स्वीकृत भयो ✓` : `${tenant.firmNameEn || tenant.email} approved ✓`)
        : (np ? `${tenant.firmNameEn || tenant.email} को स्वीकृति फिर्ता गरियो` : `${tenant.firmNameEn || tenant.email} approval revoked`),
    );
    load();
  };

  /** Persist the admin-edited expiry date + status dropdown in one click. */
  const applyExpiryAndStatus = async (tenant: ContractorProfile) => {
    const draftDate = expiryDraft[tenant.id];
    const draftStatus = statusDraft[tenant.id] || tenant.subscriptionStatus;
    const patch: Record<string, unknown> = {
      subscription_status: draftStatus,
      updated_at: new Date().toISOString(),
    };
    if (draftDate) {
      const iso = new Date(draftDate + "T00:00:00").toISOString();
      patch.subscription_expires_at = iso;
      patch.plan_expires_at = iso;
    }
    const { error } = await supabase
      .from("contractor_profiles")
      .update(patch)
      .eq("id", tenant.id);
    if (error) {
      toast.error(np ? "म्याद/स्थिति सेभ गर्न असफल।" : "Failed to save expiry/status.");
      return;
    }
    toast.success(np ? `${tenant.firmNameEn || tenant.email} — म्याद र स्थिति सेभ भयो` : `${tenant.firmNameEn || tenant.email} — expiry & status saved`);
    load();
  };

  const planLabel = (p: PlanType) => p === "annual_pro" ? "Annual Pro" : p === "pro" ? "Pro" : p === "basic" ? "Basic" : "Trial";

  const recordReminder = async (tenant: ContractorProfile, channel: string) => {
    const now = new Date().toISOString();
    setTenants((prev) => prev.map((x) => (x.id === tenant.id ? { ...x, lastRemindedAt: now, lastReminderChannel: channel } : x)));
    try {
      await supabase.from("contractor_profiles").update({ last_reminded_at: now, last_reminder_channel: channel, updated_at: now }).eq("id", tenant.id);
    } catch { /* local state already updated */ }
    toast.success(np ? `${tenant.firmNameEn || tenant.email} लाई ${channel} रिमाइन्डर पठाइयो भनेर रेकर्ड भयो` : `Reminder via ${channel} recorded for ${tenant.firmNameEn || tenant.email}`);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className={cn("w-full sm:max-w-2xl overflow-y-auto", className)}>
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#0B1F3A]" /> {np ? "Super Admin — SaaS कम्पनीहरू" : "Super Admin — SaaS Tenants"}
          </SheetTitle>
          <SheetDescription>
            {np ? "प्लेटफर्म मालिकका लागि मात्र। ठेकेदार कम्पनीहरू, PAN/VAT अनुपालन, सदस्यता र खाता स्थिति मिलाउनुहोस्।" : "Platform owner only. Manage contractor companies, PAN/VAT compliance, subscriptions and account status."}
          </SheetDescription>
        </SheetHeader>

        <SystemHealthCard np={np} />

        <div className="mt-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-600">{np ? `${tenants.length} दर्ता भएका ठेकेदार` : `${tenants.length} registered contractor(s)`}</span>
            <Button size="sm" variant="outline" className="rounded-full" onClick={load} disabled={loading}>
              <RefreshCw className={loading ? "h-3.5 w-3.5 animate-spin mr-1.5" : "h-3.5 w-3.5 mr-1.5"} /> {np ? "रिफ्रेस" : "Refresh"}
            </Button>
          </div>

          <DailyCronCard tenants={tenants} onAfterRun={load} />

          {tenants.length === 0 && !loading && (
            <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
              {np ? "अहिलेसम्म कुनै ठेकेदार कम्पनी दर्ता भएको छैन। Demo Sandbox प्रयोगकर्ताहरू आफ्नो उपकरणमा स्थानीय रूपमा सेभ हुन्छन्।" : "No contractor tenants registered yet. Demo Sandbox users are stored locally on their device."}
            </div>
          )}

          {tenants.map((t) => {
            const st = planStatus(t);
            const expired = st.expired;
            const suspended = st.suspended;
            return (
              <div key={t.id} className="rounded-2xl border border-slate-700 p-4 space-y-3 bg-[#1e293b] shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-100 flex items-center gap-1.5 truncate">
                      <Building2 className="h-4 w-4 shrink-0" /> {t.firmNameEn || (np ? "नाम नभएको कम्पनी" : "Unnamed Company")}
                    </p>
                    <p className="text-xs text-slate-400 truncate">{t.email} · Class {t.licenseClass} · PAN {t.panVatNo || "—"}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {st.planLabel} · {st.label} · {t.subscriptionStatus === "suspended" ? <span className="text-red-600 font-bold"><AlertTriangle className="h-3 w-3 mr-1 inline" /> {np ? "निलम्बित" : "SUSPENDED"}</span> : t.isActive ? (np ? "सक्रिय" : "Active") : <span className="text-red-600">{np ? "निष्क्रिय" : "Inactive"}</span>}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {t.lastAutoRemindedOn ? (np ? `स्वचालित इमेल अन्तिम पटक पठाइयो: ${t.lastAutoRemindedOn}` : `Auto-email last sent: ${t.lastAutoRemindedOn}`) : (np ? "स्वचालित इमेल: कहिल्यै पठाइएको छैन" : "Auto-email: never sent")}
                    </p>
                    <p className="text-[11px] truncate">
                      {t.lastRemindedAt ? (
                        <span className="font-bold text-emerald-700">{np ? `✓ अन्तिम रिमाइन्डर: ${new Date(t.lastRemindedAt).toLocaleString()} (${t.lastReminderChannel || "manual"})` : `✓ Last reminded: ${new Date(t.lastRemindedAt).toLocaleString()} (${t.lastReminderChannel || "manual"})`}</span>
                      ) : (
                        <span className="text-slate-400">{np ? "म्यानुअल रिमाइन्डर: कहिल्यै पठाइएको छैन" : "Manual reminder: never sent"}</span>
                      )}
                    </p>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {computeExpiryItems(t).map((it) => (
                        <span key={it.kind} className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold", statusBadgeClass(it.status))}>
                          {it.kind === "license" ? (np ? "इजाजतपत्र" : "License") : it.kind === "tax" ? (np ? "कर" : "Tax") : it.kind === "audit" ? (np ? "अडिट" : "Audit") : (np ? "सदस्यता" : "Subscription")}
                          {` · ${statusLabel(it.status, np)}`}
                          {it.daysRemaining !== null ? ` · ${it.daysRemaining < 0 ? `${Math.abs(it.daysRemaining)}d overdue` : `${it.daysRemaining}d`}` : ""}
                          {it.expiryDate ? ` · ${it.expiryDate}` : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                  <Badge className={cn(
                    "rounded-full border-0 shrink-0",
                    t.plan === "annual_pro" || t.plan === "pro"
                      ? expired || suspended ? "bg-red-600 text-white" : "bg-amber-500 text-white"
                      : t.plan === "basic" ? "bg-blue-500 text-white" : "bg-slate-200 text-slate-700"
                  )}>
                    {t.plan === "annual_pro" ? <><Crown className="h-3 w-3 mr-1" />ANNUAL PRO</> : t.plan === "pro" ? <><Crown className="h-3 w-3 mr-1" />PRO</> : t.plan === "basic" ? "BASIC" : "TRIAL"}
                    {expired ? (np ? " म्याद सकियो" : " EXPIRED") : ""}
                    {suspended ? (np ? " निलम्बित" : " SUSPENDED") : ""}
                  </Badge>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-slate-600">{np ? "सदस्यता म्याद" : "Subscription Expiry"}</Label>
                    <Input
                      type="date"
                      value={expiryDraft[t.id] || ""}
                      onChange={(e) => setExpiryDraft({ ...expiryDraft, [t.id]: e.target.value })}
                      className="rounded-xl h-9 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-slate-600">{np ? "स्थिति" : "Status"}</Label>
                    <select
                      value={statusDraft[t.id] || t.subscriptionStatus}
                      onChange={(e) => setStatusDraft({ ...statusDraft, [t.id]: e.target.value as SubscriptionStatus })}
                      className="rounded-xl h-9 text-sm border border-slate-200 bg-white px-3"
                    >
                      <option value="active">{np ? "सक्रिय" : "Active"}</option>
                      <option value="expired">{np ? "म्याद सकियो" : "Expired"}</option>
                      <option value="suspended">{np ? "निलम्बित" : "Suspended"}</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" className="rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold" onClick={() => setPlan(t, "annual_pro")}>
                    <Crown className="h-3.5 w-3.5 mr-1" /> {np ? "Annual Pro (१ वर्ष)" : "Annual Pro (1 Year)"}
                  </Button>
                  <Button size="sm" className="rounded-full bg-blue-500 hover:bg-blue-600 text-white font-bold" onClick={() => setPlan(t, "basic")}>
                    <Landmark className="h-3.5 w-3.5 mr-1" /> {np ? "Basic Plan" : "Basic Plan"}
                  </Button>
                  <Button size="sm" variant="outline" className="rounded-full" onClick={() => setPlan(t, "trial")}>
                    {np ? "Trial दिनुहोस्" : "Set Trial"}
                  </Button>
                  <Button size="sm" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold" onClick={() => extendSubscription(t, 365)}>
                    <Clock className="h-3.5 w-3.5 mr-1" /> {np ? "+१ वर्ष" : "+1 Year"}
                  </Button>
                  <Button size="sm" className="rounded-full bg-emerald-500 hover:bg-emerald-600 text-white font-bold" onClick={() => extendSubscription(t, 30)}>
                    <Clock className="h-3.5 w-3.5 mr-1" /> {np ? "+३० दिन" : "+30 Days"}
                  </Button>
                  <Button size="sm" variant={t.isActive ? "outline" : "default"} className="rounded-full" onClick={() => toggleActive(t)}>
                    {t.isActive ? (np ? "निष्क्रिय गर्नुहोस्" : "Deactivate") : (np ? "पुनः सक्रिय गर्नुहोस्" : "Reactivate")}
                  </Button>
                  <Button size="sm" variant={suspended ? "default" : "outline"} className="rounded-full text-red-600 border-red-200 hover:bg-red-50" onClick={() => setSuspended(t, !suspended)}>
                    {suspended ? (np ? "निलम्बन हटाउनुहोस्" : "Unsuspend") : (np ? "निलम्बन गर्नुहोस्" : "Suspend")}
                  </Button>
                  <Button size="sm" className="rounded-full bg-[#0B1F3A] hover:bg-[#12305c] text-white font-bold" onClick={() => applyExpiryAndStatus(t)}>
                    {np ? "म्याद र स्थिति सेभ गर्नुहोस्" : "Save Expiry & Status"}
                  </Button>
                  {/* is_approved toggle for Super Admin */}
                  <Button
                    size="sm"
                    className={t.is_approved ? "rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold" : "rounded-full bg-emerald-300 hover:bg-emerald-400 text-emerald-900 font-bold"}
                    onClick={() => toggleApproval(t)}
                  >
                    <BadgeCheck className="h-3.5 w-3.5 mr-1" />
                    {t.is_approved ? (np ? "स्वीकृतिको हटाउनुहोस्" : "Revoke Approval") : (np ? "स्वीकृति दिनुहोस्" : "Approve")}
                  </Button>
                </div>

                {/* 1-click expiry reminders — WhatsApp / SMS / Email */}
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2">
                  <p className="text-xs font-extrabold text-emerald-900">
                    {np ? "१-क्लिक म्याद रिमाइन्डर — ठेकेदारलाई सूचित गर्नुहोस्" : "1-Click Expiry Reminder — notify contractor"}
                  </p>
                  <p className="text-[11px] text-emerald-800 break-words">
                    {t.phone ? `${np ? "फोन" : "Phone"}: ${t.phone} → ${normalizeNepaliPhone(t.phone)}` : (np ? "फोन छैन — WhatsApp/SMS उपलब्ध छैन" : "No phone — WhatsApp/SMS unavailable")}
                    {` · ${t.emailContact || t.email}`}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <a href={whatsappUrl(t.phone, buildReminderMessage(t))} target="_blank" rel="noreferrer" onClick={() => recordReminder(t, "whatsapp")}>
                      <Button size="sm" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-8 text-[11px]">
                        💬 WhatsApp
                      </Button>
                    </a>
                    <a href={smsUrl(t.phone, buildReminderMessage(t))} onClick={() => recordReminder(t, "sms")}>
                      <Button size="sm" variant="outline" className="rounded-full bg-emerald-900/50 border border-emerald-600 text-emerald-300 font-bold h-8 text-[11px] hover:bg-emerald-900/60">
                        📱 SMS
                      </Button>
                    </a>
                    <a href={mailtoUrl(t.emailContact || t.email, buildReminderSubject(t), buildReminderMessage(t))} onClick={() => recordReminder(t, "email")}>
                      <Button size="sm" variant="outline" className="rounded-full bg-emerald-900/50 border border-emerald-600 text-emerald-300 font-bold h-8 text-[11px] hover:bg-emerald-900/60">
                        ✉️ Email
                      </Button>
                    </a>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full bg-emerald-900/50 border border-emerald-600 text-emerald-300 font-bold h-8 text-[11px] hover:bg-emerald-900/60"
                      onClick={async () => {
                        try { await navigator.clipboard.writeText(buildReminderMessage(t)); toast.success(np ? "सन्देश कपी भयो 📋" : "Message copied 📋"); recordReminder(t, "copy"); } catch { toast.error(np ? "कपी गर्न सकिएन" : "Copy failed"); }
                      }}
                    >
                      📋 Copy
                    </Button>
                      <Button size="sm" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-8 text-[11px]">
                        💬 WhatsApp
                      </Button>
                    </a>
                    <a href={smsUrl(t.phone, buildReminderMessage(t))} onClick={() => recordReminder(t, "sms")}>
                      <Button size="sm" variant="outline" className="rounded-full bg-white font-bold h-8 text-[11px] border-emerald-300 text-emerald-700 hover:bg-emerald-50">
                        📱 SMS
                      </Button>
                    </a>
                    <a href={mailtoUrl(t.emailContact || t.email, buildReminderSubject(t), buildReminderMessage(t))} onClick={() => recordReminder(t, "email")}>
                      <Button size="sm" variant="outline" className="rounded-full bg-white font-bold h-8 text-[11px] border-emerald-300 text-emerald-700 hover:bg-emerald-50">
                        ✉️ Email
                      </Button>
                    </a>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full bg-white font-bold h-8 text-[11px] border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                      onClick={async () => {
                        try { await navigator.clipboard.writeText(buildReminderMessage(t)); toast.success(np ? "सन्देश कपी भयो 📋" : "Message copied 📋"); recordReminder(t, "copy"); } catch { toast.error(np ? "कपी गर्न सकिएन" : "Copy failed"); }
                      }}
                    >
                      📋 Copy
                    </Button>
                  </div>
                </div>
                {!t.isActive && <p className="text-xs font-semibold text-red-600 flex items-center gap-1"><X className="h-3 w-3" /> {np ? "कम्पनी निष्क्रिय छ" : "Tenant is deactivated"}</p>}
                {suspended && <p className="text-xs font-semibold text-red-600 flex items-center gap-1"><AlertTriangle className="h-3 w-3 mr-1" /> {np ? "सदस्यता निलम्बित — प्रिन्ट/निर्यात बन्द छ" : "Subscription suspended — print/export locked"}</p>}
              </div>
            );
          })}
        </div>
      </SheetContent>
    </Sheet>
  );
}
