import type { ContractorProfile } from "./proTypes";

/**
 * Document & Subscription Expiry Reminder System — pure engine.
 * Computes exact remaining days + status for license, tax, audit, subscription.
 * Statuses: valid | expiring_soon (<=30d) | expired (<0d) | missing
 */

export type ExpiryStatus = "valid" | "expiring_soon" | "expired" | "missing";
export type ExpiryKind = "license" | "tax" | "audit" | "subscription";

export interface ExpiryItem {
  kind: ExpiryKind;
  labelEn: string;
  labelNp: string;
  expiryDate: string | null; // YYYY-MM-DD or null
  daysRemaining: number | null;
  status: ExpiryStatus;
  detail: string;
}

export function daysRemainingFrom(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const raw = String(dateStr).slice(0, 10);
  const t = new Date(`${raw}T00:00:00`).getTime();
  if (Number.isNaN(t)) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((t - now.getTime()) / 86400000);
}

export function statusFromDays(days: number | null, hasDate: boolean): ExpiryStatus {
  if (!hasDate || days === null) return "missing";
  if (days < 0) return "expired";
  if (days <= 30) return "expiring_soon";
  return "valid";
}

/** Current BS fiscal year approx: AD month >= mid-July => BS year starting that year+57 */
function currentBsFyStart(): number {
  const now = new Date();
  // BS new year ~ mid April; FY starts Shrawan (~mid July). Use AD year+57 for Jul-Dec, +56 for Jan-Jun approx.
  return now.getMonth() >= 6 ? now.getFullYear() + 57 : now.getFullYear() + 56;
}

function parseFyStart(fy: string): number | null {
  const m = String(fy || "").match(/(\d{4})/);
  return m ? parseInt(m[1], 10) : null;
}

export function computeExpiryItems(p: ContractorProfile): ExpiryItem[] {
  const items: ExpiryItem[] = [];

  // 1. Business License
  {
    const date = p.licenseExpiryDate || null;
    const days = daysRemainingFrom(date);
    let status = statusFromDays(days, !!date);
    if (!date && !p.licenseRenewalFy) status = "missing";
    if (p.licenseRenewalStatus === "Expired" && status !== "expired") {
      // explicit expired flag wins even if date missing/future
      status = "expired";
    }
    items.push({
      kind: "license",
      labelEn: "Business License Renewal",
      labelNp: "व्यवसाय इजाजतपत्र नवीकरण",
      expiryDate: date,
      daysRemaining: days,
      status,
      detail: p.licenseRenewalFy ? `FY ${p.licenseRenewalFy} · ${p.licenseRenewalStatus}` : "Not set",
    });
  }

  // 2. Tax Clearance / IRD Extension (Poush-end deadline)
  {
    const date = p.taxExpiryDate || null;
    const days = daysRemainingFrom(date);
    const isExt = p.taxEvidenceType === "IRD Time Extension (म्याद थप)";
    let status = statusFromDays(days, !!date);
    if (!date && !p.taxClearanceFy) status = "missing";
    items.push({
      kind: "tax",
      labelEn: isExt ? "Tax Clearance / IRD Time Extension (म्याद थप)" : "Tax Clearance Certificate",
      labelNp: isExt ? "कर चुक्ता / IRD म्याद थप (पौष मसान्त)" : "कर चुक्ता प्रमाणपत्र",
      expiryDate: date,
      daysRemaining: days,
      status,
      detail: `${p.taxEvidenceType}${p.taxClearanceFy ? ` · FY ${p.taxClearanceFy}` : ""}`,
    });
  }

  // 3. Audited Financial Statements (FY currency check)
  {
    const fyStart = parseFyStart(p.auditFy);
    const curStart = currentBsFyStart();
    let status: ExpiryStatus;
    let days: number | null = null;
    if (!p.auditFy) {
      status = "missing";
    } else if (p.auditStatus === "Pending Audit") {
      status = "expiring_soon";
    } else if (fyStart === null) {
      status = "missing";
    } else if (fyStart >= curStart - 1) {
      // Latest FY or previous FY audited = current enough
      status = "valid";
      days = 365;
    } else if (fyStart === curStart - 2) {
      status = "expiring_soon";
      days = 30;
    } else {
      status = "expired";
      days = -30;
    }
    // If audit doc missing, downgrade valid -> expiring_soon so it surfaces
    if (status === "valid" && !p.auditDoc) status = "expiring_soon";
    items.push({
      kind: "audit",
      labelEn: "Audited Financial Statements",
      labelNp: "अडिट गरिएको आर्थिक विवरण",
      expiryDate: null,
      daysRemaining: days,
      status,
      detail: p.auditFy ? `FY ${p.auditFy} · ${p.auditStatus}` : "Not set",
    });
  }

  // 4. SaaS Subscription
  {
    const raw = p.subscriptionExpiresAt || p.planExpiresAt || null;
    const date = raw ? String(raw).slice(0, 10) : null;
    const days = daysRemainingFrom(date);
    let status = statusFromDays(days, !!date);
    if (!date) status = "valid"; // open trial / legacy never expires
    if (p.subscriptionStatus === "suspended") status = "expired";
    items.push({
      kind: "subscription",
      labelEn: "Thekka Sathi Pro Subscription",
      labelNp: "ठेक्का साथी Pro सदस्यता",
      expiryDate: date,
      daysRemaining: days,
      status,
      detail: `${p.plan}${date ? ` · ${date}` : ""}`,
    });
  }

  return items;
}

export function urgentExpiryItems(p: ContractorProfile): ExpiryItem[] {
  return computeExpiryItems(p).filter((i) => i.status === "expiring_soon" || i.status === "expired");
}

export function expiryHealth(p: ContractorProfile): { items: ExpiryItem[]; worst: ExpiryStatus; urgentCount: number } {
  const items = computeExpiryItems(p);
  const urgent = items.filter((i) => i.status === "expiring_soon" || i.status === "expired");
  let worst: ExpiryStatus = "valid";
  if (items.some((i) => i.status === "expired")) worst = "expired";
  else if (urgent.length) worst = "expiring_soon";
  else if (items.some((i) => i.status === "missing")) worst = "missing";
  return { items, worst, urgentCount: urgent.length };
}

/** Nepali (Devanagari digits) alert line for one item. */
export function nepaliAlertLine(item: ExpiryItem): string {
  const d = item.daysRemaining;
  if (item.status === "expired") {
    if (d !== null && d < 0) return `⚠️ सावधान: तपाईंको ${item.labelNp}को म्याद ${Math.abs(d)} दिनअघि सकिएको छ${item.expiryDate ? ` (${item.expiryDate})` : ""} — तुरुन्त नवीकरण गर्नुहोस्।`;
    return `⚠️ सावधान: तपाईंको ${item.labelNp}को म्याद सकिएको छ — तुरुन्त नवीकरण गर्नुहोस्।`;
  }
  if (item.status === "expiring_soon") {
    if (d !== null) return `⚠️ सावधान: तपाईंको ${item.labelNp}को म्याद सकिन ${d} दिन मात्र बाँकी छ${item.expiryDate ? ` (${item.expiryDate})` : ""}।`;
    return `⚠️ सावधान: तपाईंको ${item.labelNp}मा ध्यान दिनुहोस् — ${item.detail}।`;
  }
  if (item.status === "missing") return `⚠️ सावधान: तपाईंको ${item.labelNp}को विवरण भल्टमा छैन — कृपया भर्नुहोस्।`;
  return `✅ तपाईंको ${item.labelNp} मान्य छ${d !== null ? ` — ${d} दिन बाँकी` : ""}।`;
}

/** Normalize Nepali phone: strip spaces/dashes, prepend 977 if 10 digits starting 98/97. */
export function normalizeNepaliPhone(raw: string | null | undefined): string {
  if (!raw) return "";
  let digits = String(raw).replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  digits = digits.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10 && (digits.startsWith("98") || digits.startsWith("97"))) return `977${digits}`;
  if (digits.length === 12 && digits.startsWith("977")) return digits;
  if (digits.length === 11 && digits.startsWith("0")) return `977${digits.slice(1)}`;
  return digits;
}

export function firmDisplayName(p: ContractorProfile): string {
  return (p.firmNameEn || p.firmNameNp || p.email || "तपाईंको फर्म").trim();
}

export function buildReminderMessage(p: ContractorProfile, items?: ExpiryItem[]): string {
  const list = items && items.length ? items : urgentExpiryItems(p);
  const firm = firmDisplayName(p);
  const lines: string[] = [];
  lines.push(`नमस्ते ${firm},`);
  lines.push(`यो ठेक्का साथी Pro बाट म्याद सम्झाउने सन्देश हो।`);
  lines.push(``);
  if (list.length === 0) {
    lines.push(`तपाईंका सबै कागजातहरू हाल मान्य छन्। धन्यवाद!`);
  } else {
    lines.push(`तलका कागजात/सदस्यताको म्याद नजिकिँदैछ वा सकिएको छ:`);
    list.forEach((it) => {
      const when = it.expiryDate ? `म्याद: ${it.expiryDate}` : it.detail;
      const remain = it.daysRemaining !== null ? (it.daysRemaining < 0 ? ` (${Math.abs(it.daysRemaining)} दिनअघि सकियो)` : ` (${it.daysRemaining} दिन बाँकी)`) : "";
      lines.push(`• ${it.labelNp} (${it.labelEn}) — ${when}${remain}`);
    });
    lines.push(``);
    lines.push(`कृपया समयमै नवीकरण गरी भल्टमा PDF अपलोड गर्नुहोस् ताकि e-GP बोलपत्रमा Non-Responsive नहोस्।`);
  }
  lines.push(``);
  lines.push(`— ठेक्का साथी Pro`);
  lines.push(`Dear ${firm}, this is an expiry reminder from Thekka Sathi Pro. Please renew the document(s) above on time and upload the PDF in your Vault.`);
  return lines.join("\n");
}

export function buildReminderSubject(p: ContractorProfile): string {
  const firm = firmDisplayName(p);
  return `⏰ म्याद सम्झाउने सूचना — ${firm} | Expiry Reminder`;
}

export function whatsappUrl(phoneRaw: string, message: string): string {
  const phone = normalizeNepaliPhone(phoneRaw);
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function smsUrl(phoneRaw: string, message: string): string {
  const phone = normalizeNepaliPhone(phoneRaw);
  return `sms:+${phone}?body=${encodeURIComponent(message)}`;
}

export function mailtoUrl(email: string, subject: string, message: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
}

export function statusBadgeClass(status: ExpiryStatus): string {
  if (status === "expired") return "bg-red-600 text-white";
  if (status === "expiring_soon") return "bg-amber-500 text-white";
  if (status === "missing") return "bg-slate-200 text-slate-700";
  return "bg-emerald-600 text-white";
}

export function statusLabel(status: ExpiryStatus, np: boolean): string {
  if (status === "expired") return np ? "म्याद सकियो" : "Expired";
  if (status === "expiring_soon") return np ? "सकिन लाग्यो" : "Expiring soon";
  if (status === "missing") return np ? "छैन" : "Missing";
  return np ? "मान्य" : "Valid";
}
