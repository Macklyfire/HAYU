import { useEffect, useState, type ImgHTMLAttributes } from "react";
import { isPrivateSignaturePath, signStaffSignature } from "@/lib/signature";

export function StaffSignatureImage({ path, ...props }: Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & { path?: string | null }) {
  const [image, setImage] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    if (!isPrivateSignaturePath(path)) return;
    let active = true;
    const refresh = () => {
      void signStaffSignature(path).then((url) => {
        if (active) setImage(url ? { path, url } : null);
      }).catch(() => { if (active) setImage(null); });
    };
    refresh();
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 90_000);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [path]);

  return image && image.path === path
    ? <img {...props} src={image.url} alt={props.alt ?? ""} crossOrigin="anonymous" referrerPolicy="no-referrer" />
    : <span className={props.className} aria-hidden="true" />;
}
