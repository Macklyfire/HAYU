import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Plus, Trash2, ChevronDown, ChevronRight, ClipboardPaste, Download, Printer, RotateCcw, Layers, HardHat, FileSpreadsheet, Search, Check, Building2, X, Upload, Settings, Copy, Lock, Unlock, Eye, EyeOff, Ruler, Link2, ReceiptText, BadgeCheck, Package, ClipboardList, Gauge, DatabaseBackup, DatabaseZap, Users, FileSignature, Share2, UserRound, KeyRound, CircleAlert, ShieldCheck, RefreshCw, CloudUpload, Mail, LogIn, UserPlus, Briefcase, Loader2, ListOrdered, Sun, Moon, PanelLeft, BookOpen } from "lucide-react";
import * as XLSX from "xlsx";
import "@/pms/App.css";
import "@/pms/Executive.css";
import "@/pms/Bilingual.css";
import "@/pms/Estimate.css";
import "@/pms/Suite.css";
import "@/pms/Portfolio.css";
import "@/pms/GovWorkflow.css";
import "@/pms/Workspace.css";
import "@/pms/DashboardLayout.css";
import "@/pms/ExecutiveConsole.css";
import "@/pms/TechSpec.css";
import "@/pms/components/PrintSignatureFooter.css";
import { translateText, type Language, t, languageForExecutionMode, workspaceTabLabels, modeLabel } from "@/lib/translations";
import { formatNum, formatMoney, safeNumber, DEFAULT_PRECISION, type Precision } from "@/lib/format";
import { useBodyScrollLock } from "@/lib/bodyScrollLock";
import NormsManager from "@/pms/components/NormsManager";
import { IMPORT_NORMS_EVENT, type ImportedNormRow } from "@/pms/components/NormsImporter";
import WorkflowBar from "@/pms/components/WorkflowBar";
import {
  ROLE_META,
  ROLE_ORDER,
  canEditMasterRates,
  isProjectLocked,
  makeWorkflowEvent,
  normalizeStaffDirectory,
  normalizeUserProfile,
  normalizeWorkflow,
  readStaffDirectory,
  writeStaffDirectory,
  workflowAuditTrail,
  workflowStatusLabel,
  MASTER_LOCK_TOOLTIP,
  supabaseRoleToAppRole,
  APP_ROLE_TO_SUPABASE,
  staffProfileFromUserProfile,
  isSuperAdminProfile,
  isAdminProfile,
  formatRoleLabel,
  formatRoleLabelNe,
  type RoleId,
  type StaffDirectory,
  type WorkflowState,
  type UserProfile,
  type SupabaseRole,
} from "@/lib/auth";
import { supabase, isSupabaseConfigured, createSecondarySupabaseClient } from "@/lib/supabase";
import {
  fetchUserProfileDetailed,
  ensureUserProfile,
  fetchAllUserProfiles,
  fetchCloudProjects,
  fetchMasterSettings,
  pushCloudProject,
  pushMasterSettings,
  pushMasterSettingsPatch,
  pushDorEquipmentInputs,
  deleteCloudProject,
  subscribeToCloud,
  updateUserProfile,
  deleteUserProfile,
  sendPasswordResetEmail,
  updatePassword,
  adminResetUserPassword,
  proposePendingNorm,
  approvePendingNorm,
  rejectPendingNorm,
  patchApprovedNormSpecLink,
  patchPendingNormSpecLink,
  type CloudSyncStatus,
  type MasterSettingsPatch,
} from "@/lib/cloudSync";
import { LanguageToggle } from "@/pms/components/LanguageToggle";
import EstimateSheet, { PrintMeasurementSheet, type EstimateItem } from "@/pms/components/EstimateSheet";
import FullEstimateBundle, { BundleSectionSelector, type BundleSectionId } from "@/pms/components/FullEstimateBundle";
import BillingCompletionBundle, { BillingSectionSelector, type BillingSectionId } from "@/pms/components/BillingCompletionBundle";
import AbstractOfCost from "@/pms/components/AbstractOfCost";
import RunningBill from "@/pms/components/RunningBill";
import ProjectSidebar from "@/pms/components/ProjectSidebar";
import OverallDashboard from "@/pms/components/OverallDashboard";
import WardProjectList from "@/pms/components/WardProjectList";
import ProjectWorkspaceDashboard from "@/pms/components/ProjectWorkspaceDashboard";
import CompletionSheet from "@/pms/components/CompletionSheet";
import BoqRates from "@/pms/components/BoqRates";
import TechnicalSpecification, { TECHSPEC_EVENT, TECHSPEC_FLUSH_EVENT } from "@/pms/components/TechnicalSpecification";
import { normalizeTechnicalSpecifications, type TechnicalSpecifications } from "@/lib/techSpec";
import ProjectDetailPanel from "@/pms/components/ProjectDetailPanel";
import RateAnalysisPanel from "@/pms/components/RateAnalysisPanel";
import CostEstimatePanel from "@/pms/components/CostEstimatePanel";
import ProjectRibbon from "@/pms/components/ProjectRibbon";
import {
  splitState,
  mergeState,
  deriveStatus,
  workflowStatusOf,
  buildWardOptions,
  normalizeTotalWards,
  normalizeWardLocation,
  UNASSIGNED_WARD_VALUE,
  DEFAULT_TOTAL_WARDS,
  normalizePortfolioData,
  normalizeProjectRecord,
  normalizeWorkspaceState,
  normalizeGlobalData,
  flattenDistrictRates,
  resolveResourceRate,
  formatDisplayProjectCode,
  generateSequentialProjectCode,
  formatWardLabel,
  DISTRICT_RATE_GROUPS,
  DISTRICT_GROUP_CATEGORY,
  type GlobalData,
  type ProjectRecord,
  type PortfolioData,
  type WorkspaceState,
  type DistrictRatesPayload,
  type DistrictRateGroup,
} from "@/lib/projects";
import { DEFAULT_LETTERHEAD, normalizeLetterhead, isAcceptedLogoFile, LETTERHEAD_LOGO_ACCEPT, LETTERHEAD_LOGO_MAX_BYTES, LETTERHEAD_BANNER_MAX_BYTES, LETTERHEAD_BANNER_MAX_DIMENSION, type LetterheadSettings } from "@/lib/letterhead";
import { DEFAULT_MUNICIPALITY, MUNICIPALITY_TYPES, districtRatesLabel, documentTitleFor, fiscalYearLongFor, hasMunicipalityBlock, letterheadLinesFromMunicipality, municipalityNameFor, municipalitySlug, normalizeMunicipality, type MunicipalityProfile, type MunicipalityType } from "@/lib/municipality";
import { compressAndUploadImage, formatFileSize, dataUrlByteSize, LOGO_MAX_DIMENSION } from "@/lib/imageCompressor";
import OfficialLetterhead from "@/pms/components/OfficialLetterhead";
import PrintHeaderModeToggle, { readStoredPrintHeaderMode, storePrintHeaderMode, type PrintHeaderMode } from "@/pms/components/PrintHeaderModeToggle";
import SignModeToggle, { readStoredSignMode, storeSignMode, type SignMode } from "@/pms/components/SignModeToggle";
import { useCallback } from "react";
import {
  DEFAULT_AOC,
  DEFAULT_COMPLETION,
  DEFAULT_FINAL_BILL,
  DEFAULT_PROJECT_DETAIL,
  normalizeProjectDetail,
  normalizeMasterSpecifications,
} from "@/lib/estimate";
import {
  ExecutionMode,
  executionModeConfig,
  normalizeExecutionMode,
} from "@/lib/constants";
import {
  type State,
  type Norm,
  type RateItem,
  type Signature,
} from "@/lib/projects";

const DEFAULT_WORKBOOK_TITLE = DEFAULT_MUNICIPALITY.nameEn + " Cost Estimate & Rate Analysis System";
const LEGACY_WORKBOOK_TITLES = new Set(["Material Breakdown", "सामग्री विवरण"]);

const initial: State = { project: { name: "Administrative Building & Access Road Project", location: UNASSIGNED_WARD_VALUE, year: "2083/084", prepared: "", title: DEFAULT_WORKBOOK_TITLE, municipality: DEFAULT_MUNICIPALITY.nameEn, officeName: "", officeAddress: "", reportDate: "" }, signatures: { prepared: { name: "", designation: "Sub-Engineer / Overseer", date: "" }, checked: { name: "", designation: "Engineer", date: "" }, approved: { name: "", designation: "Chief Administrative Officer", date: "" } }, rates: defaultRates, customRates: [], removedRateKeys: [], vatOverrides: {}, vatMode: "selective", rows: { building: [], road: [] }, norms: applyExactCoefficients(N), custom: [], pendingNorms: [], specifications: [], fees: { tp: true, overhead: true, vat: true }, precision: DEFAULT_PRECISION, totalWards: DEFAULT_TOTAL_WARDS, letterhead: { ...DEFAULT_LETTERHEAD }, municipality: { ...DEFAULT_MUNICIPALITY }, measurements: {}, crossSections: {}, aoc: { ...DEFAULT_AOC }, ipcBills: [], activeIpcIndex: 0, completion: { ...DEFAULT_COMPLETION }, finalBill: { ...DEFAULT_FINAL_BILL }, quotedRates: {}, customDescriptions: {}, executionMode: "contract", workflow: { status: "Draft (Sub-Engineer)" }, detail: { ...DEFAULT_PROJECT_DETAIL }, projects: [] };

const readSaved = (): State => {
  try {
    const raw = localStorage.getItem("golanjor-estimator-v1");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return initial;
      const savedNorms = Array.isArray(parsed.norms) && parsed.norms.length ? parsed.norms.filter((n: any) => n && typeof n === "object") : initial.norms;
      const have = new Set(savedNorms.map((n: Norm) => n.desc));
      const mergedNorms = [...savedNorms, ...initial.norms.filter(n => !have.has(n.desc))];
      const savedCustomRates: RateItem[] = (Array.isArray(parsed.customRates) ? parsed.customRates : []).filter((r: any) => r && typeof r === "object" && typeof r.key === "string").map((r: RateItem) => ({ ...r, rate: safeNumber(r.rate), isVatable: typeof r.isVatable === "boolean" ? r.isVatable : true }));
      const savedRemoved: string[] = Array.isArray(parsed.removedRateKeys) ? parsed.removedRateKeys.filter((k: any) => typeof k === "string") : [];
      const mergedRates: Record<string, number> = { ...defaultRates };
      Object.entries((parsed.rates && typeof parsed.rates === "object") ? parsed.rates : {}).forEach(([k, v]) => { mergedRates[k] = safeNumber(v); });
      savedCustomRates.forEach(r => { mergedRates[r.key] = safeNumber(r.rate); });
      savedRemoved.forEach(k => { delete mergedRates[k]; });
      const safeRows = (parsed.rows && typeof parsed.rows === "object") ? parsed.rows : {};
      const safeRowList = (arr: any) => Array.isArray(arr) ? arr.filter((r: any) => r && typeof r === "object").map((r: any) => ({ id: String(r.id || ""), normId: String(r.normId || ""), quantity: safeNumber(r.quantity) })) : [];
      const safeSignatures = (parsed.signatures && typeof parsed.signatures === "object") ? parsed.signatures : {};
      const safeSig = (v: any, fallback: Signature) => ({ name: String(v?.name || fallback.name || ""), designation: String(v?.designation || fallback.designation || ""), date: String(v?.date || fallback.date || "") });
      return {
        ...initial,
        ...parsed,
        rates: mergedRates,
        customRates: savedCustomRates,
        removedRateKeys: savedRemoved,
        vatOverrides: (parsed.vatOverrides && typeof parsed.vatOverrides === "object" && !Array.isArray(parsed.vatOverrides)) ? Object.fromEntries(Object.entries(parsed.vatOverrides).filter(([, v]) => typeof v === "boolean")) : {},
        vatMode: parsed.vatMode === "full" ? "full" : "selective",
        project: { ...initial.project, ...((parsed.project && typeof parsed.project === "object") ? parsed.project : {}) },
        rows: { building: safeRowList(safeRows.building), road: safeRowList(safeRows.road) },
        signatures: {
          prepared: safeSig(safeSignatures.prepared, initial.signatures.prepared),
          checked: safeSig(safeSignatures.checked, initial.signatures.checked),
          approved: safeSig(safeSignatures.approved, initial.signatures.approved)
        },
        norms: applyExactCoefficients(mergedNorms),
        custom: Array.isArray(parsed.custom) ? parsed.custom.filter((n: any) => n && typeof n === "object").map((n: any) => ({ ...n, resources: (n.resources && typeof n.resources === "object") ? Object.fromEntries(Object.entries(n.resources).map(([k, v]) => [k, safeNumber(v)])) : {} })) : initial.custom,
        fees: { ...initial.fees, ...((parsed.fees && typeof parsed.fees === "object") ? parsed.fees : {} ) },
        precision: ([2, 3, 4] as Precision[]).includes(parsed.precision) ? parsed.precision : DEFAULT_PRECISION,
        totalWards: normalizeTotalWards(parsed.totalWards),
        letterhead: normalizeLetterhead(parsed.letterhead),
        municipality: normalizeMunicipality({ ...(parsed.municipality && typeof parsed.municipality === "object" ? parsed.municipality : {}), totalWards: normalizeTotalWards(parsed.municipality?.totalWards ?? parsed.totalWards) }),
        measurements: (parsed.measurements && typeof parsed.measurements === "object" && !Array.isArray(parsed.measurements)) ? parsed.measurements : {},
        crossSections: (parsed.crossSections && typeof parsed.crossSections === "object" && !Array.isArray(parsed.crossSections)) ? parsed.crossSections : {},
        aoc: { ...DEFAULT_AOC, ...(parsed.aoc && typeof parsed.aoc === "object" ? parsed.aoc : {} ) },
        ipcBills: Array.isArray(parsed.ipcBills) ? parsed.ipcBills.filter((b: any) => b && typeof b === "object").map((b: any) => ({
          ...b,
          retentionPct: safeNumber(b.retentionPct),
          tdsPct: safeNumber(b.tdsPct),
          mobAdvanceRecovery: safeNumber(b.mobAdvanceRecovery),
          otherDeductions: b.otherDeductions !== undefined ? safeNumber(b.otherDeductions) : undefined,
          provisionalSumThisBill: b.provisionalSumThisBill !== undefined ? safeNumber(b.provisionalSumThisBill) : undefined,
          quantities: (b.quantities && typeof b.quantities === "object") ? Object.fromEntries(Object.entries(b.quantities).map(([k, v]) => [k, safeNumber(v)])) : {}
        })) : initial.ipcBills,
        activeIpcIndex: safeNumber(parsed.activeIpcIndex),
        completion: {
          ...DEFAULT_COMPLETION,
          ...(parsed.completion && typeof parsed.completion === "object" ? parsed.completion : {}),
          variationQuantities: (parsed.completion?.variationQuantities && typeof parsed.completion.variationQuantities === "object") ? Object.fromEntries(Object.entries(parsed.completion.variationQuantities).map(([k, v]) => [k, safeNumber(v)])) : {},
          variationRates: (parsed.completion?.variationRates && typeof parsed.completion.variationRates === "object") ? Object.fromEntries(Object.entries(parsed.completion.variationRates).map(([k, v]) => [k, safeNumber(v)])) : {},
          voAbove25Rates: (parsed.completion?.voAbove25Rates && typeof parsed.completion.voAbove25Rates === "object") ? Object.fromEntries(Object.entries(parsed.completion.voAbove25Rates).map(([k, v]) => [k, safeNumber(v)])) : {},
          variationRemarks: (parsed.completion?.variationRemarks && typeof parsed.completion.variationRemarks === "object") ? Object.fromEntries(Object.entries(parsed.completion.variationRemarks).map(([k, v]) => [k, String(v ?? "")])) : {},
          finalBill: { ...DEFAULT_FINAL_BILL, ...(parsed.finalBill && typeof parsed.finalBill === "object" ? parsed.finalBill : {} ) }
        },
        quotedRates: (parsed.quotedRates && typeof parsed.quotedRates === "object" && !Array.isArray(parsed.quotedRates)) ? Object.fromEntries(Object.entries(parsed.quotedRates).map(([k, v]) => [k, safeNumber(v)])) : {},
        executionMode: parsed.executionMode === "user_committee" ? "user_committee" : "contract",
        workflow: normalizeWorkflow(parsed.workflow),
        detail: normalizeProjectDetail(parsed.detail),
        projects: Array.isArray(parsed.projects) ? parsed.projects.filter((p: any) => p && typeof p === "object" && typeof p.id === "string").map((p: any) => ({ id: p.id, name: String(p.name || ""), location: String(p.location || ""), year: String(p.year || ""), executionMode: p.executionMode === "user_committee" ? "user_committee" : "contract" })) : []
      };
    }
  } catch {}
  return initial;
};
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
/* Normalize a loaded/restored state so VAT mode + overhead always match its execution mode. */
const normalizeModeState = (s: State) => {
  const safe = s && typeof s === "object" ? s : initial;
  const mode: ExecutionMode = normalizeExecutionMode(safe.executionMode);
  const title = typeof safe.project?.title === "string" ? safe.project.title.trim() : "";
  const ws = normalizeWorkspaceState(safe);
  const aoc = { ...DEFAULT_AOC, ...ws.aoc };
  const safeGlobal = normalizeGlobalData(safe);
  /* Non-destructive norms union: built-in originals + loaded/cloud norms together — nothing is ever hidden. */
  const mergedNorms = applyExactCoefficients(safeGlobal.norms);
  /* Master Specifications: defensively normalized; a missing payload keeps the existing library (never reset to []). */
  const mergedSpecs = normalizeMasterSpecifications((safe as unknown as GlobalData).specifications);
  const specs = mergedSpecs.length ? mergedSpecs : normalizeMasterSpecifications(safe.specifications);
  return {
    ...safe,
    ...ws,
    ...safeGlobal,
    norms: mergedNorms,
    specifications: specs,
    workflow: normalizeWorkflow(safe.workflow),
    executionMode: mode,
    vatMode: executionModeConfig(mode).vatMode,
    fees: {
      tp: safe.fees?.tp !== false,
      overhead: executionModeConfig(mode).showContractorFields,
      vat: safe.fees?.vat !== false
    },
    quotedRates: executionModeConfig(mode).showContractorFields ? ws.quotedRates : {},
    project: {
      ...ws.project,
      title: !title || LEGACY_WORKBOOK_TITLES.has(title) ? DEFAULT_WORKBOOK_TITLE : title
    },
    detail: normalizeProjectDetail(safe.detail),
    aoc: {
      ...aoc,
      contingencyPct: clampContingencyPct(aoc.contingencyPct),
      provisionalSum: safeNumber(aoc.provisionalSum),
      publicContributionPct: clampPublicContributionPct(aoc.publicContributionPct)
    },
    ipcBills: ws.ipcBills.map(b => ({
      ...b,
      retentionPct: safeNumber(b.retentionPct),
      tdsPct: safeNumber(b.tdsPct),
      mobAdvanceRecovery: safeNumber(b.mobAdvanceRecovery),
      otherDeductions: b.otherDeductions !== undefined ? safeNumber(b.otherDeductions) : undefined,
      provisionalSumThisBill: b.provisionalSumThisBill !== undefined ? safeNumber(b.provisionalSumThisBill) : undefined
    }))
  };
};
/* --- Multi-Project Portfolio persistence (global rates/norms shared; workspace per project) --- */
const PORTFOLIO_KEY = "golanjor-portfolio-v1";
