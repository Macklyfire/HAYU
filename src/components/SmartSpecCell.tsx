import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import type { ExecutionMode } from "@/lib/estimate";
import {
  generateSmartItemDescription,
  smartSpecItemKey,
  type SmartSpecInput,
} from "@/lib/smartSpec";
import { withNormSpecBracket } from "@/data/norms";

/**
 * Inline-editable technical-specification cell for Tab 4 (AoC) and Tab 5 (BoQ).
 *
 * On screen the description is an auto-resizing <textarea>; in print it is a
 * clean formatted text block. Engineer edits persist to
 * `workspace_state.customDescriptions` (keyed by smartSpecItemKey) so AoC and
 * BoQ stay synchronized across reloads.
 *
 * Wiring follows the codebase's established bridge pattern (the usages sit on
 * a giant single-line JSX block in Index.tsx): Index stamps
 * `body[data-custom-descriptions]` + `body[data-smart-spec-inputs]` and
 * listens for "smart-spec-descriptions" events. Explicit props, when passed,
 * always win over the dataset fallback.
 */

export const SMART_SPEC_EVENT = "smart-spec-descriptions";

/** Synchronous in-memory mirror so bulk regeneration is visible immediately
 *  (the persisted dataset is re-stamped by Index after the state update). */
const memory: Record<string, string> = {};

/** In-memory mirror of manually-edited item keys (see manualDescriptions). */
const manualMemory: Record<string, boolean> = {};

const readDatasetMap = <T,>(name: string): Record<string, T> => {
  try {
    const raw = document.body?.dataset?.[name];
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, T>)
      : {};
  } catch {
    return {};
  }
};

/** Persist edited descriptions: memory mirror + window event for Index.tsx.
 *  `manual` marks the keys as engineer-edited (preserved by Regenerate);
 *  auto-generated refreshes omit it so they stay regenerable. */
export const persistSmartDescriptions = (
  entries: Record<string, string>,
  manual?: boolean,
): void => {
  Object.entries(entries).forEach(([k, v]) => {
    if (String(v).trim() === "") {
      delete memory[k];
      delete manualMemory[k];
    } else {
      memory[k] = String(v);
      if (manual) manualMemory[k] = true;
      else delete manualMemory[k];
    }
  });
  try {
    window.dispatchEvent(new CustomEvent(SMART_SPEC_EVENT, { detail: { entries, manual } }));
  } catch {
    /* window unavailable (SSR/tests) — memory mirror still applies */
  }
};

/** Spec inputs stamped by Index (rowId → SmartSpecInput). */
export const readSmartSpecInputs = (): Record<string, SmartSpecInput> =>
  readDatasetMap<SmartSpecInput>("smartSpecInputs");

/** Engineer-edited descriptions stamped by Index (itemKey → text). */
export const readCustomDescriptions = (): Record<string, string> =>
  readDatasetMap<string>("customDescriptions");

/** Manually-edited item keys stamped by Index (itemKey → true). */
export const readManualDescriptions = (): Record<string, boolean> =>
  readDatasetMap<boolean>("manualDescriptions");

/** Master Specifications library stamped by Index (master_settings.specifications). */
export const readMasterSpecifications = (): import("@/types/masterSpecification").MasterSpecification[] => {
  try {
    const raw = document.body?.dataset?.masterSpecifications;
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed as import("@/types/masterSpecification").MasterSpecification[])
      : [];
  } catch {
    return [];
  }
};

/** True when the item's description was manually edited by the engineer —
 *  "Regenerate Spec" must preserve it instead of overwriting. */
export const isManualDescription = (
  key: string,
  manualDescriptions?: Record<string, boolean>,
): boolean => {
  if (manualMemory[key]) return true;
  if (manualDescriptions && manualDescriptions[key]) return true;
  return !!readManualDescriptions()[key];
};

type ItemLike = {
  desc?: string;
  unit?: string;
  rate?: number;
  rowId?: string;
  sourceRowIds?: string[];
  /** Bare norm ref / spec code when carried on the item (bracket resolution). */
  normRefCode?: string;
  dorCode?: string;
  nrmId?: string;
};

/** Resolve the synthesizer input for a consolidated item from a rowId map. */
export const smartSpecInputForItem = (
  item: ItemLike,
  inputs: Record<string, SmartSpecInput>,
): SmartSpecInput | undefined => {
  if (item.rowId && inputs[item.rowId]) return inputs[item.rowId];
  const ids = Array.isArray(item.sourceRowIds) ? item.sourceRowIds : [];
  for (const id of ids) {
    if (inputs[id]) return inputs[id];
  }
  return undefined;
};

/**
 * Pure (non-React) mirror of the BoQ cell's displayed description:
 * manual engineer edits win verbatim; otherwise the generated smart spec
 * (or the raw norm description) gains the canonical bracket. Used by the
 * Full Estimate Package so Section 07 Technical Specifications prints the
 * EXACT same description as Section 04 BoQ (minus the trailing bracket) —
 * the two sections can never contradict each other.
 */
export const resolveBoqDisplayDescription = (
  item: ItemLike,
  mode: ExecutionMode,
  opts?: {
    specInputs?: Record<string, SmartSpecInput>;
    customDescriptions?: Record<string, string>;
    manualDescriptions?: Record<string, boolean>;
    masterSpecifications?: import("@/types/masterSpecification").MasterSpecification[];
  },
): string => {
  const key = smartSpecItemKey(item);
  const propCustom = opts?.customDescriptions?.[key];
  const bracketOf = (desc: string): string => {
    const s = String(desc ?? "");
    if (/\[(?:Norms|नर्म्स)\s*:/.test(s)) return s;
    return withNormSpecBracket(s, { ...item, desc: s });
  };
  if (isManualDescription(key, opts?.manualDescriptions)) {
    if (propCustom !== undefined && propCustom !== "") return propCustom;
    if (memory[key]) return memory[key];
    const stamped = readCustomDescriptions()[key];
    if (stamped) return stamped;
  }
  const base = opts?.specInputs
    ? smartSpecInputForItem(item, opts.specInputs)
    : smartSpecInputForItem(item, readSmartSpecInputs());
  if (base) {
    const specs =
      opts?.masterSpecifications && opts.masterSpecifications.length
        ? opts.masterSpecifications
        : Array.isArray(base.masterSpecifications) && base.masterSpecifications.length
          ? base.masterSpecifications
          : readMasterSpecifications();
    const input = specs.length ? { ...base, masterSpecifications: specs } : base;
    return bracketOf(generateSmartItemDescription(input, mode));
  }
  if (propCustom !== undefined && propCustom !== "") return propCustom;
  if (memory[key]) return memory[key];
  const stamped = readCustomDescriptions()[key];
  if (stamped) return stamped;
  return bracketOf(String(item.desc ?? ""));
};

/**
 * Bulk-regenerate specs for every item: computes fresh descriptions from the
 * stamped Rate Analysis inputs, persists them, and returns how many items
 * were regenerated. Manually-edited descriptions are preserved (skipped);
 * previously auto-generated ones are refreshed. Callers bump a local epoch
 * so visible cells re-resolve.
 */
export const regenerateAllSmartSpecs = (
  items: ItemLike[],
  mode: ExecutionMode,
  manualDescriptions?: Record<string, boolean>,
  masterSpecifications?: import("@/types/masterSpecification").MasterSpecification[],
): number => {
  const inputs = readSmartSpecInputs();
  const specs =
    masterSpecifications && masterSpecifications.length
      ? masterSpecifications
      : readMasterSpecifications();
  const entries: Record<string, string> = {};
  (Array.isArray(items) ? items : []).forEach((it) => {
    const input = smartSpecInputForItem(it, inputs);
    if (!input) return;
    const key = smartSpecItemKey(it);
    if (isManualDescription(key, manualDescriptions)) return;
    entries[key] = generateSmartItemDescription(
      specs.length ? { ...input, masterSpecifications: specs } : input,
      mode,
    );
  });
  const count = Object.keys(entries).length;
  if (count) persistSmartDescriptions(entries);
  return count;
};

type Props = {
  /** Consolidated item (desc + unit + rate form the persistence key). */
  item: ItemLike;
  /** Execution mode — contract (English) / user_committee (pure Nepali). */
  mode: ExecutionMode;
  /** Bump to force re-resolution (used after bulk regeneration). */
  epoch?: number;
  /**
   * Admin (engineer) gate: true → description is an editable <input>;
   * false/undefined → plain text (read-only). Falls back to
   * body[data-is-admin] stamped by Index.tsx when omitted.
   */
  isAdmin?: boolean;
  /** Optional direct props — win over the body-dataset bridge when passed. */
  customDescriptions?: Record<string, string>;
  /** Item keys manually edited by the engineer (preserved by Regenerate). */
  manualDescriptions?: Record<string, boolean>;
  specInputs?: Record<string, SmartSpecInput>;
  onDescriptionChange?: (key: string, text: string, manual?: boolean) => void;
};

export default function SmartSpecCell({
  item,
  mode,
  epoch = 0,
  isAdmin,
  customDescriptions,
  manualDescriptions,
  specInputs,
  onDescriptionChange,
}: Props) {
  const isUC = mode === "user_committee";
  /* Admin gate: explicit prop wins; Index.tsx stamps body[data-is-admin]
     (same bridge pattern as executionMode) for the giant-line usages. */
  const adminEditable =
    isAdmin ??
    (typeof document !== "undefined" && document.body.dataset.isAdmin === "1");
  const itemKey = smartSpecItemKey(item);
  const propCustom = customDescriptions?.[itemKey];
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const resolveInput = (): SmartSpecInput | undefined => {
    const base = specInputs
      ? smartSpecInputForItem(item, specInputs)
      : smartSpecInputForItem(item, readSmartSpecInputs());
    if (!base) return base;
    /* Attach the shared Master Specifications library (existing state —
       never fetched here) so the generator can resolve a master spec. */
    if (Array.isArray(base.masterSpecifications) && base.masterSpecifications.length) return base;
    const specs = readMasterSpecifications();
    return specs.length ? { ...base, masterSpecifications: specs } : base;
  };

  /* Exact bracket citation for this item — the generated spec already ends
     with `[Norms: <code>, Spec: <clause>]` (contract) or
     `[नर्म्स: <code>, स्पेसिफिकेसन: <clause>]` (user committee), so it is
     preserved verbatim. Only raw norm descriptions (no generated spec)
     gain the canonical `[Norms <ref> · Spec: <dorCode>]` suffix. */
  const bracketOf = (desc: string): string => {
    const s = String(desc ?? "");
    if (/\[(?:Norms|नर्म्स)\s*:/.test(s)) return s;
    return withNormSpecBracket(s, { ...item, desc: s });
  };

  const resolveText = (): string => {
    /* Manually edited descriptions are preserved verbatim. Auto-generated
       descriptions (persisted by Regenerate) are always re-synthesized from
       the current Rate Analysis input, so they pick up generator
       improvements automatically — stale phrasing never survives a reload.
       The "Regenerate All Specs" buttons remain for an explicit refresh. */
    if (isManualDescription(itemKey, manualDescriptions)) {
      if (propCustom !== undefined && propCustom !== "") return propCustom;
      if (memory[itemKey]) return memory[itemKey];
      const stamped = readCustomDescriptions()[itemKey];
      if (stamped) return stamped;
    }
    const input = resolveInput();
    if (input) return generateSmartItemDescription(input, mode);
    if (propCustom !== undefined && propCustom !== "") return propCustom;
    if (memory[itemKey]) return memory[itemKey];
    const stamped = readCustomDescriptions()[itemKey];
    if (stamped) return stamped;
    return String(item.desc ?? "");
  };

  /* Display text: auto-filled descriptions (generated spec / raw norm desc)
     gain the canonical bracket; admin-customized text is preserved verbatim
     (the admin may have edited the bracket itself). */
  const displayText = (raw: string): string => {
    const isCustom =
      (propCustom !== undefined && propCustom !== "" && raw === propCustom) ||
      (!!memory[itemKey] && raw === memory[itemKey]) ||
      raw === readCustomDescriptions()[itemKey];
    if (isCustom) return raw;
    /* Auto-generated text: keep the generator's exact clause bracket;
       raw norm text gains the canonical bracket. */
    return bracketOf(raw);
  };

  const [text, setText] = useState<string>(() => displayText(resolveText()));
  const [hasInput, setHasInput] = useState<boolean>(() => !!resolveInput());
  /* The text the engineer last typed/regenerated in THIS cell. While it
     matches the persisted value, re-resolution must not clobber typing
     (the persisted prop changes on every keystroke). */
  const localEditRef = useRef<string | null>(null);

  /* Re-resolve when the item, mode or bulk epoch changes (tab switches remount
     anyway; this covers mode flips and bulk regeneration without a remount).
     A propCustom change that merely echoes this cell's own typing is ignored. */
  useEffect(() => {
    setHasInput(!!resolveInput());
    if (localEditRef.current !== null && propCustom === localEditRef.current) return;
    localEditRef.current = null;
    setText(displayText(resolveText()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemKey, mode, epoch, propCustom]);

  /* Auto-resize the textarea to fit its content (screen only). */
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  const persist = (value: string, manual?: boolean) => {
    if (onDescriptionChange) {
      onDescriptionChange(itemKey, value, manual);
      if (String(value).trim() === "") {
        delete memory[itemKey];
        delete manualMemory[itemKey];
      } else {
        memory[itemKey] = value;
        if (manual) manualMemory[itemKey] = true;
        else delete manualMemory[itemKey];
      }
    } else {
      persistSmartDescriptions({ [itemKey]: value }, manual);
    }
  };

  const handleChange = (value: string) => {
    localEditRef.current = value;
    setText(value);
    /* Typing marks the description as manually edited — Regenerate will
       preserve it. Clearing the text removes the marker again. */
    persist(value, String(value).trim() !== "");
  };

  const handleRegenerate = () => {
    const input = resolveInput();
    if (!input) return;
    /* Explicit Regenerate Spec: regenerate from the current Master
       Specification / Rate Analysis even for a manually edited cell —
       the engineer asked for a fresh auto-generated description. */
    void 0;
    const fresh = bracketOf(generateSmartItemDescription(input, mode));
    localEditRef.current = fresh;
    setText(fresh);
    persist(fresh);
  };

  return (
    <div className="smart-spec-wrap">
      <div className="print:hidden">
        {adminEditable ? (
          /* Admin (engineer): single clean auto-resizing editable textarea
             holding the full technical description (no duplicate line). */
          <textarea
            ref={textareaRef}
            className="smart-spec-textarea"
            value={text}
            rows={2}
            placeholder={isUC ? "विवरण सम्पादन गर्नुहोस्" : "Edit description including spec references"}
            spellCheck={false}
            aria-label={isUC ? "कार्य विवरण (स्पेसिफिकेसन)" : "Work description (specification)"}
            title={isUC ? "सम्पादन गर्नुहोस् — परिवर्तन स्वतः सुरक्षित हुन्छ" : "Edit — changes save automatically"}
            onChange={(e) => handleChange(e.target.value)}
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          /* Non-admin: plain read-only text (no editor chrome). */
          <span className="smart-spec-readonly">{text}</span>
        )}
        {adminEditable && hasInput && (
          <button
            type="button"
            className="smart-spec-regen print:hidden"
            onClick={(e) => {
              e.stopPropagation();
              handleRegenerate();
            }}
            title={
              isUC
                ? "दर विश्लेषणबाट स्पेसिफिकेसन पुनः तयार गर्नुहोस्"
                : "Regenerate the specification from the current Rate Analysis"
            }
          >
            <RefreshCw size={11} /> {isUC ? "स्पेसिफिकेसन पुनः तयार गर्नुहोस्" : "Regenerate Spec"}
          </button>
        )}
      </div>
      <div className="smart-spec-print hidden print:block">{text}</div>
    </div>
  );
}
