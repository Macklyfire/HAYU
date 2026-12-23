import { useEffect, useState } from "react";
import QRCode from "qrcode";

/**
 * Crisp vector SVG QR code (72px × 72px by default) generated with the
 * lightweight `qrcode` package. Renders inline SVG so printed Section IV
 * forms stay razor-sharp at any print resolution — no raster blur.
 */
export function QrCodeSvg({ value, size = 72 }: { value: string; size?: number }) {
  const [svg, setSvg] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    try {
      const maybePromise = QRCode.toString(
        value,
        { type: "svg", margin: 1, width: size * 4 },
        (err, s) => {
          if (cancelled) return;
          if (!err && s) setSvg(s);
        },
      ) as unknown;
      if (maybePromise && typeof (maybePromise as Promise<string>).then === "function") {
        (maybePromise as Promise<string>)
          .then((s) => { if (!cancelled && s) setSvg(s); })
          .catch(() => { /* callback fallback already handled */ });
      }
    } catch {
      /* leave placeholder */
    }
    return () => { cancelled = true; };
  }, [value, size]);

  if (!svg) {
      return (
        <div
          style={{ width: `${size}px`, height: `${size}px` }}
          className="flex items-center justify-center border border-slate-700 bg-slate-900 text-[8px] font-bold text-slate-400"
          aria-label="QR code loading"
        >
          QR
        </div>
      );
    }

  return (
    <div
      style={{ width: `${size}px`, height: `${size}px` }}
      className="shrink-0 overflow-hidden bg-white"
      // qrcode SVG output is generated locally from our own URL — safe.
      dangerouslySetInnerHTML={{ __html: svg }}
      role="img"
      aria-label={`QR verification code for ${value}`}
    />
  );
}
