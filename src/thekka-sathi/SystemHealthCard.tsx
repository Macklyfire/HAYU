import { useState } from "react";
import { Play, CheckCircle, AlertCircle, ShieldAlert, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { getVerifiedContractorSession } from "./ProAuth";
import { createSyncQueue } from "./offlineSync";

type CheckStatus = "idle" | "checking" | "pass" | "fail";

interface HealthCheck {
  id: string;
  label: string;
  status: CheckStatus;
  message: string;
  detail?: string;
}

const INITIAL_CHECKS: HealthCheck[] = [
  {
    id: "auth-session",
    label: "Auth & Super Admin Session",
    status: "idle",
    message: "Waiting to run…",
  },
  {
    id: "db-tables",
    label: "Contractor Profiles & Tenders DB",
    status: "idle",
    message: "Waiting to run…",
  },
  {
    id: "storage-bucket",
    label: "Private Storage (contractor-docs)",
    status: "idle",
    message: "Waiting to run…",
  },
  {
    id: "expiring-rpc",
    label: "Expiring Contractors RPC",
    status: "idle",
    message: "Waiting to run…",
  },
  {
    id: "pwa-offline",
    label: "PWA Service Worker & Offline Queue",
    status: "idle",
    message: "Waiting to run…",
  },
];

export function SystemHealthCard({ np }: { np: boolean }) {
  const [checks, setChecks] = useState<HealthCheck[]>(INITIAL_CHECKS);
  const [running, setRunning] = useState(false);

  const runSystemCheck = async () => {
    setRunning(true);
    const next = checks.map((c) => ({ ...c, status: "idle" as CheckStatus, message: "Checking…" }));
    setChecks(next);

    const results: HealthCheck[] = [...next];

    // 1. Auth & Super Admin Session
    try {
      const session = await getVerifiedContractorSession();
      if (!session) {
        results[0] = { ...results[0], status: "fail", message: "FAIL — No active session" };
      } else if (!session.isSuperAdmin) {
        results[0] = {
          ...results[0],
          status: "fail",
          message: "FAIL — Active Super Admin role required",
        };
      } else {
        results[0] = { ...results[0], status: "pass", message: "PASS — Super Admin session active" };
      }
    } catch (err: any) {
      results[0] = { ...results[0], status: "fail", message: `FAIL — ${err?.message || String(err)}` };
    }
    setChecks(results);

    // 2. Contractor Profiles & Tenders DB
    try {
      const [pRes, tRes] = await Promise.all([
        supabase.from("contractor_profiles").select("*").limit(1),
        supabase.from("contractor_tenders").select("*").limit(1),
      ]);
      if (pRes.error) throw pRes.error;
      if (tRes.error) throw tRes.error;
      results[1] = {
        ...results[1],
        status: "pass",
        message: "PASS — contractor_profiles + contractor_tenders reachable",
      };
    } catch (err: any) {
      results[1] = { ...results[1], status: "fail", message: `FAIL — ${err?.message || String(err)}` };
    }
    setChecks(results);

    // 3. Private Storage Bucket (contractor-docs) + Base64 check
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("No authenticated user");

      // Test listing the user's folder in contractor-docs
      const { data: files, error: listErr } = await supabase.storage
        .from("contractor-docs")
        .list(`${user.id}/`, { limit: 1 });
      if (listErr) throw listErr;

      // Verify zero Base64/dataUrl strings in profile document fields
      const { data: profiles, error: profErr } = await supabase
        .from("contractor_profiles")
        .select("logo_doc, signature_doc, stamp_doc, license_renewal_doc, tax_doc, audit_doc, company_reg_doc, vat_pan_doc, signatory_doc")
        .limit(50);
      if (profErr) throw profErr;

      let base64Found = false;
      let offendingField = "";
      for (const row of profiles || []) {
        for (const [key, val] of Object.entries(row)) {
          if (typeof val === "string" && val.startsWith("data:")) {
            base64Found = true;
            offendingField = key;
            break;
          }
        }
        if (base64Found) break;
      }

      if (base64Found) {
        results[2] = {
          ...results[2],
          status: "fail",
          message: `FAIL — Base64 dataUrl found in profile field "${offendingField}"`,
          detail: "Documents should use storage paths, not inline Base64.",
        };
      } else {
        results[2] = {
          ...results[2],
          status: "pass",
          message: `PASS — contractor-docs bucket accessible, ${files?.length ?? 0} item(s) under ${user.id}/, zero Base64 in profile docs`,
        };
      }
    } catch (err: any) {
      results[2] = { ...results[2], status: "fail", message: `FAIL — ${err?.message || String(err)}` };
    }
    setChecks(results);

    // 4. Expiring Contractors RPC
    try {
      const { data, error } = await supabase.rpc("get_expiring_contractors");
      if (error) throw error;
      results[3] = {
        ...results[3],
        status: "pass",
        message: `PASS — get_expiring_contractors() returned ${Array.isArray(data) ? data.length : 1} row(s)`,
      };
    } catch (err: any) {
      results[3] = { ...results[3], status: "fail", message: `FAIL — ${err?.message || String(err)}` };
    }
    setChecks(results);

    // 5. PWA Service Worker & Offline Queue
        try {
          const swSupported = "serviceWorker" in navigator;
          // Inspect actual sync queue for stuck items (error/syncing status)
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) throw new Error("No authenticated user");
          const stats = createSyncQueue(user.id).getQueueStats();
          const stuckCount = stats.error + stats.syncing;
    
          if (!swSupported) {
            results[4] = {
              ...results[4],
              status: "fail",
              message: "FAIL — serviceWorker not available in this browser",
              detail: `Queue stats: ${JSON.stringify(stats)}`,
            };
          } else if (stuckCount > 0) {
            results[4] = {
              ...results[4],
              status: "fail",
              message: `FAIL — ${stuckCount} stuck offline queue item(s) (${stats.error} error, ${stats.syncing} syncing)`,
              detail: `Total queue: ${stats.total}, Pending: ${stats.pending}`,
            };
          } else {
            results[4] = {
              ...results[4],
              status: "pass",
              message: `PASS — serviceWorker supported, 0 stuck offline queue items (${stats.total} total)`,
            };
          }
        } catch (err: any) {
          results[4] = { ...results[4], status: "fail", message: `FAIL — ${err?.message || String(err)}` };
        }
        setChecks(results);
    
        setRunning(false);
      };

  const badgeFor = (status: CheckStatus) => {
    switch (status) {
      case "pass":
        return (
          <Badge variant="success" className="text-xs font-bold">
            <CheckCircle className="h-3 w-3 mr-1" /> PASS
          </Badge>
        );
      case "fail":
        return (
          <Badge variant="destructive" className="text-xs font-bold">
            <AlertCircle className="h-3 w-3 mr-1" /> FAIL
          </Badge>
        );
      case "checking":
        return (
          <Badge variant="secondary" className="text-xs font-bold animate-pulse">
            <RefreshCw className="h-3 w-3 mr-1 animate-spin" /> checking…
          </Badge>
        );
      default:
        return (
          <Badge variant="secondary" className="text-xs">
            –
          </Badge>
        );
    }
  };

  return (
    <Card className="rounded-2xl border-l-4 border-emerald-500 shadow-sm bg-emerald-500/10">
      <CardHeader className="flex flex-row items-center justify-between p-4 space-y-0 pb-2">
        <CardTitle className="text-sm font-bold text-emerald-500 flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-emerald-500" />
                  {np ? "सिस्टम स्वास्थ्य र फिचर सेल्फ-चेक" : "System Health & Feature Self-Check"}
                </CardTitle>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={runSystemCheck}
                  disabled={running}
                  className="rounded-full h-8 px-3 text-xs font-bold text-emerald-500 border-emerald-700 hover:bg-emerald-800"
                >
          {running ? <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Play className="h-3.5 w-3.5 mr-1.5" />}
          {np ? "पूर्ण जाँच गर्नुहोस्" : "Run Full System Check"}
        </Button>
      </CardHeader>
      <CardContent className="p-4 space-y-2">
        <CardDescription className="text-[11px] text-slate-400">
                  {np
                    ? "स्वचालित लाइभ जाँचहरू चलाउनुहोस् — प्रत्येक मद्दतको लागि हरी PASS वा रातो FAIL बजहरू देखिन्छन्।"
                    : "Runs live automated checks — each item shows a green PASS or red FAIL badge with the exact error message."}
        </CardDescription>
        <div className="space-y-1.5">
                  {checks.map((c) => (
                    <div
                                          key={c.id}
                                          className="flex items-center justify-between px-2 py-2 rounded-xl border border-slate-700 bg-slate-900 transition-colors"
                                        >
                                          <span className="text-xs font-medium text-slate-300 truncate flex-1">{c.label}</span>
                                          {badgeFor(c.status)}
                                          <span className="text-[10px] text-slate-400 ml-2 break-words whitespace-normal text-xs leading-relaxed flex-1 min-w-0">
                                            {c.message}
                                          </span>
                      {c.id === "pwa-offline" && c.status === "fail" && c.message.includes("stuck") && (
                                      <Button
                                                                              size="sm"
                                                                              variant="outline"
                                                                              onClick={async () => {
                                                                                const { data: { user } } = await supabase.auth.getUser();
                                                                                if (!user) return;
                                                                                const cleared = createSyncQueue(user.id).clearStuckQueue();
                                                                                // Re-run the check after clearing
                                                                                void runSystemCheck();
                                                                              }}
                                                                              className="rounded-full h-7 px-2.5 text-[10px] font-medium text-slate-400 border-slate-700 hover:border-red-500 hover:text-red-400 hover:bg-red-900/50 ml-2 flex-shrink-0"
                                                                              title={np ? "अड्किएको अफ्लाइन क्यू सफा गर्नुहोस्" : "Clear stuck offline queue"}
                                                                            >
                                        <Trash2 className="h-3 w-3 mr-1" />
                                        {np ? "अड्किएको क्यू सफा गर्नुहोस्" : "Clear Stuck Queue"}
                                      </Button>
                                    )}
                    </div>
                  ))}
                </div>
      </CardContent>
    </Card>
  );
}
