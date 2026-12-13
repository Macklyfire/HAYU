import { useEffect, useRef, useState } from "react";
import { Lock, RefreshCw } from "lucide-react";

/* ------------------------------------------------------------------ */
/* Canvas Security Captcha (सुरक्षा कोड)                                */
/*                                                                     */
/* Renders a randomly generated 5-character code on a 150×42 canvas  */
/* with slight per-character rotation, random noise dots and         */
/* criss-crossing background lines so automated bots cannot read it. */
/* The code exists only as canvas pixels (never as DOM text) and is  */
/* reported to the parent via `onCodeChange` for strict validation   */
/* before any Supabase auth call.                                    */
/*                                                                     */
/* Hardening:                                                          */
/* - Expiry: the code auto-regenerates after 5 minutes; if the user  */
/*   had already started typing, `onExpired` fires so the parent can */
/*   show the expiry error.                                          */
/* - Lockout: after 5 failed attempts (signalled via `failedSignal`) */
/*   the captcha locks for 60 seconds — input + refresh disabled,    */
/*   countdown shown, parent notified via `onLockedChange`.          */
/* - `refreshSignal` (tab switch / modal open / success) fully       */
/*   resets the code, attempt counter and lockout.                   */
/* ------------------------------------------------------------------ */

export const CAPTCHA_ERROR_MESSAGE =
  "सुरक्षा कोड मिलेन! कृपया पुनः प्रयास गर्नुहोस्।";

export const CAPTCHA_ERROR_MESSAGE_EN =
  "Invalid security code! Please try again.";

export const CAPTCHA_EXPIRED_MESSAGE =
  "सुरक्षा कोडको समय सकियो! कृपया नयाँ कोड टाइप गर्नुहोस्।";

export const CAPTCHA_EXPIRED_MESSAGE_EN =
  "Security code expired! Please enter the new code.";

export const CAPTCHA_LOCKOUT_MESSAGE = (seconds: number): string =>
  `धेरै पटक गलत प्रयास! कृपया ${seconds} सेकेन्ड पर्खनुहोस्।`;

export const CAPTCHA_LOCKOUT_MESSAGE_EN = (seconds: number): string =>
  `Too many failed attempts! Please wait ${seconds} seconds.`;

/** A code stays valid for 5 minutes, then auto-regenerates. */
export const CAPTCHA_TTL_MS = 5 * 60 * 1000;
/** Failed attempts allowed before the 60-second lockout kicks in. */
export const CAPTCHA_MAX_ATTEMPTS = 5;
/** Lockout duration after too many failed attempts. */
export const CAPTCHA_LOCKOUT_MS = 60 * 1000;

/** Alphabet excludes confusing characters: 0/O and 1/I/l. */
const CAPTCHA_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CAPTCHA_LENGTH = 5;
const CANVAS_WIDTH = 150;
const CANVAS_HEIGHT = 42;

/** Generate a fresh random 5-character security code. */
export const generateCaptchaCode = (): string => {
  const arr = new Uint32Array(CAPTCHA_LENGTH);
  try {
    crypto.getRandomValues(arr);
  } catch {
    for (let i = 0; i < CAPTCHA_LENGTH; i++) {
      arr[i] = Math.floor(Math.random() * 0xffffffff);
    }
  }
  let code = "";
  for (let i = 0; i < CAPTCHA_LENGTH; i++) {
    code += CAPTCHA_CHARS[arr[i] % CAPTCHA_CHARS.length];
  }
  return code;
};

/** Case-insensitive, trimmed captcha comparison. */
export const isCaptchaValid = (input: string, expected: string): boolean =>
  !!expected &&
  String(input ?? "").trim().toLowerCase() === String(expected).trim().toLowerCase();

const randomBetween = (min: number, max: number): number =>
  min + Math.random() * (max - min);

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

const CHAR_COLORS = ["#0f3d3a", "#7f1d1d", "#1e3a5f", "#14532d", "#581c87", "#9a3412"];
const CHAR_FONTS = [
  "bold 25px Arial, sans-serif",
  "bold 23px Georgia, serif",
  "bold 24px 'Courier New', monospace",
  "bold 26px Verdana, sans-serif",
];
const LINE_COLORS = [
  "rgba(15,61,58,0.35)",
  "rgba(148,163,184,0.55)",
  "rgba(185,28,28,0.28)",
  "rgba(30,58,95,0.35)",
];

/** Draw the code with rotation, noise dots and criss-crossing lines. */
function drawCaptcha(canvas: HTMLCanvasElement, code: string): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Light background
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Criss-crossing background lines
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = pick(LINE_COLORS);
    ctx.lineWidth = randomBetween(0.8, 1.8);
    ctx.beginPath();
    ctx.moveTo(randomBetween(-10, CANVAS_WIDTH * 0.4), randomBetween(0, CANVAS_HEIGHT));
    ctx.lineTo(
      randomBetween(CANVAS_WIDTH * 0.6, CANVAS_WIDTH + 10),
      randomBetween(0, CANVAS_HEIGHT),
    );
    ctx.stroke();
  }

  // Random noise dots
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = pick(LINE_COLORS);
    ctx.beginPath();
    ctx.arc(
      randomBetween(0, CANVAS_WIDTH),
      randomBetween(0, CANVAS_HEIGHT),
      randomBetween(0.6, 1.8),
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  // Characters with slight individual rotation
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const slot = CANVAS_WIDTH / (code.length + 0.6);
  code.split("").forEach((ch, i) => {
    const x = slot * (i + 0.8);
    const y = CANVAS_HEIGHT / 2 + randomBetween(-4, 4);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(randomBetween(-0.35, 0.35));
    ctx.font = pick(CHAR_FONTS);
    ctx.fillStyle = pick(CHAR_COLORS);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });

  // One wavy foreground line across the text
  ctx.strokeStyle = "rgba(30,58,95,0.25)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, randomBetween(8, CANVAS_HEIGHT - 8));
  ctx.bezierCurveTo(
    CANVAS_WIDTH * 0.3,
    randomBetween(0, CANVAS_HEIGHT),
    CANVAS_WIDTH * 0.7,
    randomBetween(0, CANVAS_HEIGHT),
    CANVAS_WIDTH,
    randomBetween(8, CANVAS_HEIGHT - 8),
  );
  ctx.stroke();
}

export type SecurityCaptchaProps = {
  /** Current user-typed captcha value (controlled by the parent form). */
  value: string;
  onChange: (value: string) => void;
  /** Reports the current expected code to the parent for validation. */
  onCodeChange?: (code: string) => void;
  /**
   * Increment this number from the parent to force a FULL reset —
   * fresh code, cleared input, attempt counter and lockout cleared
   * (e.g. on tab switch, modal open, or after a successful signup).
   */
  refreshSignal?: number;
  /**
   * Increment this number from the parent to register ONE failed
   * attempt: fresh code + cleared input, and after
   * `CAPTCHA_MAX_ATTEMPTS` failures the 60s lockout engages.
   */
  failedSignal?: number;
  /**
   * Fired when the code expires (5 min) while the user had already
   * typed something — the parent typically shows the expiry error.
   */
  onExpired?: () => void;
  /** Fired whenever the lockout state changes (parent disables submit). */
  onLockedChange?: (locked: boolean) => void;
  disabled?: boolean;
  id?: string;
  /** When true, the input gets a red invalid border + aria-invalid. */
  invalid?: boolean;
  /** UI language for labels/placeholders (defaults to Nepali). */
  language?: "ne" | "en";
};

export default function SecurityCaptcha({
  value,
  onChange,
  onCodeChange,
  refreshSignal = 0,
  failedSignal = 0,
  onExpired,
  onLockedChange,
  disabled,
  id,
  invalid,
  language = "ne",
}: SecurityCaptchaProps) {
  const ne = language === "ne";
  const L = (neText: string, enText: string) => (ne ? neText : enText);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState<string>(() => generateCaptchaCode());
  const [issuedAt, setIssuedAt] = useState<number>(() => Date.now());
  const [attempts, setAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState<number>(() => Date.now());
  const prevSignalRef = useRef(refreshSignal);
  const prevFailedRef = useRef(failedSignal);

  // Latest-value refs so timer/signal effects never go stale.
  const valueRef = useRef(value);
  valueRef.current = value;
  const onExpiredRef = useRef(onExpired);
  onExpiredRef.current = onExpired;
  const onLockedChangeRef = useRef(onLockedChange);
  onLockedChangeRef.current = onLockedChange;
  const attemptsRef = useRef(attempts);
  attemptsRef.current = attempts;
  const lockedUntilRef = useRef(lockedUntil);
  lockedUntilRef.current = lockedUntil;

  /** Fresh code + cleared input + restarted 5-minute expiry window. */
  const regenerate = () => {
    setCode(generateCaptchaCode());
    setIssuedAt(Date.now());
    onChange("");
  };

  /** Full reset: fresh code plus attempts/lockout cleared. */
  const fullReset = () => {
    setAttempts(0);
    setLockedUntil(0);
    regenerate();
  };

  // Keep the parent's expected code in sync for pre-submit validation.
  useEffect(() => {
    onCodeChange?.(code);
  }, [code, onCodeChange]);

  // External refresh requests (tab switch / modal open / success).
  useEffect(() => {
    if (refreshSignal !== prevSignalRef.current) {
      prevSignalRef.current = refreshSignal;
      fullReset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshSignal]);

  // Failed-attempt signal: count it, engage lockout at the limit,
  // and always issue a fresh code with a cleared input.
  useEffect(() => {
    if (failedSignal !== prevFailedRef.current) {
      prevFailedRef.current = failedSignal;
      if (lockedUntilRef.current && Date.now() < lockedUntilRef.current) return;
      const next = attemptsRef.current + 1;
      setAttempts(next);
      if (next >= CAPTCHA_MAX_ATTEMPTS) {
        setLockedUntil(Date.now() + CAPTCHA_LOCKOUT_MS);
        setNow(Date.now());
      }
      regenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failedSignal]);

  // Redraw whenever a new code is generated.
  useEffect(() => {
    if (canvasRef.current) drawCaptcha(canvasRef.current, code);
  }, [code]);

  // Expiry: auto-regenerate after the TTL. If the user had already
  // typed something, notify the parent so it can show the expiry error.
  useEffect(() => {
    const remaining = issuedAt + CAPTCHA_TTL_MS - Date.now();
    if (remaining <= 0) return;
    const t = window.setTimeout(() => {
      if (valueRef.current) onExpiredRef.current?.();
      regenerate();
    }, remaining);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issuedAt]);

  const isLocked = !!lockedUntil && now < lockedUntil;
  const lockSecondsLeft = isLocked
    ? Math.max(1, Math.ceil((lockedUntil - now) / 1000))
    : 0;

  // Tick once per second while locked (drives the countdown display).
  useEffect(() => {
    if (!lockedUntil) return;
    const iv = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(iv);
  }, [lockedUntil]);

  // Unlock once the lockout window has passed: clear the counter and
  // issue a fresh code so the user can try again.
  useEffect(() => {
    if (lockedUntil && now >= lockedUntil) {
      setLockedUntil(0);
      setAttempts(0);
      regenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, lockedUntil]);

  // Notify the parent whenever the lock state flips (submit disabling).
  useEffect(() => {
    onLockedChangeRef.current?.(isLocked);
  }, [isLocked]);

  // When the parent flags the captcha invalid (mismatch), move focus
  // back into the input so the user can immediately retype the new code.
  useEffect(() => {
    if (invalid) inputRef.current?.focus();
  }, [invalid]);

  const inputId = id || "security-captcha-input";
  const inputDisabled = disabled || isLocked;

  return (
    <div className="flex flex-col gap-2">
      <span className="block text-sm font-bold text-[var(--ec-text)]" id={`${inputId}-label`}>
        {L("सुरक्षा कोड", "Security Code")} <span className="text-red-600">*</span>
      </span>
      <div className="flex items-center gap-2">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          style={{ width: "150px", height: "42px" }}
          className="shrink-0 rounded-md border border-[var(--ec-border)] bg-[#f1f5f9]"
          role="img"
          aria-label={L("सुरक्षा कोडको तस्विर — बक्समा देखिएका अक्षरहरू टाइप गर्नुहोस्", "Security captcha code image — type the characters shown in the box")}
        />
        <button
          type="button"
          onClick={() => {
            regenerate();
            inputRef.current?.focus();
          }}
          disabled={inputDisabled}
          title={L("नयाँ कोड बनाउनुहोस्", "Generate a new code")}
          aria-label={L("नयाँ कोड बनाउनुहोस्", "Refresh Captcha")}
          className="inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-md border border-[var(--ec-border)] bg-[var(--ec-panel)] px-3 text-xs font-bold text-[var(--ec-cyan)] transition hover:bg-[var(--ec-panel-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ec-cyan)]/40 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw size={15} aria-hidden />
          {L("नयाँ कोड", "Refresh Captcha")}
        </button>
      </div>
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        value={value}
        disabled={inputDisabled}
        onChange={(e) => {
          // Code expired between renders (e.g. throttled background tab):
          // regenerate instead of accepting a stale-code keystroke.
          if (Date.now() > issuedAt + CAPTCHA_TTL_MS) {
            regenerate();
            return;
          }
          onChange(e.target.value);
        }}
        placeholder={L("माथिको कोड टाइप गर्नुहोस्", "Enter Captcha")}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={10}
        aria-labelledby={`${inputId}-label`}
        aria-invalid={invalid || undefined}
        className={`h-[42px] w-full rounded-md border bg-[var(--ec-input)] px-3.5 text-sm font-semibold tracking-widest text-[var(--ec-text)] outline-none transition placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--ec-faint)] disabled:opacity-60 ${
          invalid
            ? "border-red-500 focus:border-red-600 focus:ring-2 focus:ring-red-500/25"
            : "border-[var(--ec-border)] focus:border-[var(--ec-cyan)] focus:ring-2 focus:ring-[var(--ec-cyan)]/20"
        }`}
      />
      {isLocked && (
        <p
          className="flex items-start gap-2 rounded-md border border-red-300/60 bg-red-500/10 px-3 py-2 text-sm font-medium text-[var(--ec-rose)]"
          role="alert"
        >
          <Lock size={15} className="mt-0.5 shrink-0" aria-hidden />
          <span>{ne ? CAPTCHA_LOCKOUT_MESSAGE(lockSecondsLeft) : CAPTCHA_LOCKOUT_MESSAGE_EN(lockSecondsLeft)}</span>
        </p>
      )}
    </div>
  );
}
