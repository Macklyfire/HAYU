import { useState, useEffect, useRef } from "react";
import { Building2, Lock, Mail, UserPlus, PlayCircle, ShieldCheck, Loader2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { SUPER_ADMIN_EMAIL, type ProSession } from "./proTypes";
import { useUiLang } from "./i18n";
import { PwaInstallButton } from "./PwaInstallButton";
import { fetchProfileByUser } from "./proStore";

interface Props {
  onAuthenticated: (session: ProSession) => void;
}

export function ProAuthGate({ onAuthenticated }: Props) {
  const lang = useUiLang();
  const np = lang === "np";
  const [mode, setMode] = useState<"login" | "register" | "pending">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firmName, setFirmName] = useState("");
  const [busy, setBusy] = useState(false);
  const pendingEmailRef = useRef("");

  const finish = async (userId: string | null, em: string, isDemo: boolean) => {
    // Super Admin email always gets full access
    const isSuperAdmin = em.toLowerCase() === SUPER_ADMIN_EMAIL;
    let approved = false;

    if (isSuperAdmin) {
      approved = true;
    } else {
      // Check contractor_profiles for is_approved status
      try {
        const profile = await fetchProfileByUser(userId ?? "");
        if (profile) {
          approved = (profile as any).is_approved === true;
        }
      } catch {
        // If we can't fetch the profile, default to pending
        approved = false;
      }
    }

    if (!approved) {
      // User is not super admin and not approved — show pending screen
      setBusy(false);
      // Navigate to pending approval screen by setting session to null and showing UI
      onAuthenticated({
        userId: null,
        email: em,
        isDemo,
        isSuperAdmin: false,
      });
      // Store the pending email for the pending screen
      pendingEmailRef.current = em;
      setMode("pending");
      return;
    }

    onAuthenticated({
      userId,
      email: em,
      isDemo,
      isSuperAdmin,
    });
  };

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      toast.error(np ? "इमेल र पासवर्ड हाल्नुहोस्।" : "Enter email and password.");
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      await finish(data.user?.id ?? null, email.trim(), false);
      // If finish set mode to "pending", the UI will show the pending screen
      if (mode === "pending") return;
      toast.success(np ? "ठेक्का साथी Pro मा फेरि स्वागत छ!" : "Welcome back to ठेक्का साथी Pro!");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : (np ? "लगइन असफल। फेरि प्रयास गर्नुहोस् वा Demo Sandbox प्रयोग गर्नुहोस्।" : "Login failed. Try again or use Demo Sandbox."));
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async () => {
    if (!email.trim() || !password) {
      toast.error(np ? "इमेल र पासवर्ड हाल्नुहोस्।" : "Enter email and password.");
      return;
    }
    if (password.length < 6) {
      toast.error(np ? "पासवर्ड कम्तीमा ६ अक्षरको हुनुपर्छ।" : "Password must be at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      const redirectTo = new URL("/thekka-sathi", window.location.origin).href;
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: redirectTo,
          data: { firm_name: firmName.trim() },
        },
      });
      if (error) throw error;
      if (data.session) {
        finish(data.user?.id ?? null, email.trim(), false);
        toast.success(np ? "खाता बन्यो — ठेक्का साथी Pro मा स्वागत छ!" : "Account created — welcome to ठेक्का साथी Pro!");
      } else {
        toast.success(np ? "दर्ता सफल भयो! पुष्टि गर्न इमेल हेर्नुहोस्, त्यसपछि लगइन गर्नुहोस्।" : "Registration successful! Check your email to confirm, then log in.");
        setMode("login");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : (np ? "दर्ता असफल भयो।" : "Registration failed."));
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = () => {
    finish(null, "demo@thekka-sathi.local", true);
    toast.success(np ? "Demo Sandbox सक्रिय छ — तपाईंको डाटा यसै डिभाइसमा सुरक्षित हुन्छ।" : "Demo Sandbox active — your data is saved locally on this device.");
  };

  return (
    <div className="min-h-screen bg-[#0B1F3A] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2 bg-white/10 border border-white/20 rounded-full px-4 py-1.5 mb-4">
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
            <span className="text-xs font-semibold tracking-wide text-emerald-200">
              {np ? "ठेकेदार बोलपत्र र अनुपालन प्रणाली" : "CONTRACTOR BID & COMPLIANCE OS"}
            </span>
          </div>
          <h1 className="text-3xl font-extrabold text-white">
            ठेक्का साथी <span className="text-amber-400">Pro</span>
          </h1>
          <p className="text-sm text-slate-300 mt-2">
            {np
              ? "कम्पनीको मुख्य भल्ट एकपटक भर्नुहोस् → हरेक PPMO ठेक्कामा तुरुन्त योग्यता जाँच र अपुग विवरण।"
              : "One-time Company Master Vault → instant Tender Qualification & Shortfall Detection for every PPMO bid."
            }
          </p>
        </div>

        <Card className="rounded-3xl shadow-2xl border-0">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Building2 className="h-5 w-5 text-[#0B1F3A]" />
              {mode === "login" ? (np ? "ठेकेदार लगइन" : "Contractor Login") : (np ? "ठेकेदार दर्ता" : "Contractor Registration")}
            </CardTitle>
            <CardDescription>
              {mode === "login"
                ? (np ? "तपाईंको कम्पनी भल्ट र ठेक्काहरूमा लगइन गर्नुहोस्।" : "Sign in to your company vault and tenders.")
                : (np ? "तपाईंको ठेकेदार खाता बनाउनुहोस् — भल्ट क्लाउडमा सेभ हुन्छ।" : "Create your contractor account — your vault syncs to the cloud.")
              }
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {mode === "register" && (
              <div className="space-y-1.5">
                <Label htmlFor="firm">Company / Firm Name</Label>
                <Input
                  id="firm"
                  value={firmName}
                  onChange={(e) => setFirmName(e.target.value)}
                  placeholder="e.g. Himal Construction Pvt. Ltd."
                  className="rounded-xl"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com.np"
                  className="rounded-xl pl-9"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") mode === "login" ? handleLogin() : handleRegister();
                  }}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="rounded-xl pl-9"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") mode === "login" ? handleLogin() : handleRegister();
                  }}
                />
              </div>
            </div>

            <Button
              className="w-full rounded-xl bg-[#0B1F3A] hover:bg-[#12305c] text-white font-semibold"
              onClick={mode === "login" ? handleLogin : handleRegister}
              disabled={busy}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : mode === "login" ? <Lock className="h-4 w-4 mr-2" /> : <UserPlus className="h-4 w-4 mr-2" />}
              {mode === "login" ? (np ? "कार्यक्षेत्रमा लगइन गर्नुहोस्" : "Login to Workspace") : (np ? "खाता बनाउनुहोस्" : "Create Account")}
            </Button>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-xs text-slate-400 font-medium">OR</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <Button
              variant="outline"
              className="w-full rounded-xl border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold"
              onClick={handleDemo}
              disabled={busy}
            >
              <PlayCircle className="h-4 w-4 mr-2 text-amber-600" />
              {np ? "डेमो अभ्यास हेर्नुहोस् (दर्ता नगरी)" : "Enter Demo Sandbox (No Signup)"}
            </Button>

            {mode === "pending" && (
              <Card className="mt-4 rounded-3xl shadow-xl border-amber-500 bg-amber-50 p-6">
                <CardHeader className="pb-3">
                  <CardTitle>{np ? "खाता प्रशासनिक स्वीकृति pending" : "Account Pending Super Admin Approval"}</CardTitle>
                  <CardDescription>
                    {np ? "तपाईंको ठेकेदार खाता सुपर एडमिनको स्वीकृति वा इजाजत माथि लिनु पर्दछ।" : "Your contractor account awaits Super Admin approval or permission."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-slate-700">{np ? "इमेल:" : "Email:"} {pendingEmailRef.current}</p>
                  <p className="text-slate-700">
                    {np ? "प्रतीदिन स्वीकृतिका लागि सुपर एडमिनले अनुरोध गर्दछ।" : "Super Admin will review and approve your request daily."}
                  </p>
                  <Button
                    variant="outline"
                    className="w-full text-amber-900 border-amber-500 bg-amber-100 hover:bg-amber-50 text-amber-900 font-semibold"
                    onClick={() => setMode("login")}
                  >
                    {np ? "फेरि लगइन गर्नुहोस्" : "Login Again"}
                  </Button>
                  <Button
                    variant="destructive"
                    className="w-full text-red-600 border-red-200 hover:bg-red-50 mt-2"
                    onClick={() => {
                      // Sign out the user completely
                      supabase.auth.signOut();
                      setMode("login");
                      pendingEmailRef.current = "";
                      toast.success(np ? "लगआउट गरियो" : "Signed out successfully");
                    }}
                  >
                    {np ? "साइन आउट" : "Sign Out"}
                  </Button>
                </CardContent>
              </Card>
            )}

            <PwaInstallButton uiLang={lang} variant="auth" />

            <p className="text-center text-sm text-slate-500">
              {mode === "login" ? (
                <>
                  {np ? "नयाँ ठेकेदार हुनुहुन्छ?" : "New contractor?"}{" "}
                  <button className="font-semibold text-[#0B1F3A] hover:underline" onClick={() => setMode("register")}>
                    {np ? "कम्पनी दर्ता गर्नुहोस्" : "Register your company"}
                  </button>
                </>
              ) : (
                <>
                  {np ? "पहिले नै दर्ता हुनुहुन्छ?" : "Already registered?"}{" "}
                  <button className="font-semibold text-[#0B1F3A] hover:underline" onClick={() => setMode("login")}>
                    {np ? "लगइन गर्नुहोस्" : "Login"}
                  </button>
                </>
              )}
            </p>
          </CardContent>
        </Card>

        <button
          className="mt-4 mx-auto flex items-center gap-1.5 text-sm text-slate-300 hover:text-white"
          onClick={() => {
            window.location.href = "/";
          }}
        >
          <ArrowLeft className="h-4 w-4" /> {np ? "व्यक्तिगत वेबसाइटमा फर्कनुहोस्" : "Back to Personal Website"}
        </button>
      </div>
    </div>
  );
}