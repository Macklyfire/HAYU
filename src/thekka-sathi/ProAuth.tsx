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
    };\n\n  const handleLogin = async () => {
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
    };\n\n  const handleRegister = async () => {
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
  };\n\n  const handleDemo = () => {
    finish(null, "demo@thekka-sathi.local", true);
    toast.success(np ? "Demo Sandbox सक्रिय छ — तपाईंको डाटा यसै डिभाइसमा सुरक्षित हुन्छ।" : "Demo Sandbox active — your data is saved locally on this device.");
  };\n\n  return (\n    <div className=\"min-h-screen bg-[#0B1F3A] flex items-center justify-center p-4\">\n      <div className=\"w-full max-w-md\">\n        <div className=\"text-center mb-6\">\n          <div className=\"inline-flex items-center gap-2 bg-white/10 border border-white/20 rounded-full px-4 py-1.5 mb-4\">\n            <ShieldCheck className=\"h-4 w-4 text-emerald-300\" />\n            <span className=\"text-xs font-semibold tracking-wide text-emerald-200\">{np ? \"ठेकेदार बोलपत्र र अनुपालन प्रणाली\" : \"CONTRACTOR BID & COMPLIANCE OS\"}</span>\n          </div>\n          <h1 className=\"text-3xl font-extrabold text-white\">ठेक्का साथी <span className=\"text-amber-400\">Pro</span></h1>\n          <p className=\"text-sm text-slate-300 mt-2\">\n            {np\n              ? \"कम्पनीको मुख्य भल्ट एकपटक भर्नुहोस् → हरेक PPMO ठेक्कामा तुरुन्त योग्यता जाँच र अपुग विवरण।\"\n              : \"One-time Company Master Vault → instant Tender Qualification & Shortfall Detection for every PPMO bid.\"}\n          </p>\n        </div>\n\n        <Card className=\"rounded-3xl shadow-2xl border-0\">\n          <CardHeader className=\"pb-3\">\n            <CardTitle className=\"flex items-center gap-2 text-lg\">\n              <Building2 className=\"h-5 w-5 text-[#0B1F3A]\" />\n              {mode === \"login\" ? (np ? \"ठेकेदार लगइन\" : \"Contractor Login\") : (np ? \"ठेकेदार दर्ता\" : \"Contractor Registration\")}\n            </CardTitle>\n            <CardDescription>\n              {mode === \"login\"\n                ? (np ? \"तपाईंको कम्पनी भल्ट र ठेक्काहरूमा लगइन गर्नुहोस्।\" : \"Sign in to your company vault and tenders.\")\n                : (np ? \"तपाईंको ठेकेदार खाता बनाउनुहोस् — भल्ट क्लाउडमा सेभ हुन्छ।\" : \"Create your contractor account — your vault syncs to the cloud.\")}\n            </CardDescription>\n          </CardHeader>\n          <CardContent className=\"space-y-4\">\n            {mode === \"register\" && (\n              <div className=\"space-y-1.5\">\n                <Label htmlFor=\"firm\">Company / Firm Name</Label>\n                <Input\n                  id=\"firm\"\n                  value={firmName}\n                  onChange={(e) => setFirmName(e.target.value)}\n                  placeholder=\"e.g. Himal Construction Pvt. Ltd.\"\n                  className=\"rounded-xl\"\n                />\n              </div>\n            )}\n            <div className=\"space-y-1.5\">\n              <Label htmlFor=\"email\">Email</Label>\n              <div className=\"relative\">\n                <Mail className=\"absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400\" />\n                <Input\n                  id=\"email\"\n                  type=\"email\"\n                  value={email}\n                  onChange={(e) => setEmail(e.target.value)}\n                  placeholder=\"you@company.com.np\"\n                  className=\"rounded-xl pl-9\"\n                  onKeyDown={(e) => { if (e.key === \"Enter\") mode === \"login\" ? handleLogin() : handleRegister(); }}\n                />\n              </div>\n            </div>\n            <div className=\"space-y-1.5\">\n              <Label htmlFor=\"password\">Password</Label>\n              <div className=\"relative\">\n                <Lock className=\"absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400\" />\n                <Input\n                  id=\"password\"\n                  type=\"password\"\n                  value={password}\n                  onChange={(e) => setPassword(e.target.value)}\n                  placeholder=\"••••••••\"\n                  className=\"rounded-xl pl-9\"\n                  onKeyDown={(e) => { if (e.key === \"Enter\") mode === \"login\" ? handleLogin() : handleRegister(); }}\n                />\n              </div>\n            </div>\n\n            <Button\n              className=\"w-full rounded-xl bg-[#0B1F3A] hover:bg-[#12305c] text-white font-semibold\"\n              onClick={mode === \"login\" ? handleLogin : handleRegister}\n              disabled={busy}\n            >\n              {busy ? <Loader2 className=\"h-4 w-4 animate-spin mr-2\" /> : mode === \"login\" ? <Lock className=\"h-4 w-4 mr-2\" /> : <UserPlus className=\"h-4 w-4 mr-2\" />}\n              {mode === \"login\" ? (np ? \"कार्यक्षेत्रमा लगइन गर्नुहोस्\" : \"Login to Workspace\") : (np ? \"खाता बनाउनुहोस्\" : \"Create Account\")}\n            </Button>\n\n            <div className=\"flex items-center gap-3\">\n              <div className=\"h-px flex-1 bg-slate-200\" />\n              <span className=\"text-xs text-slate-400 font-medium\">OR</span>\n              <div className=\"h-px flex-1 bg-slate-200\" />\n            </div>\n\n            <Button\n                          variant=\"outline\"\n                          className=\"w-full rounded-xl border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold\"\n                          onClick={handleDemo}\n                          disabled={busy}\n                        >\n                          <PlayCircle className=\"h-4 w-4 mr-2 text-amber-600\" />\n                          {np ? \"डेमो अभ्यास हेर्नुहोस् (दर्ता नगरी)\" : \"Enter Demo Sandbox (No Signup)\"}\n                        </Button>\n            \n                        {mode === \"pending\" && (\n                                      <Card className=\"mt-4 rounded-3xl shadow-xl border-amber-500 bg-amber-50 p-6\">\n                                        <CardHeader className=\"pb-3\">\n                                          <CardTitle>{np ? \"खाता प्रशासनिक स्वीकृति pending\" : \"Account Pending Super Admin Approval\"}</CardTitle>\n                                          <CardDescription>{np ? \"तपाईंको ठेकेदार खाता सुपर एडमिनको स्वीकृति वा इजाजत माथि लिनु पर्दछ।\" : \"Your contractor account awaits Super Admin approval or permission.\"}</CardDescription>\n                                        </CardHeader>\n                                        <CardContent className=\"space-y-4\">\n                                          <p className=\"text-slate-700\">{np ? \"इमेल:\" : \"Email:\"} {pendingEmailRef.current}</p>\n                                          <p className=\"text-slate-700\">{np ? \"प्रतीदिन स्वीकृतिका लागि सुपर एडमिनले अनुरोध गर्दछ।\" : \"Super Admin will review and approve your request daily.\"}</p>\n                                          <Button\n                                            variant=\"outline\"\n                                            className=\"w-full text-amber-900 border-amber-500 bg-amber-100 hover:bg-amber-50 text-amber-900 font-semibold\"\n                                            onClick={() => setMode(\"login\")}\n                                          >\n                                            {np ? \"फेरि लगइन गर्नुहोस्\" : \"Login Again\"}\n                                          </Button>\n                                          <Button\n                                            variant=\"destructive\"\n                                            className=\"w-full text-red-600 border-red-200 hover:bg-red-50 mt-2\"\n                                            onClick={() => {\n                                              // Sign out the user completely\n                                              supabase.auth.signOut();\n                                              setMode(\"login\");\n                                              pendingEmailRef.current = \"\";\n                                              toast.success(np ? \"लगआउट गरियो\" : \"Signed out successfully\");\n                                            }}\n                                          >\n                                            {np ? \"साइन आउट\" : \"Sign Out\"}\n                                          </Button>\n                                        </CardContent>\n                                      </Card>\n                                    )}\n            \n                        <PwaInstallButton uiLang={lang} variant=\"auth\" />\n\n            <p className=\"text-center text-sm text-slate-500\">\n              {mode === \"login\" ? (\n                <>{np ? \"नयाँ ठेकेदार हुनुहुन्छ?\" : \"New contractor?\"}{\" \"}\n                  <button className=\"font-semibold text-[#0B1F3A] hover:underline\" onClick={() => setMode(\"register\")}>{np ? \"कम्पनी दर्ता गर्नुहोस्\" : \"Register your company\"}</button>\n                </>\n              ) : (\n                <>{np ? \"पहिले नै दर्ता हुनुहुन्छ?\" : \"Already registered?\"}{\" \"}\n                  <button className=\"font-semibold text-[#0B1F3A] hover:underline\" onClick={() => setMode(\"login\")}>{np ? \"लगइन गर्नुहोस्\" : \"Login\"}</button>\n                </>\n              )}\n            </p>\n          </CardContent>\n        </Card>\n\n        <button\n          className=\"mt-4 mx-auto flex items-center gap-1.5 text-sm text-slate-300 hover:text-white\"\n          onClick={() => { window.location.href = \"/\"; }}\n        >\n          <ArrowLeft className=\"h-4 w-4\" /> {np ? \"व्यक्तिगत वेबसाइटमा फर्कनुहोस्\" : \"Back to Personal Website\"}\n        </button>\n      </div>\n    </div>\n  );\n}