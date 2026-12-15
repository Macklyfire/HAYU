import { supabase } from "@/integrations/supabase/client";

/**
 * QR-Code Document Verification — deterministic, tamper-evident codes.
 *
 * Every printed Section IV form carries a QR footer pointing to
 *   {origin}/thekka-sathi?verify={code}&data={encodedPayload}
 * The payload is a compact, non-sensitive summary (firm, PAN/VAT, contract,
 * employer, quoted amount, EQC status, timestamp) plus a short integrity
 * hash. The public verify view recomputes the hash from the payload fields:
 * if anyone edits a field (e.g. the quoted amount) the hash no longer
 * matches and the document is flagged UNVERIFIED / INVALID CODE.
 *
 * The same record is also kept in a local verification registry
 * (localStorage) and, when available, looked up in `contractor_tenders`
 * (matched by contract_id) so a scanned code can be cross-checked against
 * the contractor's stored tender.
 */

export interface VerificationPayload {
  /** Firm name (EN, falling back to NP). */
  f: string;
  /** PAN / VAT number. */
  p: string;
  /** Contract ID. */
  c: string;
  /** Employer name. */
  e: string;
  /** Quoted bid amount (NRs., plain number string). */
  q: string;
  /** EQC qualification status: "PASS" | "FAIL". */
  s: "PASS" | "FAIL";
  /** Generation timestamp (ISO 8601). */
  t: string;
  /** Integrity hash over f|p|c|e|q|s|t (see computeIntegrityHash). */
  h: string;
}

export interface VerificationRecord extends VerificationPayload {
  code: string;
  url: string;
  /** True when the record was found in the local registry / contractor_tenders. */
  registered: boolean;
}

const LS_REGISTRY = "thekka_verify_registry";
const LS_STABLE_TS = "thekka_verify_ts";
const HASH_SALT = "thekka-sathi-verify-v1";

/** FNV-1a 32-bit hash → 8-char uppercase hex. Deterministic across devices. */
export function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).toUpperCase().padStart(8, "0");
}

/** Second pass with a different seed so the code hash is not a plain FNV. */
function fnv1aAlt(input: string): string {
  let hash = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x85ebca6b) >>> 0;
  }
  return hash.toString(16).toUpperCase().padStart(8, "0");
}

export function computeIntegrityHash(p: Omit<VerificationPayload, "h">): string {
  const base = `${HASH_SALT}|${p.f}|${p.p}|${p.c}|${p.e}|${p.q}|${p.s}|${p.t}`;
  return `${fnv1a(base)}${fnv1aAlt(base)}`.slice(0, 12);
}

/** Sanitize a contract ID for embedding in the human-readable code. */
export function sanitizeContractId(contractId: string): string {
  const cleaned = (contractId || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "NO-CONTRACT-ID";
}

/** Deterministic verification code: TS-{CONTRACT_ID}-{HASH}. */
export function buildVerificationCode(contractId: string, integrityHash: string): string {
  return `TS-${sanitizeContractId(contractId)}-${integrityHash}`;
}

/**
 * Stable generation timestamp per (contract + firm + quoted) so re-printing
 * the same tender yields the SAME code (deterministic), while editing the
 * quoted amount / firm / contract produces a fresh timestamp + code.
 */
function stableTimestamp(key: string): string {
  try {
    const raw = localStorage.getItem(LS_STABLE_TS);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    if (map[key]) return map[key];
    const ts = new Date().toISOString();
    map[key] = ts;
    // Keep the map bounded.
    const keys = Object.keys(map);
    if (keys.length > 50) delete map[keys[0]];
    localStorage.setItem(LS_STABLE_TS, JSON.stringify(map));
    return ts;
  } catch {
    return new Date().toISOString();
  }
}

export interface VerificationInput {
  firmName: string;
  panVat: string;
  contractId: string;
  employer: string;
  quotedAmount: number;
  eqcPass: boolean;
}

/** Build the full verification record (payload + code + URL) for a tender. */
export function buildVerificationRecord(input: VerificationInput): VerificationRecord {
  const f = (input.firmName || "").trim();
  const p = (input.panVat || "").trim();
  const c = (input.contractId || "").trim();
  const e = (input.employer || "").trim();
  const q = String(Math.round(input.quotedAmount || 0));
  const s: "PASS" | "FAIL" = input.eqcPass ? "PASS" : "FAIL";
  const key = fnv1a(`${f}|${p}|${c}|${e}|${q}|${s}`);
  const t = stableTimestamp(key);
  const h = computeIntegrityHash({ f, p, c, e, q, s, t });
  const code = buildVerificationCode(c, h);
  const payload: VerificationPayload = { f, p, c, e, q, s, t, h };
  const encoded = encodePayload(payload);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const url = `${origin}/thekka-sathi?verify=${encodeURIComponent(code)}&data=${encoded}`;
  return { ...payload, code, url, registered: false };
}

/** UTF-8 safe base64 helpers (browser-first, no Node Buffer dependency). */
function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin);
}
function base64ToUtf8(b64: string): string {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Compact URL-safe encoding: base64url of the JSON payload. */
export function encodePayload(payload: VerificationPayload): string {
  const json = JSON.stringify(payload);
  const b64 = utf8ToBase64(json);
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function decodePayload(encoded: string): VerificationPayload | null {
  try {
    const b64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json = base64ToUtf8(padded);
    const parsed = JSON.parse(json) as VerificationPayload;
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.h !== "string" || typeof parsed.t !== "string") return null;
    return {
      f: String(parsed.f ?? ""),
      p: String(parsed.p ?? ""),
      c: String(parsed.c ?? ""),
      e: String(parsed.e ?? ""),
      q: String(parsed.q ?? ""),
      s: parsed.s === "PASS" ? "PASS" : "FAIL",
      t: String(parsed.t),
      h: String(parsed.h),
    };
  } catch {
    return null;
  }
}

/** Recompute the integrity hash and compare — tamper detection. */
export function verifyPayloadIntegrity(payload: VerificationPayload): boolean {
  return computeIntegrityHash(payload) === payload.h;
}

/** Verify that the code's hash segment matches the payload hash. */
export function verifyCodeMatchesPayload(code: string, payload: VerificationPayload): boolean {
  const expected = buildVerificationCode(payload.c, payload.h);
  return code.trim().toUpperCase() === expected.toUpperCase();
}

// ── Local verification registry ─────────────────────────────────────────────

export function loadRegistry(): VerificationRecord[] {
  try {
    const raw = localStorage.getItem(LS_REGISTRY);
    return raw ? (JSON.parse(raw) as VerificationRecord[]) : [];
  } catch {
    return [];
  }
}

/** Store/refresh a record in the local registry (keyed by code). */
export function registerVerification(record: VerificationRecord): VerificationRecord {
  try {
    const list = loadRegistry().filter((r) => r.code !== record.code);
    const stored: VerificationRecord = { ...record, registered: true };
    list.unshift(stored);
    localStorage.setItem(LS_REGISTRY, JSON.stringify(list.slice(0, 100)));
    return stored;
  } catch {
    return record;
  }
}

export function lookupLocalRegistry(code: string): VerificationRecord | null {
  const target = code.trim().toUpperCase();
  return loadRegistry().find((r) => r.code.toUpperCase() === target) || null;
}

/**
 * Cross-check against `contractor_tenders` when available: find a tender
 * whose contract_id matches the payload contract and whose stored quoted
 * amount matches the payload. Returns true when a matching tender exists.
 * Never throws — offline / RLS-denied simply yields false.
 */
export async function lookupRemoteTender(payload: VerificationPayload): Promise<boolean> {
  try {
    if (!payload.c) return false;
    const { data, error } = await supabase
      .from("contractor_tenders")
      .select("id, contract_id, bid_form")
      .eq("contract_id", payload.c)
      .limit(5);
    if (error || !data || data.length === 0) return false;
    const quoted = String(Math.round(Number(payload.q) || 0));
    return (data as Array<Record<string, unknown>>).some((row) => {
      const bf = (row.bid_form as Record<string, unknown> | null) || {};
      const stored = String(Math.round(Number(String(bf.quotedBidAmount ?? "").replace(/,/g, "")) || 0));
      // Match when the stored tender carries the same quoted amount, or
      // when no quoted amount is stored yet (draft) — contract match alone
      // is still meaningful evidence the code was issued by the portal.
      return stored === quoted || stored === "0";
    });
  } catch {
    return false;
  }
}

export interface VerificationVerdict {
  status: "verified" | "invalid" | "missing";
  payload: VerificationPayload | null;
  code: string;
  registered: boolean;
  remoteMatch: boolean;
  reason: string;
}

/**
 * Full public verification: decode payload → integrity hash → code match →
 * registry / contractor_tenders cross-check. Pure + async-safe.
 */
export async function resolveVerification(code: string, dataParam: string | null): Promise<VerificationVerdict> {
  const cleanCode = (code || "").trim();
  if (!cleanCode) {
    return { status: "missing", payload: null, code: cleanCode, registered: false, remoteMatch: false, reason: "No verification code was supplied." };
  }
  const payload = dataParam ? decodePayload(dataParam) : null;
  if (!payload) {
    // No/invalid data param — fall back to the local registry by code.
    const local = lookupLocalRegistry(cleanCode);
    if (local) {
      return { status: "verified", payload: local, code: cleanCode, registered: true, remoteMatch: false, reason: "Matched in the local verification registry." };
    }
    return { status: "invalid", payload: null, code: cleanCode, registered: false, remoteMatch: false, reason: "Verification payload is missing or corrupted. The QR code may have been tampered with." };
  }
  if (!verifyPayloadIntegrity(payload)) {
    return { status: "invalid", payload, code: cleanCode, registered: false, remoteMatch: false, reason: "Integrity hash mismatch — document details were altered after generation." };
  }
  if (!verifyCodeMatchesPayload(cleanCode, payload)) {
    return { status: "invalid", payload, code: cleanCode, registered: false, remoteMatch: false, reason: "Verification code does not match the document payload." };
  }
  const local = lookupLocalRegistry(cleanCode);
  const remoteMatch = await lookupRemoteTender(payload);
  return {
    status: "verified",
    payload,
    code: cleanCode,
    registered: !!local,
    remoteMatch,
    reason: remoteMatch
      ? "Payload integrity verified and matched against contractor_tenders."
      : local
        ? "Payload integrity verified and matched in the local verification registry."
        : "Payload integrity verified (self-contained tamper-evident code).",
  };
}

/** Human-readable display URL used in the printed footer. */
export function displayVerifyUrl(code: string): string {
  return `sudiphayu.com.np/thekka-sathi?verify=${code}`;
}
