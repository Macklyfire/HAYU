import {
  Building2,
  Briefcase,
  CircleAlert,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  UserPlus,
  UserRound,
} from "lucide-react";
import { LanguageToggle } from "@/pms/components/LanguageToggle";
import SecurityCaptcha, { CAPTCHA_ERROR_MESSAGE, CAPTCHA_ERROR_MESSAGE_EN, CAPTCHA_EXPIRED_MESSAGE, CAPTCHA_EXPIRED_MESSAGE_EN, isCaptchaValid } from "@/pms/components/SecurityCaptcha";
import TurnstileCaptcha, { isTurnstileEnabled, TURNSTILE_ERROR_MESSAGE, TURNSTILE_ERROR_MESSAGE_EN } from "@/pms/components/TurnstileCaptcha";
import { navigateSpa } from "@/lib/spaNavigate";
import type { Language } from "@/lib/translations";
import type { LetterheadSettings } from "@/lib/letterhead";
import { municipalityNameFor, normalizeMunicipality, officeTitleFor, type MunicipalityProfile } from "@/lib/municipality";
import { useState, type Dispatch, type SetStateAction } from "react";

/* ------------------------------------------------------------------ */
/* Government Portal Login & Sign Up Screen                            */
/*                                                                     */
/* Full-screen entry gate rendered whenever the user is logged out     */
/* (`!authLoading && !user`). The Project Portfolio Dashboard only     */
/* opens after successful Supabase authentication (and the profile's   */
/* `is_active === true` check in Index.tsx).                           */
/* ------------------------------------------------------------------ */

export type AuthTab = "login" | "signup";
export type ResetMode = "login" | "forgot" | "setnew";

export type LoginPortalProps = {
  language: Language;
  setLanguage: Dispatch<SetStateAction<Language>>;
  letterhead?: LetterheadSettings | null;
  /** Palika profile (Settings) — drives login name, app title and footer credit. */
  municipality?: MunicipalityProfile | null;
  authTab: AuthTab;
  setAuthTab: (tab: AuthTab) => void;
  resetMode: ResetMode;
  setResetMode: (mode: ResetMode) => void;
  loginId: string;
  setLoginId: (v: string) => void;
  loginPassword: string;
  setLoginPassword: (v: string) => void;
  showPassword: boolean;
  setShowPassword: (v: boolean | ((prev: boolean) => boolean)) => void;
  loginError: string;
  loginBusy: boolean;
  /** Canvas captcha: typed value + expected code + refresh signal (parent-owned). */
  loginCaptcha: string;
  setLoginCaptcha: (v: string) => void;
  loginCaptchaCode: string;
  setLoginCaptchaCode: (v: string) => void;
  loginCaptchaRefresh: number;
  setLoginCaptchaRefresh: Dispatch<SetStateAction<number>>;
  /** Failed-attempt counter (drives the canvas captcha lockout). */
  loginCaptchaFailed: number;
  setLoginCaptchaFailed: Dispatch<SetStateAction<number>>;
  /** True while the canvas captcha is locked out (submit disabled). */
  loginCaptchaLocked: boolean;
  setLoginCaptchaLocked: (v: boolean) => void;
  /** Cloudflare Turnstile token (server-side captcha; "" until solved). */
  loginTurnstileToken: string;
  setLoginTurnstileToken: (v: string) => void;
  onSubmitLogin: () => void;
  onForgotPassword: () => void;
  signupForm: { fullName: string; designation: string; email: string; password: string };
  setSignupForm: (form: { fullName: string; designation: string; email: string; password: string }) => void;
  signupError: string;
  signupMsg: string;
  signupBusy: boolean;
  /** Canvas captcha: typed value + expected code + refresh signal (parent-owned). */
  signupCaptcha: string;
  setSignupCaptcha: (v: string) => void;
  signupCaptchaCode: string;
  setSignupCaptchaCode: (v: string) => void;
  signupCaptchaRefresh: number;
  setSignupCaptchaRefresh: Dispatch<SetStateAction<number>>;
  /** Failed-attempt counter (drives the canvas captcha lockout). */
  signupCaptchaFailed: number;
  setSignupCaptchaFailed: Dispatch<SetStateAction<number>>;
  /** True while the canvas captcha is locked out (submit disabled). */
  signupCaptchaLocked: boolean;
  setSignupCaptchaLocked: (v: boolean) => void;
  /** Cloudflare Turnstile token (server-side captcha; "" until solved). */
  signupTurnstileToken: string;
  setSignupTurnstileToken: (v: string) => void;
  onSubmitSignup: () => void;
  resetBusy: boolean;
  resetMsg: string;
  resetError: string;
  newPassword: string;
  setNewPassword: (v: string) => void;
  confirmPassword: string;
  setConfirmPassword: (v: string) => void;
  onSetNewPassword: () => void;
  isSupabaseConfigured: boolean;
};

/** Centered loading screen shown while the initial session hydrates. */
export function PortalLoadingScreen() {
  return (
    <div className="ec-login-page min-h-screen flex items-center justify-center p-4">
      <div className="flex flex-col items-center gap-4 text-center" role="status" aria-busy="true">
        <Loader2 size={44} className="animate-spin ec-login-spin" aria-hidden />
        <p className="text-base font-semibold ec-login-title">प्रणाली खुल्दैछ... / Loading Portal...</p>
        <p className="text-sm ec-login-muted">सत्र जाँच हुँदैछ — कृपया पर्खनुहोस् (Checking your session…)</p>
      </div>
    </div>
  );
}

const inputWrap =
  "ec-login-input flex items-center gap-2.5 px-3.5 py-2.5 transition";
const inputCls =
  "ec-login-input-text w-full bg-transparent text-sm outline-none";
const labelCls = "ec-login-label block text-sm font-semibold";
const fieldCls = "flex flex-col gap-1.5";
const primaryBtn =
  "ec-login-primary inline-flex w-full items-center justify-center gap-2 px-5 py-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60";
const errorCls =
  "ec-login-error flex items-start gap-2 px-3.5 py-2.5 text-sm font-medium";

export default function GovernmentLoginPortal(props: LoginPortalProps) {
  const {
    language,
    setLanguage,
    letterhead,
    municipality,
    authTab,
    setAuthTab,
    resetMode,
    setResetMode,
    loginId,
    setLoginId,
    loginPassword,
    setLoginPassword,
    showPassword,
    setShowPassword,
    loginError,
    loginBusy,
    loginCaptcha,
    setLoginCaptcha,
    loginCaptchaCode,
    setLoginCaptchaCode,
    loginCaptchaRefresh,
    setLoginCaptchaRefresh,
    loginCaptchaFailed,
    setLoginCaptchaFailed,
    loginCaptchaLocked,
    setLoginCaptchaLocked,
    loginTurnstileToken,
    setLoginTurnstileToken,
    onSubmitLogin,
    onForgotPassword,
    signupForm,
    setSignupForm,
    signupError,
    signupMsg,
    signupBusy,
    signupCaptcha,
    setSignupCaptcha,
    signupCaptchaCode,
    setSignupCaptchaCode,
    signupCaptchaRefresh,
    setSignupCaptchaRefresh,
    signupCaptchaFailed,
    setSignupCaptchaFailed,
    signupCaptchaLocked,
    setSignupCaptchaLocked,
    signupTurnstileToken,
    setSignupTurnstileToken,
    onSubmitSignup,
    resetBusy,
    resetMsg,
    resetError,
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    onSetNewPassword,
    isSupabaseConfigured,
  } = props;

  // Local red captcha errors (shown above the parent's auth errors).
  const [loginCaptchaError, setLoginCaptchaError] = useState("");
  const [signupCaptchaError, setSignupCaptchaError] = useState("");

  const lh = letterhead;
  const emblemSrc = (typeof lh?.leftLogo === "string" ? lh.leftLogo : "") || (typeof lh?.rightLogo === "string" ? lh.rightLogo : "");
  const muniProfile = normalizeMunicipality(municipality ?? undefined);
  const developerCredit = (muniProfile.developerCredit || "").trim() || "Proudly Developed by Sudip Hayu";
  /* Municipality identity from master_settings.municipality (Settings),
     falling back cleanly to the demo profile when not customized. */
  const municipalityDisplayName = municipalityNameFor(municipality, language);
  const municipalitySubtitle = officeTitleFor(muniProfile, language);

  const switchTab = (tab: AuthTab) => {
    setAuthTab(tab);
    setResetMode("login");
    // Fresh captcha on every tab switch (the SecurityCaptcha components
    // regenerate + clear their input when the refresh signal changes).
    if (tab === "signup") setSignupCaptchaRefresh((n) => n + 1);
    else setLoginCaptchaRefresh((n) => n + 1);
  };

  /* Strict captcha gate: runs BEFORE the parent's Supabase auth call.
     On mismatch the request is blocked, the red error is shown, and a
     fresh code is generated with the input cleared. */
  const handleSubmitLogin = () => {
    if (loginCaptchaLocked) return;
    if (!isCaptchaValid(loginCaptcha, loginCaptchaCode)) {
      setLoginCaptchaError(language === "ne" ? CAPTCHA_ERROR_MESSAGE : CAPTCHA_ERROR_MESSAGE_EN);
      setLoginCaptcha("");
      setLoginCaptchaFailed((n) => n + 1);
      setLoginTurnstileToken("");
      setLoginCaptchaRefresh((n) => n + 1);
      return;
    }
    setLoginCaptchaError("");
    if (isTurnstileEnabled && !loginTurnstileToken) {
      setLoginCaptchaError(language === "ne" ? TURNSTILE_ERROR_MESSAGE : TURNSTILE_ERROR_MESSAGE_EN);
      setLoginCaptcha("");
      setLoginCaptchaFailed((n) => n + 1);
      setLoginTurnstileToken("");
      setLoginCaptchaRefresh((n) => n + 1);
      return;
    }
    onSubmitLogin();
  };

  const handleSubmitSignup = () => {
    if (signupCaptchaLocked) return;
    if (!isCaptchaValid(signupCaptcha, signupCaptchaCode)) {
      setSignupCaptchaError(language === "ne" ? CAPTCHA_ERROR_MESSAGE : CAPTCHA_ERROR_MESSAGE_EN);
      setSignupCaptcha("");
      setSignupCaptchaFailed((n) => n + 1);
      setSignupTurnstileToken("");
      setSignupCaptchaRefresh((n) => n + 1);
      return;
    }
    setSignupCaptchaError("");
    if (isTurnstileEnabled && !signupTurnstileToken) {
      setSignupCaptchaError(language === "ne" ? TURNSTILE_ERROR_MESSAGE : TURNSTILE_ERROR_MESSAGE_EN);
      setSignupCaptcha("");
      setSignupCaptchaFailed((n) => n + 1);
      setSignupTurnstileToken("");
      setSignupCaptchaRefresh((n) => n + 1);
      return;
    }
    onSubmitSignup();
  };

  const eyeBtn = (
    <button
      type="button"
      className="ec-login-eye shrink-0 rounded-md p-1 transition"
      onClick={() => setShowPassword((v) => !v)}
      title={showPassword ? "पासवर्ड लुकाउनुहोस्" : "पासवर्ड देखाउनुहोस्"}
      aria-label={showPassword ? "Hide password" : "Show password"}
    >
      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  );

  const L = (ne: string, en: string) => (language === "ne" ? ne : en);

  return (
    <div className="ec-login-page min-h-screen flex items-center justify-center p-4">
      <main className="app-shell w-full max-w-md">
        <div className="ec-login-card relative overflow-hidden">
          {/* Language toggle — top-right corner of the card */}
          <div className="absolute right-4 top-4 z-10">
            <LanguageToggle language={language} setLanguage={setLanguage} />
          </div>

          {/* Portal branding header */}
          <div className="ec-login-head flex flex-col items-center px-6 pb-5 pt-8 text-center sm:px-8">
            {emblemSrc ? (
              <img src={emblemSrc} alt="" className="mb-3 h-16 w-auto max-w-[120px] object-contain" />
            ) : (
              <span className="ec-login-mark mb-3 flex h-16 w-16 items-center justify-center">
                <Building2 size={32} aria-hidden />
              </span>
            )}
            <h1 className="ec-login-title text-xl font-extrabold leading-snug sm:text-2xl" data-no-translate>
              {municipalityDisplayName}
            </h1>
            <p className="ec-login-sub mt-1 text-sm font-semibold" data-no-translate>
              {municipalitySubtitle}
            </p>
            <p className="ec-login-sub mt-1 text-sm font-semibold" data-no-translate>
              {language === "ne" ? "आयोजना व्यवस्थापन प्रणाली" : "Project Management System"}
            </p>
            <p className="ec-login-muted mt-2 text-xs font-medium">
              {developerCredit}
            </p>
          </div>

          <div className="px-6 pb-6 pt-4 sm:px-8 sm:pb-8">
            {resetMode === "setnew" ? (
              /* ---- Set new password (recovery link) ---- */
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onSetNewPassword();
                }}
                className="flex flex-col gap-4"
              >
                <div className="text-center">
                  <h2 className="ec-login-title text-base font-bold">{L("नयाँ पासवर्ड सेट गर्नुहोस्", "Set New Password")}</h2>
                  <p className="ec-login-muted mt-1 text-sm">{L("नयाँ पासवर्ड राख्नुहोस्।", "Enter your new password.")}</p>
                </div>
                <label className={fieldCls}>
                  <span className={labelCls}>{L("नयाँ पासवर्ड", "New Password")}</span>
                  <span className={inputWrap}>
                    <KeyRound size={17} className="ec-login-icon shrink-0" />
                    <input
                      autoFocus
                      type={showPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      className={inputCls}
                    />
                    {eyeBtn}
                  </span>
                </label>
                <label className={fieldCls}>
                  <span className={labelCls}>{L("पासवर्ड पुष्टि गर्नुहोस्", "Confirm Password")}</span>
                  <span className={inputWrap}>
                    <KeyRound size={17} className="ec-login-icon shrink-0" />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      className={inputCls}
                    />
                  </span>
                </label>
                {resetError && (
                  <p className={errorCls} role="alert">
                    <CircleAlert size={16} className="mt-0.5 shrink-0" />
                    <span>{resetError}</span>
                  </p>
                )}
                <button type="submit" className={primaryBtn} disabled={resetBusy}>
                  {resetBusy ? <Loader2 size={17} className="animate-spin" /> : <KeyRound size={17} />}
                  {resetBusy ? L("सेभ हुँदैछ…", "Saving…") : L("नयाँ पासवर्ड सेट गर्नुहोस्", "Set New Password")}
                </button>
              </form>
            ) : (
              <>
                {/* ---- Two clean tabs ---- */}
                <div
                  className="ec-login-tabs mb-5 grid grid-cols-2 gap-1 p-1"
                  role="tablist"
                  aria-label={L("लगइन वा दर्ता", "Login or Sign Up")}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === "login"}
                    className={`inline-flex items-center justify-center gap-2 rounded px-3 py-2.5 text-sm font-bold transition ${
                      authTab === "login"
                        ? "ec-login-tab-active"
                        : "ec-login-tab"
                    }`}
                    onClick={() => switchTab("login")}
                  >
                    <LogIn size={16} /> {L("लगइन", "Sign In")}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authTab === "signup"}
                    className={`inline-flex items-center justify-center gap-2 rounded px-3 py-2.5 text-sm font-bold transition ${
                      authTab === "signup"
                        ? "ec-login-tab-active"
                        : "ec-login-tab"
                    }`}
                    onClick={() => switchTab("signup")}
                  >
                    <UserPlus size={16} /> {L("नयाँ कर्मचारी दर्ता", "Sign Up")}
                  </button>
                </div>

                {authTab === "signup" ? (
                  /* ---- Sign Up tab ---- */
                  <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSubmitSignup();
                  }}
                  className="flex flex-col gap-4"
                >
                    <label className={fieldCls}>
                      <span className={labelCls}>{L("पूरा नाम", "Full Name")}</span>
                      <span className={inputWrap}>
                        <UserRound size={17} className="ec-login-icon shrink-0" />
                        <input
                          autoFocus
                          value={signupForm.fullName}
                          onChange={(e) => setSignupForm({ ...signupForm, fullName: e.target.value })}
                          placeholder="e.g. Er. Ram Bahadur Thapa"
                          autoComplete="name"
                          className={inputCls}
                        />
                      </span>
                    </label>
                    <label className={fieldCls}>
                      <span className={labelCls}>{L("पद", "Designation")}</span>
                      <span className={inputWrap}>
                        <Briefcase size={17} className="ec-login-icon shrink-0" />
                        <input
                          value={signupForm.designation}
                          onChange={(e) => setSignupForm({ ...signupForm, designation: e.target.value })}
                          placeholder="e.g. Sub-Engineer / Computer Operator"
                          autoComplete="organization-title"
                          className={inputCls}
                        />
                      </span>
                    </label>
                    <label className={fieldCls}>
                      <span className={labelCls}>{L("इमेल", "Email")}</span>
                      <span className={inputWrap}>
                        <Mail size={17} className="ec-login-icon shrink-0" />
                        <input
                          value={signupForm.email}
                          onChange={(e) => setSignupForm({ ...signupForm, email: e.target.value })}
                          placeholder="you@gmail.com"
                          autoComplete="email"
                          inputMode="email"
                          className={inputCls}
                        />
                      </span>
                    </label>
                    <label className={fieldCls}>
                      <span className={labelCls}>{L("पासवर्ड", "Password")}</span>
                      <span className={inputWrap}>
                        <KeyRound size={17} className="ec-login-icon shrink-0" />
                        <input
                          type={showPassword ? "text" : "password"}
                          value={signupForm.password}
                          onChange={(e) => setSignupForm({ ...signupForm, password: e.target.value })}
                          placeholder="•••••••• (min. 6 characters)"
                          autoComplete="new-password"
                          className={inputCls}
                        />
                        {eyeBtn}
                      </span>
                    </label>
                    <p className="ec-login-muted text-xs leading-relaxed">
                      {L(
                        "नयाँ दर्ता स्वतः सब-इन्जिनियर / अपरेटरका रूपमा हुन्छ। इन्जिनियर (प्रशासक) ले पछि भूमिका परिवर्तन गर्न सक्नुहुन्छ।",
                        "New accounts always start as Sub-Engineer / Operator — the Engineer Admin can change roles later.",
                      )}
                    </p>
                    <SecurityCaptcha
                      id="signup-captcha-input"
                      value={signupCaptcha}
                      onChange={(v) => {
                        setSignupCaptcha(v);
                        if (signupCaptchaError) setSignupCaptchaError("");
                      }}
                      onCodeChange={setSignupCaptchaCode}
                      refreshSignal={signupCaptchaRefresh}
                      failedSignal={signupCaptchaFailed}
                      onExpired={() => setSignupCaptchaError(language === "ne" ? CAPTCHA_EXPIRED_MESSAGE : CAPTCHA_EXPIRED_MESSAGE_EN)}
                      onLockedChange={setSignupCaptchaLocked}
                      disabled={signupBusy}
                      invalid={!!signupCaptchaError}
                      language={language}
                    />
                    <TurnstileCaptcha
                      onTokenChange={setSignupTurnstileToken}
                      resetSignal={signupCaptchaRefresh}
                      disabled={signupBusy}
                    />
                    {signupCaptchaError && (
                      <p className={errorCls} role="alert">
                        <CircleAlert size={16} className="mt-0.5 shrink-0" />
                        <span>{signupCaptchaError}</span>
                      </p>
                    )}
                    {signupError && (
                      <p className={errorCls} role="alert">
                        <CircleAlert size={16} className="mt-0.5 shrink-0" />
                        <span>{signupError}</span>
                      </p>
                    )}
                    {signupMsg && (
                      <div
                        className="ec-login-success flex items-start gap-2.5 px-3.5 py-3 text-sm font-medium"
                        role="status"
                      >
                        <Mail size={17} className="mt-0.5 shrink-0" />
                        <span>{signupMsg}</span>
                      </div>
                    )}
                    <button type="submit" className={primaryBtn} disabled={signupBusy || signupCaptchaLocked}>
                      {signupBusy ? <Loader2 size={17} className="animate-spin" /> : <UserPlus size={17} />}
                      {signupBusy ? L("दर्ता हुँदैछ…", "Signing up…") : L("नयाँ कर्मचारी दर्ता", "Sign Up")}
                    </button>
                  </form>
                ) : (
                  /* ---- Sign In tab ---- */
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (resetMode === "forgot") onForgotPassword();
                      else handleSubmitLogin();
                    }}
                    className="flex flex-col gap-4"
                  >
                    <label className={fieldCls}>
                      <span className={labelCls}>{L("इमेल", "Email")}</span>
                      <span className={inputWrap}>
                        <UserRound size={17} className="ec-login-icon shrink-0" />
                        <input
                          autoFocus
                          value={loginId}
                          onChange={(e) => setLoginId(e.target.value)}
                          placeholder={muniProfile.email ? `you@${muniProfile.email.split("@")[1] || "example.gov.np"}` : "you@example.gov.np"}
                          autoComplete="username"
                          inputMode="email"
                          className={inputCls}
                        />
                      </span>
                    </label>

                    {resetMode === "login" && (
                      <>
                        <label className={fieldCls}>
                          <span className={labelCls}>{L("पासवर्ड", "Password")}</span>
                          <span className={inputWrap}>
                            <KeyRound size={17} className="ec-login-icon shrink-0" />
                            <input
                              type={showPassword ? "text" : "password"}
                              value={loginPassword}
                              onChange={(e) => setLoginPassword(e.target.value)}
                              placeholder="••••••••"
                              autoComplete="current-password"
                              className={inputCls}
                            />
                            {eyeBtn}
                          </span>
                        </label>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            className="ec-login-link text-sm font-semibold underline-offset-2 transition hover:underline"
                            onClick={() => setResetMode("forgot")}
                          >
                            {L("पासवर्ड बिर्सनुभयो?", "Forgot Password?")}
                          </button>
                        </div>
                        <SecurityCaptcha
                          id="login-captcha-input"
                          value={loginCaptcha}
                          onChange={(v) => {
                            setLoginCaptcha(v);
                            if (loginCaptchaError) setLoginCaptchaError("");
                          }}
                          onCodeChange={setLoginCaptchaCode}
                          refreshSignal={loginCaptchaRefresh}
                          failedSignal={loginCaptchaFailed}
                          onExpired={() => setLoginCaptchaError(language === "ne" ? CAPTCHA_EXPIRED_MESSAGE : CAPTCHA_EXPIRED_MESSAGE_EN)}
                          onLockedChange={setLoginCaptchaLocked}
                          disabled={loginBusy}
                          invalid={!!loginCaptchaError}
                          language={language}
                        />
                        <TurnstileCaptcha
                          onTokenChange={setLoginTurnstileToken}
                          resetSignal={loginCaptchaRefresh}
                          disabled={loginBusy}
                        />
                        {loginCaptchaError && (
                          <p className={errorCls} role="alert">
                            <CircleAlert size={16} className="mt-0.5 shrink-0" />
                            <span>{loginCaptchaError}</span>
                          </p>
                        )}
                      </>
                    )}

                    {resetMode === "forgot" && (
                      <p className="ec-login-muted text-sm leading-relaxed">
                        {L(
                          "इमेल लेखेर रिसेट लिङ्क पठाउनुहोस् बटन थिच्नुहोस् — Supabase बाट रिसेट लिङ्क आउँछ।",
                          "Enter your email and tap Send Reset Link — Supabase will email you a reset link.",
                        )}
                      </p>
                    )}

                    {loginError && (
                                          <p className={errorCls} role="alert">
                                            <CircleAlert size={16} className="mt-0.5 shrink-0" />
                                            <span>{loginError}</span>
                                          </p>
                                        )}{loginError.includes("pending")||loginError.includes("Super Admin")&&(
                                          <p className="gov-error-pending flex items-center gap-2 px-3 py-2 rounded bg-amber-100 text-amber-900 text-sm font-medium mt-1" role="alert">
                                            <CircleAlert size={14} className="shrink-0" />
                                            <span className="font-bold">{loginError}</span>
                                          </p>
                                        )}
                    {resetError && (
                      <p className={errorCls} role="alert">
                        <CircleAlert size={16} className="mt-0.5 shrink-0" />
                        <span>{resetError}</span>
                      </p>
                    )}
                    {resetMsg && (
                      <p
                        className="ec-login-success flex items-start gap-2 px-3.5 py-2.5 text-sm font-medium"
                        role="status"
                      >
                        <Mail size={16} className="mt-0.5 shrink-0" />
                        <span>{resetMsg}</span>
                      </p>
                    )}
                    {signupMsg && (
                      <div
                        className="ec-login-success flex items-start gap-2.5 px-3.5 py-3 text-sm font-medium"
                        role="status"
                      >
                        <Mail size={17} className="mt-0.5 shrink-0" />
                        <span>{signupMsg}</span>
                      </div>
                    )}

                    {!isSupabaseConfigured && (
                      <p className={errorCls} role="alert">
                        <CircleAlert size={16} className="mt-0.5 shrink-0" />
                        <span>
                          {L(
                            "Supabase कन्फिगर गरिएको छैन — .env मा VITE_SUPABASE_URL र VITE_SUPABASE_ANON_KEY राख्नुहोस्।",
                            "Supabase is not configured — set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.",
                          )}
                        </span>
                      </p>
                    )}

                    {resetMode === "forgot" ? (
                      <div className="flex flex-col gap-2.5">
                        <button type="submit" className={primaryBtn} disabled={resetBusy}>
                          {resetBusy ? <Loader2 size={17} className="animate-spin" /> : <Mail size={17} />}
                          {resetBusy ? L("पठाउँदैछ…", "Sending…") : L("रिसेट लिङ्क पठाउनुहोस्", "Send Reset Link")}
                        </button>
                        <button
                          type="button"
                          className="ec-login-back inline-flex w-full items-center justify-center gap-2 px-5 py-3 text-sm font-bold transition"
                          onClick={() => setResetMode("login")}
                        >
                          ← {L("लगइनमा फर्कनुहोस्", "Back to Login")}
                        </button>
                      </div>
                    ) : (
                      <button type="submit" className={primaryBtn} disabled={loginBusy || loginCaptchaLocked}>
                        {loginBusy ? <Loader2 size={17} className="animate-spin" /> : <Lock size={17} />}
                        {loginBusy ? L("लगइन हुँदैछ…", "Signing in…") : L("लगइन गर्नुहोस्", "Sign In")}
                      </button>
                    )}
                  </form>
                )}
              </>
            )}

            {/* Security note */}
            <p className="ec-login-foot mt-6 flex items-center justify-center gap-1.5 pt-4 text-center text-xs font-medium">
              <ShieldCheck size={14} className="ec-login-shield shrink-0" />
              {L("प्राविधिक तथा प्रशासनिक कर्मचारीहरूका लागि मात्र", "Authorized Technical & Administrative Staff Only")}
            </p>

            {/* Back to the personal website (subtle, below the portal card footer) */}
            <p className="mt-3 text-center">
              <button
                type="button"
                onClick={() => navigateSpa("/")}
                className="ec-login-muted text-xs font-medium underline-offset-2 transition hover:underline"
                title={L("व्यक्तिगत वेबसाइटमा फर्कनुहोस्", "Back to Website")}
              >
                ← Back to Website
              </button>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
