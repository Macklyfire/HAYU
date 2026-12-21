import { useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import ThekkaSathiMain from "./Main";
import { VerifyView } from "./VerifyView";
import { useThekkaPwa } from "./pwa";

export default function ThekkaSathi() {
  useThekkaPwa();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(search);
  const code = params.get("verify");
  const hasLegacyPayload = params.has("data");

  useEffect(() => {
    if (!hasLegacyPayload) return;
    navigate({ pathname, search: code ? `?verify=${encodeURIComponent(code)}` : "" }, { replace: true });
  }, [code, hasLegacyPayload, navigate, pathname]);

  return code ? <VerifyView key={code} code={code} /> : <ThekkaSathiMain />;
}
