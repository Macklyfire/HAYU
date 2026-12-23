import { useState } from "react";
import { CalendarClock, CheckCircle2, Loader2, Mail, Play, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { ContractorProfile } from "./proTypes";
import { useUiLang } from "./i18n";

interface CronRunResult {
  success?: boolean;
  checked?: number;
  reminded?: number;
  details?: unknown[];
  warnings?: string[];
  error?: string;
}

interface Props {
  tenants: ContractorProfile[];
  onAfterRun: () => void;
}

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const t = new Date(`${dateStr.slice(0, 10)}T00:00:00`).getTime();
  if (Number.isNaN(t)) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((t - now.getTime()) / 86400000);
}

function nextTriggerLabel(t: ContractorProfile, np: boolean): string {
  const candidates: { label: string; labelNp: string; date: string | null }[] = [
    { label: "License", labelNp: "इजाजतपत्र", date: t.licenseExpiryDate || null },
    { label: "Tax", labelNp: "कर", date: t.taxExpiryDate || null },
    { label: "Plan", labelNp: "प्लान", date: t.planExpiresAt || t.subscriptionExpiresAt },
  ];
  const triggerDays = [30, 15, 7, 3, 1, 0];
  for (const c of candidates) {
    const days = daysUntil(c.date);
    if (days === null) continue;
    const lbl = np ? c.labelNp : c.label;
    if (days < 0 && days >= -7) return np ? `${lbl} ${Math.abs(days)} दिनअघि सकियो` : `${c.label} expired ${Math.abs(days)}d ago`;
    if (triggerDays.includes(days)) return np ? `${lbl} आज ट्रिगर हुन्छ (${days} दिन)` : `${c.label} triggers today (${days}d)`;
  }
  return np ? "आज कुनै ट्रिगर छैन" : "No trigger today";
}

/**
 * Super Admin control card for the automated daily expiry-email cron.
 * Schedule: GitHub Actions `15 2 * * *` UTC = 08:00 NPT daily.
 * Manual runs invoke the `daily-expiry-reminders` Edge Function directly.
 */
export function DailyCronCard({ tenants, onAfterRun }: Props) {
  const lang = useUiLang();
  const np = lang === "np";
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<CronRunResult | null>(null);
  const [resultError, setResultError] = useState<string | null>(null);

  const remindedCount = tenants.filter((t) => !!t.lastAutoRemindedOn).length;
  const triggerTodayCount = tenants.filter((t) => nextTriggerLabel(t, np) !== (np ? "आज कुनै ट्रिगर छैन" : "No trigger today")).length;

  const runNow = async () => {
    setRunning(true);
    setResult(null);
    setResultError(null);
    try {
      const { data, error } = await supabase.functions.invoke("daily-expiry-reminders", { body: {} });
      if (error) {
        const message = error instanceof Error ? error.message : "Edge Function invocation failed.";
        setResultError(message);
        toast.error(np ? `Cron चलाउन असफल: ${message}` : `Cron run failed: ${message}`);
        return;
      }
      const payload = (data || {}) as CronRunResult;
      setResult(payload);
      if (payload.success === false) {
        const message = payload.error || "Cron returned success: false.";
        setResultError(message);
        toast.error(np ? `Cron चलाउन असफल: ${message}` : `Cron run failed: ${message}`);
      } else {
        toast.success(np ? `Cron पूरा भयो — जाँच ${payload.checked ?? 0}, सम्झाइयो ${payload.reminded ?? 0}` : `Cron complete — checked ${payload.checked ?? 0}, reminded ${payload.reminded ?? 0}`);
      }
      onAfterRun();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unexpected error while running cron.";
      setResultError(message);
      toast.error(np ? `Cron चलाउन असफल: ${message}` : `Cron run failed: ${message}`);
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-700 bg-[#1e293b] p-4 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-emerald-500">
                <CalendarClock className="h-4 w-4 shrink-0 text-emerald-500" />
                स्वचालित दैनिक इमेल Cron (Daily Auto-Email)
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
            {np ? "इजाजतपत्र · कर · सदस्यता म्याद सम्झाउने इमेल Resend बाट — ३० / १५ / ७ / ३ / १ / ० दिन र म्याद सकिएको ७ दिनसम्म ट्रिगर हुन्छ।" : "License · Tax · Subscription expiry reminders via Resend — trigger at 30 / 15 / 7 / 3 / 1 / 0 days and up to 7 days after expiry."}
          </p>
        </div>
        <Badge className="rounded-full border-0 bg-emerald-600 text-white shrink-0">
          <CheckCircle2 className="h-3 w-3 mr-1" />
          हरेक बिहान ८:०० बजे NPT स्वचालित जाँच
        </Badge>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-slate-800 border border-slate-700 px-2.5 py-1 font-bold text-slate-300">
                {np ? `${tenants.length} ठेकेदार हरेक दिन जाँच हुन्छ` : `${tenants.length} contractor(s) checked daily`}
              </span>
              <span className="rounded-full bg-slate-800 border border-slate-700 px-2.5 py-1 font-bold text-slate-300">
                {np ? `${remindedCount} लाई कहिल्यै स्वचालित सम्झाइयो` : `${remindedCount} ever auto-reminded`}
              </span>
              <span className="rounded-full bg-amber-900/50 border border-amber-600 px-2.5 py-1 font-bold text-amber-300">
                {np ? `${triggerTodayCount} आज ट्रिगर हुन्छ` : `${triggerTodayCount} trigger today`}
              </span>
              <span className="rounded-full bg-slate-800 border border-slate-700 px-2.5 py-1 font-mono text-[11px] text-slate-400">
                cron: 15 2 * * * UTC
              </span>
            </div>

      <div className="rounded-xl border border-slate-700 bg-[#1e293b] divide-y divide-slate-700 max-h-56 overflow-y-auto">
              {tenants.length === 0 ? (
                <p className="px-3 py-3 text-xs text-slate-400">{np ? "अहिलेसम्म कुनै ठेकेदार लोड भएको छैन।" : "No contractors loaded yet."}</p>
              ) : (
                tenants.map((t) => (
                  <div key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-xs">
                    <span className="font-bold text-slate-300 truncate max-w-[220px]" title={t.firmNameEn || t.email}>
                      {t.firmNameEn || t.email}
                    </span>
                    <span className="text-slate-500 truncate max-w-[200px]" title={t.email}>{t.email}</span>
                    <span className="ml-auto flex items-center gap-1.5 shrink-0">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      {t.lastAutoRemindedOn ? (
                        <span className="font-bold text-emerald-500">{np ? `अन्तिम पटक सम्झाइयो: ${t.lastAutoRemindedOn}` : `Last reminded: ${t.lastAutoRemindedOn}`}</span>
                      ) : (
                        <span className="font-medium text-slate-400">{np ? "कहिल्यै स्वचालित सम्झाइएको छैन" : "Never auto-reminded"}</span>
                      )}
                      <span className="text-slate-300">·</span>
                      <span className={nextTriggerLabel(t, np) === (np ? "आज कुनै ट्रिगर छैन" : "No trigger today") ? "text-slate-400" : "font-bold text-amber-500"}>
                        {nextTriggerLabel(t, np)}
                      </span>
                    </span>
                  </div>
                ))
              )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
                  type="button"
                  size="sm"
                  className="rounded-full bg-emerald-500 text-slate-950 font-bold border-emerald-400 shadow-sm hover:bg-emerald-600"
                  onClick={runNow}
                  disabled={running}
                >
          {running ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Play className="h-3.5 w-3.5 mr-1.5" />}
          {running ? (np ? "Cron चल्दैछ…" : "Running cron…") : (np ? "अहिले चलाउनुहोस् / Cron परीक्षण" : "Run Now / Test Cron")}
        </Button>
        <span className="text-[11px] text-slate-400">
                  {np ? <>Super Admin का रूपमा <span className="font-mono">daily-expiry-reminders</span> Edge Function चलाउँछ।</> : <>Invokes <span className="font-mono">daily-expiry-reminders</span> Edge Function as Super Admin.</>}
        </span>
      </div>

      {resultError && (
              <div className="rounded-xl border border-red-700 bg-red-900/30 px-3 py-2.5 text-xs text-red-300 flex items-start gap-2">
                <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="break-words">{resultError}</span>
              </div>
            )}

      {result && (
              <div className="rounded-xl border border-emerald-500 bg-emerald-900/50 px-3 py-2.5 text-xs text-emerald-300 space-y-1.5">
                <p className="flex items-center gap-1.5 font-bold text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  {np ? `Cron नतिजा — जाँच: ${result.checked ?? 0} · सम्झाइयो: ${result.reminded ?? 0} · विवरण: ${(result.details || []).length}` : `Cron result — checked: ${result.checked ?? 0} · reminded: ${result.reminded ?? 0} · details: ${(result.details || []).length}`}
                </p>
                {(result.warnings || []).map((w) => (
                  <p key={w} className="text-amber-500 break-words">{w}</p>
                ))}
                <pre className="max-h-44 overflow-auto rounded-lg bg-slate-900 border border-slate-700 p-2 text-[11px] leading-relaxed text-slate-400 whitespace-pre-wrap break-words">
                  {JSON.stringify(result, null, 2)}
                </pre>
              </div>
            )}
    </section>
  );
}
