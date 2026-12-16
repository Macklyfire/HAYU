/**
 * Vercel Serverless Function — Bolpatra Link Auto-Fetch
 * Route: /api/fetch-bolpatra  (GET ?url=...  or  POST { "url": "..." })
 *
 * Fetches a Nepal e-GP (Bolpatra) project page server-side and extracts:
 *   - contract_id         (IFB / Contract Identification Number)
 *   - project_title       (Project Name / Title)
 *   - procuring_entity    (Public Entity / Office Name)
 *   - submission_deadline (Bid Submission Deadline, normalised to YYYY-MM-DD)
 *
 * Response:
 *   { success: true,  data: { contract_id, project_title, procuring_entity, submission_deadline } }
 *   { success: false, message: "Could not auto-extract from this page" }
 *
 * No external dependencies — parsing is done with targeted regexes over the
 * raw HTML (meta tags, JSON-LD, __NEXT_DATA__, table rows and label/value
 * text), so it keeps working even when the portal renders client-side but
 * still ships the fields in the initial HTML/JSON payload.
 *
 * The same handler is reused by the Vite dev-server middleware (see
 * vite.config.ts) so Auto-Fill also works in local preview.
 */

const BOLPATRA_PREFIX = "https://bolpatra.gov.np/projects/";
const FAILURE_MESSAGE = "Could not auto-extract from this page";
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

export interface BolpatraExtractedData {
  contract_id: string | null;
  project_title: string | null;
  procuring_entity: string | null;
  submission_deadline: string | null;
}

/* ── URL validation ─────────────────────────────────────────────────────── */

export function isValidBolpatraUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const url = raw.trim();
  if (!url.startsWith(BOLPATRA_PREFIX)) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    if (parsed.hostname !== "bolpatra.gov.np") return null;
    if (!parsed.pathname.startsWith("/projects/")) return null;
    return url;
  } catch {
    return null;
  }
}

/* ── HTML helpers ───────────────────────────────────────────────────────── */

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;|&#x27;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : _m;
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : _m;
    });
}

function stripTags(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function cleanValue(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = decodeEntities(String(raw)).replace(/\s+/g, " ").trim();
  if (value.length < 2 || value.length > 300) return null;
  if (/^(project|details|title|name|home|projects|bolpatra|e-gp|nepal e-gp)$/i.test(value)) return null;
  return value;
}

function metaContent(html: string, key: string): string | null {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)\\s*=\\s*["']${key}["'][^>]*content\\s*=\\s*["']([^"']*)["']`, "i"),
    new RegExp(`<meta[^>]+content\\s*=\\s*["']([^"']*)["'][^>]*(?:property|name)\\s*=\\s*["']${key}["']`, "i"),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m) return cleanValue(m[1]);
  }
  return null;
}

function pageTitle(html: string): string | null {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!m) return null;
  let title = cleanValue(stripTags(m[1]));
  if (!title) return null;
  // Strip common portal suffixes/prefixes: "… | Bolpatra", "Bolpatra - …"
  title = title
    .replace(/\s*[\|\-–—·]\s*(bolpatra|nepal e-gp|e-gp system|egp)\s*$/i, "")
    .replace(/^(bolpatra|nepal e-gp)\s*[\|\-–—·]\s*/i, "")
    .trim();
  return cleanValue(title);
}

/** Collect string values by (lower-cased) key name from parsed JSON blobs. */
function collectJsonValues(node: unknown, wanted: Set<string>, out: Map<string, string>, depth = 0): void {
  if (depth > 8 || node === null || node === undefined) return;
  if (Array.isArray(node)) {
    for (const item of node) collectJsonValues(item, wanted, out, depth + 1);
    return;
  }
  if (typeof node === "object") {
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      const normalised = key.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (typeof value === "string" && wanted.has(normalised) && !out.has(normalised)) {
        const cleaned = cleanValue(value);
        if (cleaned) out.set(normalised, cleaned);
      }
      collectJsonValues(value, wanted, out, depth + 1);
    }
  }
}

const JSON_KEY_ALIASES: Record<string, string[]> = {
  contract_id: ["contractid", "contractidentificationnumber", "ifbnumber", "ifbno", "bidnumber", "tenderno", "tenderid", "contractno"],
  project_title: ["projecttitle", "projectname", "titleofproject", "name", "title"],
  procuring_entity: ["procuringentity", "publicentity", "entityname", "officename", "nameofoffice", "procuringagency", "employer", "purchaser", "organization", "organisation"],
  submission_deadline: ["submissiondeadline", "bidsubmissiondeadline", "deadline", "biddeadline", "closingdate", "submissiondate", "lastdate"],
};

function valuesFromEmbeddedJson(html: string): Map<string, string> {
  const wanted = new Set<string>();
  for (const aliases of Object.values(JSON_KEY_ALIASES)) aliases.forEach((a) => wanted.add(a));
  const out = new Map<string, string>();

  const blobs: string[] = [];
  const ldMatches = html.matchAll(/<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of ldMatches) blobs.push(m[1]);
  const nextMatch = html.match(/<script[^>]+id\s*=\s*["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (nextMatch) blobs.push(nextMatch[1]);

  for (const blob of blobs) {
    try {
      collectJsonValues(JSON.parse(blob.trim()), wanted, out);
    } catch {
      /* not valid JSON — ignore this blob */
    }
  }
  return out;
}

/** Map of label → value built from HTML table rows and <dt>/<dd> pairs. */
function labelValueMap(html: string): Map<string, string> {
  const map = new Map<string, string>();
  const put = (labelRaw: string, valueRaw: string) => {
    const label = cleanValue(stripTags(labelRaw))?.toLowerCase().replace(/\s+/g, " ");
    const value = cleanValue(stripTags(valueRaw));
    if (label && value && !map.has(label)) map.set(label, value);
  };

  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let row: RegExpExecArray | null;
  while ((row = rowRe.exec(html)) !== null) {
    const cells = [...row[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => c[1]);
    if (cells.length >= 2) put(cells[0], cells[1]);
  }

  const pairRe = /<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi;
  let pair: RegExpExecArray | null;
  while ((pair = pairRe.exec(html)) !== null) put(pair[1], pair[2]);

  return map;
}

const FIELD_LABELS: Record<keyof BolpatraExtractedData, string[]> = {
  contract_id: [
    "ifb / contract identification number", "ifb/contract identification number",
    "contract identification number", "ifb / contract id", "ifb/contract id",
    "contract id", "ifb number", "ifb no", "ifb", "bid number", "tender number", "contract no",
  ],
  project_title: ["project name", "project title", "title of project", "name of project", "project", "title"],
  procuring_entity: [
    "public entity", "procuring entity", "entity name", "office name", "name of office",
    "procuring agency", "employer", "purchaser", "organization", "organisation",
  ],
  submission_deadline: [
    "bid submission deadline", "submission deadline", "deadline for submission",
    "bid submission date", "submission date", "bid deadline", "closing date", "deadline",
  ],
};

function valueForLabels(map: Map<string, string>, labels: string[]): string | null {
  for (const label of labels) {
    const direct = map.get(label);
    if (direct) return direct;
    for (const [key, value] of map) {
      if (key.includes(label) || label.includes(key)) return value;
    }
  }
  return null;
}

/** Fallback: find "Label : value" inside the flattened visible text. */
function valueNearLabel(visibleText: string, labels: string[]): string | null {
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`${escaped}\\s*[:\\-–—]?\\s*([^|]{2,160})`, "i");
    const m = visibleText.match(re);
    if (m) {
      // Cut the capture at the next known field label, if one follows.
      let value = m[1];
      const allLabels = Object.values(FIELD_LABELS).flat();
      let cut = value.length;
      for (const other of allLabels) {
        if (other === label) continue;
        const idx = value.toLowerCase().indexOf(other);
        if (idx > 0) cut = Math.min(cut, idx);
      }
      value = value.slice(0, cut).replace(/[\s:\-–—|]+$/, "").trim();
      const cleaned = cleanValue(value);
      if (cleaned) return cleaned;
    }
  }
  return null;
}

/* ── Deadline normalisation → YYYY-MM-DD ────────────────────────────────── */

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

function toIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  // Reject likely Bikram Sambat years (2080s…) — those need calendar
  // conversion, and guessing would produce a dangerously wrong deadline.
  if (year < 2000 || year > 2069) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function normalizeDeadline(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const text = String(raw).trim();

  // ISO date / datetime: 2026-01-15 or 2026-01-15T11:00:00
  let m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return toIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));

  // YYYY/MM/DD
  m = text.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (m) return toIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));

  // DD/MM/YYYY or DD-MM-YYYY (Nepal convention: day first)
  m = text.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (m) return toIsoDate(Number(m[3]), Number(m[2]), Number(m[1]));

  // "15 Jan 2026" / "15 January 2026, 11:00 AM"
  m = text.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (m && MONTHS[m[2].toLowerCase()]) return toIsoDate(Number(m[3]), MONTHS[m[2].toLowerCase()], Number(m[1]));

  // "Jan 15, 2026"
  m = text.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/);
  if (m && MONTHS[m[1].toLowerCase()]) return toIsoDate(Number(m[3]), MONTHS[m[1].toLowerCase()], Number(m[2]));

  // Last resort: any ISO-looking date inside the string
  m = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return toIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));

  return null;
}

function deadlineFromText(visibleText: string): string | null {
  const re = /deadline[^0-9A-Za-z]{0,30}(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}|\d{1,2}\s+[A-Za-z]+\s+\d{4}|[A-Za-z]+\s+\d{1,2},?\s+\d{4})/i;
  const m = visibleText.match(re);
  return m ? normalizeDeadline(m[1]) : null;
}

/* ── Main extraction ────────────────────────────────────────────────────── */

export function extractBolpatraData(html: string, sourceUrl: string): BolpatraExtractedData {
  const jsonValues = valuesFromEmbeddedJson(html);
  const fromJson = (field: keyof BolpatraExtractedData): string | null => {
    for (const alias of JSON_KEY_ALIASES[field]) {
      const v = jsonValues.get(alias);
      if (v) return v;
    }
    return null;
  };

  const tableMap = labelValueMap(html);
  const visibleText = stripTags(html);

  const fromLabels = (field: keyof BolpatraExtractedData): string | null =>
    valueForLabels(tableMap, FIELD_LABELS[field]) || valueNearLabel(visibleText, FIELD_LABELS[field]);

  // Contract ID — also try a contract-looking URL slug as a last resort.
  let contractId = fromJson("contract_id") || fromLabels("contract_id");
  if (!contractId) {
    try {
      const slug = decodeURIComponent(new URL(sourceUrl).pathname.split("/").filter(Boolean).pop() || "");
      if (/^[A-Za-z0-9][A-Za-z0-9\-_/]{5,}$/.test(slug) && /[A-Za-z]/.test(slug) && /\d/.test(slug)) {
        contractId = slug;
      }
    } catch {
      /* ignore malformed URL */
    }
  }

  // Project title — JSON-LD name, og:title, table labels, then <title>.
  const projectTitle =
    fromJson("project_title") ||
    metaContent(html, "og:title") ||
    metaContent(html, "twitter:title") ||
    fromLabels("project_title") ||
    pageTitle(html);

  const procuringEntity =
    fromJson("procuring_entity") ||
    fromLabels("procuring_entity") ||
    metaContent(html, "og:site_name");

  const deadlineRaw =
    fromJson("submission_deadline") || fromLabels("submission_deadline") || deadlineFromText(visibleText);

  return {
    contract_id: cleanValue(contractId),
    project_title: cleanValue(projectTitle),
    // og:site_name is usually just "Bolpatra" — cleanValue already rejects it.
    procuring_entity: cleanValue(procuringEntity),
    submission_deadline: normalizeDeadline(deadlineRaw),
  };
}

/* ── HTTP plumbing (works on Vercel and in the Vite dev middleware) ─────── */

interface BolpatraRequest {
  method?: string;
  url?: string;
  query?: Record<string, unknown>;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

function sendJson(res: any, status: number, payload: Record<string, unknown>): void {
  if (res && typeof res.status === "function" && typeof res.json === "function") {
    res.status(status).json(payload);
    return;
  }
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

async function readJsonBody(req: BolpatraRequest): Promise<Record<string, unknown> | null> {
  if (req.body && typeof req.body === "object") return req.body as Record<string, unknown>;
  if (typeof req.body === "string" && req.body.trim()) {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  // Raw stream (Vite dev middleware / unparsed Vercel requests)
  const chunks: Buffer[] = [];
  const stream = req as unknown as AsyncIterable<Buffer | string>;
  if (typeof stream[Symbol.asyncIterator] !== "function") return null;
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    if (chunks.reduce((n, c) => n + c.length, 0) > 64 * 1024) break;
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function resolveTargetUrl(req: BolpatraRequest): Promise<string | null> {
  const fromQuery =
    (typeof req.query?.url === "string" && req.query.url) ||
    (req.url ? new URL(req.url, "http://localhost").searchParams.get("url") : null);
  if (fromQuery) return fromQuery;
  if ((req.method || "GET").toUpperCase() === "POST") {
    const body = await readJsonBody(req);
    if (body && typeof body.url === "string") return body.url;
  }
  return null;
}

export default async function handler(req: BolpatraRequest, res: any): Promise<void> {
  const method = (req.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "POST") {
    sendJson(res, 405, { success: false, message: "Method not allowed. Use GET or POST." });
    return;
  }

  const targetUrl = isValidBolpatraUrl(await resolveTargetUrl(req));
  if (!targetUrl) {
    sendJson(res, 400, {
      success: false,
      message: "Please provide a valid Bolpatra project URL (https://bolpatra.gov.np/projects/…).",
    });
    return;
  }

  let html = "";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const upstream = await fetch(targetUrl, {
        signal: controller.signal,
        redirect: "follow",
        headers: {
          "User-Agent": BROWSER_UA,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9,ne;q=0.8",
        },
      });
      if (!upstream.ok) throw new Error(`Upstream responded ${upstream.status}`);
      html = await upstream.text();
    } finally {
      clearTimeout(timer);
    }
  } catch {
    sendJson(res, 200, { success: false, message: FAILURE_MESSAGE });
    return;
  }

  const data = extractBolpatraData(html, targetUrl);
  const foundAny = Object.values(data).some((v) => v !== null);
  if (!foundAny) {
    // Portal blocked scraping or the page needs client-side rendering.
    sendJson(res, 200, { success: false, message: FAILURE_MESSAGE });
    return;
  }

  sendJson(res, 200, { success: true, data });
}
