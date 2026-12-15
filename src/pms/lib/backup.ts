import type { GlobalData, PortfolioData, ProjectRecord, WorkspaceState } from "@/pms/lib/projects";
import { deriveStatus, formatDisplayProjectCode, normalizeTotalWards, workflowStatusOf, normalizeWorkspaceState, normalizeGlobalData, normalizePortfolioData, normalizeProjectRecord } from "@/pms/lib/projects";
import { normalizeWorkflow } from "@/pms/lib/auth";
import { ipcDeductionsForMode, type ExecutionMode } from "@/pms/lib/estimate";
import { normalizeExecutionMode, executionModeConfig } from "@/pms/lib/constants";
import { mergeNormItems, type NormItem } from "@/pms/lib/norms-types";

/* ------------------------------------------------------------------ */
/* Project Backup & Restore (.json)                                    */
/*                                                                     */
/* Two file shapes are supported on restore:                           */
/*  1. Full backup  — { app, kind:"full", exportedAt, portfolio }      */
/*     (all projects + shared global rates/norms)                      */
/*  2. Single share — { app, kind:"single", exportedAt, project }      */
/*     (one complete project: measurement sheet, BOQ, quoted rates,    */
/*      IPC bills, signatures — plus the global rates/norms it needs)  */
/*                                                                     */
/* Legacy files ({ app, version:2, data, portfolio }) are also         */
/* accepted and treated as full backups.                               */
/* ------------------------------------------------------------------ */

export type FullBackupFile = {
  app: "golanjor-estimator";
  kind: "full";
  version: 1;
  exportedAt: string;
  portfolio: PortfolioData;
};

export type SingleProjectFile = {
  app: "golanjor-estimator";
  kind: "single";
  version: 1;
  exportedAt: string;
  project: ProjectRecord;
  /** Global rates/norms snapshot so the project computes correctly on any machine. */
  globalData: GlobalData;
};

export type ParsedBackup =
  | { type: "full"; portfolio: PortfolioData; exportedAt?: string }
  | { type: "single"; project: ProjectRecord; globalData?: GlobalData; exportedAt?: string };

export type RestoreMode = "merge" | "replace";

export type RestoreSummary = {
  mode: RestoreMode;
  added: number;
  replaced: number;
  /** Projects whose ID collided and were given a fresh ID (merge mode). */
  reIdded: number;
  globalReplaced: boolean;
};

/** Fresh unique id (same scheme as the workspace uid()). */
export const backupUid = (): string => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** Filesystem-safe slug for download filenames. */
export const slugifyFileName = (s: string): string =>
  String(s ?? "")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80) || "Project";

/** `{MunicipalitySlug}_Projects_Backup_YYYY-MM-DD.json` (slug defaults to the demo fallback). */
export const fullBackupFileName = (date = new Date(), slug?: string): string => {
  const safeDate = date instanceof Date && Number.isFinite(date.getTime()) ? date : new Date();
  const safeSlug = (slug || "").trim().replace(/[^a-zA-Z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "Demo-Rural-Municipality";
  return `${safeSlug}_Projects_Backup_${safeDate.toISOString().slice(0, 10)}.json`;
};

/** `[ProjectCode]_[ProjectName].json` (code omitted when blank/internal). */
export const singleProjectFileName = (p: ProjectRecord): string => {
  const code = slugifyFileName(formatDisplayProjectCode(p));
  const name = slugifyFileName(p.projectName || p.workspaceState?.project?.name || "Project");
  return code && code !== "Project" ? `${code}_${name}.json` : `${name}.json`;
};

/** Trigger a browser download of a JSON payload. */
export const downloadJson = (payload: unknown, fileName: string): void => {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  /* Defer revoke so slower browsers finish starting the download first. */
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Build the full-backup payload (all projects + custom rates + custom norms). */
export const buildFullBackup = (portfolio: PortfolioData): FullBackupFile => ({
  app: "golanjor-estimator",
  kind: "full",
  version: 1,
  exportedAt: new Date().toISOString(),
  portfolio,
});

/** Build the single-project share payload (complete project state). */
export const buildSingleProjectFile = (project: ProjectRecord, globalData: GlobalData): SingleProjectFile => ({
  app: "golanjor-estimator",
  kind: "single",
  version: 1,
  exportedAt: new Date().toISOString(),
  project,
  globalData,
});

/* ------------------------------------------------------------------ */
/* Parsing / validation                                                */
/* ------------------------------------------------------------------ */

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isPortfolio = (v: unknown): v is PortfolioData =>
  isObj(v) && isObj(v.globalData) && Array.isArray(v.projectsList);

/* Force a restored workspace to obey its Dashboard-chosen execution mode:
   User Committee -> no quoted rates, Retention/TDS 0%; Contract -> 5% / 1.5%.
   The workspace is fully sanitized first so legacy/partial backup files
   can never crash the render tree. */
const normalizeWorkspaceMode = (w: WorkspaceState): WorkspaceState => {
  const safe = normalizeWorkspaceState(w);
  const mode: ExecutionMode = normalizeExecutionMode(safe.executionMode);
  const ded = ipcDeductionsForMode(mode);
  return {
    ...safe,
    executionMode: mode,
    workflow: normalizeWorkflow(safe.workflow),
    quotedRates: executionModeConfig(mode).showContractorFields ? safe.quotedRates || {} : {},
    ipcBills: safe.ipcBills.map((b) => ({ ...b, retentionPct: ded.retentionPct, tdsPct: ded.tdsPct })),
  };
};

const isProjectRecord = (v: unknown): v is ProjectRecord =>
  isObj(v) &&
  typeof v.id === "string" &&
  isObj(v.workspaceState) &&
  isObj((v.workspaceState as WorkspaceState).project) &&
  isObj((v.workspaceState as WorkspaceState).rows);

/** Parse raw file text into a typed backup, or null when invalid. */
export const parseBackupText = (text: string): ParsedBackup | null => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(parsed)) return null;

  // New full backup
  if (parsed.kind === "full" && isPortfolio(parsed.portfolio)) {
    const portfolio = normalizePortfolioData(parsed.portfolio);
    if (portfolio) return { type: "full", portfolio, exportedAt: String(parsed.exportedAt ?? "") || undefined };
  }
  // New single-project share
  if (parsed.kind === "single" && isProjectRecord(parsed.project)) {
    return {
      type: "single",
      project: normalizeProjectRecord(parsed.project),
      globalData: isObj(parsed.globalData) ? normalizeGlobalData(parsed.globalData) : undefined,
      exportedAt: String(parsed.exportedAt ?? "") || undefined,
    };
  }
  // Legacy full backup ({ app, version:2, data, portfolio })
  if (isPortfolio(parsed.portfolio)) {
    const portfolio = normalizePortfolioData(parsed.portfolio);
    if (portfolio) return { type: "full", portfolio, exportedAt: String(parsed.exportedAt ?? "") || undefined };
  }
  // Bare single project record (defensive)
  if (isProjectRecord(parsed)) {
    return { type: "single", project: normalizeProjectRecord(parsed) };
  }
  return null;
};

/* ------------------------------------------------------------------ */
/* Merge / Replace                                                     */
/* ------------------------------------------------------------------ */

/**
 * Merge incoming projects into the current list WITHOUT overwriting any
 * existing project. ID collisions get a fresh unique ID (and the project
 * name is suffixed "(Imported)" when the name also collides, so the two
 * copies stay distinguishable in the list).
 */
export const mergeProjects = (
  current: ProjectRecord[],
  incoming: ProjectRecord[],
): { projectsList: ProjectRecord[]; added: number; reIdded: number } => {
  const safeCurrent = (Array.isArray(current) ? current : []).filter(
    (p) => !!p && typeof p === "object",
  ) as ProjectRecord[];
  const safeIncoming = (Array.isArray(incoming) ? incoming : []).filter(
    (p) => !!p && typeof p === "object",
  ) as ProjectRecord[];
  const usedIds = new Set(safeCurrent.map((p) => p.id));
  const usedNames = new Set(safeCurrent.map((p) => String(p.projectName ?? "").trim().toLowerCase()));
  let reIdded = 0;
  const prepared = safeIncoming.map((raw) => {
    const copy: ProjectRecord = JSON.parse(JSON.stringify(raw ?? {})) as ProjectRecord;
    if (usedIds.has(copy.id)) {
      copy.id = backupUid();
      reIdded += 1;
    }
    usedIds.add(copy.id);
    const nameKey = String(copy.projectName ?? "").trim().toLowerCase();
    if (nameKey && usedNames.has(nameKey)) {
      copy.projectName = `${copy.projectName} (Imported)`;
    }
    usedNames.add(String(copy.projectName ?? "").trim().toLowerCase());
    copy.workspaceState = normalizeWorkspaceMode(copy.workspaceState);
    copy.status = deriveStatus(copy.workspaceState);
    copy.workflowStatus = workflowStatusOf(copy.workspaceState);
    return copy;
  });
  return { projectsList: [...safeCurrent, ...prepared], added: prepared.length, reIdded };
};

/**
 * Merge global rates/norms from a backup into the current globals without
 * losing local custom work: custom rates/norms from the backup are appended
 * (skipping keys/ids that already exist), and master rate values from the
 * backup fill in only keys the current machine does not have. Existing
 * local rates are never overwritten in merge mode.
 */
export const mergeGlobalData = (current: GlobalData, incoming?: GlobalData): GlobalData => {
  if (!incoming) return normalizeGlobalData(current);
  const safeCurrent = normalizeGlobalData(current);
  const safeIncoming = normalizeGlobalData(incoming);
  current = safeCurrent;
  incoming = safeIncoming;
  const rates: Record<string, number> = { ...(incoming.rates || {}), ...(current.rates || {}) };
  const existingRateKeys = new Set([
    ...Object.keys(current.rates || {}),
    ...(current.customRates || []).map((r) => r.key),
  ]);
  const customRates = [...(current.customRates || [])];
  (incoming.customRates || []).forEach((r) => {
    if (!existingRateKeys.has(r.key)) {
      customRates.push(r);
      existingRateKeys.add(r.key);
      if (typeof r.rate === "number") rates[r.key] = r.rate;
    }
  });
  const removedRateKeys = Array.from(
    new Set([...(current.removedRateKeys || []), ...(incoming.removedRateKeys || [])]),
  ).filter((k) => !customRates.some((r) => r.key === k));
  const normIds = new Set([...(current.norms || []), ...(current.custom || [])].map((n) => n.id));
  const custom = [...(current.custom || [])];
  (incoming.custom || []).forEach((n) => {
    if (!normIds.has(n.id)) {
      custom.push(n);
      normIds.add(n.id);
    }
  });
  /* Non-destructive norms union: current norms win conflicts, backup
     norms fill gaps — a restore can never hide the built-in originals
     or any cloud norm already loaded. */
  const norms = mergeNormItems(
    (current.norms || []) as NormItem[],
    (incoming.norms || []) as NormItem[],
  ) as GlobalData["norms"];
  return {
    ...current,
    rates,
    customRates,
    removedRateKeys,
    vatOverrides: { ...(incoming.vatOverrides || {}), ...(current.vatOverrides || {}) },
    norms,
    custom,
    totalWards: normalizeTotalWards(incoming.totalWards ?? current.totalWards),
  };
};

/**
 * Apply a parsed backup to the current portfolio.
 * - merge:   add projects (fresh IDs on collision), merge globals safely.
 * - replace: swap the whole portfolio for the backup's (full backups only;
 *            single-project files fall back to merge-add).
 */
export const applyBackup = (
  current: PortfolioData,
  parsed: ParsedBackup,
  mode: RestoreMode,
  makeId: () => string = backupUid,
  ownerId?: string | null,
): { portfolio: PortfolioData; summary: RestoreSummary } => {
  if (parsed.type === "full" && mode === "replace") {
    const cloned = JSON.parse(JSON.stringify(parsed.portfolio ?? {})) as PortfolioData;
    const portfolio: PortfolioData = normalizePortfolioData(cloned) ?? cloned;
    /* Replace swaps PROJECTS only — norms are always unioned with the
       current library so built-in originals + cloud norms can never be
       hidden by a restore. */
    const currentNorms = normalizeGlobalData(current.globalData).norms;
    const backupNorms = normalizeGlobalData(portfolio.globalData).norms;
    portfolio.globalData = {
      ...portfolio.globalData,
      norms: mergeNormItems(currentNorms as NormItem[], backupNorms as NormItem[]) as GlobalData["norms"],
      totalWards: normalizeTotalWards(portfolio.globalData?.totalWards),
    };
    const safeList = (Array.isArray(portfolio.projectsList) ? portfolio.projectsList : []).filter(
      (p) => !!p && typeof p === "object",
    ) as ProjectRecord[];
    portfolio.projectsList = safeList.map((p) => {
      const workspaceState = normalizeWorkspaceMode(p.workspaceState);
      /* Restored projects become the restoring user's (owner-only delete);
         without an owner id the DB trigger stamps auth.uid() on push. */
      return { ...p, createdBy: ownerId ?? p.createdBy ?? null, workspaceState, status: deriveStatus(workspaceState), workflowStatus: workflowStatusOf(workspaceState) };
    });
    /* Always land on the Project List Dashboard after a restore. */
    portfolio.activeProjectId = null;
    return {
      portfolio,
      summary: { mode, added: 0, replaced: portfolio.projectsList.length, reIdded: 0, globalReplaced: true },
    };
  }

  const incomingProjects: ProjectRecord[] =
    parsed.type === "full" ? parsed.portfolio.projectsList : [parsed.project];
  const incomingGlobal: GlobalData | undefined =
    parsed.type === "full" ? parsed.portfolio.globalData : parsed.globalData;

  // Ensure every incoming project has a usable, unique id before merging.
  const safeCurrentList = (Array.isArray(current.projectsList) ? current.projectsList : []).filter(
    (p) => !!p && typeof p === "object",
  ) as ProjectRecord[];
  const seen = new Set(safeCurrentList.map((p) => p.id));
  const normalized = (Array.isArray(incomingProjects) ? incomingProjects : []).map((raw) => {
    const copy: ProjectRecord = JSON.parse(JSON.stringify(raw ?? {})) as ProjectRecord;
    if (!copy.id || seen.has(copy.id)) copy.id = makeId();
    seen.add(copy.id);
    /* Restored projects become the restoring user's (owner-only delete);
       without an owner id the DB trigger stamps auth.uid() on push. */
    if (ownerId) copy.createdBy = ownerId;
    return copy;
  });

  const { projectsList, added, reIdded } = mergeProjects(safeCurrentList, normalized);
  const globalData = mergeGlobalData(current.globalData, incomingGlobal);
  return {
    portfolio: { ...current, globalData, projectsList },
    summary: { mode: "merge", added, replaced: 0, reIdded, globalReplaced: false },
  };
};
