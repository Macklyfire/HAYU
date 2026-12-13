import { useEffect, useRef, useState } from "react";

/**
 * Controlled numeric input that preserves intermediate typing states
 * ("1.", "0.", "-", ".5", "") while focused.
 *
 * Plain controlled inputs bound to a number (`value={n || ""}` +
 * `onChange={e => set(Number(e.target.value))}`) eat decimals: typing
 * "1." parses to 1 and React re-renders the field as "1", so the dot
 * (and everything after it) can never be entered. This component keeps
 * the raw text locally while focused and only normalizes the display
 * on blur (or when the external value changes while not focused, e.g.
 * a cloud sync or a reset). The parsed number is still reported on
 * every keystroke, so all downstream calculations stay live.
 *
 * Zero renders blank by default (matching the `value || ""` convention
 * used across the workbook); pass `formatValue` to render a formatted
 * number instead (e.g. the labour RateInput in Index.tsx).
 */
export default function DecimalInput({
  value,
  onChange,
  formatValue,
  className,
  placeholder,
  disabled,
  readOnly,
  title,
  id,
  autoFocus,
  style,
  onFocus,
  onBlur,
  onKeyDown,
  "aria-label": ariaLabel,
  "data-field": dataField,
  "data-cell": dataCell,
  "data-rowid": dataRowId,
}: {
  value: number;
  onChange: (n: number) => void;
  formatValue?: (n: number) => string;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  title?: string;
  id?: string;
  autoFocus?: boolean;
  style?: React.CSSProperties;
  onFocus?: React.FocusEventHandler<HTMLInputElement>;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  "aria-label"?: string;
  "data-field"?: string;
  "data-cell"?: string;
  "data-rowid"?: string;
}) {
  const toText = (n: number) => {
    const safe = Number.isFinite(n) ? n : 0;
    return formatValue ? formatValue(safe) : safe ? String(safe) : "";
  };
  const [text, setText] = useState(() => toText(value || 0));
  const focusedRef = useRef(false);

  /* Sync from the external value only while NOT focused — a cloud
     Realtime payload or a parent-side clamp must never rewrite the
     text mid-keystroke. On blur the display normalizes to the
     (possibly clamped) stored value. */
  useEffect(() => {
    if (!focusedRef.current) setText(toText(value || 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, formatValue]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setText(raw);
    const n = Number(raw.replace(/,/g, ""));
    onChange(Number.isFinite(n) ? n : 0);
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    focusedRef.current = true;
    if (onFocus) onFocus(e);
    else if (!readOnly && !disabled) e.currentTarget.select();
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    focusedRef.current = false;
    setText(toText(value || 0));
    if (onBlur) onBlur(e);
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      className={className}
      placeholder={placeholder}
      disabled={disabled}
      readOnly={readOnly}
      title={title}
      id={id}
      autoFocus={autoFocus}
      style={style}
      aria-label={ariaLabel}
      data-field={dataField}
      data-cell={dataCell}
      data-rowid={dataRowId}
      value={text}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={onKeyDown}
    />
  );
}
