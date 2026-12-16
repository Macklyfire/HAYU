import ThekkaSathiMain from "./Main";
import { VerifyView } from "./VerifyView";
import { useThekkaPwa } from "./pwa";

/**
 * Entry component for /thekka-sathi.
 *
 * QR verification takes priority: when the URL carries ?verify=... (from a
 * scanned Section IV QR code) we render the public Document Verification
 * Certificate Card BEFORE any login gate, so an evaluating officer, bank
 * or client scanning on their phone immediately sees the verdict.
 */
export default function ThekkaSathi() {
  // PWA: inject the /thekka-manifest.json link + register the scoped
  // service worker (/thekka-sw.js, scope /thekka-sathi) only while this
  // module is mounted — `/`, `/pms` and `/evaluation` stay untouched.
  useThekkaPwa();

  let verifyCode: string | null = null;
  let verifyData: string | null = null;
  try {
    const params = new URLSearchParams(window.location.search);
    verifyCode = params.get("verify");
    verifyData = params.get("data");
  } catch {
    verifyCode = null;
    verifyData = null;
  }

  if (verifyCode) {
    return <VerifyView code={verifyCode} data={verifyData} />;
  }

  return <ThekkaSathiMain />;
}
