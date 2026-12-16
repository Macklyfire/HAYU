// Automated daily expiry reminders for Thekka Sathi Pro contractors.
//
// Invoked by:
//   1. GitHub Actions daily cron  -> Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>
//   2. Super Admin dashboard      -> supabase.functions.invoke('daily-expiry-reminders')
//                                    signed in as sudiphayu@gmail.com
//
// Sends bilingual (Nepali + English) expiry emails via Resend for:
//   - Business license  (contractor_profiles.license_expiry_date)
//   - Tax clearance     (contractor_profiles.tax_expiry_date)
//   - Subscription plan (contractor_profiles.plan_expires_at)
// Trigger days remaining: 30, 15, 7, 3, 1, 0 — plus expired within the last 7 days.
// After a successful send, contractor_profiles.last_auto_reminded_on is set to today
// (prevents duplicate sends on same-day re-runs). If at least one reminder was sent,
// a Daily Admin Summary email is sent to sudiphayu@gmail.com.
//
// Required Edge Function secrets:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (auto-provided by Supabase)
//   RESEND_API_KEY, FROM_EMAIL (optional; defaults to onboarding@resend.dev sender)

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ADMIN_EMAIL = "sudiphayu@gmail.com";
const APP_URL = "https://sudiphayu.com.np/thekka-sathi";
const TRIGGER_DAYS = [30, 15, 7, 3, 1, 0];
const EXPIRED_WINDOW_DAYS = 7;
const PROFILE_COLUMNS =
  "id,user_id,email,firm_name_en,firm_name_np,phone,license_expiry_date,tax_expiry_date,plan_expires_at,last_auto_reminded_on";

interface ExpiryItem {
  key: "license" | "tax" | "subscription";
  labelEn: string;
  labelNp: string;
  expiryDate: string;
  daysRemaining: number;
  expired: boolean;
}

interface ContractorRow {
  id: string | null;
  user_id: string | null;
  email: string;
  firm_name_en: string;
  firm_name_np: string;
  phone: string;
  license_expiry_date: string | null;
  tax_expiry_date: string | null;
  plan_expires_at: string | null;
  last_auto_reminded_on: string | null;
}

interface ReminderDetail {
  user_id: string | null;
  email: string;
  firm_name_en: string;
  firm_name_np: string;
  phone: string;
  items: {
    key: string;
    label_en: string;
    label_np: string;
    expiry_date: string;
    days_remaining: number;
    expired: boolean;
  }[];
  status: "sent" | "failed" | "skipped";
  error?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Extract a YYYY-MM-DD date from a date/timestamp string, or null. */
function dateOnly(value: unknown): string | null {
  if (!value) return null;
  const s = String(value).trim();
  if (!s) return null;
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

function daysRemaining(expiryDate: string, today: string): number {
  const a = Date.parse(`${expiryDate}T00:00:00Z`);
  const b = Date.parse(`${today}T00:00:00Z`);
  return Math.round((a - b) / 86400000);
}

function isTriggerDay(days: number): boolean {
  if (days < 0) return days >= -EXPIRED_WINDOW_DAYS;
  return TRIGGER_DAYS.includes(days);
}

function remainingLabel(item: ExpiryItem): string {
  if (item.expired) {
    const ago = Math.abs(item.daysRemaining);
    return `${ago} दिन अगाडि सकियो · Expired ${ago} day(s) ago`;
  }
  if (item.daysRemaining === 0) return "आजै सकिन्छ · Expires today";
  return `${item.daysRemaining} दिन बाँकी · ${item.daysRemaining} day(s) left`;
}

async function sendViaResend(payload: { to: string; subject: string; html: string }): Promise<{ ok: boolean; error?: string }> {
  const apiKey = Deno.env.get("RESEND_API_KEY") || "";
  const from = Deno.env.get("FROM_EMAIL") || "Thekka Sathi Pro <onboarding@resend.dev>";
  if (!apiKey) return { ok: false, error: "RESEND_API_KEY is not configured" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [payload.to], subject: payload.subject, html: payload.html }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { ok: false, error: `Resend HTTP ${res.status}: ${text.slice(0, 300)}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function buildContractorEmailHtml(row: ContractorRow, items: ExpiryItem[]): string {
  const firmEn = escapeHtml(row.firm_name_en || "Valued Contractor");
  const firmNp = escapeHtml(row.firm_name_np || "");
  const firmLine = firmNp ? `${firmEn} · ${firmNp}` : firmEn;
  const rowsHtml = items
    .map((item) => {
      const tone = item.expired || item.daysRemaining <= 1 ? "#b91c1c" : item.daysRemaining <= 7 ? "#b45309" : "#0B1F3A";
      return `
        <tr>
          <td style="padding:12px 14px;border:1px solid #e2e8f0;border-radius:10px;">
            <div style="font-size:15px;font-weight:700;color:${tone};">${escapeHtml(item.labelNp)} · ${escapeHtml(item.labelEn)}</div>
            <div style="font-size:13px;color:#475569;margin-top:4px;">म्याद सकिने मिति / Expiry date: <strong>${escapeHtml(item.expiryDate)}</strong></div>
            <div style="font-size:13px;color:${tone};font-weight:700;margin-top:2px;">${escapeHtml(remainingLabel(item))}</div>
          </td>
        </tr>
        <tr><td style="height:8px;"></td></tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="ne">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:24px 16px;">
    <div style="background:#0B1F3A;border-radius:16px;padding:22px 24px;color:#ffffff;">
      <div style="font-size:20px;font-weight:800;">ठेक्का साथी Pro</div>
      <div style="font-size:13px;color:#cbd5e1;margin-top:4px;">म्याद सकिने सूचना · Expiry Reminder</div>
    </div>
    <div style="background:#ffffff;border-radius:16px;padding:24px;margin-top:14px;border:1px solid #e2e8f0;">
      <p style="font-size:15px;color:#0f172a;margin:0 0 6px;">नमस्ते / Hello, <strong>${firmLine}</strong></p>
      <p style="font-size:14px;line-height:1.6;color:#334155;margin:0 0 16px;">
        तपाईंको निम्न कागजात / सदस्यता म्याद सकिन लागेको वा सकिएको छ। कृपया समयमै नवीकरण गर्नुहोस् ताकि बोलपत्र (e-GP) पेश गर्दा अयोग्य नहुनुहोस्।<br />
        The following document(s) / subscription are expiring or have expired. Please renew on time so your bid is not rejected on e-GP.
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rowsHtml}</table>
      <div style="text-align:center;margin-top:18px;">
        <a href="${APP_URL}" style="display:inline-block;background:#f59e0b;color:#ffffff;font-size:15px;font-weight:800;text-decoration:none;padding:13px 26px;border-radius:999px;">
          ठेक्का साथी Pro खोल्नुहोस् · Open Thekka Sathi Pro
        </a>
      </div>
      <p style="font-size:12px;color:#94a3b8;text-align:center;margin:16px 0 0;">${APP_URL}</p>
    </div>
    <p style="font-size:12px;color:#94a3b8;text-align:center;margin-top:14px;">
      यो स्वचालित सूचना हो · This is an automated reminder from Thekka Sathi Pro.
    </p>
  </div>
</body>
</html>`;
}

function buildAdminSummaryHtml(sent: ReminderDetail[], today: string): string {
  const blocks = sent
    .map((d) => {
      const firm = escapeHtml(d.firm_name_en || d.firm_name_np || d.email);
      const firmNp = d.firm_name_np ? ` · ${escapeHtml(d.firm_name_np)}` : "";
      const itemLines = d.items
        .map((i) => `&nbsp;&nbsp;•&nbsp; ${escapeHtml(i.label_np)} / ${escapeHtml(i.label_en)} — ${escapeHtml(i.expiry_date)} (${i.days_remaining} दिन / day(s))`)
        .join("<br />");
      return `
        <div style="border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;margin-bottom:10px;">
          <div style="font-size:15px;font-weight:700;color:#0B1F3A;">${firm}${firmNp}</div>
          <div style="font-size:13px;color:#475569;margin-top:3px;">${escapeHtml(d.email)}${d.phone ? ` · ${escapeHtml(d.phone)}` : ""}</div>
          <div style="font-size:13px;color:#334155;margin-top:6px;line-height:1.6;">${itemLines}</div>
        </div>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="ne">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:24px 16px;">
    <div style="background:#0B1F3A;border-radius:16px;padding:22px 24px;color:#ffffff;">
      <div style="font-size:20px;font-weight:800;">📬 दैनिक स्वचालित इमेल सारांश</div>
      <div style="font-size:13px;color:#cbd5e1;margin-top:4px;">Daily Auto-Email Summary · ${escapeHtml(today)} · ${sent.length} contractor(s) reminded</div>
    </div>
    <div style="background:#ffffff;border-radius:16px;padding:24px;margin-top:14px;border:1px solid #e2e8f0;">
      <p style="font-size:14px;line-height:1.6;color:#334155;margin:0 0 16px;">
        आज निम्न ठेकेदारहरूलाई म्याद सकिने सूचना पठाइयो।<br />
        The following contractors were sent expiry reminders today:
      </p>
      ${blocks}
      <div style="text-align:center;margin-top:18px;">
        <a href="${APP_URL}" style="display:inline-block;background:#0B1F3A;color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:12px 24px;border-radius:999px;">
          Super Admin Dashboard खोल्नुहोस् · Open Dashboard
        </a>
      </div>
    </div>
    <p style="font-size:12px;color:#94a3b8;text-align:center;margin-top:14px;">
      ठेक्का साथी Pro · Daily Cron (08:00 NPT) · ${APP_URL}
    </p>
  </div>
</body>
</html>`;
}

/** GitHub Actions (service-role Bearer) or Super Admin user JWT are authorized. */
async function isAuthorized(req: Request, admin: any): Promise<boolean> {
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return false;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (serviceKey && token === serviceKey) return true;
  try {
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data?.user) return false;
    
    const email = (data.user.email || "").toLowerCase();
    if (email !== ADMIN_EMAIL) return false;
    
    // Verify the user has super_admin role in user_profiles table
    const { data: profile, error: profileError } = await admin
      .from("user_profiles")
      .select("role, is_active")
      .eq("id", data.user.id)
      .single();
    
    if (profileError || !profile) return false;
    return profile.role === "super_admin" && profile.is_active !== false;
  } catch {
    return false;
  }
}

/**
 * Candidate contractors: prefer the get_expiring_contractors() RPC (already
 * excludes profiles reminded today), enriched with profile id / Nepali firm
 * name / last_auto_reminded_on from contractor_profiles. Falls back to a
 * direct contractor_profiles query if the RPC is unavailable.
 */
async function fetchCandidates(admin: any, today: string): Promise<ContractorRow[]> {
  const rpcRes: any = await admin.rpc("get_expiring_contractors");
  if (!rpcRes.error && Array.isArray(rpcRes.data)) {
    const rpcRows = rpcRes.data as Record<string, unknown>[];
    if (rpcRows.length === 0) return [];

    const userIds = rpcRows.map((r) => r.user_id as string).filter(Boolean);
    const emails = rpcRows.map((r) => (r.email as string) || "").filter(Boolean);
    const byUserId = new Map<string, ContractorRow>();
    const byEmail = new Map<string, ContractorRow>();

    const absorb = (list: ContractorRow[]) => {
      for (const p of list) {
        if (p.user_id) byUserId.set(p.user_id, p);
        if (p.email) byEmail.set(p.email.toLowerCase(), p);
      }
    };
    if (userIds.length) {
      const q: any = await admin.from("contractor_profiles").select(PROFILE_COLUMNS).in("user_id", userIds);
      if (!q.error && Array.isArray(q.data)) absorb(q.data as ContractorRow[]);
    }
    const missingEmails = emails.filter((e) => !byEmail.has(e.toLowerCase()));
    if (missingEmails.length) {
      const q: any = await admin.from("contractor_profiles").select(PROFILE_COLUMNS).in("email", missingEmails);
      if (!q.error && Array.isArray(q.data)) absorb(q.data as ContractorRow[]);
    }

    return rpcRows.map((r) => {
      const uid = (r.user_id as string) || null;
      const email = (r.email as string) || "";
      const profile = (uid ? byUserId.get(uid) : undefined) || byEmail.get(email.toLowerCase());
      if (profile) return profile;
      return {
        id: null,
        user_id: uid,
        email,
        firm_name_en: (r.firm_name as string) || "",
        firm_name_np: "",
        phone: (r.phone as string) || "",
        license_expiry_date: dateOnly(r.license_expiry),
        tax_expiry_date: dateOnly(r.tax_expiry),
        plan_expires_at: dateOnly(r.subscription_end),
        last_auto_reminded_on: null,
      };
    });
  }

  console.warn("[daily-expiry-reminders] get_expiring_contractors RPC unavailable, falling back to direct query", rpcRes.error?.message || "");
  const q: any = await admin
    .from("contractor_profiles")
    .select(PROFILE_COLUMNS)
    .or(`last_auto_reminded_on.is.null,last_auto_reminded_on.lt.${today}`);
  if (q.error) {
    console.error("[daily-expiry-reminders] contractor_profiles query failed", q.error.message);
    return [];
  }
  return (q.data || []) as ContractorRow[];
}

async function markReminded(admin: any, row: ContractorRow, today: string): Promise<boolean> {
  const patch = { last_auto_reminded_on: today };
  try {
    if (row.id) {
      const { error } = await admin.from("contractor_profiles").update(patch).eq("id", row.id);
      return !error;
    }
    if (row.user_id) {
      const { error } = await admin.from("contractor_profiles").update(patch).eq("user_id", row.user_id);
      return !error;
    }
    if (row.email) {
      const { error } = await admin.from("contractor_profiles").update(patch).eq("email", row.email);
      return !error;
    }
  } catch (err) {
    console.error("[daily-expiry-reminders] markReminded failed", err instanceof Error ? err.message : String(err));
  }
  return false;
}

function collectTriggerItems(row: ContractorRow, today: string): ExpiryItem[] {
  const specs: { key: ExpiryItem["key"]; labelEn: string; labelNp: string; value: string | null }[] = [
    { key: "license", labelEn: "Business License Renewal", labelNp: "व्यवसाय इजाजतपत्र नवीकरण", value: row.license_expiry_date },
    { key: "tax", labelEn: "Tax Clearance / Extension", labelNp: "कर चुक्ता / म्याद थप", value: row.tax_expiry_date },
    { key: "subscription", labelEn: "Thekka Sathi Pro Subscription", labelNp: "ठेक्का साथी Pro सदस्यता", value: row.plan_expires_at },
  ];
  const items: ExpiryItem[] = [];
  for (const spec of specs) {
    const expiryDate = dateOnly(spec.value);
    if (!expiryDate) continue;
    const days = daysRemaining(expiryDate, today);
    if (!isTriggerDay(days)) continue;
    items.push({
      key: spec.key,
      labelEn: spec.labelEn,
      labelNp: spec.labelNp,
      expiryDate,
      daysRemaining: days,
      expired: days < 0,
    });
  }
  return items;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("[daily-expiry-reminders] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured");
    return json({ success: false, error: "Server misconfigured: missing Supabase admin credentials." }, 500);
  }

  const supabaseAdmin: any = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const authorized = await isAuthorized(req, supabaseAdmin);
  if (!authorized) {
    console.warn("[daily-expiry-reminders] unauthorized invocation attempt");
    return json({ success: false, error: "Unauthorized. Service role or Super Admin (sudiphayu@gmail.com) required." }, 401);
  }

  const today = new Date().toISOString().slice(0, 10);
  const warnings: string[] = [];
  if (!Deno.env.get("RESEND_API_KEY")) {
    warnings.push("RESEND_API_KEY is not configured — no emails were sent. Set it in Supabase Edge Function secrets.");
  }

  try {
    const rows = await fetchCandidates(supabaseAdmin, today);
    const checked = rows.length;
    const details: ReminderDetail[] = [];
    const sentDetails: ReminderDetail[] = [];

    for (const row of rows) {
      const email = (row.email || "").trim();
      const items = collectTriggerItems(row, today);
      if (items.length === 0) continue;

      const baseDetail: ReminderDetail = {
        user_id: row.user_id,
        email,
        firm_name_en: row.firm_name_en || "",
        firm_name_np: row.firm_name_np || "",
        phone: row.phone || "",
        items: items.map((i) => ({
          key: i.key,
          label_en: i.labelEn,
          label_np: i.labelNp,
          expiry_date: i.expiryDate,
          days_remaining: i.daysRemaining,
          expired: i.expired,
        })),
        status: "skipped",
      };

      if (!email) {
        baseDetail.error = "No email address on profile";
        details.push(baseDetail);
        continue;
      }
      if (dateOnly(row.last_auto_reminded_on) === today) {
        baseDetail.error = "Already reminded today";
        details.push(baseDetail);
        continue;
      }

      const firmLabel = (row.firm_name_en || row.firm_name_np || "Contractor").replace(/\s+/g, " ").trim();
      const subject = `⏰ म्याद सकिने सूचना / Expiry Reminder — ${firmLabel}`;
      const sendRes = await sendViaResend({
        to: email,
        subject,
        html: buildContractorEmailHtml(row, items),
      });

      if (!sendRes.ok) {
        baseDetail.status = "failed";
        baseDetail.error = sendRes.error || "Email send failed";
        details.push(baseDetail);
        console.error("[daily-expiry-reminders] contractor email failed", email, baseDetail.error);
        continue;
      }

      const marked = await markReminded(supabaseAdmin, row, today);
      if (!marked) {
        console.warn("[daily-expiry-reminders] sent but could not stamp last_auto_reminded_on", email);
      }
      baseDetail.status = "sent";
      details.push(baseDetail);
      sentDetails.push(baseDetail);
      console.log("[daily-expiry-reminders] reminder sent", email, items.map((i) => `${i.key}:${i.daysRemaining}d`).join(", "));
    }

    const reminded = sentDetails.length;

    if (reminded >= 1) {
      const summaryRes = await sendViaResend({
        to: ADMIN_EMAIL,
        subject: `📬 Daily Auto-Email Summary — ${reminded} contractor(s) reminded (${today})`,
        html: buildAdminSummaryHtml(sentDetails, today),
      });
      if (!summaryRes.ok) {
        warnings.push(`Admin summary email to ${ADMIN_EMAIL} failed: ${summaryRes.error || "unknown error"}`);
        console.error("[daily-expiry-reminders] admin summary email failed", summaryRes.error || "");
      } else {
        console.log("[daily-expiry-reminders] admin summary sent to", ADMIN_EMAIL, `(${reminded} contractor(s))`);
      }
    }

    console.log("[daily-expiry-reminders] run complete", { today, checked, reminded });
    return json({ success: true, checked, reminded, details, ...(warnings.length ? { warnings } : {}) });
  } catch (err) {
    console.error("[daily-expiry-reminders] fatal error", err instanceof Error ? err.message : String(err));
    return json({ success: false, error: err instanceof Error ? err.message : "Internal error" }, 500);
  }
});
