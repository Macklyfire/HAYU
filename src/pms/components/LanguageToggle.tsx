import { useEffect, type Dispatch, type SetStateAction } from "react";
import { translateTextTree, type Language } from "@/pms/lib/translations";

export function LanguageToggle({ language, setLanguage }: { language: Language; setLanguage: Dispatch<SetStateAction<Language>> }) {
  useEffect(() => {
    const root = document.querySelector(".app-shell");
    if (!root) return;
    translateTextTree(root, language);
    const observer = new MutationObserver(() => translateTextTree(root, language));
    observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title", "aria-label"] });
    return () => observer.disconnect();
  }, [language]);

  const label = language === "ne" ? "नेपाली | English" : "English | नेपाली";
  const active = language === "ne" ? "नेपाली" : "English";
  const inactive = language === "ne" ? "English" : "नेपाली";

  return (
    <button
      type="button"
      className="language-toggle"
      onClick={() => setLanguage((curr) => (curr === "ne" ? "en" : "ne"))}
      aria-label={label}
      data-language={language}
      aria-pressed={language === "en"}
    >
      <span data-lang="ne">{active === "नेपाली" ? active : inactive}</span>
      <i>|</i>
      <span data-lang="en">{active === "English" ? active : inactive}</span>
    </button>
  );
}
