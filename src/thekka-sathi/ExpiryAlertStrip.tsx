import { useState } from "react";
import { AlertTriangle, X, MessageCircle, Mail, Copy, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ContractorProfile } from "./proTypes";
import {
  computeExpiryItems, nepaliAlertLine, buildReminderMessage, buildReminderSubject,
  whatsappUrl, smsUrl, mailtoUrl, normalizeNepaliPhone,
} from "./expiryReminders";
import { useUiLang } from "./i18n";

interface Props {
  profile: ContractorProfile;
  onReminded?: (channel: string) => void;
  compact?: boolean;
}

/** Dismissible in-app expiry alert strip — shows when any item is expiring_soon or expired. */
export function ExpiryAlertStrip({ profile, onReminded, compact = false }: Props) {
  const lang = useUiLang();
  const np = lang === "np";
  const [dismissed, setDismissed] = useState(false);
  const items = computeExpiryItems(profile);
  const urgent = items.filter((i) => i.status === "expiring_soon" || i.status === "expired");
  if (dismissed || urgent.length === 0) return null;

  const hasExpired = urgent.some((i) => i.status === "expired");
  const message = buildReminderMessage(profile, urgent);
  const subject = buildReminderSubject(profile);
  const phone = profile.phone || "";
  const email = profile.emailContact || profile.email || "";
  const wa = whatsappUrl(phone, message);
  const sms = smsUrl(phone, message);
  const mail = mailtoUrl(email, subject, message);

  const copyMsg = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success(np ? "रिमाइन्डर सन्देश कपी भयो 📋" : "Reminder copied 📋");
      onReminded?.("copy");
    } catch {
      toast.error(np ? "कपी गर्न सकिएन" : "Copy failed");
    }
  };

  return (
    <div
      className={cn(
        "rounded-2xl px-4 py-3 shadow-sm border",
        hasExpired ? "bg-red-600 text-white border-red-700" : "bg-amber-500 text-white border-amber-600",
      )}
      role="alert"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0 space-y-1.5">
          {urgent.map((it) => (
            <p key={it.kind} className="text-sm font-bold leading-snug">
              {nepaliAlertLine(it)}
            </p>
          ))}
          {!compact && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              <a href={wa} target="_blank" rel="noreferrer" onClick={() => onReminded?.("whatsapp")}>
                <Button size="sm" className="rounded-full bg-emerald-900/50 border border-emerald-600 text-emerald-300 font-bold h-7 text-[11px] border-0">
                                  <MessageCircle className="h-3.5 w-3.5 mr-1" /> 💬 WhatsApp मा पठाउनुहोस्
                                </Button>
                              </a>
                              <a href={sms} onClick={() => onReminded?.("sms")}>
                                <Button size="sm" className="rounded-full bg-indigo-900/50 border border-indigo-600 text-indigo-300 font-bold h-7 text-[11px] border-0">
                                  <Smartphone className="h-3.5 w-3.5 mr-1" /> 📱 SMS
                                </Button>
                              </a>
                              <a href={mail} onClick={() => onReminded?.("email")}>
                                <Button size="sm" className="rounded-full bg-slate-900/50 border border-slate-600 text-slate-300 font-bold h-7 text-[11px] border-0">
                                  <Mail className="h-3.5 w-3.5 mr-1" /> ✉️ Email मा पठाउनुहोस्
                                </Button>
                              </a>
                              <Button size="sm" onClick={copyMsg} className="rounded-full bg-slate-800/50 border border-slate-700 text-white font-bold h-7 text-[11px] hover:bg-slate-900/60">
                                <Copy className="h-3.5 w-3.5 mr-1" /> 📋 सन्देश कपी गर्नुहोस् (Copy Reminder)
                              </Button>
              {phone && <span className="text-[11px] opacity-80 self-center">{`→ ${normalizeNepaliPhone(phone)}`}</span>}
            </div>
          )}
        </div>
        <button
                  type="button"
                  aria-label={np ? "बन्द गर्नुहोस्" : "Dismiss"}
                  onClick={() => setDismissed(true)}
                  className="shrink-0 rounded-full p-1 hover:bg-slate-800"
                >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/** Compact reminder action menu used in Dashboard tracker + Vault Step 2. */
export function ReminderActions({ profile, onReminded }: { profile: ContractorProfile; onReminded?: (channel: string) => void }) {
  const lang = useUiLang();
  const np = lang === "np";
  const urgent = computeExpiryItems(profile).filter((i) => i.status === "expiring_soon" || i.status === "expired" || i.status === "missing");
  const message = buildReminderMessage(profile, urgent.length ? urgent : undefined);
  const subject = buildReminderSubject(profile);
  const phone = profile.phone || "";
  const email = profile.emailContact || profile.email || "";
  const wa = whatsappUrl(phone, message);
  const sms = smsUrl(phone, message);
  const mail = mailtoUrl(email, subject, message);

  const copyMsg = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success(np ? "रिमाइन्डर सन्देश कपी भयो 📋" : "Reminder copied 📋");
      onReminded?.("copy");
    } catch {
      toast.error(np ? "कपी गर्न सकिएन" : "Copy failed");
    }
  };

  return (
    <div className="rounded-2xl border border-slate-700 bg-[#1e293b] p-3 space-y-2">
          <p className="text-xs font-extrabold text-slate-100">
            {np ? "रिमाइन्डर पठाउनुहोस् (Remind Accountant / Self)" : "Remind Accountant / Self"}
          </p>
          <p className="text-[11px] text-slate-300">
            {np ? "तपाईंको लेखापाल वा आफैंलाई WhatsApp / SMS / Email बाट म्याद सम्झाउनुहोस् — १ क्लिक।" : "Notify your accountant or yourself via WhatsApp / SMS / Email — 1 click."}
          </p>
          <div className="flex flex-wrap gap-1.5">
            <a href={wa} target="_blank" rel="noreferrer" onClick={() => onReminded?.("whatsapp")}>
              <Button size="sm" className="rounded-full bg-emerald-500 text-slate-950 font-bold border-emerald-400 shadow-sm hover:bg-emerald-600 h-7 text-[11px]">
                <MessageCircle className="h-3.5 w-3.5 mr-1" /> 💬 WhatsApp मा पठाउनुहोस्
              </Button>
            </a>
            <a href={sms} onClick={() => onReminded?.("sms")}>
              <Button size="sm" variant="default" className="rounded-full bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white font-bold h-7 text-[11px]">
                <Smartphone className="h-3.5 w-3.5 mr-1" /> 📱 SMS पठाउनुहोस्
              </Button>
            </a>
            <a href={mail} onClick={() => onReminded?.("email")}>
              <Button size="sm" variant="default" className="rounded-full bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white font-bold h-7 text-[11px]">
                <Mail className="h-3.5 w-3.5 mr-1" /> ✉️ Email मा पठाउनुहोस्
              </Button>
            </a>
            <Button size="sm" variant="default" onClick={copyMsg} className="rounded-full bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white font-bold h-7 text-[11px]">
              <Copy className="h-3.5 w-3.5 mr-1" /> 📋 सन्देश कपी गर्नुहोस् (Copy Reminder)
            </Button>
          </div>
          <p className="text-[11px] text-slate-400 break-words">
            {phone ? `${np ? "फोन" : "Phone"}: ${phone} → ${normalizeNepaliPhone(phone)}` : (np ? "फोन नम्बर भल्ट चरण १ मा भर्नुहोस् — WhatsApp/SMS का लागि।" : "Add phone in Vault Step 1 for WhatsApp/SMS.")}
            {email ? ` · ${email}` : ""}
      </p>
    </div>
  );
}
