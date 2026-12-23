import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export function VerifyView({ code }: { code: string }) {
  const [status, setStatus] = useState<"loading" | "verified" | "unverified">("loading");
  const validReference = /^TS-[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(code);

  useEffect(() => {
    if (!validReference) return;
    const controller = new AbortController();
    supabase.rpc("check_published_bid_reference", { p_code: code }).abortSignal(controller.signal).then(({ data, error }) => {
      if (!controller.signal.aborted) setStatus(!error && data === true ? "verified" : "unverified");
    });
    return () => controller.abort();
  }, [code, validReference]);

  const verified = status === "verified";
  const pending = validReference && status === "loading";
  const Icon = verified ? BadgeCheck : ShieldAlert;
  return (
      <main className="grid min-h-screen place-items-center bg-slate-900 p-5 text-slate-100">
        <section className="w-full max-w-lg space-y-5 rounded-3xl border border-slate-700 bg-slate-800 p-7 shadow-sm sm:p-10">
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-400">Thekka Sathi · Document verification</p>
          <div aria-live="polite" className="space-y-3">
            <Icon aria-hidden className={verified ? "text-emerald-500" : "text-amber-500"} />
            <h1 className="text-3xl font-bold text-slate-100">{pending ? "Checking reference…" : verified ? "Verified reference" : "Not independently verified"}</h1>
            <p className="text-sm leading-relaxed text-slate-400">
              {pending ? "Looking for a published server record." : verified
                ? "This reference matches a record published by the portal. This does not confirm the contents of a printed or copied document."
                : "No trusted publication could be confirmed. A QR link or checksum does not establish authenticity."}
            </p>
            {validReference && <p className="break-all rounded-xl bg-slate-900 px-4 py-3 font-mono text-xs">{code}</p>}
          </div>
          <Link className="inline-flex rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700" to="/thekka-sathi">Back to Thekka Sathi</Link>
        </section>
      </main>
    );
}
