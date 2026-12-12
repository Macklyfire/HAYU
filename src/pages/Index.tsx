import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Plus, Trash2, ChevronDown, ChevronRight, ClipboardPaste, Download, Printer, RotateCcw, Layers, HardHat, FileSpreadsheet, Search, Check, Building2, X, Upload, Settings, Copy, Lock, Unlock, Eye, EyeOff, Ruler, Link2, ReceiptText, BadgeCheck, Package, ClipboardList, Gauge, DatabaseBackup, DatabaseZap, Users, FileSignature, ArrowLeft, Share2, UserRound, KeyRound, CircleAlert, ShieldCheck, RefreshCw, CloudUpload, Mail, LogIn, UserPlus, Briefcase, Loader2, ListOrdered, Sun, Moon, PanelLeft, BookOpen } from "lucide-react";
import * as XLSX from "xlsx";
import "../App.css";
import "../Executive.css";
import "../Bilingual.css";
import "../Estimate.css";
import "../Suite.css";
import "../Portfolio.css";
import "../GovWorkflow.css";
import "../Workspace.css";
import "../DashboardLayout.css";
import "../ExecutiveConsole.css";
import "../TechSpec.css";
import { translateText, type Language, t, languageForExecutionMode, workspaceTabLabels, modeLabel } from "@/lib/translations";
import { formatNum, formatMoney, safeNumber, DEFAULT_PRECISION, type Precision } from "@/lib/format";
import { useBodyScrollLock } from "@/lib/bodyScrollLock";
import NormsManager from "@/components/NormsManager";
import { IMPORT_NORMS_EVENT, type ImportedNormRow } from "@/components/NormsImporter";
import WorkflowBar from "@/components/WorkflowBar";
import { ROLE_META, ROLE_ORDER, canEditMasterRates, isProjectLocked, makeWorkflowEvent, normalizeStaffDirectory, normalizeUserProfile, normalizeWorkflow, readStaffDirectory, writeStaffDirectory, workflowAuditTrail, MASTER_LOCK_TOOLTIP, supabaseRoleToAppRole, APP_ROLE_TO_SUPABASE, staffProfileFromUserProfile, type RoleId, type StaffDirectory, type WorkflowState, type UserProfile, type SupabaseRole } from "@/lib/auth";
import { supabase, isSupabaseConfigured, createSecondarySupabaseClient } from "@/lib/supabase";
import { fetchUserProfileDetailed, ensureUserProfile, fetchAllUserProfiles, fetchCloudProjects, fetchMasterSettings, pushCloudProject, pushMasterSettings, pushMasterSettingsPatch, pushDorEquipmentInputs, deleteCloudProject, subscribeToCloud, updateUserProfile, deleteUserProfile, sendPasswordResetEmail, updatePassword, adminResetUserPassword, proposePendingNorm, approvePendingNorm, rejectPendingNorm, type CloudSyncStatus, type MasterSettingsPatch } from "@/lib/cloudSync";
import { LanguageToggle } from "@/components/LanguageToggle";
import EstimateSheet, { PrintMeasurementSheet, type EstimateItem } from "@/components/EstimateSheet";
import FullEstimateBundle, { BundleSectionSelector, type BundleSectionId } from "@/components/FullEstimateBundle";
import AbstractOfCost from "@/components/AbstractOfCost";
import RunningBill from "@/components/RunningBill";
import Dashboard from "@/components/Dashboard";
import ProjectSidebar from "@/components/ProjectSidebar";
import OverallDashboard from "@/components/OverallDashboard";
import WardProjectList from "@/components/WardProjectList";
import ProjectWorkspaceDashboard from "@/components/ProjectWorkspaceDashboard";
import CompletionSheet from "@/components/CompletionSheet";
import BoqRates from "@/components/BoqRates";
import TechnicalSpecification, { TECHSPEC_EVENT, TECHSPEC_FLUSH_EVENT } from "@/components/TechnicalSpecification";
import { normalizeTechnicalSpecifications, type TechnicalSpecifications } from "@/lib/techSpec";
import ContractBoq from "@/components/ContractBoq";
import ProjectDetailPanel from "@/components/ProjectDetailPanel";
import RateAnalysisPanel from "@/components/RateAnalysisPanel";
import CostEstimatePanel from "@/components/CostEstimatePanel";
import ProjectRibbon from "@/components/ProjectRibbon";
import { splitState, mergeState, deriveStatus, workflowStatusOf, buildWardOptions, normalizeTotalWards, normalizeWardLocation, UNASSIGNED_WARD_VALUE, DEFAULT_TOTAL_WARDS, normalizePortfolioData, normalizeProjectRecord, normalizeWorkspaceState, normalizeGlobalData, flattenDistrictRates, resolveResourceRate, DISTRICT_RATE_GROUPS, DISTRICT_GROUP_CATEGORY, type GlobalData, type ProjectRecord, type PortfolioData, type WorkspaceState, type DistrictRatesPayload, type DistrictRateGroup } from "@/lib/projects";
import { DEFAULT_LETTERHEAD, normalizeLetterhead, isAcceptedLogoFile, LETTERHEAD_LOGO_ACCEPT, LETTERHEAD_LOGO_MAX_BYTES, type LetterheadSettings } from "@/lib/letterhead";
import { DEFAULT_MUNICIPALITY, MUNICIPALITY_TYPES, districtRatesLabel, documentTitleFor, fiscalYearLongFor, hasMunicipalityBlock, letterheadLinesFromMunicipality, municipalityNameFor, municipalitySlug, normalizeMunicipality, type MunicipalityProfile, type MunicipalityType } from "@/lib/municipality";
import { compressAndUploadImage, formatFileSize, dataUrlByteSize, LOGO_MAX_DIMENSION } from "@/lib/imageCompressor";
import OfficialLetterhead from "@/components/OfficialLetterhead";
import GovernmentLoginPortal, { PortalLoadingScreen } from "@/components/GovernmentLoginPortal";
import SecurityCaptcha, { CAPTCHA_ERROR_MESSAGE, CAPTCHA_EXPIRED_MESSAGE, isCaptchaValid } from "@/components/SecurityCaptcha";
import TurnstileCaptcha, { isTurnstileEnabled, TURNSTILE_ERROR_MESSAGE } from "@/components/TurnstileCaptcha";
import { buildFullBackup, buildSingleProjectFile, downloadJson, fullBackupFileName, singleProjectFileName, parseBackupText, applyBackup, type ParsedBackup, type RestoreMode } from "@/lib/backup";
import { OFFICIAL_CORE_RATES, OFFICIAL_RATE_LABELS, OFFICIAL_LOCAL_RATE_KEYS } from "@/data/rates";
import DorEquipmentCalculatorModal from "@/components/DorEquipmentCalculatorModal";
import RateAnalysisNormSelector from "@/components/RateAnalysisNormSelector";
import { normalizeDistrictEquipmentInputs, type DorEquipmentNorm, type DistrictEquipmentInputs } from "@/data/dorEquipment";
import "@/DorEquipment.css";
import { enrichNormsWithOfficialCodes, ADDITIONAL_DUDBC_DOR_NORMS, OFFICIAL_CODE_BY_REF, splitNormDescription, withNormSpecBracket } from "@/data/norms";
import { mergeNormItems, extractMasterNormItems, mergeAllNormSources, normalizeNormDescKey, normalizePendingNorms, pendingNormToNormItem, countPendingVerification, type NormItem, type PendingNorm } from "@/lib/norms-types";
import PendingNormsPanel, { type PendingNormResourceOption } from "@/components/PendingNormsPanel";
import { type MeasureRow, type AocSettings, DEFAULT_AOC, measuredTotal, hasMeasurements, groupAoc, computeAocTotals, type PastedMeasureRow, type CrossSectionData, type PastedCrossSectionRow, crossSectionLinkedQty, hasCrossSection, type IpcBill, type IpcBoqItem, type BreakdownSource, type CompletionSettings, DEFAULT_COMPLETION, DEFAULT_IPC_SETTINGS, computeIpcItems, computeIpcSummary, computeCompletionItems, computeCompletionTotals, computeExecutiveSummary, buildIpcBillFromEstimate, syncBillFromEstimate, pullEstimateRowsIntoBill, autoCloneMissingIpcRows, consolidateBoqItems, boqSourceIds, buildBreakdownSources, ipcEffectiveQtyForItem, ipcItemModeForItem, type FinalBillSettings, DEFAULT_FINAL_BILL, computeFinalBill, computeContractBoq, type ExecutionMode, EXECUTION_MODE_LABELS, clampPublicContributionPct, detectExecutionMode, ipcDeductionsForMode, type ProjectDetail, DEFAULT_PROJECT_DETAIL, normalizeProjectDetail, computeSummaryOfCost, clampContingencyPct } from "@/lib/estimate";
import { splitSmartNormDesc, type SmartSpecInput } from "@/lib/smartSpec";
import { downloadEstimateWorkbook } from "@/lib/excelWorkbook";

type Res = Record<string, number>;
type Norm = { id: string; sheet: 1 | 2; desc: string; unit: string; resources: Res; nrmId?: string; dorCode?: string; nameNe?: string; ucRate?: number; contractorRate?: number };
type Row = { id: string; normId: string; quantity: number };
type Signature = { name: string; designation: string; date: string };
type RateCategory = "material" | "labour" | "equipment";
type RateItem = { key: string; category: RateCategory; name_ne: string; name_en: string; unit: string; rate: number; isDefault: boolean; isVatable: boolean };
type VatMode = "selective" | "full";
type State = { project: { name: string; location: string; year: string; prepared: string; title: string; municipality: string; officeName: string; officeAddress: string; reportDate: string }; signatures: { prepared: Signature; checked: Signature; approved: Signature }; rates: Record<string, number>; customRates: RateItem[]; removedRateKeys: string[]; vatOverrides: Record<string, boolean>; vatMode: VatMode; rows: { building: Row[]; road: Row[] }; norms: Norm[]; custom: Norm[]; pendingNorms?: PendingNorm[]; fees: { tp: boolean; overhead: boolean; vat: boolean }; precision: Precision; totalWards?: number; letterhead?: LetterheadSettings; municipality?: MunicipalityProfile; dorEquipmentInputs?: DistrictEquipmentInputs; districtRates?: DistrictRatesPayload | null; rateOverrides?: Record<string, Record<string, number>>; customDescriptions?: Record<string, string>; technicalSpecifications?: import("@/lib/techSpec").TechnicalSpecifications; measurements: Record<string, MeasureRow[]>; crossSections: Record<string, CrossSectionData>; aoc: AocSettings; ipcBills: IpcBill[]; activeIpcIndex: number; completion: CompletionSettings; finalBill: FinalBillSettings; quotedRates: Record<string, number>; executionMode: ExecutionMode; workflow?: WorkflowState; detail?: ProjectDetail; projects: Array<{ id: string; name: string; location: string; year: string; executionMode: ExecutionMode }> };
type UploadItem = { description: string; quantity: number; unit: string; normId: string; converted: boolean; selected: boolean };
const defaultRates: Record<string, number> = {
 skilled_md:1272, semiskilled_md:1155, unskilled_md:924, excavator_hr:5018.75, excavator_breaker_hr:5318.75, loader_hr:4718.75, tractor_hr:1454, tipper_hr:2477.5, grader_hr:4418.75, roller_hr:2365, mixer_hr:2656.5, vibrator_hr:843, generator_hr:687.5, screw_jack_hr:587.5, heating_plate_hr:587.5,
 cement_tonne:13800,cement_ppc_tonne:10540,sand_cum:1209,crusher_sand_cum:2048,fine_sand_cum:1077,round_agg_40mm:1967,round_agg_20mm:2011,round_agg_10mm:1921.5,broken_agg_40mm:2968,broken_agg_20mm:3078,broken_agg_10mm:2858,hand_broken_agg_cum:2451,stone_dust:2198,boulder_cum:1264,quarry_stone_cum:1539,clay_cum:263,borrow_soil:0,capping_soil:461,subbase_mat:2418,water_kl:530,admixture_kg:429,rebar_tonne:100000,binding_wire:135,gi_wire_12g:134.1,ply_12mm:647.57,ply_9mm:536,timber_cum:25000,nails_kg:128.1,ms_sheet_kg:114.3,ms_pipe_40mm:406.91,nut_bolt_no:31.8,gabion_3x1x1:1525.67,gabion_2x1x1:1602,gabion_1_5x1x1:1575.33,geotextile_sqm:87.9,hdpe_110mm_rm:1783.9,rcc_pipe_300:3518,rcc_pipe_450:5249.5,rcc_pipe_600:6981,rcc_pipe_900:12093,rcc_pipe_1200:16750,rcc_collar:1077,
 brick_machine_no:16.40,brick_chimney_no:15.85,brick_2nd_no:13.10,white_cement_kg:43.90,porcelain_tile_sqm:780,ceramic_tile_sqm:946,granite_12mm_sqm:3704,marble_16mm_sqm:1846,interlock_50mm_sqm:544,wall_putty_kg:71.40,primer_ltr:274,enamel_primer_ltr:373,distemper_kg:175,emulsion_ltr:549,weathercoat_ltr:659,enamel_ltr:549,snowcem_kg:274,bitumen_kg:109.90,tarfelt_sqm:252,sal_wood_cum:151704,shisham_wood_cum:39900,glass_4mm_sqm:824,ms_steel_kg:114.30,ss_railing_rm:2841,led_panel_36w:1198,led_panel_18w:743,led_panel_12w:596,led_panel_6w:421,ceiling_fan_48:2655,socket_15a_set:373,switch_board_set:329,wire_2_5_rm:42.50,wire_4_0_rm:69.50,cable_4c_4mm_rm:383,earth_wire_8swg_rm:165,changeover_40a:1546,wc_commode_set:11048,wash_basin_set:9168,urinal_set:11037,ss_tank_ltr:15,cpvc_15mm_rm:160.09,cpvc_20mm_rm:251.42,cpvc_25mm_rm:384.96,upvc_75mm_rm:329,upvc_110mm_rm:604,ci_manhole_cover:4067
};
const materialInfo: Record<string,[string,string]> = { cement_tonne:["Cement OPC","Tonne"],sand_cum:["Coarse Sand","Cum"],fine_sand_cum:["Fine Sand","Cum"],round_agg_40mm:["Round Aggregate 40mm","Cum"],round_agg_20mm:["Round Aggregate 20mm","Cum"],round_agg_10mm:["Round Aggregate 10mm","Cum"],broken_agg_40mm:["Crushed Aggregate 40mm","Cum"],broken_agg_20mm:["Crushed Aggregate 20mm","Cum"],broken_agg_10mm:["Crushed Aggregate 10mm","Cum"],stone_dust:["Stone Dust","Cum"],boulder_cum:["River Rubble / Boulder","Cum"],quarry_stone_cum:["Quarry Rubble Stone","Cum"],clay_cum:["Clay / Mud","Cum"],borrow_soil:["Borrowpit Soil","Cum"],capping_soil:["Capping Layer Soil","Cum"],subbase_mat:["Sub-base Material S1/S2","Cum"],water_kl:["Water","KL"],admixture_kg:["Concrete Admixture","Kg"],rebar_tonne:["HYSD Rebar","Tonne"],binding_wire:["Binding Wire","Kg"],ply_12mm:["Shuttering Ply 12mm","Sqm"],ply_9mm:["Shuttering Ply 9mm","Sqm"],timber_cum:["Softwood Timber","Cum"],nails_kg:["Iron Nails","Kg"],ms_sheet_kg:["MS Sheet 14G","Kg"],ms_pipe_40mm:["MS Pipe 40mm","Rm"],nut_bolt_no:["Nuts & Bolts 6mm","No"],gabion_3x1x1:["Gabion Box 3×1×1","No"],gabion_2x1x1:["Gabion Box 2×1×1","No"],gabion_1_5x1x1:["Gabion Box 1.5×1×1","No"],geotextile_sqm:["Geotextile Filter","Sqm"],hdpe_110mm_rm:["HDPE Pipe 110/125mm","Rm"],rcc_pipe_300:["RCC NP3 Pipe 300mm","Rm"],rcc_pipe_450:["RCC NP3 Pipe 450mm","Rm"],rcc_pipe_600:["RCC NP3 Pipe 600mm","Rm"],rcc_pipe_900:["RCC NP3 Pipe 900mm","Rm"],rcc_pipe_1200:["RCC NP3 Pipe 1200mm","Rm"],rcc_collar:["RCC Collar","No"],brick_machine_no:["Machine Made 1st Class Brick","No"],brick_chimney_no:["Chimney Fired 1st Class Brick","No"],brick_2nd_no:["Chimney Fired 2nd Class Brick","No"],white_cement_kg:["White Cement","Kg"],porcelain_tile_sqm:["Porcelain Glazed Tile","Sqm"],ceramic_tile_sqm:["Glazed Ceramic Tile","Sqm"],granite_12mm_sqm:["Granite 12mm Plain","Sqm"],marble_16mm_sqm:["Marble 16mm","Sqm"],interlock_50mm_sqm:["Interlocking Block 50mm Grey","Sqm"],wall_putty_kg:["Wall Putty","Kg"],primer_ltr:["Cement / Wall Primer","Ltr"],enamel_primer_ltr:["Enamel Primer","Ltr"],distemper_kg:["Washable Distemper","Kg"],emulsion_ltr:["Plastic Emulsion Paint","Ltr"],weathercoat_ltr:["Weathercoat Exterior Paint","Ltr"],enamel_ltr:["Enamel Paint","Ltr"],snowcem_kg:["Waterproof Cement Paint / Snowcem","Kg"],bitumen_kg:["Bitumen","Kg"],tarfelt_sqm:["Tarfelt Sheet","Sqm"],sal_wood_cum:["Sal Wood","Cum"],shisham_wood_cum:["Shisham Wood","Cum"],glass_4mm_sqm:["Plain Glass 4mm","Sqm"],ms_steel_kg:["MS Grill / Structural Steel","Kg"],ss_railing_rm:["Stainless Steel Railing Pipe","Rm"]};
const equipmentInfo: Record<string,[string,string]> = {excavator_hr:["Hydraulic Excavator 111–150 HP","Hour"],excavator_breaker_hr:["Excavator with Breaker","Hour"],loader_hr:["Wheel Loader up to 2.2 m³","Hour"],tractor_hr:["Tractor / Ripper","Hour"],tipper_hr:["Tipper 8 Tonnes","Hour"],grader_hr:["Motor Grader 90 HP","Hour"],roller_hr:["Vibratory Roller","Hour"],mixer_hr:["Concrete Mixer","Hour"],vibrator_hr:["Needle Vibrator","Hour"],generator_hr:["Generator","Hour"],screw_jack_hr:["Screw Jack","Hour"],heating_plate_hr:["Electric Heating Plate","Hour"]};
// DUDBC F/Y 2083/084 Golanjor materials — registered here so they appear in Master Rates, resource chips and Consolidated Materials.
Object.assign(materialInfo,{brick_machine_no:["Machine Made 1st Class Brick","No"],brick_chimney_no:["Chimney Fired 1st Class Brick","No"],brick_2nd_no:["Chimney Fired 2nd Class Brick","No"],white_cement_kg:["White Cement","Kg"],porcelain_tile_sqm:["Porcelain Glazed Tile","Sqm"],ceramic_tile_sqm:["Glazed Ceramic Tile","Sqm"],granite_12mm_sqm:["Granite 12mm Plain","Sqm"],marble_16mm_sqm:["Marble 16mm","Sqm"],interlock_50mm_sqm:["Interlocking Block 50mm Grey","Sqm"],wall_putty_kg:["Wall Putty","Kg"],primer_ltr:["Cement / Wall Primer","Ltr"],enamel_primer_ltr:["Enamel Primer","Ltr"],distemper_kg:["Washable Distemper","Kg"],emulsion_ltr:["Plastic Emulsion Paint","Ltr"],weathercoat_ltr:["Weathercoat Exterior Paint","Ltr"],enamel_ltr:["Enamel Paint","Ltr"],snowcem_kg:["Waterproof Cement Paint / Snowcem","Kg"],bitumen_kg:["Bitumen","Kg"],tarfelt_sqm:["Tarfelt Sheet","Sqm"],sal_wood_cum:["Sal Wood","Cum"],shisham_wood_cum:["Shisham Wood","Cum"],glass_4mm_sqm:["Plain Glass 4mm","Sqm"],ms_steel_kg:["MS Grill / Structural Steel","Kg"],ss_railing_rm:["Stainless Steel Railing Pipe","Rm"]});
// Electrical & Sanitary F/Y 2083/084 Golanjor materials — registered so they appear in Master Rates, resource chips and Consolidated Materials.
Object.assign(materialInfo,{led_panel_36w:["LED Panel Light 36W","Set"],led_panel_18w:["LED Panel Light 18W","Set"],led_panel_12w:["LED Panel Light 12W","Set"],led_panel_6w:["LED Panel Light 6W","Set"],ceiling_fan_48:["Ceiling Fan 48\"","Set"],socket_15a_set:["15A Modular Power Socket Set","Set"],switch_board_set:["Modular Switch & Socket Board Set","Set"],wire_2_5_rm:["Multi-strand Flexible Cu Wire 2.5 sqmm","Rm"],wire_4_0_rm:["Multi-strand Flexible Cu Wire 4.0 sqmm","Rm"],cable_4c_4mm_rm:["4 Core 4 sqmm Copper Cable","Rm"],earth_wire_8swg_rm:["8 SWG Bare Copper Earth Wire","Rm"],changeover_40a:["Manual Changeover Switch 40A","Set"],wc_commode_set:["Water Closet (Commode) Complete Set","Set"],wash_basin_set:["Wash Basin Complete Set","Set"],urinal_set:["Urinal Set with Auto Valve","Set"],ss_tank_ltr:["Stainless Steel Water Tank","Ltr"],cpvc_15mm_rm:["CPVC Pipe 15mm SDR-11","Rm"],cpvc_20mm_rm:["CPVC Pipe 20mm SDR-11","Rm"],cpvc_25mm_rm:["CPVC Pipe 25mm SDR-11","Rm"],upvc_75mm_rm:["uPVC Drainage Pipe 75mm","Rm"],upvc_110mm_rm:["uPVC Drainage Pipe 110mm","Rm"],ci_manhole_cover:["CI Manhole Cover 600mm","No"]});
// DUDBC/DoR F/Y 2083/084 remaining materials (items 101–120) — registered so they appear in Master Rates, resource chips and Consolidated Materials.
Object.assign(defaultRates,{gypsum_12mm_sqm:879.00,gypsum_wr_sqm:373.00,alu_window_sqm:6145.00,cgi_color_sqm:648.00,clay_roof_tile_no:21.90,rolling_shutter_sqm:4595.00,collapsible_gate_sqm:6651.00,chainlink_sqm:615.60,polythene_500g_sqm:43.90,crushed_stone_cum:1539.00,roof_screw_no:4.20,bitumen_washer_no:3.80});
Object.assign(materialInfo,{gypsum_12mm_sqm:["Gypsum Board 12mm False Ceiling","Sqm"],gypsum_wr_sqm:["Water Resistant Gypsum Board 6mm","Sqm"],alu_window_sqm:["Aluminium Sliding Window","Sqm"],cgi_color_sqm:["Colour CGI Roofing Sheet 0.40mm","Sqm"],clay_roof_tile_no:["Machine Made Roofing Clay Tile","No"],rolling_shutter_sqm:["Rolling Shutter 16-18G","Sqm"],collapsible_gate_sqm:["Collapsible Gate","Sqm"],chainlink_sqm:["Chainlink Wiremesh 2\"x2\"","Sqm"],polythene_500g_sqm:["Polythene Sheet 500 Gauge","Sqm"],crushed_stone_cum:["Crushed Stone 150mm","Cum"],roof_screw_no:["Self Tapping Screw","No"],bitumen_washer_no:["Bitumen Washer","No"]});
// DUDBC H/J finishing & DOR 2800/2900 bio-engineering/maintenance materials (F/Y 2083/084 Golanjor) — registered so they appear in Master Rates, resource chips and Consolidated Materials.
Object.assign(defaultRates,{granite_16mm_sqm:4940.00,marble_15mm_sqm:1730.00,interlock_60mm_sqm:653.00,grass_seed_kg:450.00,jute_netting_sqm:85.00,grass_slips_no:6.00,fascine_rm:120.00,grass_sods_sqm:95.00,premix_20mm_cum:6850.00});
Object.assign(materialInfo,{granite_16mm_sqm:["Granite 16mm Polished","Sqm"],marble_15mm_sqm:["Marble 15mm Polished","Sqm"],interlock_60mm_sqm:["Interlocking Block 60mm Heavy Duty","Sqm"],grass_seed_kg:["Grass Seed (Bio-Engineering)","Kg"],jute_netting_sqm:["Jute Netting / Coir Mat","Sqm"],grass_slips_no:["Rooted Grass Slips","No"],fascine_rm:["Live Fascine (Hardwood Cuttings)","Rm"],grass_sods_sqm:["Live Grass Sods (Turfing)","Sqm"],premix_20mm_cum:["20mm Open-Graded Premix (Patch Repair)","Cum"]});
// DWSSM / DWRI Water Supply F/Y 2083/084 Golanjor materials — registered so they appear in Master Rates, resource chips and Consolidated Materials.
Object.assign(defaultRates,{hdpe_20mm_rm:0,hdpe_25mm_rm:0,hdpe_32mm_rm:0,hdpe_40mm_rm:0,hdpe_50mm_rm:0,hdpe_63mm_rm:0,hdpe_75mm_rm:0,hdpe_90mm_rm:0,hdpe_110mm_rm:1783.9,hdpe_125mm_rm:1783.9,gi_pipe_15mm_rm:0,gi_pipe_20mm_rm:0,gi_pipe_25mm_rm:0,gi_pipe_32mm_rm:0,gi_pipe_40mm_rm:0,gi_pipe_50mm_rm:0,gi_pipe_65mm_rm:0,gi_pipe_80mm_rm:0,gi_pipe_100mm_rm:0,gi_pipe_125mm_rm:0,barbed_wire_12g_rm:0,cseb_block_no:0});
Object.assign(materialInfo,{hdpe_20mm_rm:["HDPE Pipe 20mm","Rm"],hdpe_25mm_rm:["HDPE Pipe 25mm","Rm"],hdpe_32mm_rm:["HDPE Pipe 32mm","Rm"],hdpe_40mm_rm:["HDPE Pipe 40mm","Rm"],hdpe_50mm_rm:["HDPE Pipe 50mm","Rm"],hdpe_63mm_rm:["HDPE Pipe 63mm","Rm"],hdpe_75mm_rm:["HDPE Pipe 75mm","Rm"],hdpe_90mm_rm:["HDPE Pipe 90mm","Rm"],hdpe_110mm_rm:["HDPE Pipe 110mm","Rm"],hdpe_125mm_rm:["HDPE Pipe 125mm","Rm"],gi_pipe_15mm_rm:["GI Pipe 15mm","Rm"],gi_pipe_20mm_rm:["GI Pipe 20mm","Rm"],gi_pipe_25mm_rm:["GI Pipe 25mm","Rm"],gi_pipe_32mm_rm:["GI Pipe 32mm","Rm"],gi_pipe_40mm_rm:["GI Pipe 40mm","Rm"],gi_pipe_50mm_rm:["GI Pipe 50mm","Rm"],gi_pipe_65mm_rm:["GI Pipe 65mm","Rm"],gi_pipe_80mm_rm:["GI Pipe 80mm","Rm"],gi_pipe_100mm_rm:["GI Pipe 100mm","Rm"],gi_pipe_125mm_rm:["GI Pipe 125mm","Rm"],barbed_wire_12g_rm:["GI Barbed Wire 12 Gauge","Rm"],cseb_block_no:["CSEB Interlocking Earth Block","No"]});
const LABOUR_LABELS: Record<string,[string,string]> = { skilled_md:["दक्ष, सिपालु कामदार","Skilled Labour"], semiskilled_md:["अर्ध-दक्ष श्रमिक","Semi-Skilled Labour"], unskilled_md:["अदक्ष कामदार","Unskilled Labour"] };
// Golanjor F/Y 2083/84 official core rates (src/data/rates.ts) always win over legacy defaults.
Object.assign(defaultRates, OFFICIAL_CORE_RATES);
Object.assign(materialInfo, Object.fromEntries(Object.entries(OFFICIAL_RATE_LABELS).map(([k,v])=>[k,[v.en,v.unit] as [string,string]])));
// VAT classification defaults: local natural materials & labour are VAT-exempt; manufactured/commercial items & equipment hire are VAT-applicable.
const LOCAL_RATE_KEYS = new Set(["sand_cum","fine_sand_cum","round_agg_40mm","round_agg_20mm","round_agg_10mm","broken_agg_40mm","broken_agg_20mm","broken_agg_10mm","stone_dust","boulder_cum","quarry_stone_cum","crushed_stone_cum","clay_cum","borrow_soil","capping_soil","subbase_mat","water_kl","skilled_md","semiskilled_md","unskilled_md",...OFFICIAL_LOCAL_RATE_KEYS]);
const defaultIsVatable = (key: string): boolean => !LOCAL_RATE_KEYS.has(key);
const buildDefaultRates = (): RateItem[] => {
 const items: RateItem[] = [];
 Object.keys(defaultRates).forEach(key => {
  const category: RateCategory = key.endsWith("_md") ? "labour" : equipmentInfo[key] ? "equipment" : "material";
  const info = materialInfo[key] || equipmentInfo[key] || LABOUR_LABELS[key];
  const englishName = info ? info[0] : key;
  const nepaliName = OFFICIAL_RATE_LABELS[key]?.ne ?? (key === "skilled_md" ? "दक्ष, सिपालु कामदार" : key === "semiskilled_md" ? "अर्ध-दक्ष श्रमिक" : key === "unskilled_md" ? "अदक्ष कामदार" : translateText(englishName, "ne"));
  items.push({ key, category, name_ne: nepaliName, name_en: englishName, unit: info ? info[1] : (category === "labour" ? "md" : category === "equipment" ? "Hour" : "No"), rate: defaultRates[key] || 0, isDefault: true, isVatable: defaultIsVatable(key) });
 });
 return items;
};
const DEFAULT_RATE_ITEMS: RateItem[] = buildDefaultRates();
const slugifyRateKey = (nameEn: string, nameNe: string, existing: Set<string>): string => {
 const base = String(nameEn || nameNe || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "item";
 let key = `custom_${base}`; let n = 2;
 while (existing.has(key)) { key = `custom_${base}_${n}`; n++; }
 return key;
};
const N: Norm[] = [
[1,"9.4 I-A(i)","Foundation Excavation Soil (0–3m Manual)","Cum",{skilled_md:.1,unskilled_md:.8}],[1,"9.4 I-A(ii)","Foundation Excavation Soil (3–6m Manual)","Cum",{skilled_md:.1,unskilled_md:1.2}],[1,"9.4 I-A(iii)","Foundation Excavation Soil (>6m Manual)","Cum",{skilled_md:.2,unskilled_md:1.8}],[1,"9.4 I-B(i)","Foundation Excavation Soil (0–3m Machine)","Cum",{skilled_md:.0042,unskilled_md:.0125,excavator_hr:.025}],[1,"9.13","Sand Filling in Foundation Trenches","Cum",{fine_sand_cum:1.2,skilled_md:.01,unskilled_md:.3}],[1,"24.21(B-2)","Dry Stone Soling in Foundation","Cum",{boulder_cum:1.2,unskilled_md:1.5}],[1,"20.1","Plain Cement Concrete M10 (1:3:6)","Cum",{cement_tonne:.23,sand_cum:.45,round_agg_40mm:.9,water_kl:.1333,skilled_md:.1333,unskilled_md:1.4667,mixer_hr:.4,generator_hr:.4}],[1,"20.2(A)","Plain Cement Concrete M15 (1:2:4)","Cum",{cement_tonne:.2753,sand_cum:.45,round_agg_40mm:.54,round_agg_20mm:.27,round_agg_10mm:.09,water_kl:.1333,skilled_md:.2,unskilled_md:2,mixer_hr:.4,generator_hr:.4}],[1,"20.2(B)","Plain Cement Concrete M20","Cum",{cement_tonne:.344,sand_cum:.45,broken_agg_40mm:.36,broken_agg_20mm:.36,broken_agg_10mm:.18,water_kl:.1667,skilled_md:.2,unskilled_md:2,mixer_hr:.4,generator_hr:.4}],[1,"20.2(C)","Reinforced Cement Concrete M20 (1:1.5:3)","Cum",{cement_tonne:.3473,sand_cum:.45,broken_agg_20mm:.54,broken_agg_10mm:.36,water_kl:.1667,skilled_md:.2,unskilled_md:2,mixer_hr:.4,generator_hr:.4}],[1,"20.2(D)","Plain Cement Concrete M25","Cum",{cement_tonne:.3993,sand_cum:.45,broken_agg_40mm:.36,broken_agg_20mm:.36,broken_agg_10mm:.18,water_kl:.2,admixture_kg:1.5973,skilled_md:.2,unskilled_md:2,mixer_hr:.4,generator_hr:.4}],[1,"20.2(E)","Reinforced Cement Concrete M25","Cum",{cement_tonne:.4033,sand_cum:.45,broken_agg_20mm:.54,broken_agg_10mm:.36,water_kl:.2,skilled_md:.2,unskilled_md:2,mixer_hr:.4,generator_hr:.4}],[1,"20.9","HYSD Bar Reinforcement","Tonne",{rebar_tonne:1.1,binding_wire:8,skilled_md:4,unskilled_md:12}],[1,"18.1(a)","Foundation Formwork (Timber Plank)","Sqm",{timber_cum:.00675,nails_kg:.1,skilled_md:.15,unskilled_md:.2}],[1,"18.1(b)","Foundation Formwork (Steel)","Sqm",{ms_sheet_kg:.8833,ms_pipe_40mm:.04,nut_bolt_no:.445,skilled_md:.15,unskilled_md:.25}],[1,"18.2(a-i)","Wall Formwork up to 3m (9mm Ply)","Sqm",{ply_9mm:.1375,timber_cum:.00333,nails_kg:.25,skilled_md:.22,unskilled_md:.22}],[1,"18.2(a-ii)","Wall Formwork 3m–6m (9mm Ply)","Sqm",{ply_9mm:.1375,timber_cum:.00417,nails_kg:.35,skilled_md:.26,unskilled_md:.28}],[1,"18.2(a-iii)","Wall Formwork 6m–9m (9mm Ply)","Sqm",{ply_9mm:.1375,timber_cum:.005,nails_kg:.45,skilled_md:.32,unskilled_md:.4}],[1,"18.7(a)","Slab & Beam Formwork (Timber)","Sqm",{timber_cum:.01025,nails_kg:.4,skilled_md:.3,unskilled_md:.3}],[1,"18.7(c)","Slab & Beam Formwork (12mm Shuttering Ply)","Sqm",{ply_12mm:.1833,timber_cum:.004,nails_kg:.3,skilled_md:.25,unskilled_md:.3}],[1,"26.1","Dry Stone Masonry","Cum",{quarry_stone_cum:1.15,skilled_md:.8,unskilled_md:1.6}],[1,"26.2","Random Rubble Stone Masonry in Mud Mortar","Cum",{quarry_stone_cum:1.15,clay_cum:.4,water_kl:.2,skilled_md:1.2,unskilled_md:2.4}],[1,"26.3(A)","Foundation Stone Masonry (1:3)","Cum",{quarry_stone_cum:1.15,cement_tonne:.158,sand_cum:.326,water_kl:.2,skilled_md:1.4,unskilled_md:2.8}],[1,"26.3(B-i)","Foundation Stone Masonry (1:4 Manual)","Cum",{quarry_stone_cum:1.15,cement_tonne:.124,sand_cum:.348,water_kl:.2,skilled_md:1.4,unskilled_md:2.8}],[1,"26.3(B-ii)","Foundation Stone Masonry (1:4 Mixer)","Cum",{quarry_stone_cum:1.15,cement_tonne:.124,sand_cum:.348,water_kl:.2,skilled_md:1.4,unskilled_md:1.8,mixer_hr:.15}],[1,"26.3(C)","Foundation Stone Masonry (1:6)","Cum",{quarry_stone_cum:1.15,cement_tonne:.09,sand_cum:.416,water_kl:.2,skilled_md:1.4,unskilled_md:2.8}],[1,"26.4(B)","Superstructure Coursed Rubble Masonry (1:3)","Cum",{quarry_stone_cum:1.15,cement_tonne:.154,sand_cum:.316,water_kl:.2,skilled_md:1.6,unskilled_md:4.4}],[1,"26.5(A)","Superstructure Random Rubble Masonry (1:4)","Cum",{quarry_stone_cum:1.15,cement_tonne:.132,sand_cum:.37,water_kl:.2,skilled_md:1.4,unskilled_md:4}],[1,"26.5(B)","Superstructure Coursed Rubble Masonry (1:4)","Cum",{quarry_stone_cum:1.15,cement_tonne:.12,sand_cum:.336,water_kl:.2,skilled_md:1.6,unskilled_md:4.4}],[1,"26.6(A)","Superstructure Random Rubble Masonry (1:6)","Cum",{quarry_stone_cum:1.15,cement_tonne:.096,sand_cum:.396,water_kl:.2,skilled_md:1.4,unskilled_md:4}],[1,"26.6(B)","Superstructure Coursed Rubble Masonry (1:6)","Cum",{quarry_stone_cum:1.15,cement_tonne:.088,sand_cum:.36,water_kl:.2,skilled_md:1.6,unskilled_md:4.4}],[1,"26.7(A)","Cement Pointing (1:3 Mortar)","Sqm",{cement_tonne:.0031,sand_cum:.0063,water_kl:.0005,skilled_md:.09,unskilled_md:.09}],[1,"26.7(B)","Cement Pointing (1:2 Mortar)","Sqm",{cement_tonne:.004,sand_cum:.0056,water_kl:.0007,skilled_md:.09,unskilled_md:.09}],[1,"26.7(C)","Cement Pointing (1:1 Mortar)","Sqm",{cement_tonne:.0061,sand_cum:.0042,water_kl:.001,skilled_md:.09,unskilled_md:.09}],
[2,"2.5(II-A)","Dismantling Flexible Pavement (Machine)","Cum",{skilled_md:.05,unskilled_md:.45,tractor_hr:.6}],[2,"2.4(iii-B)","Dismantling Rubble Stone Masonry","Cum",{skilled_md:.1,unskilled_md:1,tractor_hr:.6}],[2,"9.1(I-A)","Roadway Excavation Soil (Manual)","Cum",{skilled_md:.0833,unskilled_md:.6667}],[2,"9.1(I-B)","Roadway Excavation Soil (Machine)","Cum",{skilled_md:.0028,unskilled_md:.0083,excavator_hr:.0167}],[2,"9.1(II-B)","Roadway Excavation Ordinary Rock (Machine)","Cum",{skilled_md:.0083,unskilled_md:.025,excavator_hr:.05}],[2,"9.1(IV-A)","Roadway Excavation Hard Rock (Breaker)","Cum",{skilled_md:.0625,unskilled_md:.625,excavator_breaker_hr:.375}],[2,"9.8","Embankment Filling with Borrow Material","Cum",{borrow_soil:1.2,water_kl:.24,skilled_md:.0033,unskilled_md:.0133,excavator_hr:.02,tractor_hr:.04,grader_hr:.01,roller_hr:.02}],[2,"10.3","Sub-grade & Earthen Shoulders","Cum",{capping_soil:1.25,water_kl:.12,skilled_md:.0017,unskilled_md:.01,grader_hr:.01,roller_hr:.01}],[2,"10.8","Hand Pack Stone Soling (150–200mm)","Cum",{boulder_cum:1.2,skilled_md:1.2,unskilled_md:2.4}],[2,"12.1(A)","Granular Sub-Base / GSB (Machine)","Cum",{subbase_mat:1.28,water_kl:.06,skilled_md:.0067,unskilled_md:.04,grader_hr:.02,roller_hr:.04,tractor_hr:.04}],[2,"12.1(B)","Granular Sub-Base / GSB (Manual)","Cum",{subbase_mat:1.28,water_kl:.115,skilled_md:.01,unskilled_md:.3,roller_hr:.03}],[2,"12.6(A)","Water Bound Macadam / WBM (Manual)","Cum",{broken_agg_10mm:1.21,stone_dust:.16,water_kl:.4,skilled_md:.0278,unskilled_md:1.0417,roller_hr:.0333}],[2,"12.6(B)","Water Bound Macadam / WBM (Machine)","Cum",{broken_agg_10mm:1.21,stone_dust:.16,water_kl:.4,skilled_md:.0083,unskilled_md:.0417,roller_hr:.0167,grader_hr:.0167}],[2,"12.7(A)","Crusher Run Macadam / CRM (45mm)","Cum",{broken_agg_40mm:.067,broken_agg_20mm:.66,broken_agg_10mm:.593,water_kl:.1,skilled_md:.0083,unskilled_md:.0389,roller_hr:.0167,grader_hr:.0167}],[2,"24.2(3x1x1)","Gabion Wall (3x1x1 Box)","Cum",{gabion_3x1x1:.3333,boulder_cum:1.1,skilled_md:.2667,unskilled_md:1.1333}],[2,"24.2(2x1x1)","Gabion Wall (2x1x1 Box)","Cum",{gabion_2x1x1:.5,boulder_cum:1.1,skilled_md:.2667,unskilled_md:1.1333}],[2,"24.2(1.5x1x1)","Gabion Wall (1.5x1x1 Box)","Cum",{gabion_1_5x1x1:.6667,boulder_cum:1.1,skilled_md:.2667,unskilled_md:1.1333}],[2,"24.5","Geotextile Filter Laying","Sqm",{geotextile_sqm:1.2,skilled_md:.0033,unskilled_md:.0067}],[2,"24.21(A-I)","Plum Concrete (60% M15 + 40% Stone, Mech.)","Cum",{cement_tonne:.17,sand_cum:.3,broken_agg_40mm:.345,broken_agg_20mm:.156,broken_agg_10mm:.072,boulder_cum:.44,skilled_md:.3,unskilled_md:3,mixer_hr:.6,vibrator_hr:.6}],[2,"24.21(B-I)","Plum Concrete (70% M15 + 30% Stone, Mech.)","Cum",{cement_tonne:.195,sand_cum:.345,broken_agg_40mm:.4,broken_agg_20mm:.18,broken_agg_10mm:.08,boulder_cum:.33,skilled_md:.4,unskilled_md:3,mixer_hr:.6,vibrator_hr:.6}],[2,"7.1(A)","HDPE Pipe Laying (110/125mm)","Rm",{hdpe_110mm_rm:1,skilled_md:.06,unskilled_md:.06,generator_hr:.12,screw_jack_hr:.12,heating_plate_hr:.12}],[2,"7.3(A)","RCC NP3 Collar Pipe Culvert (300mm dia)","Rm",{rcc_pipe_300:1,rcc_collar:.32,cement_tonne:.0048,sand_cum:.0064,skilled_md:.08,unskilled_md:.4}],[2,"7.3(B)","RCC NP3 Collar Pipe Culvert (450mm dia)","Rm",{rcc_pipe_450:1,rcc_collar:.32,cement_tonne:.0056,sand_cum:.0072,skilled_md:.08,unskilled_md:.48}],[2,"7.3(C)","RCC NP3 Collar Pipe Culvert (600mm dia)","Rm",{rcc_pipe_600:1,rcc_collar:.32,cement_tonne:.0064,sand_cum:.008,skilled_md:.08,unskilled_md:.56}],[2,"7.3(D)","RCC NP3 Collar Pipe Culvert (900mm dia)","Rm",{rcc_pipe_900:1,rcc_collar:.32,cement_tonne:.0072,sand_cum:.0096,skilled_md:.08,unskilled_md:.64}],[2,"7.3(F)","RCC NP3 Collar Pipe Culvert (1200mm dia)","Rm",{rcc_pipe_1200:1,rcc_collar:.32,cement_tonne:.0112,sand_cum:.0144,skilled_md:.16,unskilled_md:.96}]
].map((n,i)=>({sheet:n[0] as 1|2,id:String(i+1),desc:`Norms ${n[1]} — ${n[2]}`,unit:n[3] as string,resources:n[4] as Res}));
// DUDBC F/Y 2083/084 Golanjor building items (Sheet 1) — appended to the norms library with sequential ids.
const dudbcRaw: [string,string,string,Res][] = [
["DUDBC 3.02","1st Class Machine Made Brick Masonry (1:4 Mortar)","Cum",{brick_machine_no:530,cement_tonne:.10,sand_cum:.27,water_kl:.12,skilled_md:1.50,unskilled_md:2.20}],
["DUDBC 3.06","1st Class Machine Made Brick Masonry (1:6 Mortar)","Cum",{brick_machine_no:530,cement_tonne:.07,sand_cum:.30,water_kl:.10,skilled_md:1.50,unskilled_md:2.20}],
["DUDBC 3.14","1st Class Chimney Brick Masonry (1:4 Mortar - Ground Floor)","Cum",{brick_chimney_no:560,cement_tonne:.10,sand_cum:.28,water_kl:.13,skilled_md:1.50,unskilled_md:2.40}],
["DUDBC 3.16","1st Class Chimney Brick Masonry (1:4 Mortar - First Floor)","Cum",{brick_chimney_no:560,cement_tonne:.10,sand_cum:.28,water_kl:.13,skilled_md:1.50,unskilled_md:2.90}],
["DUDBC 3.18","1st Class Chimney Brick Masonry (1:6 Mortar)","Cum",{brick_chimney_no:560,cement_tonne:.07,sand_cum:.30,water_kl:.10,skilled_md:1.50,unskilled_md:2.20}],
["DUDBC 9.01","12.5mm Thick Cement Plaster (1:3 Mortar)","Sqm",{cement_tonne:.00625,sand_cum:.0128,skilled_md:.12,unskilled_md:.16}],
["DUDBC 9.02","12.5mm Thick Cement Plaster (1:4 Mortar - Internal Wall)","Sqm",{cement_tonne:.00538,sand_cum:.0146,skilled_md:.12,unskilled_md:.16}],
["DUDBC 9.05","20mm Thick Cement Plaster (1:4 Mortar - External Wall)","Sqm",{cement_tonne:.0081,sand_cum:.022,skilled_md:.14,unskilled_md:.19}],
["DUDBC 9.10","12.5mm Thick Ceiling Plaster (1:4 Mortar)","Sqm",{cement_tonne:.00538,sand_cum:.0146,skilled_md:.15,unskilled_md:.20}],
["DUDBC 9.21","2mm Thick White Wall Putty on Wall/Ceiling","Sqm",{wall_putty_kg:1.064,skilled_md:.10,unskilled_md:.10}],
["DUDBC 8.01","38mm Thick PCC (1:2:4) Flooring with Neat Cement Finish","Sqm",{cement_tonne:.013,sand_cum:.018,broken_agg_10mm:.036,skilled_md:.125,unskilled_md:.20}],
["DUDBC 8.17","3mm Thick Neat Cement Punning","Sqm",{cement_tonne:.00532,skilled_md:.10,unskilled_md:.10}],
["DUDBC 8.06","Porcelain Glazed Tile Flooring/Wall (1:4 Mortar)","Sqm",{porcelain_tile_sqm:1.10,cement_tonne:.0056,sand_cum:.0152,white_cement_kg:.3228,skilled_md:1.30,unskilled_md:.45}],
["DUDBC 8.26","Glazed Ceramic Wall/Floor Tile (1:4 Mortar)","Sqm",{ceramic_tile_sqm:1.10,cement_tonne:.013,sand_cum:.029,skilled_md:1.30,unskilled_md:.45}],
["DUDBC 8.24","12mm Thick Plain Granite Flooring with Polishing","Sqm",{granite_12mm_sqm:1.10,cement_tonne:.0133,sand_cum:.0183,skilled_md:.20,unskilled_md:2.15}],
["DUDBC 8.20","50mm Thick Interlocking Block Paving (Grey)","Sqm",{interlock_50mm_sqm:1.10,stone_dust:.055,fine_sand_cum:.071,skilled_md:.10,unskilled_md:1.00}],
["DUDBC 10.06","Two Coats Washable Distemper with 1 Coat Primer","Sqm",{primer_ltr:.08,distemper_kg:.115,skilled_md:.058,unskilled_md:.058}],
["DUDBC 10.10","Two Coats Weathercoat Exterior Paint with 1 Coat Primer","Sqm",{primer_ltr:.08,weathercoat_ltr:.16,skilled_md:.058,unskilled_md:.058}],
["DUDBC 10.18","Two Coats Plastic Emulsion Paint with 1 Coat Primer","Sqm",{primer_ltr:.081,emulsion_ltr:.16,skilled_md:.12,unskilled_md:.08}],
["DUDBC 10.16","Two Coats Enamel Paint on Wood/Metal with 1 Coat Primer","Sqm",{enamel_primer_ltr:.081,enamel_ltr:.16,skilled_md:.12,unskilled_md:.08}],
["DUDBC 10.30","Two Coats Waterproof Cement Paint (Snowcem)","Sqm",{snowcem_kg:.50,skilled_md:.065,unskilled_md:.065}],
["DUDBC 11.01","20mm Thick DPC (1:2 Mortar with Waterproofing Compound)","Sqm",{cement_tonne:.0135,sand_cum:.018,admixture_kg:.27,skilled_md:.075,unskilled_md:.08}],
["DUDBC 7.01","Sal Wood Door/Window Chaukhat (Frame)","Cum",{sal_wood_cum:1.10,skilled_md:34.00,unskilled_md:3.40}],
["DUDBC 7.03","38mm Thick Sal Wood Fully Paneled Door Shutter","Sqm",{sal_wood_cum:.0397,skilled_md:4.73,unskilled_md:.47}],
["DUDBC 13.01","MS Grill Work (12.5 kg/Sqm)","Sqm",{ms_steel_kg:12.50}],
["ELEC 1.01","LED Panel Light 36W Supply & Installation","Set",{led_panel_36w:1.0,skilled_md:.15,unskilled_md:.15}],
["ELEC 1.02","LED Panel Light 18W Supply & Installation","Set",{led_panel_18w:1.0,skilled_md:.12,unskilled_md:.12}],
["ELEC 1.03","LED Panel Light 12W Downlight Installation","Set",{led_panel_12w:1.0,skilled_md:.10,unskilled_md:.10}],
["ELEC 1.11","LED Panel Light 6W Downlight Installation","Set",{led_panel_6w:1.0,skilled_md:.10,unskilled_md:.10}],
["ELEC 1.04","48\" Ceiling Fan Supply & Installation","Set",{ceiling_fan_48:1.0,skilled_md:.25,unskilled_md:.25}],
["ELEC 1.05","15A Power Socket / Modular Switch Set Installation","Set",{socket_15a_set:1.0,skilled_md:.15,unskilled_md:.15}],
["ELEC 1.06","Light & Fan Point Wiring (2x2.5 sqmm Cu Wire, 10m/pt)","Point",{wire_2_5_rm:20.0,skilled_md:.35,unskilled_md:.35}],
["ELEC 1.07","Power Point Wiring (2x4.0 + 1x1.5 sqmm Cu Wire, 10m/pt)","Point",{wire_4_0_rm:20.0,wire_2_5_rm:10.0,skilled_md:.45,unskilled_md:.45}],
["ELEC 1.08","Main Sub-Cable & Earthing Line (4 Core 4mm / 8 SWG Cu)","Rm",{cable_4c_4mm_rm:1.0,earth_wire_8swg_rm:1.0,skilled_md:.08,unskilled_md:.08}],
["SAN 2.01","Water Closet (Commode) Complete Set Installation","Set",{wc_commode_set:1.0,skilled_md:1.0,unskilled_md:1.0}],
["SAN 2.02","Wash Basin Complete Set Installation","Set",{wash_basin_set:1.0,skilled_md:.75,unskilled_md:.75}],
["SAN 2.03","Male Urinal Set with Auto-Closing Valve","Set",{urinal_set:1.0,skilled_md:.75,unskilled_md:.75}],
["SAN 2.04","1000 Ltr Stainless Steel Water Tank Installation","No",{ss_tank_ltr:1000.0,skilled_md:1.0,unskilled_md:2.0}],
["SAN 2.05","CPVC Water Supply Pipe Laying (20mm SDR-11)","Rm",{cpvc_20mm_rm:1.05,skilled_md:.10,unskilled_md:.10}],
["SAN 2.06","uPVC Soil/Waste Drainage Pipe Laying (110mm)","Rm",{upvc_110mm_rm:1.05,skilled_md:.12,unskilled_md:.15}],
["SAN 2.07","Brick Masonry Manhole (600x600x600mm) with CI Cover","No",{brick_chimney_no:220,cement_tonne:.08,sand_cum:.20,ci_manhole_cover:1.0,skilled_md:1.50,unskilled_md:2.50}]
];
dudbcRaw.forEach(n=>N.push({sheet:1 as const,id:String(N.length+1),desc:`Norms ${n[0]} — ${n[1]}`,unit:n[2],resources:n[3]}));
// DUDBC F/Y 2083/084 remaining building items 101–112 (Sheet 1) — appended with sequential ids.
const dudbcRemainingRaw: [string,string,string,Res][] = [
["DUDBC 14.11","12mm Gypsum Board False Ceiling in GI Frame","Sqm",{gypsum_12mm_sqm:1.0}],
["DUDBC 14.12","6mm Water Resistant Gypsum False Ceiling","Sqm",{gypsum_wr_sqm:1.0}],
["DUDBC 7.14","4mm Plain Glass Fixing with Wooden Listy","Sqm",{glass_4mm_sqm:1.0,skilled_md:0.06,unskilled_md:0.006}],
["ALU 1.01","Aluminium Sliding Window (5mm Glass with Fly Mesh)","Sqm",{alu_window_sqm:1.0,skilled_md:0.25,unskilled_md:0.25}],
["DUDBC 6.04","Colour CGI Sheet Roofing (0.40mm BMT)","Sqm",{cgi_color_sqm:1.20,roof_screw_no:5.5,bitumen_washer_no:5.5,skilled_md:0.11,unskilled_md:0.125}],
["DUDBC 6.12","Machine Made Clay Tile Roofing","Sqm",{clay_roof_tile_no:12.5,skilled_md:0.05,unskilled_md:0.15}],
["DUDBC 13.06","MS Rolling Shutter (16-18 Gauge) Supply & Fixing","Sqm",{rolling_shutter_sqm:1.0}],
["DUDBC 13.07","MS Collapsible Gate Supply & Fixing","Sqm",{collapsible_gate_sqm:1.0}],
["DUDBC 13.11","MS Black Pipe Tubular Truss Fabrication & Fixing","Kg",{ms_steel_kg:1.0,primer_ltr:0.013,skilled_md:0.0363,unskilled_md:0.0412}],
["DUDBC 13.14","Stainless Steel Railing (50mm Handrail & Post)","Rm",{ss_railing_rm:1.0}],
["DUDBC 11.04","500 Gauge Polythene Sheet Laying (Damp Proofing)","Sqm",{polythene_500g_sqm:1.10,skilled_md:0.06,unskilled_md:0.06}],
["DUDBC 12.02 & 12.03","Dismantling Cement Masonry / PCC Structures","Cum",{unskilled_md:3.00}]
];
dudbcRemainingRaw.forEach(n=>N.push({sheet:1 as const,id:String(N.length+1),desc:`Norms ${n[0]} — ${n[1]}`,unit:n[2],resources:n[3]}));
// DoR F/Y 2083/084 remaining road, drainage & maintenance items 113–120 (Sheet 2) — appended with sequential ids.
const dorRemainingRaw: [string,string,string,Res][] = [
["Norms 9.1(IV-B)","Roadway Excavation Hard Rock (Manual Chiseling)","Cum",{skilled_md:0.125,unskilled_md:3.625}],
["Norms 9.4(IV-A)","Foundation Excavation in Hard Rock (Blasting Prohibited)","Cum",{skilled_md:0.10,unskilled_md:1.00}],
["Norms 9.4(V-B)","Foundation Excavation in Marshy Soil (Machine)","Cum",{skilled_md:0.008,unskilled_md:0.40,excavator_hr:0.03,tipper_hr:0.10}],
["Norms 10.9","Hand Pack Cobble Stone Paving (10x9x9cm)","Sqm",{boulder_cum:0.12,skilled_md:0.02,unskilled_md:0.40}],
["Norms 24.23","Aggregate Sub-Surface Drain (300mm x 450mm)","Rm",{crushed_stone_cum:0.135,skilled_md:0.10,unskilled_md:0.30}],
["Norms 24.21(A-II)","Plum Concrete (60% M15 + 40% Stone - Manual)","Cum",{cement_tonne:0.185,sand_cum:0.299,broken_agg_40mm:0.156,broken_agg_20mm:0.072,broken_agg_10mm:0.299,boulder_cum:0.44,skilled_md:1.00,unskilled_md:4.00}],
["Norms 29.18","Hill Side Drain Clearance (Manual)","Rm",{skilled_md:0.10,unskilled_md:0.10}],
["Norms 29.19(A)","Landslide Clearance in Soil/Ordinary Rock (Machine)","Cum",{skilled_md:0.002,unskilled_md:0.006,excavator_hr:0.012}]
];
dorRemainingRaw.forEach(n=>N.push({sheet:2 as const,id:String(N.length+1),desc:`Norms ${n[0]} — ${n[1]}`,unit:n[2],resources:n[3]}));
// Supplementary norms (items 121–132) — wire remaining master rates into standard items so every verified rate is usable from BOQ.
// Coefficients follow the same conventions as the existing library (5% wastage on supply items, labour per unit as per DUDBC/DoR practice).
const supplementaryRaw: [1|2,string,string,string,Res][] = [
[1,"DUDBC 3.10","2nd Class Chimney Brick Masonry (1:4 Mortar)","Cum",{brick_2nd_no:560,cement_tonne:.10,sand_cum:.28,water_kl:.13,skilled_md:1.50,unskilled_md:2.40}],
[1,"DUDBC 8.28","16mm Thick Marble Flooring with Polishing","Sqm",{marble_16mm_sqm:1.10,cement_tonne:.0133,sand_cum:.0183,skilled_md:.20,unskilled_md:2.15}],
[1,"DUDBC 11.02","Bitumen Damp Proof Course (Hot Bitumen)","Sqm",{bitumen_kg:2.20,skilled_md:.06,unskilled_md:.06}],
[1,"DUDBC 11.03","Tarfelt Sheet Damp Proofing","Sqm",{tarfelt_sqm:1.10,skilled_md:.06,unskilled_md:.06}],
[1,"DUDBC 7.05","Shisham Wood Door Shutter (Paneled)","Sqm",{shisham_wood_cum:.0397,skilled_md:4.73,unskilled_md:.47}],
[1,"ELEC 1.09","Modular Switch & Socket Board Set Installation","Set",{switch_board_set:1.0,skilled_md:.15,unskilled_md:.15}],
[1,"ELEC 1.10","Manual Changeover Switch 40A Installation","Set",{changeover_40a:1.0,skilled_md:.25,unskilled_md:.25}],
[1,"SAN 2.08","CPVC Water Supply Pipe Laying (15mm SDR-11)","Rm",{cpvc_15mm_rm:1.05,skilled_md:.10,unskilled_md:.10}],
[1,"SAN 2.09","CPVC Water Supply Pipe Laying (25mm SDR-11)","Rm",{cpvc_25mm_rm:1.05,skilled_md:.12,unskilled_md:.12}],
[1,"SAN 2.10","uPVC Soil/Waste Drainage Pipe Laying (75mm)","Rm",{upvc_75mm_rm:1.05,skilled_md:.12,unskilled_md:.15}],
[1,"DUDBC 13.15","Chainlink Wiremesh Fencing (2\"x2\" Mesh)","Sqm",{chainlink_sqm:1.05,skilled_md:.08,unskilled_md:.12}],
[2,"Norms 29.20","Landslide Clearance with Loader & Tipper (Machine)","Cum",{skilled_md:.002,unskilled_md:.006,loader_hr:.012,tipper_hr:.02}]
];
supplementaryRaw.forEach(n=>N.push({sheet:n[0],id:String(N.length+1),desc:`Norms ${n[1]} — ${n[2]}`,unit:n[3],resources:n[4]}));
// DUDBC H/J finishing & DOR 2800/2900 bio-engineering/maintenance norms (src/data/norms.ts) — appended with sequential ids so they appear in search, the norms picker and rate analysis.
ADDITIONAL_DUDBC_DOR_NORMS.forEach(n=>N.push({sheet:n.sheet,id:String(N.length+1),desc:`Norms ${n.ref} — ${n.name}`,unit:n.unit,resources:n.resources}));
// F/Y 2083/084 Approved Rate Summary — Water Supply (DWSSM/DWRI), False Ceiling, Fencing & CSEB items.
// Pipe supply rates are entered in Master Rates (default 0 = labour-only until the Admin sets them);
// the official UC / Contractor rates live in the Rate Summary Schedule (src/data/norms.ts).
const fy208384Raw: [1|2,string,string,string,Res][] = [
[1,"DWSSM 17-2","HDPE Pipe Laying & Jointing 20/25mm","Rm",{hdpe_20mm_rm:1.05,skilled_md:.02,unskilled_md:.02}],
[1,"DWSSM 17-2 (I)","HDPE Pipe Laying & Jointing 32mm","Rm",{hdpe_32mm_rm:1.05,skilled_md:.02,unskilled_md:.02}],
[1,"DWSSM 17-2 (II)","HDPE Pipe Laying & Jointing 40/50mm","Rm",{hdpe_40mm_rm:1.05,skilled_md:.03,unskilled_md:.03}],
[1,"DWSSM 17-2 (III)","HDPE Pipe Laying & Jointing 63/75/90mm","Rm",{hdpe_63mm_rm:1.05,skilled_md:.05,unskilled_md:.05}],
[1,"DWSSM 17-2 (IV)","HDPE Pipe Laying & Jointing 110/125mm","Rm",{hdpe_110mm_rm:1.05,skilled_md:.06,unskilled_md:.06,generator_hr:.12,screw_jack_hr:.12,heating_plate_hr:.12}],
[1,"DWSSM 17-4","GI Pipe Laying & Jointing 15/20mm","Rm",{gi_pipe_15mm_rm:1.05,skilled_md:.05,unskilled_md:.05}],
[1,"DWSSM 17-4 (I)","GI Pipe Laying & Jointing 25/32mm","Rm",{gi_pipe_25mm_rm:1.05,skilled_md:.06,unskilled_md:.06}],
[1,"DWSSM 17-4 (II)","GI Pipe Laying & Jointing 40/50mm","Rm",{gi_pipe_40mm_rm:1.05,skilled_md:.08,unskilled_md:.08}],
[1,"DWSSM 17-4 (III)","GI Pipe Laying & Jointing 65/80mm","Rm",{gi_pipe_65mm_rm:1.05,skilled_md:.10,unskilled_md:.10}],
[1,"DWSSM 17-4 (IV)","GI Pipe Laying & Jointing 100mm","Rm",{gi_pipe_100mm_rm:1.05,skilled_md:.12,unskilled_md:.12}],
[1,"DWSSM 17-4 (V)","GI Pipe Laying & Jointing 125mm","Rm",{gi_pipe_125mm_rm:1.05,skilled_md:.15,unskilled_md:.15}],
[1,"DWSS 2.03","Trench Excavation in Boulder-Mixed Soil","Cum",{skilled_md:.20,unskilled_md:1.40}],
[1,"DUDBC M9 24-6","GI Barbed Wire Fencing 12 Gauge","Rm",{barbed_wire_12g_rm:1.05,skilled_md:.03,unskilled_md:.03}],
[1,"DUDBC N11","Gypsum Board Suspended False Ceiling 12.5mm","Sqm",{gypsum_12mm_sqm:1.05,skilled_md:.10,unskilled_md:.10}],
[1,"BUILT UP NEPAL","CSEB Interlocking Earth Block Masonry 1:6","Cum",{cseb_block_no:320,cement_tonne:.05,sand_cum:.15,skilled_md:1.50,unskilled_md:2.20}],
[1,"BUILT UP NEPAL (II)","CSEB Interlocking Earth Block Masonry 1:6 (Alternate)","Cum",{cseb_block_no:320,cement_tonne:.05,sand_cum:.15,skilled_md:1.50,unskilled_md:2.20}]
];
fy208384Raw.forEach(n=>N.push({sheet:n[0],id:String(N.length+1),desc:`Norms ${n[1]} — ${n[2]}`,unit:n[3],resources:n[4]}));
// Exact fractional coefficients (audit fix): replace rounded decimals so standard batch quantities yield exact integers.
const exactCoefficients: Record<string, Record<string, number>> = {
 "Norms 24.2(3x1x1)": { gabion_3x1x1: 10/30, skilled_md: 8/30, unskilled_md: 34/30 },
 "Norms 20.2(C)": { cement_tonne: 5.21/15 },
 "Norms 20.1": { skilled_md: 2/15, unskilled_md: 22/15 },
 "Norms 26.3(A)": { cement_tonne: 2.37/15, sand_cum: 4.89/15 },
 "Norms 26.3(B-i)": { cement_tonne: 1.86/15, sand_cum: 5.22/15 },
 "Norms 26.3(B-ii)": { cement_tonne: 1.86/15, sand_cum: 5.22/15 },
 "Norms 26.3(C)": { cement_tonne: 1.35/15, sand_cum: 6.24/15 },
 "Norms 26.4(B)": { cement_tonne: 2.31/15, sand_cum: 4.74/15 },
 "Norms 26.5(A)": { cement_tonne: 1.98/15, sand_cum: 5.55/15 },
 "Norms 26.5(B)": { cement_tonne: 1.80/15, sand_cum: 5.04/15 },
 "Norms 26.6(A)": { cement_tonne: 1.44/15, sand_cum: 5.94/15 },
 "Norms 26.6(B)": { cement_tonne: 1.32/15, sand_cum: 5.40/15 },
 "Norms 26.7(A)": { cement_tonne: 0.0465/15, sand_cum: 0.0945/15 },
 "Norms 26.7(B)": { cement_tonne: 0.06/15, sand_cum: 0.084/15 },
 "Norms 26.7(C)": { cement_tonne: 0.0915/15, sand_cum: 0.063/15 },
 "Norms 24.21(A-I)": { cement_tonne: 2.55/15, sand_cum: 4.5/15, broken_agg_40mm: 5.175/15, broken_agg_20mm: 2.34/15, broken_agg_10mm: 1.08/15 },
 "Norms 24.21(B-I)": { cement_tonne: 2.925/15, sand_cum: 5.175/15, broken_agg_40mm: 6/15, broken_agg_20mm: 2.7/15, broken_agg_10mm: 1.2/15 },
 "Norms 7.3(A)": { cement_tonne: 0.072/15, sand_cum: 0.096/15 },
 "Norms 7.3(B)": { cement_tonne: 0.084/15, sand_cum: 0.108/15 },
 "Norms 7.3(C)": { cement_tonne: 0.096/15, sand_cum: 0.12/15 },
 "Norms 7.3(D)": { cement_tonne: 0.108/15, sand_cum: 0.144/15 },
 "Norms 7.3(F)": { cement_tonne: 0.168/15, sand_cum: 0.216/15 },
 "Norms 12.6(A)": { broken_agg_10mm: 18.15/15, stone_dust: 2.4/15 },
 "Norms 12.6(B)": { broken_agg_10mm: 18.15/15, stone_dust: 2.4/15 },
 "Norms 12.7(A)": { broken_agg_40mm: 1.005/15, broken_agg_20mm: 9.9/15, broken_agg_10mm: 8.895/15 },
 "Norms 20.2(A)": { cement_tonne: 4.1295/15, sand_cum: 6.75/15, round_agg_40mm: 8.1/15, round_agg_20mm: 4.05/15, round_agg_10mm: 1.35/15 },
 "Norms 20.2(B)": { cement_tonne: 5.16/15, sand_cum: 6.75/15, broken_agg_40mm: 5.4/15, broken_agg_20mm: 5.4/15, broken_agg_10mm: 2.7/15 },
 "Norms 20.2(D)": { cement_tonne: 5.9895/15, sand_cum: 6.75/15, broken_agg_40mm: 5.4/15, broken_agg_20mm: 5.4/15, broken_agg_10mm: 2.7/15, admixture_kg: 23.9595/15 },
 "Norms 20.2(E)": { cement_tonne: 6.0495/15, sand_cum: 6.75/15, broken_agg_20mm: 8.1/15, broken_agg_10mm: 5.4/15 },
 "Norms 20.9": { rebar_tonne: 1.1 },
 "Norms 18.1(a)": { timber_cum: 0.10125/15, nails_kg: 1.5/15 },
 "Norms 18.1(b)": { ms_sheet_kg: 13.2495/15, ms_pipe_40mm: 0.6/15, nut_bolt_no: 6.675/15 },
 "Norms 18.2(a-i)": { ply_9mm: 2.0625/15, timber_cum: 0.04995/15, nails_kg: 3.75/15 },
 "Norms 18.2(a-ii)": { ply_9mm: 2.0625/15, timber_cum: 0.06255/15, nails_kg: 5.25/15 },
 "Norms 18.2(a-iii)": { ply_9mm: 2.0625/15, timber_cum: 0.07485/15, nails_kg: 6.75/15 },
 "Norms 18.7(a)": { timber_cum: 0.15375/15, nails_kg: 6/15 },
 "Norms 18.7(c)": { ply_12mm: 2.7495/15, timber_cum: 0.06/15, nails_kg: 4.5/15 },
 "Norms 9.13": { fine_sand_cum: 1.2 },
 "Norms 24.21(B-2)": { boulder_cum: 1.2 },
 "Norms 26.1": { quarry_stone_cum: 1.15 },
 "Norms 26.2": { quarry_stone_cum: 1.15, clay_cum: 0.4, water_kl: 0.2 },
 "Norms 9.4 I-A(i)": { skilled_md: 0.1, unskilled_md: 0.8 },
 "Norms 9.4 I-A(ii)": { skilled_md: 0.1, unskilled_md: 1.2 },
 "Norms 9.4 I-A(iii)": { skilled_md: 0.2, unskilled_md: 1.8 },
 "Norms 9.4 I-B(i)": { skilled_md: 0.0042, unskilled_md: 0.0125, excavator_hr: 0.025 },
 "Norms 9.1(I-A)": { skilled_md: 0.0833, unskilled_md: 0.6667 },
 "Norms 9.1(I-B)": { skilled_md: 0.0028, unskilled_md: 0.0083, excavator_hr: 0.0167 },
 "Norms 9.1(II-B)": { skilled_md: 0.0083, unskilled_md: 0.025, excavator_hr: 0.05 },
 "Norms 9.1(IV-A)": { skilled_md: 0.0625, unskilled_md: 0.625, excavator_breaker_hr: 0.375 },
 "Norms 9.8": { borrow_soil: 1.2, water_kl: 0.24, skilled_md: 0.0033, unskilled_md: 0.0133, excavator_hr: 0.02, tractor_hr: 0.04, grader_hr: 0.01, roller_hr: 0.02 },
 "Norms 10.3": { capping_soil: 1.25, water_kl: 0.12, skilled_md: 0.0017, unskilled_md: 0.01, grader_hr: 0.01, roller_hr: 0.01 },
 "Norms 10.8": { boulder_cum: 1.2, skilled_md: 1.2, unskilled_md: 2.4 },
 "Norms 12.1(A)": { subbase_mat: 1.28, water_kl: 0.06, skilled_md: 0.0067, unskilled_md: 0.04, grader_hr: 0.02, roller_hr: 0.04, tractor_hr: 0.04 },
 "Norms 12.1(B)": { subbase_mat: 1.28, water_kl: 0.115, skilled_md: 0.01, unskilled_md: 0.3, roller_hr: 0.03 },
 "Norms 24.2(2x1x1)": { gabion_2x1x1: 0.5, skilled_md: 0.2667, unskilled_md: 1.1333 },
 "Norms 24.2(1.5x1x1)": { gabion_1_5x1x1: 0.6667, skilled_md: 0.2667, unskilled_md: 1.1333 },
 "Norms 24.5": { geotextile_sqm: 1.2, skilled_md: 0.0033, unskilled_md: 0.0067 },
 "Norms 7.1(A)": { hdpe_110mm_rm: 1, skilled_md: 0.06, unskilled_md: 0.06, generator_hr: 0.12, screw_jack_hr: 0.12, heating_plate_hr: 0.12 },
 "Norms 2.5(II-A)": { skilled_md: 0.05, unskilled_md: 0.45, tractor_hr: 0.6 },
 "Norms 2.4(iii-B)": { skilled_md: 0.1, unskilled_md: 1, tractor_hr: 0.6 }
};
/* Original built-in Rate Analysis library (N + ADDITIONAL_DUDBC_DOR_NORMS),
   enriched with official codes — the permanent fallback that must ALWAYS
   stay visible/selectable alongside any cloud norms. */
const BUILT_IN_NORMS: Norm[] = enrichNormsWithOfficialCodes(N.map(n => ({ ...n, resources: { ...n.resources } })));
const applyExactCoefficients = (norms: Norm[]): Norm[] => {
 const safeNorms = (Array.isArray(norms) ? norms : []).filter(n => n && typeof n === "object").map(n => ({ ...n, resources: (n.resources && typeof n.resources === "object") ? n.resources : {} }));
 /* Non-destructive union: caller/cloud norms win conflicts, built-ins fill
    every gap — original norms are never hidden or deleted. This is the
    single chokepoint every load/reset/restore path flows through, so
    even a "reset to defaults" call can never drop a cloud norm. */
 const merged = mergeAllNormSources(BUILT_IN_NORMS as NormItem[], safeNorms as NormItem[]) as Norm[];
 const patched = merged.map(n => {
  const patch = exactCoefficients[n.desc];
  return patch ? { ...n, resources: { ...n.resources, ...patch } } : n;
 });
 return enrichNormsWithOfficialCodes(patched);
};
const DEFAULT_WORKBOOK_TITLE=DEFAULT_MUNICIPALITY.nameEn+" Cost Estimate & Rate Analysis System";
const LEGACY_WORKBOOK_TITLES=new Set(["Material Breakdown","सामग्री विवरण"]);
const initial: State = {project:{name:"Administrative Building & Access Road Project",location:UNASSIGNED_WARD_VALUE,year:"2083/084",prepared:"",title:DEFAULT_WORKBOOK_TITLE,municipality:DEFAULT_MUNICIPALITY.nameEn,officeName:"",officeAddress:"",reportDate:""},signatures:{prepared:{name:"",designation:"Sub-Engineer / Overseer",date:""},checked:{name:"",designation:"Engineer",date:""},approved:{name:"",designation:"Chief Administrative Officer",date:""}},rates:defaultRates,customRates:[],removedRateKeys:[],vatOverrides:{},vatMode:"selective",rows:{building:[],road:[]},norms:applyExactCoefficients(N),custom:[],fees:{tp:true,overhead:true,vat:true},precision:DEFAULT_PRECISION,totalWards:DEFAULT_TOTAL_WARDS,letterhead:{...DEFAULT_LETTERHEAD},municipality:{...DEFAULT_MUNICIPALITY},measurements:{},crossSections:{},aoc:{...DEFAULT_AOC},ipcBills:[],activeIpcIndex:0,completion:{...DEFAULT_COMPLETION},finalBill:{...DEFAULT_FINAL_BILL},quotedRates:{},customDescriptions:{},executionMode:"contract",workflow:{status:"Draft (Sub-Engineer)"},detail:{...DEFAULT_PROJECT_DETAIL,photos:{...DEFAULT_PROJECT_DETAIL.photos}},projects:[]};
const readSaved = (): State => { try { const raw=localStorage.getItem("golanjor-estimator-v1"); if(raw){const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=="object")return initial;/* Official VO maps normalized via normalizeWorkspaceState on merge. */const savedNorms=Array.isArray(parsed.norms)&&parsed.norms.length?parsed.norms.filter((n:any)=>n&&typeof n==="object"):initial.norms;const have=new Set(savedNorms.map((n:Norm)=>n.desc));const mergedNorms=[...savedNorms,...initial.norms.filter(n=>!have.has(n.desc))];const savedCustomRates: RateItem[] = (Array.isArray(parsed.customRates) ? parsed.customRates : []).filter((r:any)=>r&&typeof r==="object"&&typeof r.key==="string").map((r: RateItem) => ({ ...r, rate:safeNumber(r.rate), isVatable: typeof r.isVatable === "boolean" ? r.isVatable : defaultIsVatable(r.key) }));const savedRemoved: string[] = Array.isArray(parsed.removedRateKeys) ? parsed.removedRateKeys.filter((k:any)=>typeof k==="string") : [];const mergedRates: Record<string,number> = {...defaultRates};Object.entries((parsed.rates&&typeof parsed.rates==="object")?parsed.rates:{}).forEach(([k,v])=>{mergedRates[k]=safeNumber(v);});savedCustomRates.forEach(r => { mergedRates[r.key] = safeNumber(r.rate); });savedRemoved.forEach(k => { delete mergedRates[k]; });const safeRows=(parsed.rows&&typeof parsed.rows==="object")?parsed.rows:{};const safeRowList=(arr:any)=>Array.isArray(arr)?arr.filter((r:any)=>r&&typeof r==="object").map((r:any)=>({id:String(r.id||""),normId:String(r.normId||""),quantity:safeNumber(r.quantity)})):[];const safeSignatures=(parsed.signatures&&typeof parsed.signatures==="object")?parsed.signatures:{};const safeSig=(v:any,fallback:Signature)=>({name:String(v?.name||fallback.name||""),designation:String(v?.designation||fallback.designation||""),date:String(v?.date||fallback.date||"")});return {...initial,...parsed,rates:mergedRates,customRates:savedCustomRates,removedRateKeys:savedRemoved,vatOverrides:(parsed.vatOverrides&&typeof parsed.vatOverrides==="object"&&!Array.isArray(parsed.vatOverrides))?Object.fromEntries(Object.entries(parsed.vatOverrides).filter(([,v])=>typeof v==="boolean")):{},vatMode:parsed.vatMode==="full"?"full":"selective",project:{...initial.project,...((parsed.project&&typeof parsed.project==="object")?parsed.project:{})},rows:{building:safeRowList(safeRows.building),road:safeRowList(safeRows.road)},signatures:{prepared:safeSig(safeSignatures.prepared,initial.signatures.prepared),checked:safeSig(safeSignatures.checked,initial.signatures.checked),approved:safeSig(safeSignatures.approved,initial.signatures.approved)},norms:applyExactCoefficients(mergedNorms),custom:Array.isArray(parsed.custom)?parsed.custom.filter((n:any)=>n&&typeof n==="object").map((n:any)=>({...n,resources:(n.resources&&typeof n.resources==="object")?Object.fromEntries(Object.entries(n.resources).map(([k,v])=>[k,safeNumber(v)])):{}})):initial.custom,fees:{...initial.fees,...((parsed.fees&&typeof parsed.fees==="object")?parsed.fees:{})},precision:([2,3,4] as Precision[]).includes(parsed.precision)?parsed.precision:DEFAULT_PRECISION,totalWards:normalizeTotalWards(parsed.totalWards),letterhead:normalizeLetterhead(parsed.letterhead),municipality:normalizeMunicipality({...(parsed.municipality&&typeof parsed.municipality==="object"?parsed.municipality:{}),totalWards:normalizeTotalWards(parsed.municipality?.totalWards??parsed.totalWards)}),measurements:(parsed.measurements&&typeof parsed.measurements==="object"&&!Array.isArray(parsed.measurements))?parsed.measurements:{},crossSections:(parsed.crossSections&&typeof parsed.crossSections==="object"&&!Array.isArray(parsed.crossSections))?parsed.crossSections:{},aoc:{...DEFAULT_AOC,...(parsed.aoc&&typeof parsed.aoc==="object"?parsed.aoc:{})},ipcBills:Array.isArray(parsed.ipcBills)?parsed.ipcBills.filter((b:any)=>b&&typeof b==="object").map((b:any)=>({...b,retentionPct:safeNumber(b.retentionPct),tdsPct:safeNumber(b.tdsPct),mobAdvanceRecovery:safeNumber(b.mobAdvanceRecovery),otherDeductions:b.otherDeductions!==undefined?safeNumber(b.otherDeductions):undefined,provisionalSumThisBill:b.provisionalSumThisBill!==undefined?safeNumber(b.provisionalSumThisBill):undefined,quantities:(b.quantities&&typeof b.quantities==="object")?Object.fromEntries(Object.entries(b.quantities).map(([k,v])=>[k,safeNumber(v)])):{}})):initial.ipcBills,activeIpcIndex:safeNumber(parsed.activeIpcIndex),completion:{...DEFAULT_COMPLETION,...(parsed.completion&&typeof parsed.completion==="object"?parsed.completion:{}),variationQuantities:(parsed.completion?.variationQuantities&&typeof parsed.completion.variationQuantities==="object")?Object.fromEntries(Object.entries(parsed.completion.variationQuantities).map(([k,v])=>[k,safeNumber(v)])):{},variationRates:(parsed.completion?.variationRates&&typeof parsed.completion.variationRates==="object")?Object.fromEntries(Object.entries(parsed.completion.variationRates).map(([k,v])=>[k,safeNumber(v)])):{},voAbove25Rates:(parsed.completion?.voAbove25Rates&&typeof parsed.completion.voAbove25Rates==="object")?Object.fromEntries(Object.entries(parsed.completion.voAbove25Rates).map(([k,v])=>[k,safeNumber(v)])):{},variationRemarks:(parsed.completion?.variationRemarks&&typeof parsed.completion.variationRemarks==="object")?Object.fromEntries(Object.entries(parsed.completion.variationRemarks).map(([k,v])=>[k,String(v??"")])):{}},finalBill:{...DEFAULT_FINAL_BILL,...(parsed.finalBill&&typeof parsed.finalBill==="object"?parsed.finalBill:{})},quotedRates:(parsed.quotedRates&&typeof parsed.quotedRates==="object"&&!Array.isArray(parsed.quotedRates))?Object.fromEntries(Object.entries(parsed.quotedRates).map(([k,v])=>[k,safeNumber(v)])):{},executionMode:parsed.executionMode==="user_committee"?"user_committee":"contract",workflow:normalizeWorkflow(parsed.workflow),detail:normalizeProjectDetail(parsed.detail),projects:Array.isArray(parsed.projects)?parsed.projects.filter((p:any)=>p&&typeof p==="object"&&typeof p.id==="string").map((p:any)=>({id:p.id,name:String(p.name||""),location:String(p.location||""),year:String(p.year||""),executionMode:p.executionMode==="user_committee"?"user_committee":"contract"})):[]};}
 } catch {} return initial; };
const uid=()=>`${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
/* Normalize a loaded/restored state so VAT mode + overhead always match its execution mode. */
const normalizeModeState=(s:State):State=>{const safe=s&&typeof s==="object"?s:initial;const mode:ExecutionMode=safe.executionMode==="user_committee"?"user_committee":"contract";const ded=ipcDeductionsForMode(mode);const title=typeof safe.project?.title==="string"?safe.project.title.trim():"";const ws=normalizeWorkspaceState(safe);const aoc={...DEFAULT_AOC,...ws.aoc};const safeGlobal=normalizeGlobalData(safe);/* Non-destructive norms union: built-in originals + loaded/cloud norms together — nothing is ever hidden. */const mergedNorms=applyExactCoefficients(safeGlobal.norms);return {...safe,...ws,...safeGlobal,norms:mergedNorms,workflow:normalizeWorkflow(safe.workflow),executionMode:mode,vatMode:mode==="user_committee"?"selective":"full",fees:{tp:safe.fees?.tp!==false,overhead:mode==="contract",vat:safe.fees?.vat!==false},quotedRates:mode==="user_committee"?{}:ws.quotedRates,project:{...ws.project,title:!title||LEGACY_WORKBOOK_TITLES.has(title)?DEFAULT_WORKBOOK_TITLE:title},detail:normalizeProjectDetail(safe.detail),aoc:{...aoc,contingencyPct:clampContingencyPct(aoc.contingencyPct),provisionalSum:safeNumber(aoc.provisionalSum),publicContributionPct:clampPublicContributionPct(aoc.publicContributionPct)},ipcBills:ws.ipcBills.map(b=>({...b,retentionPct:ded.retentionPct,tdsPct:ded.tdsPct,mobAdvanceRecovery:safeNumber(b.mobAdvanceRecovery),otherDeductions:b.otherDeductions!==undefined?safeNumber(b.otherDeductions):undefined,provisionalSumThisBill:b.provisionalSumThisBill!==undefined?safeNumber(b.provisionalSumThisBill):undefined}))};};
/* --- Multi-Project Portfolio persistence (global rates/norms shared; workspace per project) --- */
const PORTFOLIO_KEY="golanjor-portfolio-v1";
const readPortfolio=(): PortfolioData|null=>{try{const raw=localStorage.getItem(PORTFOLIO_KEY);if(!raw)return null;const parsed=JSON.parse(raw);const normalized=normalizePortfolioData(parsed);if(!normalized)return null;/* Always land on the Project List Dashboard first (activeProjectId=null) — a project workspace opens only when the user clicks a project row. */return {...normalized,activeProjectId:null};}catch{return null;}};
const migrateLegacyToPortfolio=(legacy:State): PortfolioData=>{const {globalData,workspaceState}=splitState(legacy);const record:ProjectRecord={id:uid(),projectCode:"",projectName:legacy.project.name||"Administrative Building & Access Road Project",wardLocation:legacy.project.location||"",fiscalYear:legacy.project.year||"2083/084",allocatedBudget:0,status:deriveStatus(workspaceState),workspaceState};return {version:1,globalData,projectsList:[record],activeProjectId:null};};
const amountInWords=(n:number):string=>{const ones=["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"];const tens=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];const two=(x:number)=>x<20?ones[x]:`${tens[Math.floor(x/10)]}${x%10?` ${ones[x%10]}`:""}`;const three=(x:number)=>x>=100?`${ones[Math.floor(x/100)]} Hundred${x%100?` ${two(x%100)}`:""}`:two(x);const total=Math.round(Math.abs(n));if(!total)return "Zero Rupees Only";const parts:[number,string][]=[[10000000,"Crore"],[100000,"Lakh"],[1000,"Thousand"]];let rest=total;const words:string[]=[];for(const [value,label] of parts){if(rest>=value){const q=Math.floor(rest/value);words.push(`${three(q)} ${label}`);rest-=q*value;}}if(rest>0)words.push(three(rest));return `${words.join(" ")} Rupees Only`;};
const amountInWordsNe=(n:number):string=>{const ones=["","एक","दुई","तीन","चार","पाँच","छ","सात","आठ","नौ","दश","एघार","बाह्र","तेह्र","चौध","पन्ध्र","सोह्र","सत्र","अठार","उन्नाइस"];const tens=["","","बीस","तीस","चालीस","पचास","साठी","सत्तरी","असी","नब्बे"];const two=(x:number)=>x<20?ones[x]:`${tens[Math.floor(x/10)]}${x%10?` ${ones[x%10]}`:""}`;const three=(x:number)=>x>=100?`${ones[Math.floor(x/100)]} सय${x%100?` ${two(x%100)}`:""}`:two(x);const total=Math.round(Math.abs(n));if(!total)return "शून्य रुपैयाँ मात्र";const parts:[number,string][]=[[10000000,"करोड"],[100000,"लाख"],[1000,"हजार"]];let rest=total;const words:string[]=[];for(const [value,label] of parts){if(rest>=value){const q=Math.floor(rest/value);words.push(`${three(q)} ${label}`);rest-=q*value;}}if(rest>0)words.push(three(rest));return `${words.join(" ")} रुपैयाँ मात्र`;};
const amountWords=(n:number,language:Language)=>language==="ne"?amountInWordsNe(n):amountInWords(n);
const resourceLabel=(key:string,language:Language="ne")=>{const official=OFFICIAL_RATE_LABELS[key];if(official)return language==="ne"?official.ne:official.en;return translateText(materialInfo[key]?.[0]||equipmentInfo[key]?.[0]||({skilled_md:"Skilled Labour",semiskilled_md:"Semi-Skilled Labour",unskilled_md:"Unskilled Labour"}[key]||key),language);};
const App = () => {
 /* One-time cleanup: drop the legacy local-login session key from the old
    demo/static login system so no stale role can ever be restored. */
 useEffect(()=>{try{localStorage.removeItem("golanjor-session-role");}catch{}},[]);
 const [portfolio,setPortfolio]=useState<PortfolioData>(()=>readPortfolio()||migrateLegacyToPortfolio(readSaved()));
 /* TDZ FIX: `globalData` MUST be declared here — immediately after the
    `portfolio` state it derives from, and ABOVE every hook/render access
    below (first offender: the `dashWardOptions` useMemo + its dependency
    array, which evaluate `globalData.totalWards` during the very first
    render). Previously this const sat ~140 lines further down (after
    `activeProject`), so the first render hit
    "Cannot access 'globalData' before initialization". Pure reorder —
    same value (`portfolio.globalData`), no logic change. */
 const globalData:GlobalData=portfolio.globalData;
 const [data,setData]=useState<State>(()=>{const p=readPortfolio()||migrateLegacyToPortfolio(readSaved());const active=p.projectsList.find(x=>x.id===p.activeProjectId);return normalizeModeState(active?mergeState(p.globalData,active.workspaceState):readSaved());});
 const [tab,setTabRaw]=useState("dashboard"); const setTab=(next:string)=>setTabRaw(next==="building"||next==="road"?"boq":next); const [expanded,setExpanded]=useState<string[]>([]); const [paste,setPaste]=useState<1|2|null>(null); const [bulk,setBulk]=useState(""); const [notice,setNotice]=useState(""); const [customOpen,setCustomOpen]=useState(false); const [customForm,setCustomForm]=useState({desc:"",unit:"Cum",sheet:1 as 1|2});
 const [language,setLanguage]=useState<Language>(()=>{try{return localStorage.getItem("golanjor-language")==="en"?"en":"ne";}catch{return "ne";}});
 const [uploadOpen,setUploadOpen]=useState(false); const [uploadSheet,setUploadSheet]=useState<1|2>(1); const [workbook,setWorkbook]=useState<XLSX.WorkBook|null>(null); const [sourceSheet,setSourceSheet]=useState(""); const [uploadItems,setUploadItems]=useState<UploadItem[]>([]); const fileInput=useRef<HTMLInputElement>(null);
 const [settingsOpen,setSettingsOpen]=useState(false);
 const [dorOpen,setDorOpen]=useState(false);
 const [selectorOpen,setSelectorOpen]=useState(false);
 /* Print Full Estimate Package (Complete Estimate / Bid Book Bundle):
    section-selector modal + the sections chosen for the current bundle
    print job. Pure UI state — never persisted to workspace_state. */
 const [bundleOpen,setBundleOpen]=useState(false);
 const [bundleSections,setBundleSections]=useState<BundleSectionId[]>([]);
 const [newProjectOpen,setNewProjectOpen]=useState(false);
 /* Mobile project-sidebar drawer (desktop sidebar is always visible). */
 const [sidebarMobileOpen,setSidebarMobileOpen]=useState(false);
 /* Executive Console shell state (visual only — no data/logic impact):
    theme persisted in localStorage, sidebar collapse, dashboard filters. */
 const [ecTheme,setEcTheme]=useState<"dark"|"light">(()=>{try{return localStorage.getItem("golanjor-ec-theme")==="light"?"light":"dark";}catch{return "dark";}});
 const [sidebarCollapsed,setSidebarCollapsed]=useState<boolean>(()=>{try{return localStorage.getItem("golanjor-ec-sidebar")==="collapsed";}catch{return false;}});
 const [dashSearch,setDashSearch]=useState("");
 const [dashFiscalYear,setDashFiscalYear]=useState("all");
 const [dashWard,setDashWard]=useState("all");
 /* Topbar ward filter options: strictly official wards 1..totalWards, plus
    a single Unassigned entry only when some project falls in that bucket. */
 const dashWardOptions=useMemo(()=>{const standard=buildWardOptions(normalizeTotalWards(globalData.totalWards));const hasUnassigned=portfolio.projectsList.some(p=>normalizeWardLocation(p.wardLocation,globalData.totalWards)===UNASSIGNED_WARD_VALUE);return hasUnassigned?[...standard,UNASSIGNED_WARD_VALUE]:standard;},[globalData.totalWards,portfolio.projectsList]);
 /* Portal screen switcher (no project open): "dashboard" = Executive
    Dashboard, "project-list" = dedicated Ward-wise Project List. Visual
    navigation only — portfolio/workspace state is untouched. */
 const [portalView,setPortalView]=useState<"dashboard"|"project-list">("dashboard");
 useEffect(()=>{try{document.documentElement.dataset.ecTheme=ecTheme;localStorage.setItem("golanjor-ec-theme",ecTheme);}catch{}},[ecTheme]);
 useEffect(()=>{try{localStorage.setItem("golanjor-ec-sidebar",sidebarCollapsed?"collapsed":"expanded");}catch{}},[sidebarCollapsed]);
 const [newProjectForm,setNewProjectForm]=useState({name:"",location:"",year:"2083/084",executionMode:"user_committee" as ExecutionMode});
 const [currentRole,setCurrentRole]=useState<RoleId|null>(null);
 const [staffDirectory,setStaffDirectory]=useState<StaffDirectory>(()=>readStaffDirectory());
 const isAdmin=canEditMasterRates(currentRole);
 const [loginOpen,setLoginOpen]=useState(false);
 const [loginId,setLoginId]=useState("");
 const [loginPassword,setLoginPassword]=useState("");
 const [showPassword,setShowPassword]=useState(false);
 const [loginError,setLoginError]=useState("");
 const [loginBusy,setLoginBusy]=useState(false);
 /* Tabbed auth modal: "login" | "signup" (forgot/setnew are sub-views of login) */
 const [authTab,setAuthTab]=useState<"login"|"signup">("login");
 const [signupForm,setSignupForm]=useState({fullName:"",designation:"",email:"",password:""});
 const [signupError,setSignupError]=useState("");
 const [signupMsg,setSignupMsg]=useState("");
 const [signupBusy,setSignupBusy]=useState(false);
 /* Canvas Security Captcha (सुरक्षा कोड): typed value + expected code +
    refresh signal per form. Validated BEFORE any Supabase auth call;
    regenerated on mismatch, on any failed attempt, and on tab switch. */
 const [loginCaptcha,setLoginCaptcha]=useState("");
 const [loginCaptchaCode,setLoginCaptchaCode]=useState("");
 const [loginCaptchaRefresh,setLoginCaptchaRefresh]=useState(0);
 const [loginCaptchaError,setLoginCaptchaError]=useState("");
 const [signupCaptcha,setSignupCaptcha]=useState("");
 const [signupCaptchaCode,setSignupCaptchaCode]=useState("");
 const [signupCaptchaRefresh,setSignupCaptchaRefresh]=useState(0);
 const [signupCaptchaError,setSignupCaptchaError]=useState("");
 /* Failed-attempt counters (drive the canvas captcha lockout) + lockout
    flags (disable submit) + Turnstile tokens (server-side verification).
    Turnstile tokens are single-use and expire after 5 minutes, so they
    are reset on every failed attempt alongside the canvas captcha. */
 const [loginCaptchaFailed,setLoginCaptchaFailed]=useState(0);
 const [signupCaptchaFailed,setSignupCaptchaFailed]=useState(0);
 const [loginCaptchaLocked,setLoginCaptchaLocked]=useState(false);
 const [signupCaptchaLocked,setSignupCaptchaLocked]=useState(false);
 const [loginTurnstileToken,setLoginTurnstileToken]=useState("");
 const [signupTurnstileToken,setSignupTurnstileToken]=useState("");
 const [cloudUserId,setCloudUserId]=useState<string|null>(null);
 const [cloudProfile,setCloudProfile]=useState<UserProfile|null>(null);
 /* Auth hydration gate: true until the initial getSession() + profile fetch
    resolves. While true, auth buttons render a neutral "checking session"
    state so there is no flicker between Login and the user pill, and no
    redirect can fire before the session is known. */
 const [authLoading,setAuthLoading]=useState<boolean>(isSupabaseConfigured);
 const [cloudStatus,setCloudStatus]=useState<CloudSyncStatus>(isSupabaseConfigured?"syncing":"local");
 const [lastSyncedAt,setLastSyncedAt]=useState<number|null>(null);
 const [pendingSyncCount,setPendingSyncCount]=useState(0);
 const [isOnline,setIsOnline]=useState<boolean>(typeof navigator==="undefined"?true:navigator.onLine);
 const [resetMode,setResetMode]=useState<"login"|"forgot"|"setnew">("login");
 const [resetBusy,setResetBusy]=useState(false);
 const [resetMsg,setResetMsg]=useState("");
 const [resetError,setResetError]=useState("");
 const [newPassword,setNewPassword]=useState("");
 const [confirmPassword,setConfirmPassword]=useState("");
 const [isRecoverySession,setIsRecoverySession]=useState(false);
 const [cloudProfiles,setCloudProfiles]=useState<UserProfile[]>([]);
 const [usersOpen,setUsersOpen]=useState(false);
 const [usersBusyId,setUsersBusyId]=useState<string|null>(null);
 /* Admin Instant Password Reset: target user + new password (min 6 chars).
    Calls the `admin_reset_user_password` RPC — no email, no rate limit. */
 const [adminResetTarget,setAdminResetTarget]=useState<UserProfile|null>(null);
 const [adminResetPassword,setAdminResetPassword]=useState("");
 const [adminResetConfirm,setAdminResetConfirm]=useState("");
 const [adminResetError,setAdminResetError]=useState("");
 const [adminResetBusy,setAdminResetBusy]=useState(false);
 const [adminResetShow,setAdminResetShow]=useState(false);
 const [staffForm,setStaffForm]=useState({email:"",password:"",fullName:"",designation:"",role:"sub_engineer" as SupabaseRole});
 const [staffBusy,setStaffBusy]=useState(false);
 const [staffError,setStaffError]=useState("");
 const cloudReadyRef=useRef(false);
 const cloudApplyingRef=useRef(false);
 const cloudSyncingRef=useRef(false);
 const cloudRetryRef=useRef(0);
 const lastMasterPushRef=useRef("");
 /* Per-section baselines for master_settings autosave. Each section is
    tracked independently so saving one key (rates / norms /
    vat_overrides / letterhead / totalWards) never rewrites the others.
    `null` = baseline not yet seeded from the DB — autosave must NEVER
    push master_settings before the cloud row has been loaded (the
    mount-overwrite bug: local defaults clobbered real DB data). */
 const masterBaselineRef=useRef<{rates:string;norms:string;vatOverrides:string;letterhead:string;totalWards:string;municipality:string}|null>(null);
 const lastProjectPushRef=useRef<Record<string,string>>({});
 const cloudUserIdRef=useRef<string|null>(null);
 const currentRoleRef=useRef<RoleId|null>(null);
 /* True once the initial session has been hydrated (getSession + profile).
    TOKEN_REFRESHED / INITIAL_SESSION events arriving after hydration for the
    already-loaded user are ignored so background token refreshes never
    re-render, flicker, or reset the workspace. */
 const authHydratedRef=useRef(false);
 /* Guards against duplicate profile fetches for the same user while one is
    already in flight (boot + listener can race on first load). Stores the
    in-flight promise so concurrent callers SHARE the result instead of
    receiving a spurious null (which would trigger a metadata fallback and
    a visible role flicker). */
 const profileFetchInFlightRef=useRef<{userId:string;promise:Promise<UserProfile|null>}|null>(null);
 const portfolioRef=useRef(portfolio);
 portfolioRef.current=portfolio;
 const dataRef=useRef(data);
 dataRef.current=data;
 const [rateFilter,setRateFilter]=useState<"all"|RateCategory>("all");
 const [rateSearch,setRateSearch]=useState("");
 const [addRateOpen,setAddRateOpen]=useState(false);
 const [restorePending,setRestorePending]=useState<{parsed:ParsedBackup;fileName:string}|null>(null);
 const [rateForm,setRateForm]=useState({category:"material" as RateCategory,name_ne:"",name_en:"",unit:"No",rate:"",isVatable:true});
 const precision: Precision = ([2,3,4] as Precision[]).includes(data.precision) ? data.precision : DEFAULT_PRECISION;
 const money=(n:number)=>formatMoney(n,precision);
 const fmt=(n:number)=>formatNum(n,precision);
 useEffect(()=>{try{localStorage.setItem(PORTFOLIO_KEY,JSON.stringify(portfolio));}catch{}},[portfolio]);
 /* Preserve the open project across background auth updates: mirror
    activeProjectId into sessionStorage on every change, and restore it on
    mount (only if that project still exists). Auth events (token refresh,
    profile sync) therefore can never kick the user out of an open project
    back to the main dashboard menu. */
 useEffect(()=>{try{if(portfolio.activeProjectId)sessionStorage.setItem("golanjor-active-project",portfolio.activeProjectId);else sessionStorage.removeItem("golanjor-active-project");}catch{}},[portfolio.activeProjectId]);
 useEffect(()=>{try{const savedId=sessionStorage.getItem("golanjor-active-project");if(savedId&&portfolioRef.current.activeProjectId!==savedId&&portfolioRef.current.projectsList.some(p=>p.id===savedId)){const rec=portfolioRef.current.projectsList.find(p=>p.id===savedId);if(rec){const normalized=normalizeModeState(mergeState(portfolioRef.current.globalData,rec.workspaceState));setPortfolio(p=>({...p,activeProjectId:savedId}));setData(normalized);}}}catch{}},[]);
 const activeProject=portfolio.projectsList.find(p=>p.id===portfolio.activeProjectId)||null;
 /* `globalData` is declared right after `portfolio` state above (TDZ fix) — do not redeclare it here. */
 /* Palika profile (Settings) — single identity source for login, topbar,
    sidebar, print headers and the browser tab title. Falls back to the
    Golanjor defaults only when no block has been saved yet. */
 const municipalityProfile: MunicipalityProfile = normalizeMunicipality(globalData.municipality);
 useEffect(()=>{document.title=documentTitleFor(municipalityProfile);},[municipalityProfile.nameNp,municipalityProfile.nameEn,municipalityProfile.appTitleNp,municipalityProfile.appTitleEn]);
 const syncRegistry=(list:ProjectRecord[]):State["projects"]=>list.map(p=>{const safe=normalizeProjectRecord(p);return {id:safe.id,name:safe.projectName,location:safe.wardLocation,year:safe.fiscalYear,executionMode:safe.workspaceState.executionMode};});
 useEffect(()=>{try{localStorage.setItem("customRates",JSON.stringify(data.customRates));}catch{}},[data.customRates]);
 useEffect(()=>{try{localStorage.setItem("golanjor-language",language);}catch{}},[language]);
 /* Execution Mode LANGUAGE LOCK: the moment a project is selected or created
    on the Dashboard, the whole workspace language is forced by its mode —
    Contract (ठेक्का) → pure English (lang='en'), User Committee (उपभोक्ता
    समिति) → pure Nepali (lang='ne'). Inside the workspace the language is
    LOCKED to the mode (the header toggle is hidden there); the free toggle
    remains available on the Dashboard / login screens only. */
 const autoLangKeyRef=useRef<string|null>(null);
 useEffect(()=>{
   if(!activeProject)return;
   const mode:ExecutionMode=activeProject.workspaceState.executionMode==="user_committee"?"user_committee":"contract";
   const key=`${activeProject.id}:${mode}`;
   if(autoLangKeyRef.current===key)return;
   autoLangKeyRef.current=key;
   setLanguage(languageForExecutionMode(mode));
 },[activeProject?.id,activeProject?.workspaceState.executionMode]);
 /* Hard lock: while a project is open, any stray language change (e.g. a
    persisted toggle) is immediately re-forced to the mode language. */
 useEffect(()=>{
   if(!activeProject)return;
   const mode:ExecutionMode=activeProject.workspaceState.executionMode==="user_committee"?"user_committee":"contract";
   const forced=languageForExecutionMode(mode);
   if(language!==forced)setLanguage(forced);
 },[activeProject?.id,activeProject?.workspaceState.executionMode,language]);
 /* Stamp the active mode on <body> so components whose usage sits on giant
    single-line JSX blocks (EstimateSheet) can read it as a fallback —
    same pattern as the printTab stamp above. */
 useEffect(()=>{
   if(!activeProject){delete document.body.dataset.executionMode;return;}
   document.body.dataset.executionMode=activeProject.workspaceState.executionMode==="user_committee"?"user_committee":"contract";
 },[activeProject?.id,activeProject?.workspaceState.executionMode]);
 useEffect(()=>{writeStaffDirectory(staffDirectory);},[staffDirectory]);
 const openLoginModal=(tab:"login"|"signup"="login")=>{setLoginId("");setLoginPassword("");setLoginError("");setShowPassword(false);setResetMode("login");setResetMsg("");setResetError("");setNewPassword("");setConfirmPassword("");setAuthTab(tab);setSignupError("");setSignupMsg("");setLoginCaptcha("");setLoginCaptchaError("");setSignupCaptcha("");setSignupCaptchaError("");setLoginTurnstileToken("");setSignupTurnstileToken("");setLoginCaptchaRefresh(n=>n+1);setSignupCaptchaRefresh(n=>n+1);setLoginOpen(true);};
 /* --- Authentication gate (Login Gate on Entry) ---
    `user` = the signed-in Supabase user id (null while logged out).
    The Project Portfolio Dashboard renders ONLY when `user !== null`
    (profile verified active in the auth hydration below). While
    `authLoading` is true the centered "Loading Portal" spinner shows;
    once it completes with no user, the full-screen Government Login
    Portal renders instead of the dashboard. */
 const user=cloudUserId;
 const isAuthenticated=user!==null&&cloudProfile!==null&&cloudProfile.isActive!==false;
 /* While a sign-in/sign-up is in flight the session may already exist but
    the profile is not yet in state — keep the portal (with its busy button)
    on screen instead of flashing the dashboard for a frame. */
 const authInFlight=loginBusy||signupBusy;
 /* True while ANY auth form is submitting — backdrop clicks, the X button,
    Cancel and Escape must not close the modal mid-flight (that was causing
    "sudden" modal closures / lost state during sign-in). */
 const authSubmitting=loginBusy||signupBusy||resetBusy;
 const closeLoginModal=()=>{if(authSubmitting)return;setLoginOpen(false);setLoginPassword("");setLoginError("");setShowPassword(false);setResetMode("login");setResetMsg("");setResetError("");setNewPassword("");setConfirmPassword("");setSignupError("");setSignupMsg("");setLoginCaptcha("");setLoginCaptchaError("");setSignupCaptcha("");setSignupCaptchaError("");/* Closing the recovery modal without setting a password must NOT leave a half-open recovery session behind — sign out so the next visit starts clean at the login form. */if(isRecoverySession&&supabase){setIsRecoverySession(false);void supabase.auth.signOut().catch(()=>{});}};
 const handleForgotPassword=async()=>{if(resetBusy)return;const email=loginId.trim();if(!email){setResetError("पहिले आफ्नो Email लेख्नुहोस्, त्यसपछि Forgot Password थिच्नुहोस्। (Enter your email first, then tap Forgot Password.)");return;}setResetBusy(true);setResetError("");setResetMsg("");const res=await sendPasswordResetEmail(email);setResetBusy(false);if(res.ok){setResetMsg(`Password reset link ${email} मा पठाइयो — Email खोल्नुहोस् र link मा क्लिक गर्नुहोस्। (Reset link sent to ${email} — open the email and click the link.)`);}else if(res.rateLimited){setResetError(res.error||"इमेल पठाउने सीमा (२ इमेल/घण्टा) पूरा भयो। कृपया १ घण्टा पर्खनुहोस् वा Engineer (Admin) मार्फत तुरुन्तै पासवर्ड रिसेट गराउनुहोस्।");}else{setResetError(`Reset email पठाउन असफल: ${res.error||"Unknown error"}`);}};
 const handleSetNewPassword=async()=>{if(resetBusy)return;if(newPassword.length<6){setResetError("Password कम्तीमा ६ अक्षरको हुनुपर्छ। (Password must be at least 6 characters.)");return;}if(newPassword!==confirmPassword){setResetError("Password र Confirm Password मेल खाँदैन। (Passwords do not match.)");return;}setResetBusy(true);setResetError("");const res=await updatePassword(newPassword);setResetBusy(false);if(res.ok){setIsRecoverySession(false);setResetMode("login");setNewPassword("");setConfirmPassword("");setLoginOpen(false);/* The recovery link already created a valid session — hydrate the profile so the user lands signed-in instead of being bounced back to the login form. */if(supabase){try{const {data}=await supabase.auth.getSession();const u=data.session?.user||null;if(u){const profile=await fetchProfileSafe(u.id);if(profile&&profile.isActive!==false){setCloudUserId(u.id);cloudUserIdRef.current=u.id;applyCloudProfile(profile);authHydratedRef.current=true;setAuthLoading(false);void refreshCloudProfiles();}else if(!profile){const fallback=fallbackProfileFromUser(u);setCloudUserId(u.id);cloudUserIdRef.current=u.id;applyCloudProfile(fallback);authHydratedRef.current=true;setAuthLoading(false);void retryProfileInBackground(u.id);void refreshCloudProfiles();}}}catch{}}showNotice("Password परिवर्तन भयो — तपाईं लगइन हुनुभयो। (Password changed — you are now signed in.)");}else{setResetError(`Password परिवर्तन असफल: ${res.error||"Unknown error"}`);}};
 const applyCloudProfile=(profile:UserProfile)=>{const safeProfile=normalizeUserProfile(profile);const appRole=supabaseRoleToAppRole(safeProfile.role);setCloudProfile(safeProfile);setCurrentRole(appRole);currentRoleRef.current=appRole;setStaffDirectory(prev=>normalizeStaffDirectory({...prev,[appRole]:staffProfileFromUserProfile(safeProfile)}));};
 /* Fallback profile built from auth user_metadata when the DB profile fetch
    fails transiently (network delay / timeout). Role defaults to
    sub_engineer per spec; the real profile is retried in the background and
    replaces this fallback as soon as it loads. NEVER used to bypass an
    explicit is_active === false returned by the database. */
 const fallbackProfileFromUser=(user:{id:string;email?:string;user_metadata?:Record<string,unknown>}):UserProfile=>{
   const meta=(user.user_metadata||{}) as Record<string,unknown>;
   const metaRole=typeof meta.role==="string"?meta.role:"";
   const role:SupabaseRole=metaRole==="engineer_admin"||metaRole==="cao"?metaRole as SupabaseRole:"sub_engineer";
   const email=String(user.email||"");
   const rawName=typeof meta.full_name==="string"&&meta.full_name.trim()?meta.full_name:typeof meta.name==="string"&&meta.name.trim()?meta.name:"";
   return normalizeUserProfile({id:user.id,email,role,fullName:rawName||email||"User",designation:typeof meta.designation==="string"?meta.designation:"",isActive:true});
 };
 /* Fetch the DB profile with in-flight de-duplication. Returns the profile,
    or null on transient error (caller decides: fallback + background retry).
    An explicit is_active === false is returned as-is so callers can sign out. */
 const fetchProfileSafe=(userId:string):Promise<UserProfile|null>=>{
   const inFlight=profileFetchInFlightRef.current;
   if(inFlight&&inFlight.userId===userId)return inFlight.promise;
   const promise=(async():Promise<UserProfile|null>=>{
     try{const res=await fetchUserProfileDetailed(userId);return res.profile;}
     catch{return null;}
   })();
   profileFetchInFlightRef.current={userId,promise};
   void promise.finally(()=>{if(profileFetchInFlightRef.current?.promise===promise)profileFetchInFlightRef.current=null;});
   return promise;
 };
 /* Background retry: keep trying to load the real DB profile (e.g. after a
    transient failure at boot/login) without disturbing the UI. Stops when
    the real profile arrives, the user changes, or the account is confirmed
    inactive (then the session is ended). */
 const retryProfileInBackground=async(userId:string)=>{
   for(let attempt=0;attempt<6;attempt++){
     await new Promise(r=>window.setTimeout(r,1500*(attempt+1)));
     if(cloudUserIdRef.current!==userId)return;
     const profile=await fetchProfileSafe(userId);
     if(profile){
       if(profile.isActive===false){await supabase?.auth.signOut();return;}
       applyCloudProfile(profile);setCloudUserId(userId);cloudUserIdRef.current=userId;void refreshCloudProfiles();return;
     }
   }
 };
 /* --- Supabase-only login: Email & Password via supabase.auth.signInWithPassword.
        Role (sub_engineer | engineer_admin | cao), full_name and designation are
        read strictly from public.user_profiles. No demo/static fallbacks. --- */
 const submitLogin=async()=>{if(loginBusy)return;
   /* STRICT CAPTCHA GATE — validated BEFORE any Supabase auth call.
      On mismatch: block immediately, show the red error, regenerate a
      fresh code and clear the captcha input. */
   if(loginCaptchaLocked){return;}
   if(!isCaptchaValid(loginCaptcha,loginCaptchaCode)){setLoginCaptchaError(CAPTCHA_ERROR_MESSAGE);setLoginCaptcha("");setLoginCaptchaFailed(n=>n+1);setLoginTurnstileToken("");setLoginCaptchaRefresh(n=>n+1);return;}
   setLoginCaptchaError("");
   /* Server-side captcha gate (Cloudflare Turnstile): when enabled in
      Supabase, the token is verified server-side — a missing/expired
      token blocks the request before it ever reaches Supabase. */
   if(isTurnstileEnabled&&!loginTurnstileToken){setLoginError(TURNSTILE_ERROR_MESSAGE);setLoginCaptcha("");setLoginCaptchaFailed(n=>n+1);setLoginTurnstileToken("");setLoginCaptchaRefresh(n=>n+1);return;}
   const email=loginId.trim().toLowerCase();if(!email||!loginPassword){setLoginError("Email र Password दुवै आवश्यक छ। (Email and password are both required.)");setLoginCaptcha("");setLoginCaptchaFailed(n=>n+1);setLoginTurnstileToken("");setLoginCaptchaRefresh(n=>n+1);return;}
   if(!supabase||!isSupabaseConfigured){setLoginError("Supabase कन्फिगर गरिएको छैन — .env मा VITE_SUPABASE_URL र VITE_SUPABASE_ANON_KEY राख्नुहोस्। (Supabase is not configured — set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.)");setLoginCaptcha("");setLoginCaptchaFailed(n=>n+1);setLoginTurnstileToken("");setLoginCaptchaRefresh(n=>n+1);return;}
   setLoginBusy(true);setLoginError("");
   try{
     const {data:authData,error}=await supabase.auth.signInWithPassword({email,password:loginPassword,options:isTurnstileEnabled?{captchaToken:loginTurnstileToken}:{}});
     if(error||!authData.user){setLoginError(`लगइन असफल: ${error?.message||"Invalid credentials"} — कृपया पुनः प्रयास गर्नुहोस्। (Login failed — please try again.)`);setLoginBusy(false);setLoginCaptcha("");setLoginCaptchaFailed(n=>n+1);setLoginTurnstileToken("");setLoginCaptchaRefresh(n=>n+1);return;}
     /* Profile fetch with retry — a slow network must never log the user out.
        signOut happens ONLY when the DB explicitly confirms is_active === false
        (or, after retries, that no profile row exists at all). */
     let profile:UserProfile|null=null;let lastErr="";
     for(let attempt=0;attempt<3&&!profile;attempt++){
       if(attempt>0)await new Promise(r=>window.setTimeout(r,800*attempt));
       const res=await fetchUserProfileDetailed(authData.user.id);
       profile=res.profile;lastErr=res.error||"";
       if(profile&&profile.isActive===false)break;
     }
     if(profile&&profile.isActive===false){await supabase.auth.signOut();setLoginError("तपाईंको एकाउन्ट निष्क्रिय (Inactive) गरिएको छ। कृपया Engineer (Admin) सँग सम्पर्क गर्नुहोस्।");setLoginBusy(false);setLoginCaptcha("");setLoginCaptchaFailed(n=>n+1);setLoginTurnstileToken("");setLoginCaptchaRefresh(n=>n+1);return;}
     if(!profile){
       /* Transient failure (network/timeout) OR genuinely missing row.
          Fall back to user_metadata (sub_engineer) and keep the session —
          the real profile is retried in the background. The modal closes
          only now, after signIn resolved and a profile (real or fallback)
          is in state. */
       const fallback=fallbackProfileFromUser(authData.user);
       applyCloudProfile(fallback);setCloudUserId(authData.user.id);cloudUserIdRef.current=authData.user.id;authHydratedRef.current=true;setAuthLoading(false);
       setLoginOpen(false);setLoginId("");setLoginPassword("");setLoginBusy(false);
       showNotice(`${ROLE_META[supabaseRoleToAppRole(fallback.role)].badge} Mode सक्रिय भयो (☁️ Logged in — ${fallback.fullName||authData.user.email})`);
       void retryProfileInBackground(authData.user.id);
       return;
     }
     applyCloudProfile(profile);setCloudUserId(authData.user.id);cloudUserIdRef.current=authData.user.id;authHydratedRef.current=true;setAuthLoading(false);
     setLoginOpen(false);setLoginId("");setLoginPassword("");setLoginBusy(false);
     showNotice(`${ROLE_META[supabaseRoleToAppRole(profile.role)].badge} Mode सक्रिय भयो (☁️ Logged in — ${profile.fullName||authData.user.email})`);
   }catch{setLoginError("लगइन असफल भयो — नेटवर्क जाँच गर्नुहोस्। (Login failed — check your connection.)");setLoginBusy(false);setLoginCaptcha("");setLoginCaptchaFailed(n=>n+1);setLoginTurnstileToken("");setLoginCaptchaRefresh(n=>n+1);}};
 const logoutAdmin=async()=>{if(supabase){try{await supabase.auth.signOut();}catch{}}setCloudUserId(null);cloudUserIdRef.current=null;setCloudProfile(null);setCurrentRole(null);currentRoleRef.current=null;setIsRecoverySession(false);setLoginOpen(false);setLoginPassword("");setLoginError("");setResetMode("login");setResetMsg("");setResetError("");setAuthTab("login");setSignupError("");setSignupMsg("");setAuthLoading(false);/* Returning to the Login Portal: land on the Project List (never an open workspace) so the gate re-renders cleanly. */setPortfolio(p=>({...p,activeProjectId:null}));showNotice("Logged out — लगआउट भयो (Logged out)");};
 /* --- Sign Up (नयाँ दर्ता): public self-registration.
        Every new registrant is ALWAYS `sub_engineer` (Sub-Engineer / Operator) —
        the role dropdown was removed so nobody can self-assign engineer_admin
        or cao. The DB trigger `handle_new_user()` also forces sub_engineer.
        Email confirmation: when `!data.session`, show the green confirmation
        box and ask the user to click the link in their Gmail inbox first. --- */
 const submitSignup=async()=>{if(signupBusy)return;
   /* STRICT CAPTCHA GATE — validated BEFORE any Supabase auth call.
      On mismatch: block immediately, show the red error, regenerate a
      fresh code and clear the captcha input. */
   if(signupCaptchaLocked){return;}
   if(!isCaptchaValid(signupCaptcha,signupCaptchaCode)){setSignupCaptchaError(CAPTCHA_ERROR_MESSAGE);setSignupCaptcha("");setSignupCaptchaFailed(n=>n+1);setSignupTurnstileToken("");setSignupCaptchaRefresh(n=>n+1);return;}
   setSignupCaptchaError("");
   /* Server-side captcha gate (Cloudflare Turnstile): when enabled in
      Supabase, the token is verified server-side — a missing/expired
      token blocks the request before it ever reaches Supabase. */
   if(isTurnstileEnabled&&!signupTurnstileToken){setSignupError(TURNSTILE_ERROR_MESSAGE);setSignupCaptcha("");setSignupCaptchaFailed(n=>n+1);setSignupTurnstileToken("");setSignupCaptchaRefresh(n=>n+1);return;}
   const fullName=signupForm.fullName.trim();const designation=signupForm.designation.trim();const email=signupForm.email.trim().toLowerCase();const password=signupForm.password;
   if(!fullName){setSignupError("पूरा नाम आवश्यक छ। (Full name is required.)");setSignupCaptcha("");setSignupCaptchaFailed(n=>n+1);setSignupTurnstileToken("");setSignupCaptchaRefresh(n=>n+1);return;}
   if(!designation){setSignupError("पद (Designation) आवश्यक छ। (Designation is required.)");setSignupCaptcha("");setSignupCaptchaFailed(n=>n+1);setSignupTurnstileToken("");setSignupCaptchaRefresh(n=>n+1);return;}
   if(!email){setSignupError("Email आवश्यक छ। (Email is required.)");setSignupCaptcha("");setSignupCaptchaFailed(n=>n+1);setSignupTurnstileToken("");setSignupCaptchaRefresh(n=>n+1);return;}
   if(password.length<6){setSignupError("Password कम्तीमा ६ अक्षरको हुनुपर्छ। (Password must be at least 6 characters.)");setSignupCaptcha("");setSignupCaptchaFailed(n=>n+1);setSignupTurnstileToken("");setSignupCaptchaRefresh(n=>n+1);return;}
   if(!supabase||!isSupabaseConfigured){setSignupError("Supabase कन्फिगर गरिएको छैन — .env मा VITE_SUPABASE_URL र VITE_SUPABASE_ANON_KEY राख्नुहोस्। (Supabase is not configured.)");setSignupCaptcha("");setSignupCaptchaFailed(n=>n+1);setSignupTurnstileToken("");setSignupCaptchaRefresh(n=>n+1);return;}
   setSignupBusy(true);setSignupError("");setSignupMsg("");
   try{
     const {data:signUpData,error}=await supabase.auth.signUp({email,password,options:{data:{full_name:fullName,designation,role:"sub_engineer"},emailRedirectTo:new URL("/",window.location.origin).href,...(isTurnstileEnabled?{captchaToken:signupTurnstileToken}:{})}});
     if(error){setSignupError(`दर्ता असफल: ${error.message} (Sign up failed — please try again.)`);setSignupBusy(false);setSignupCaptcha("");setSignupCaptchaFailed(n=>n+1);setSignupTurnstileToken("");setSignupCaptchaRefresh(n=>n+1);return;}
     const newUser=signUpData.user;
     if(!newUser){setSignupError("दर्ता असफल भयो — कृपया पुनः प्रयास गर्नुहोस्। (Sign up failed — please try again.)");setSignupBusy(false);setSignupCaptcha("");setSignupCaptchaFailed(n=>n+1);setSignupTurnstileToken("");setSignupCaptchaRefresh(n=>n+1);return;}
     if(!signUpData.session){
       /* Email confirmation required → no session yet. The DB trigger has
          already created the user_profiles row (role sub_engineer, active). */
       setSignupMsg(`दर्ता सफल भयो! कृपया आफ्नो Email इनबक्स (${email}) जाँच गर्नुहोस् — Confirmation Link मा क्लिक गरेपछि लगइन गर्नुहोस्। (Registration successful! Please check your email inbox (${email}) and click the confirmation link, then log in.)`);
       setSignupBusy(false);setSignupForm({fullName:"",designation:"",email:"",password:""});setSignupCaptcha("");setSignupTurnstileToken("");setSignupCaptchaRefresh(n=>n+1);
       return;
     }
     /* Email confirmation disabled → session exists → save profile + log in. */
     const profile=await ensureUserProfile(newUser.id,email,"sub_engineer",fullName,designation);
     if(!profile){setSignupError("खाता बन्यो तर प्रोफाइल सुरक्षित भएन — कृपया लगइन गरेर पुनः प्रयास गर्नुहोस्। (Account created but profile could not be saved — please log in and retry.)");setSignupBusy(false);setSignupCaptcha("");setSignupCaptchaFailed(n=>n+1);setSignupTurnstileToken("");setSignupCaptchaRefresh(n=>n+1);return;}
     applyCloudProfile(profile);setCloudUserId(newUser.id);cloudUserIdRef.current=newUser.id;authHydratedRef.current=true;setAuthLoading(false);
     setLoginOpen(false);setSignupForm({fullName:"",designation:"",email:"",password:""});setSignupBusy(false);
     showNotice(`दर्ता सफल भयो! (${ROLE_META[supabaseRoleToAppRole(profile.role)].badge} Mode सक्रिय — ${profile.fullName||email})`);
   }catch{setSignupError("दर्ता असफल भयो — नेटवर्क जाँच गर्नुहोस्। (Sign up failed — check your connection.)");setSignupBusy(false);setSignupCaptcha("");setSignupCaptchaFailed(n=>n+1);setSignupTurnstileToken("");setSignupCaptchaRefresh(n=>n+1);}};
 /* --- Supabase cloud: session restore, initial load, realtime, autosave --- */
 const applyCloudMaster=(settings:{rates:Record<string,number>;norms:unknown;vatOverrides:Record<string,boolean>;totalWards?:number;letterhead?:LetterheadSettings|null;municipality?:MunicipalityProfile|null;dorEquipmentInputs?:unknown;districtRates?:DistrictRatesPayload|null;pendingNorms?:PendingNorm[]})=>{
   const payload=(settings.norms&&typeof settings.norms==="object"&&!Array.isArray(settings.norms))?settings.norms as Record<string,unknown>:{};
   const sanitized=normalizeGlobalData({rates:settings.rates,norms:payload.norms,items:payload.items,sections:payload.sections,custom:payload.custom,customRates:payload.customRates,removedRateKeys:payload.removedRateKeys,vatOverrides:settings.vatOverrides,vatMode:payload.vatMode,fees:payload.fees,precision:payload.precision,totalWards:settings.totalWards??payload.totalWards,letterhead:settings.letterhead??payload.letterhead,municipality:settings.municipality??payload.municipality,pendingNorms:settings.pendingNorms??payload.pending_norms??payload.pendingNorms,dorEquipmentInputs:settings.dorEquipmentInputs??payload.dorEquipmentInputs??(settings.rates as Record<string,unknown>|undefined)?.dor_equipment_inputs,districtRates:settings.districtRates??undefined});
   /* Merge (never replace): cloud norms (every shape: legacy `norms`,
      `items`, `sections[].items`) + built-in originals together. */
   const cloudExtracted=extractMasterNormItems(payload);
   const cloudNorms=applyExactCoefficients(mergeAllNormSources(sanitized.norms as NormItem[], cloudExtracted.norms) as Norm[]);
   const cloudCustom=sanitized.custom;
   const cloudCustomRates=sanitized.customRates;
   const cloudRemoved=sanitized.removedRateKeys;
   const cloudFees=sanitized.fees;
   const cloudPrecision=sanitized.precision;
   const cloudVatMode=sanitized.vatMode;
   const safeRates:Record<string,number>={...defaultRates};Object.entries(sanitized.rates||{}).forEach(([k,v])=>{if(k==="dor_equipment_inputs"||DISTRICT_RATE_GROUPS.includes(k as DistrictRateGroup))return;safeRates[k]=safeNumber(v);});
   /* Grouped district items register metadata (names/unit/VAT) for keys the
      flat map does not know yet — flat values always win. */
   const districtItems=flattenDistrictRates(sanitized.districtRates,safeRates,sanitized.vatOverrides||{}).items;
   const mergedCustomRates=[...cloudCustomRates,...districtItems.filter(di=>!cloudCustomRates.some(cr=>cr.key===di.key))];
   cloudApplyingRef.current=true;
   setPortfolio(p=>{const mergedGlobal:GlobalData={...p.globalData,rates:safeRates,norms:cloudNorms??p.globalData.norms,custom:cloudCustom,pendingNorms:sanitized.pendingNorms??p.globalData.pendingNorms??[],customRates:mergedCustomRates,removedRateKeys:cloudRemoved,vatOverrides:sanitized.vatOverrides||{},vatMode:cloudVatMode,fees:{...p.globalData.fees,...cloudFees},precision:cloudPrecision,totalWards:normalizeTotalWards(settings.totalWards??sanitized.totalWards),letterhead:settings.letterhead?normalizeLetterhead(settings.letterhead):p.globalData.letterhead,municipality:sanitized.municipality,dorEquipmentInputs:sanitized.dorEquipmentInputs,districtRates:sanitized.districtRates??p.globalData.districtRates};lastMasterPushRef.current=JSON.stringify({rates:mergedGlobal.rates,norms:mergedGlobal.norms,custom:mergedGlobal.custom,customRates:mergedGlobal.customRates,removedRateKeys:mergedGlobal.removedRateKeys,vatOverrides:mergedGlobal.vatOverrides,vatMode:mergedGlobal.vatMode,fees:mergedGlobal.fees,precision:mergedGlobal.precision,totalWards:mergedGlobal.totalWards,letterhead:mergedGlobal.letterhead,dorEquipmentInputs:mergedGlobal.dorEquipmentInputs,districtRates:mergedGlobal.districtRates});masterBaselineRef.current={rates:JSON.stringify(mergedGlobal.rates),norms:JSON.stringify({norms:mergedGlobal.norms,custom:mergedGlobal.custom,customRates:mergedGlobal.customRates,removedRateKeys:mergedGlobal.removedRateKeys,vatMode:mergedGlobal.vatMode,fees:mergedGlobal.fees,precision:mergedGlobal.precision}),vatOverrides:JSON.stringify(mergedGlobal.vatOverrides),letterhead:JSON.stringify(mergedGlobal.letterhead),totalWards:JSON.stringify(mergedGlobal.totalWards),municipality:JSON.stringify(mergedGlobal.municipality)};return {...p,globalData:mergedGlobal};});
   setData(prev=>{const next={...prev,rates:safeRates,norms:cloudNorms??prev.norms,custom:cloudCustom,pendingNorms:sanitized.pendingNorms??prev.pendingNorms??[],customRates:mergedCustomRates,removedRateKeys:cloudRemoved,vatOverrides:sanitized.vatOverrides||{},vatMode:cloudVatMode,fees:{...prev.fees,...cloudFees},precision:cloudPrecision,totalWards:normalizeTotalWards(settings.totalWards??sanitized.totalWards),letterhead:settings.letterhead?normalizeLetterhead(settings.letterhead):prev.letterhead,municipality:sanitized.municipality,dorEquipmentInputs:sanitized.dorEquipmentInputs,districtRates:sanitized.districtRates??prev.districtRates};return normalizeModeState(next);});
   window.setTimeout(()=>{cloudApplyingRef.current=false;},50);
 };
 const refreshCloudProfiles=async()=>{if(!supabase)return;const list=await fetchAllUserProfiles();setCloudProfiles(list);};
 /* Load the full cloud portfolio + master settings and merge it into local
    state. Used on first boot AND again right after login, so a user who
    signed in after the initial (anonymous) load immediately sees the
    office-wide projects/rates. Cloud rows win; local-only projects are
    kept (they will be pushed on the next autosave). */
 const loadCloudPortfolio=async()=>{
   const [rawCloudProjects,master]=await Promise.all([fetchCloudProjects(),fetchMasterSettings()]);
   const cloudProjects=(Array.isArray(rawCloudProjects)?rawCloudProjects:[]).map(r=>normalizeProjectRecord(r)).filter(r=>r.id!=="");
   cloudApplyingRef.current=true;
   const masterKeyOf=(g:GlobalData)=>JSON.stringify({rates:g.rates,norms:g.norms,custom:g.custom,customRates:g.customRates,removedRateKeys:g.removedRateKeys,vatOverrides:g.vatOverrides,vatMode:g.vatMode,fees:g.fees,precision:g.precision,totalWards:g.totalWards,letterhead:g.letterhead,municipality:g.municipality,dorEquipmentInputs:g.dorEquipmentInputs,districtRates:g.districtRates});
   if(master){
     const payload=(master.norms&&typeof master.norms==="object"&&!Array.isArray(master.norms))?master.norms as Record<string,unknown>:{};
     const sanitized=normalizeGlobalData({rates:master.rates,norms:payload.norms,items:payload.items,sections:payload.sections,custom:payload.custom,customRates:payload.customRates,removedRateKeys:payload.removedRateKeys,vatOverrides:master.vatOverrides,vatMode:payload.vatMode,fees:payload.fees,precision:payload.precision,totalWards:master.totalWards??payload.totalWards,letterhead:master.letterhead??payload.letterhead,municipality:master.municipality??payload.municipality,pendingNorms:master.pendingNorms??payload.pending_norms??payload.pendingNorms,dorEquipmentInputs:master.dorEquipmentInputs??payload.dorEquipmentInputs,districtRates:master.districtRates??undefined});
     /* Merge (never replace): cloud norms (every shape) + built-ins together. */
     const cloudExtracted=extractMasterNormItems(payload);
     const cloudNorms=applyExactCoefficients(mergeAllNormSources(sanitized.norms as NormItem[], cloudExtracted.norms) as Norm[]);
     const cloudCustom=sanitized.custom;
     const cloudCustomRates=sanitized.customRates;
     const cloudRemoved=sanitized.removedRateKeys;
     const cloudFees=sanitized.fees;
     const cloudPrecision=sanitized.precision;
     const cloudVatMode=sanitized.vatMode;
     const safeRates:Record<string,number>={...defaultRates};Object.entries(sanitized.rates||{}).forEach(([k,v])=>{if(k==="dor_equipment_inputs"||DISTRICT_RATE_GROUPS.includes(k as DistrictRateGroup))return;safeRates[k]=safeNumber(v);});
     const districtItems=flattenDistrictRates(sanitized.districtRates,safeRates,sanitized.vatOverrides||{}).items;
     const mergedCustomRates=[...cloudCustomRates,...districtItems.filter(di=>!cloudCustomRates.some(cr=>cr.key===di.key))];
     setPortfolio(p=>{
       const mergedGlobal:GlobalData={...p.globalData,rates:safeRates,norms:cloudNorms??p.globalData.norms,custom:cloudCustom,pendingNorms:sanitized.pendingNorms??p.globalData.pendingNorms??[],customRates:mergedCustomRates,removedRateKeys:cloudRemoved,vatOverrides:sanitized.vatOverrides||{},vatMode:cloudVatMode,fees:{...p.globalData.fees,...cloudFees},precision:cloudPrecision,totalWards:normalizeTotalWards(master.totalWards??sanitized.totalWards),letterhead:master.letterhead?normalizeLetterhead(master.letterhead):p.globalData.letterhead,municipality:sanitized.municipality,dorEquipmentInputs:sanitized.dorEquipmentInputs,districtRates:sanitized.districtRates??p.globalData.districtRates};
       lastMasterPushRef.current=masterKeyOf(mergedGlobal);
       /* Seed per-section baselines from the loaded DB row so the first
          autosave only pushes sections the user actually edited. */
       masterBaselineRef.current={rates:JSON.stringify(mergedGlobal.rates),norms:JSON.stringify({norms:mergedGlobal.norms,custom:mergedGlobal.custom,customRates:mergedGlobal.customRates,removedRateKeys:mergedGlobal.removedRateKeys,vatMode:mergedGlobal.vatMode,fees:mergedGlobal.fees,precision:mergedGlobal.precision}),vatOverrides:JSON.stringify(mergedGlobal.vatOverrides),letterhead:JSON.stringify(mergedGlobal.letterhead),totalWards:JSON.stringify(mergedGlobal.totalWards),municipality:JSON.stringify(mergedGlobal.municipality)};
       if(cloudProjects.length){
         const byId=new Map<string,ProjectRecord>();
         cloudProjects.forEach(r=>byId.set(r.id,r));
         const localOnly=p.projectsList.filter(r=>!byId.has(r.id)).map(r=>normalizeProjectRecord(r));
           const projectsList=[...cloudProjects,...localOnly];
           /* Preserve the open project across cloud loads: prefer the current
              active id, else the sessionStorage mirror (covers cloud-only
              projects that were open before a reload). */
           let savedActiveId:string|null=null;try{savedActiveId=sessionStorage.getItem("golanjor-active-project");}catch{}
           const activeId=projectsList.some(x=>x.id===p.activeProjectId)?p.activeProjectId:(savedActiveId&&projectsList.some(x=>x.id===savedActiveId)?savedActiveId:null);
           const active=activeId?projectsList.find(x=>x.id===activeId):null;
           const merged={...mergedGlobal,projects:syncRegistry(projectsList)};
         cloudProjects.forEach(r=>{lastProjectPushRef.current[r.id]=JSON.stringify(r);});
         if(active)setData(normalizeModeState(mergeState(merged,active.workspaceState)));
         return {...p,globalData:merged,projectsList,activeProjectId:activeId};
       }
       setData(prev=>normalizeModeState({...prev,rates:safeRates,norms:cloudNorms??prev.norms,custom:cloudCustom,pendingNorms:sanitized.pendingNorms??prev.pendingNorms??[],customRates:mergedCustomRates,removedRateKeys:cloudRemoved,vatOverrides:sanitized.vatOverrides||{},vatMode:cloudVatMode,fees:{...prev.fees,...cloudFees},precision:cloudPrecision,totalWards:normalizeTotalWards(master.totalWards??sanitized.totalWards),letterhead:master.letterhead?normalizeLetterhead(master.letterhead):prev.letterhead,municipality:sanitized.municipality,dorEquipmentInputs:sanitized.dorEquipmentInputs,districtRates:sanitized.districtRates??prev.districtRates}));
       return {...p,globalData:mergedGlobal};
     });
   }else if(cloudProjects.length){
     setPortfolio(p=>{
       const byId=new Map<string,ProjectRecord>();
       cloudProjects.forEach(r=>byId.set(r.id,r));
       const localOnly=p.projectsList.filter(r=>!byId.has(r.id)).map(r=>normalizeProjectRecord(r));
       const projectsList=[...cloudProjects,...localOnly];
       let savedActiveId:string|null=null;try{savedActiveId=sessionStorage.getItem("golanjor-active-project");}catch{}
       const activeId=projectsList.some(x=>x.id===p.activeProjectId)?p.activeProjectId:(savedActiveId&&projectsList.some(x=>x.id===savedActiveId)?savedActiveId:null);
       const active=activeId?projectsList.find(x=>x.id===activeId):null;
       const merged={...p.globalData,projects:syncRegistry(projectsList)};
       cloudProjects.forEach(r=>{lastProjectPushRef.current[r.id]=JSON.stringify(r);});
       if(active)setData(normalizeModeState(mergeState(merged,active.workspaceState)));
       return {...p,globalData:merged,projectsList,activeProjectId:activeId};
     });
   }
   window.setTimeout(()=>{cloudApplyingRef.current=false;},50);
 };
 useEffect(()=>{if(!supabase||!isSupabaseConfigured){setAuthLoading(false);return;}let cancelled=false;let unsubscribe:(()=>void)|null=null;
   const boot=async()=>{try{/* Hard timeout: if getSession() hangs (locked storage,
          stalled network), never leave authLoading stuck — fall through to
          the anonymous UI and let onAuthStateChange hydrate later. */
     const sessionPromise=supabase.auth.getSession();
     const timeoutPromise=new Promise<null>(resolve=>window.setTimeout(()=>resolve(null),8000));
     const sessionData=await Promise.race([sessionPromise,timeoutPromise]);
     const user=sessionData?.data?.session?.user||null;if(cancelled)return;
     if(user){
       /* Hydrate the profile BEFORE revealing auth UI (authLoading gate).
          Transient fetch failure → metadata fallback + background retry;
          signOut ONLY on explicit is_active === false. */
       const profile=await fetchProfileSafe(user.id);
       if(cancelled)return;
       if(profile&&profile.isActive===false){await supabase.auth.signOut();}
       else if(profile){setCloudUserId(user.id);cloudUserIdRef.current=user.id;applyCloudProfile(profile);}
       else{const fallback=fallbackProfileFromUser(user);setCloudUserId(user.id);cloudUserIdRef.current=user.id;applyCloudProfile(fallback);void retryProfileInBackground(user.id);}
     }
     authHydratedRef.current=true;if(!cancelled)setAuthLoading(false);
     await loadCloudPortfolio();if(cancelled)return;
     cloudReadyRef.current=true;if(!cancelled)setCloudStatus("synced");
     if(user)void refreshCloudProfiles();
     unsubscribe=subscribeToCloud(supabase,{onProjectChange:(record,deletedId,updatedBy)=>{if(deletedId){setPortfolio(p=>{const projectsList=p.projectsList.filter(x=>x.id!==deletedId);const activeId=p.activeProjectId===deletedId?null:p.activeProjectId;return {...p,globalData:{...p.globalData,projects:syncRegistry(projectsList)},projectsList,activeProjectId:activeId};});return;}if(!record)return;/* Ignore our own echo: we already have this exact version locally. */if(updatedBy&&cloudUserIdRef.current&&updatedBy===cloudUserIdRef.current&&lastProjectPushRef.current[record.id]===JSON.stringify(record))return;lastProjectPushRef.current[record.id]=JSON.stringify(record);setPortfolio(p=>{const exists=p.projectsList.some(x=>x.id===record.id);const projectsList=exists?p.projectsList.map(x=>x.id===record.id?record:x):[record,...p.projectsList];const merged={...p.globalData,projects:syncRegistry(projectsList)};if(p.activeProjectId===record.id)setData(normalizeModeState(mergeState(merged,record.workspaceState)));return {...p,globalData:merged,projectsList};});},onMasterChange:(settings)=>{if(settings.updatedBy&&cloudUserIdRef.current&&settings.updatedBy===cloudUserIdRef.current)return;applyCloudMaster(settings);},onProfileChange:()=>{void refreshCloudProfiles();}});
   }catch{if(!cancelled){setCloudStatus("error");authHydratedRef.current=true;setAuthLoading(false);}}};
   void boot();
   const {data:authListener}=supabase.auth.onAuthStateChange(async(event,session)=>{
     const user=session?.user||null;
     if(event==="PASSWORD_RECOVERY"){setIsRecoverySession(true);setResetMode("setnew");setResetError("");setResetMsg("");setNewPassword("");setConfirmPassword("");setLoginOpen(true);setAuthLoading(false);return;}
     /* Background token refresh / duplicate initial event for the user who is
        already loaded in state → ignore completely. No re-render, no flicker,
        no workspace reset. (SIGNED_IN for a NEW user still flows through.) */
     if((event==="TOKEN_REFRESHED"||event==="INITIAL_SESSION")&&user&&cloudUserIdRef.current===user.id&&authHydratedRef.current)return;
     if(!user){
       /* Signed out (explicit logout or session expiry). Clear auth state but
          NEVER touch activeProjectId — the open project stays open. */
       setCloudUserId(null);cloudUserIdRef.current=null;setCloudProfile(null);setCurrentRole(null);currentRoleRef.current=null;setIsRecoverySession(false);authHydratedRef.current=false;setAuthLoading(false);return;
     }
     const isNewSignIn=cloudUserIdRef.current!==user.id;
     /* Same user, non-initial event (e.g. USER_UPDATED) → refresh profile
        silently; never sign out on transient failure. */
     const profile=await fetchProfileSafe(user.id);
     if(profile&&profile.isActive===false){await supabase.auth.signOut();setCloudUserId(null);cloudUserIdRef.current=null;setCloudProfile(null);setCurrentRole(null);currentRoleRef.current=null;setAuthLoading(false);return;}
     if(!profile){
       if(!isNewSignIn)return; /* already signed in — keep current state, retry in background */
       const fallback=fallbackProfileFromUser(user);setCloudUserId(user.id);cloudUserIdRef.current=user.id;applyCloudProfile(fallback);authHydratedRef.current=true;setAuthLoading(false);void retryProfileInBackground(user.id);void refreshCloudProfiles();return;
     }
     setCloudUserId(user.id);cloudUserIdRef.current=user.id;applyCloudProfile(profile);authHydratedRef.current=true;setAuthLoading(false);void refreshCloudProfiles();
     /* Fresh sign-in: pull the office-wide cloud portfolio now (the boot load ran anonymously and RLS may have hidden rows). */
     if(isNewSignIn&&cloudReadyRef.current){try{await loadCloudPortfolio();}catch{}}
   });
   return ()=>{cancelled=true;authListener.subscription.unsubscribe();if(unsubscribe)unsubscribe();};
 },[]);
 const runCloudSync=async(force=false)=>{
   if(!supabase||!isSupabaseConfigured||!cloudReadyRef.current||cloudSyncingRef.current)return;
   /* RLS requires an authenticated session — never push while signed out.
      Local edits stay in localStorage and sync after the next login. */
   if(!cloudUserIdRef.current){setPendingSyncCount(0);return;}
   if(!navigator.onLine){setCloudStatus("offline");return;}
   const p=portfolioRef.current;const g=p.globalData;
   /* Defensive: a malformed record (e.g. circular ref from a bad import)
      must never reject this fire-and-forget sync — treat as "changed". */
   const safeStringify=(v:unknown):string=>{try{return JSON.stringify(v);}catch{return "__unstringifiable__";}};
   const masterKey=safeStringify({rates:g.rates,norms:g.norms,custom:g.custom,customRates:g.customRates,removedRateKeys:g.removedRateKeys,vatOverrides:g.vatOverrides,vatMode:g.vatMode,fees:g.fees,precision:g.precision,totalWards:g.totalWards,letterhead:g.letterhead,municipality:g.municipality,dorEquipmentInputs:g.dorEquipmentInputs,districtRates:g.districtRates});
   const changedProjects=p.projectsList.filter(rec=>lastProjectPushRef.current[rec.id]!==safeStringify(rec));
   /* Per-section change detection against the DB-seeded baseline. When the
      baseline has not been seeded yet (cloud row not loaded), master
      settings are NEVER pushed — local/default state must not overwrite
      the DB on mount. Only sections the user actually edited are sent,
      each merged independently server-side (read-merge-write). */
   const baseline=masterBaselineRef.current;
   const sectionKeys={rates:safeStringify(g.rates),norms:safeStringify({norms:g.norms,custom:g.custom,customRates:g.customRates,removedRateKeys:g.removedRateKeys,vatMode:g.vatMode,fees:g.fees,precision:g.precision}),vatOverrides:safeStringify(g.vatOverrides),letterhead:safeStringify(g.letterhead),totalWards:safeStringify(g.totalWards),municipality:safeStringify(g.municipality)};
   const patch:MasterSettingsPatch={};
   if(baseline){
     if(sectionKeys.rates!==baseline.rates)patch.rates=g;
     if(sectionKeys.norms!==baseline.norms)patch.norms=g;
     if(sectionKeys.vatOverrides!==baseline.vatOverrides)patch.vatOverrides=g;
     if(sectionKeys.letterhead!==baseline.letterhead)patch.letterhead=g;
     if(sectionKeys.totalWards!==baseline.totalWards)patch.totalWards=g;
     if(sectionKeys.municipality!==baseline.municipality)patch.municipality=g;
   }
   const masterChanged=Object.keys(patch).length>0;
   const pendingCount=changedProjects.length+(masterChanged&&currentRoleRef.current==="engineer"?1:0);
   setPendingSyncCount(pendingCount);
   if(!force&&pendingCount===0){if(cloudStatus!=="offline")setCloudStatus("synced");return;}
   if(pendingCount===0&&force){setCloudStatus("synced");setLastSyncedAt(Date.now());return;}
   cloudSyncingRef.current=true;setCloudStatus("syncing");
   let ok=true;
   try{
     if(masterChanged&&currentRoleRef.current==="engineer"){const pushed=await pushMasterSettingsPatch(patch,cloudUserIdRef.current);if(pushed){lastMasterPushRef.current=masterKey;masterBaselineRef.current={...sectionKeys};}else ok=false;}
     for(const rec of changedProjects){const pushed=await pushCloudProject(rec,cloudUserIdRef.current);if(pushed)lastProjectPushRef.current[rec.id]=JSON.stringify(rec);else ok=false;}
   }catch{ok=false;}
   cloudSyncingRef.current=false;
   if(ok){cloudRetryRef.current=0;setCloudStatus("synced");setLastSyncedAt(Date.now());setPendingSyncCount(0);}
   else{setCloudStatus("error");cloudRetryRef.current+=1;}
 };
 useEffect(()=>{if(!supabase||!isSupabaseConfigured||!cloudReadyRef.current||cloudApplyingRef.current||!cloudUserIdRef.current)return;const timer=window.setTimeout(()=>{void runCloudSync(false);},1200);return ()=>window.clearTimeout(timer);},[portfolio,cloudUserId,currentRole]);
 useEffect(()=>{if(!isSupabaseConfigured)return;const onOnline=()=>{setIsOnline(true);cloudRetryRef.current=0;void runCloudSync(true);};const onOffline=()=>{setIsOnline(false);setCloudStatus("offline");};window.addEventListener("online",onOnline);window.addEventListener("offline",onOffline);return ()=>{window.removeEventListener("online",onOnline);window.removeEventListener("offline",onOffline);};},[]);
 useEffect(()=>{if(cloudStatus!=="error")return;const delay=Math.min(30000,3000*Math.pow(2,Math.min(cloudRetryRef.current,4)));const timer=window.setTimeout(()=>{void runCloudSync(true);},delay);return ()=>window.clearTimeout(timer);},[cloudStatus,pendingSyncCount]);
 const createStaffAccount=async()=>{
   if(!isSupabaseConfigured||!supabase){setStaffError("Cloud configured छैन — Supabase keys (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) सेट गर्नुहोस्। (Cloud not configured.)");return;}
   const email=staffForm.email.trim().toLowerCase();const password=staffForm.password;
   if(!email||!password){setStaffError("Email र Password दुवै आवश्यक छ। (Email and password are both required.)");return;}
   if(password.length<6){setStaffError("Password कम्तीमा ६ अक्षरको हुनुपर्छ। (Password must be at least 6 characters.)");return;}
   setStaffBusy(true);setStaffError("");
   try{
     const secondary=createSecondarySupabaseClient();
     if(!secondary)throw new Error("Cloud client unavailable");
     const {data:created,error}=await secondary.auth.signUp({email,password,options:{data:{role:staffForm.role,full_name:staffForm.fullName.trim(),designation:staffForm.designation.trim()}}});
     if(error)throw error;
     const newUserId=created.user?.id;
     if(newUserId){
       await ensureUserProfile(newUserId,email,staffForm.role,staffForm.fullName.trim(),staffForm.designation.trim());
     }
     try{await secondary.auth.signOut();}catch{}
     const profiles=await fetchAllUserProfiles();
     if(profiles.length)setCloudProfiles(profiles);
     setStaffForm({email:"",password:"",fullName:"",designation:"",role:"sub_engineer"});
     showNotice(`Staff account तयार भयो: ${email} (${ROLE_META[supabaseRoleToAppRole(staffForm.role)].badge})`);
   }catch(err){
     setStaffError(err instanceof Error?err.message:"Staff account बनाउन असफल भयो। (Failed to create staff account.)");
   }finally{setStaffBusy(false);}
 };
 const updateCloudProfile=async(id:string,patch:Partial<Pick<UserProfile,"role"|"fullName"|"designation"|"isActive">>)=>{
   const ok=await updateUserProfile(id,patch);
   if(ok){
     const profiles=await fetchAllUserProfiles();
     if(profiles.length)setCloudProfiles(profiles);
     if(cloudProfile&&cloudProfile.id===id){
       const updated={...cloudProfile,...patch};
       applyCloudProfile(updated);
     }
     showNotice("Staff profile अपडेट भयो (Staff profile updated)");
   }else{
     showNotice("Staff profile अपडेट गर्न असफल (Failed to update staff profile)");
   }
 };
 /* --- Admin User Management (Engineer Admin only): role change, activate /
        deactivate toggle, and delete — all against public.user_profiles. --- */
 const handleAdminChangeRole=async(id:string,role:SupabaseRole)=>{
   if(!isAdmin||usersBusyId)return;
   if(cloudProfile&&id===cloudProfile.id&&role!==cloudProfile.role){showNotice("तपाईं आफ्नो भूमिका परिवर्तन गर्न सक्नुहुन्न। (You cannot change your own role.)");return;}
   setUsersBusyId(id);
   const ok=await updateUserProfile(id,{role});
   setUsersBusyId(null);
   if(ok){
     const profiles=await fetchAllUserProfiles();
     if(profiles.length)setCloudProfiles(profiles);
     if(cloudProfile&&cloudProfile.id===id){const updated={...cloudProfile,role};applyCloudProfile(updated);}
     showNotice("भूमिका परिवर्तन भयो (Role updated)");
   }else showNotice("भूमिका परिवर्तन गर्न असफल (Failed to update role)");
 };
 const handleAdminToggleActive=async(profile:UserProfile)=>{
   if(!isAdmin||usersBusyId)return;
   if(cloudProfile&&profile.id===cloudProfile.id){showNotice("तपाईं आफ्नो खाता निष्क्रिय गर्न सक्नुहुन्न। (You cannot deactivate your own account.)");return;}
   const next=!profile.isActive;
   setUsersBusyId(profile.id);
   const ok=await updateUserProfile(profile.id,{isActive:next});
   setUsersBusyId(null);
   if(ok){
     const profiles=await fetchAllUserProfiles();
     if(profiles.length)setCloudProfiles(profiles);
     showNotice(next?`खाता सक्रिय भयो: ${profile.fullName||profile.email} (Account activated)`:`खाता निष्क्रिय भयो: ${profile.fullName||profile.email} (Account deactivated)`);
   }else showNotice("स्थिति परिवर्तन गर्न असफल (Failed to update status)");
 };
 const handleAdminDeleteUser=async(profile:UserProfile)=>{
   if(!isAdmin||usersBusyId)return;
   if(cloudProfile&&profile.id===cloudProfile.id){showNotice("तपाईं आफ्नो खाता हटाउन सक्नुहुन्न। (You cannot delete your own account.)");return;}
   if(!confirm(`"${profile.fullName||profile.email}" (${profile.email}) को प्रोफाइल हटाउनुहोस्? यो प्रयोगकर्ता अब लगइन गर्न सक्दैन। (Delete this user profile? They will no longer be able to log in.)`))return;
   setUsersBusyId(profile.id);
   const ok=await deleteUserProfile(profile.id);
   setUsersBusyId(null);
   if(ok){
     const profiles=await fetchAllUserProfiles();
     setCloudProfiles(profiles);
     showNotice(`प्रयोगकर्ता हटाइयो: ${profile.fullName||profile.email} (User deleted)`);
   }else showNotice("प्रयोगकर्ता हटाउन असफल (Failed to delete user)");
 };
 /* --- Admin Instant Password Reset (Engineer Admin only, no email):
        opens the reset modal for a staff row; submitting calls
        supabase.rpc('admin_reset_user_password', { target_user_id, new_password })
        via adminResetUserPassword() so any staff password can be reset in
        ~2 seconds without hitting Supabase's 2-email/hour free limit. --- */
 const openAdminResetPassword=(profile:UserProfile)=>{
   if(!isAdmin)return;
   setAdminResetTarget(profile);setAdminResetPassword("");setAdminResetConfirm("");setAdminResetError("");setAdminResetShow(false);
 };
 const closeAdminResetPassword=()=>{if(adminResetBusy)return;setAdminResetTarget(null);setAdminResetPassword("");setAdminResetConfirm("");setAdminResetError("");setAdminResetShow(false);};
 const submitAdminResetPassword=async()=>{
   if(!isAdmin||!adminResetTarget||adminResetBusy)return;
   if(adminResetPassword.length<6){setAdminResetError("Password कम्तीमा ६ अक्षरको हुनुपर्छ। (Password must be at least 6 characters.)");return;}
   if(adminResetPassword!==adminResetConfirm){setAdminResetError("Password र Confirm Password मेल खाँदैन। (Passwords do not match.)");return;}
   setAdminResetBusy(true);setAdminResetError("");
   const res=await adminResetUserPassword(adminResetTarget.id,adminResetPassword);
   setAdminResetBusy(false);
   if(res.ok){
     const label=adminResetTarget.fullName||adminResetTarget.email;
     closeAdminResetPassword();
     showNotice(`पासवर्ड रिसेट भयो: ${label} — नयाँ Password बाट लगइन गर्नुहोस्। (Password reset instantly — ${label} can now log in with the new password.)`);
   }else{
     setAdminResetError(`पासवर्ड रिसेट असफल: ${res.error||"Unknown error"} (Password reset failed — only Engineer (Admin) can reset passwords.)`);
   }
 };
 /* Header auth cluster (next to the language toggle):
    - Logged out: prominent Login (outline) + Sign Up (primary) buttons.
    - Logged in: Full Name + Designation + Role Badge + Logout button.
    - While authLoading (initial session hydration): neutral "Checking
      session…" pill — no Login/user flicker, no premature redirects. */
 /* Account & admin controls (profile badge, Users, Settings, Logout) live ONLY
    in the Left Sidebar (ProjectSidebar) — the Top Header Bar keeps just the
    app title, sync status and export/report actions. */
 const cloudStatusPill=isSupabaseConfigured?<span className="cloud-status-wrap"><span className={`cloud-status cloud-status-${cloudStatus}`} title={cloudStatus==="synced"?`☁️ Cloud Synced — सबै परिवर्तनहरू Supabase मा सुरक्षित छन्${lastSyncedAt?` (Last synced ${new Date(lastSyncedAt).toLocaleTimeString()})`:""}`:cloudStatus==="syncing"?"☁️ Syncing… — Supabase मा पठाउँदैछ (Syncing to Supabase)":cloudStatus==="error"?`☁️ Sync error — ${pendingSyncCount} परिवर्तन बाँकी, स्वतः पुनः प्रयास हुँदैछ (Sync failed — ${pendingSyncCount} pending, auto-retrying)`:cloudStatus==="offline"?"☁️ Offline — इन्टरनेट छैन, परिवर्तनहरू यसै डिभाइसमा सुरक्षित छन् (Offline — changes saved on this device)":"☁️ Cloud — Supabase जडान हुँदैछ (Connecting to Supabase)"}>{cloudStatus==="syncing"?"☁️ Syncing…":cloudStatus==="error"?`☁️ Sync Error${pendingSyncCount?` (${pendingSyncCount})`:""}`:cloudStatus==="offline"?"☁️ Offline":`☁️ Cloud Synced${lastSyncedAt?` · ${new Date(lastSyncedAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}`:""}`}</span><button type="button" className="cloud-sync-now" onClick={()=>{cloudRetryRef.current=0;void runCloudSync(true);}} disabled={cloudStatus==="syncing"} title="अहिले नै Supabase मा Sync गर्नुहोस् (Sync to Supabase now)"><RefreshCw size={13} className={cloudStatus==="syncing"?"spin-once":""}/> Sync Now</button></span>:<span className="cloud-status cloud-status-local" title="Supabase keys configured छैनन् — लगइन उपलब्ध छैन (Login unavailable — Supabase not configured)">☁️ Supabase Not Configured</span>;
  const cloudStatusPillMobile=<span className="ec-cloud-pill-mobile" title={cloudStatus==="synced"?"☁️ Cloud Synced":cloudStatus==="syncing"?"☁️ Syncing…":cloudStatus==="error"?"☁️ Sync Error":"☁️ Offline"}>{cloudStatus==="syncing"?"☁️":cloudStatus==="error"?"⚠️":cloudStatus==="offline"?"☁️":"☁️"}</span>;
 const workflow=normalizeWorkflow(data.workflow);
 const projectLocked=isProjectLocked(workflow,currentRole);
 const patchWorkflow=(patch:Partial<typeof workflow>)=>update(s=>({...s,workflow:{...normalizeWorkflow(s.workflow),...patch}}));
 const handleSubmitToEngineer=()=>{if(currentRole!=="subeng")return;const ev=makeWorkflowEvent("subeng","Submitted to Engineer",staffDirectory);patchWorkflow({status:"Submitted to Engineer",submittedBy:ev,reviewRemarks:undefined,events:[...workflowAuditTrail(workflow),ev]});showNotice("Engineer लाई पठाइयो (Submitted to Engineer)");};
 const handleVerifyForward=(remarks:string)=>{if(currentRole!=="engineer")return;const ev=makeWorkflowEvent("engineer","Verified & Forwarded to CAO",staffDirectory,remarks);patchWorkflow({status:"Checked by Engineer (Sent to CAO)",checkedBy:ev,reviewRemarks:remarks.trim()||undefined,events:[...workflowAuditTrail(workflow),ev]});showNotice("CAO लाई पठाइयो (Verified & Forwarded to CAO)");};
 const handleReturnToSubEngineer=(remarks:string)=>{if(currentRole!=="engineer")return;const ev=makeWorkflowEvent("engineer","Returned to Sub-Engineer",staffDirectory,remarks);patchWorkflow({status:"Draft (Sub-Engineer)",returnedBy:ev,reviewRemarks:remarks.trim()||undefined,events:[...workflowAuditTrail(workflow),ev]});showNotice("Sub-Engineer लाई फिर्ता पठाइयो (Returned to Sub-Engineer)");};
 const handleApprove=()=>{if(currentRole!=="cao")return;const ev=makeWorkflowEvent("cao","Approved Estimate / Bill",staffDirectory);patchWorkflow({status:"Approved by CAO",approvedBy:ev,events:[...workflowAuditTrail(workflow),ev]});showNotice("CAO द्वारा स्वीकृत (Approved by CAO)");};
 const handleUnlockForRevision=()=>{if(currentRole!=="cao")return;const ev=makeWorkflowEvent("cao","Unlocked for Revision",staffDirectory);patchWorkflow({status:"Draft (Sub-Engineer)",unlockedBy:ev,events:[...workflowAuditTrail(workflow),ev]});showNotice("पुनरावलोकनको लागि अनलक भयो (Unlocked for revision)");};
 const norms=useMemo(()=>[...data.norms,...data.custom], [data.norms,data.custom]);
 /* --- Custom Norm Proposal & Admin Verification (pending_norms) ---
    Live library = approved norms only. The proposer's OWN pending norms
    are appended LOCALLY (badged "Pending Admin Approval") so estimate
    work is never blocked; they never enter master_settings.norms until
    an engineer_admin approves. */
 const pendingNormsList:PendingNorm[]=useMemo(()=>normalizePendingNorms(data.pendingNorms??globalData.pendingNorms??[]),[data.pendingNorms,globalData.pendingNorms]);
 const pendingNormsCount=countPendingVerification(pendingNormsList);
 const myPendingNormIds=useMemo(()=>cloudUserId?pendingNormsList.filter(n=>n.status==="pending"&&n.proposed_by?.id===cloudUserId).map(n=>n.id):[],[pendingNormsList,cloudUserId]);
 const localPendingNorms=useMemo(()=>{if(!cloudUserId)return [] as Norm[];return pendingNormsList.filter(n=>n.status==="pending"&&n.proposed_by?.id===cloudUserId).map(n=>pendingNormToNormItem(n) as Norm);},[pendingNormsList,cloudUserId]);
 const selectorNorms=useMemo(()=>[...norms,...localPendingNorms.filter(p=>!norms.some(n=>n.id===p.id))],[norms,localPendingNorms]);
 const refreshPendingNormsFromCloud=async()=>{const master=await fetchMasterSettings();if(master)applyCloudMaster(master);};
 const handleProposePendingNorm=async(norm:PendingNorm):Promise<boolean>=>{if(currentRole!=="subeng"){showNotice(MASTER_LOCK_TOOLTIP);return false;}const res=await proposePendingNorm(norm);if(!res.ok){showNotice(language==="ne"?`प्रस्ताव पठाउन असफल: ${res.error||""}`:`Failed to submit proposal: ${res.error||""}`);return false;}setPortfolio(p=>({...p,globalData:{...p.globalData,pendingNorms:[...(p.globalData.pendingNorms??[]),norm]}}));setData(prev=>({...prev,pendingNorms:[...(prev.pendingNorms??[]),norm]}));showNotice(language==="ne"?"नर्म्स प्रस्ताव पठाइयो — Engineer (Admin) प्रमाणीकरण बाँकी छ":"Norm proposal submitted — awaiting Engineer (Admin) verification");void refreshPendingNormsFromCloud();return true;};
 const handleApprovePendingNorm=async(norm:PendingNorm):Promise<boolean>=>{if(currentRole!=="engineer"){showNotice(MASTER_LOCK_TOOLTIP);return false;}const res=await approvePendingNorm(norm);if(!res.ok){showNotice(language==="ne"?`स्वीकृत गर्न असफल: ${res.error||""}`:`Failed to approve: ${res.error||""}`);return false;}const live=pendingNormToNormItem(norm) as Norm;setPortfolio(p=>({...p,globalData:{...p.globalData,norms:mergeNormItems([live] as NormItem[],p.globalData.norms as NormItem[]) as Norm[],pendingNorms:(p.globalData.pendingNorms??[]).filter(n=>n.id!==norm.id)}}));setData(prev=>({...prev,norms:mergeNormItems([live] as NormItem[],prev.norms as NormItem[]) as Norm[],pendingNorms:(prev.pendingNorms??[]).filter(n=>n.id!==norm.id)}));showNotice(language==="ne"?"नर्म्स स्वीकृत भयो — सबैका लागि लाइभ भयो":"Norm approved — now live for all users");void refreshPendingNormsFromCloud();return true;};
 const handleRejectPendingNorm=async(normId:string,remark?:string):Promise<boolean>=>{if(currentRole!=="engineer"){showNotice(MASTER_LOCK_TOOLTIP);return false;}const res=await rejectPendingNorm(normId,remark);if(!res.ok){showNotice(language==="ne"?`अस्वीकृत गर्न असफल: ${res.error||""}`:`Failed to reject: ${res.error||""}`);return false;}const mark=(list:PendingNorm[])=>list.map(n=>n.id===normId?{...n,status:"rejected" as const,rejection_remark:remark?.trim()||undefined,rejected_by:{id:cloudUserIdRef.current||"",full_name:cloudProfile?.fullName||""},rejected_at:new Date().toISOString()}:n);setPortfolio(p=>({...p,globalData:{...p.globalData,pendingNorms:mark(p.globalData.pendingNorms??[])}}));setData(prev=>({...prev,pendingNorms:mark(prev.pendingNorms??[])}));showNotice(language==="ne"?"नर्म्स अस्वीकृत भयो":"Norm rejected");void refreshPendingNormsFromCloud();return true;};
 const handleUsePendingLocally=(norm:PendingNorm)=>{const live=pendingNormToNormItem(norm) as Norm;update(s=>s.custom.some(n=>n.id===live.id)?s:{...s,custom:[...s.custom,live]});showNotice(language==="ne"?"प्रस्तावित नर्म्स यो आयोजनामा थपियो — प्रशासक स्वीकृति बाँकी":"Proposed norm added to this project — pending admin approval");};
 /* Stamp the pending-verification count on <body> for the sidebar badge
    (ProjectSidebar usage sits on giant single-line JSX blocks). */
 useEffect(()=>{document.body.dataset.pendingNormsCount=String(pendingNormsCount);},[pendingNormsCount]);
 const rateRegistry=useMemo<RateItem[]>(()=>{const removed=new Set(data.removedRateKeys);const withVat=(r:RateItem):RateItem=>({...r,rate:data.rates[r.key]??r.rate,isVatable:data.vatOverrides[r.key]??r.isVatable});const defaults=DEFAULT_RATE_ITEMS.filter(r=>!removed.has(r.key)).map(withVat);const customs=data.customRates.filter(r=>!removed.has(r.key)).map(withVat);const known=new Set([...defaults,...customs].map(r=>r.key));const districtItems=flattenDistrictRates(data.districtRates,data.rates,data.vatOverrides).items.filter(r=>!known.has(r.key)&&!removed.has(r.key)).map(withVat);return [...defaults,...customs,...districtItems];},[data.customRates,data.removedRateKeys,data.rates,data.vatOverrides,data.districtRates]);
 const rateByKey=useMemo(()=>{const m:Record<string,RateItem>={};rateRegistry.forEach(r=>{m[r.key]=r;});return m;},[rateRegistry]);
 const rateLabel=(key:string,lang:Language=language)=>{const item=rateByKey[key];if(item)return lang==="ne"?item.name_ne:item.name_en||item.name_ne;return resourceLabel(key,lang);};
 const rateUnit=(key:string)=>rateByKey[key]?.unit||materialInfo[key]?.[1]||equipmentInfo[key]?.[1]||(key.endsWith("_md")?"md":"");
 const rateCategoryOf=(key:string):RateCategory=>rateByKey[key]?.category||(key.endsWith("_md")?"labour":equipmentInfo[key]?"equipment":"material");
 /* Resource options for the propose-norm form — built AFTER rateLabel/
    rateUnit/rateCategoryOf above (TDZ-safe). */
 const pendingResourceOptions=useMemo<PendingNormResourceOption[]>(()=>{const removed=new Set(data.removedRateKeys);const seen=new Set<string>();const out:PendingNormResourceOption[]=[];const push=(key:string,label:string,unit:string,category:PendingNormResourceOption["category"])=>{if(!key||seen.has(key)||removed.has(key))return;seen.add(key);out.push({key,label,unit,category,rate:data.rates[key]});};Object.entries(data.rates||{}).forEach(([key])=>{if(key==="dor_equipment_inputs"||DISTRICT_RATE_GROUPS.includes(key as DistrictRateGroup))return;push(key,rateLabel(key,language),rateUnit(key),rateCategoryOf(key)==="labour"?"manpower":rateCategoryOf(key)==="equipment"?"equipment":"material");});(data.customRates||[]).forEach(r=>push(r.key,language==="ne"?r.name_ne:r.name_en||r.name_ne,r.unit,r.category==="labour"?"manpower":r.category==="equipment"?"equipment":"material"));return out;},[data.rates,data.customRates,data.removedRateKeys,language]);
 const isVatableOf=(key:string):boolean=>rateByKey[key]?.isVatable??defaultIsVatable(key);
 const toggleVatable=(key:string)=>{if(!isAdmin){showNotice(MASTER_LOCK_TOOLTIP);return;}update(s=>{const current=rateByKey[key]?.isVatable??defaultIsVatable(key);return {...s,vatOverrides:{...s.vatOverrides,[key]:!current},customRates:s.customRates.map(r=>r.key===key?{...r,isVatable:!current}:r)};});};
 const update=(fn:(s:State)=>State)=>{
   setData(prev=>{
     const next=fn(prev);
     // Workflow lock: block edits while the project is locked for this role,
     // except the workflow transition itself (status change) and CAO unlock.
     if(next!==prev&&isProjectLocked(normalizeWorkflow(prev.workflow),currentRole)){
       const prevWf=normalizeWorkflow(prev.workflow);const nextWf=normalizeWorkflow(next.workflow);
       const isWorkflowOnly=nextWf.status!==prevWf.status&&JSON.stringify({...next,workflow:prev.workflow})===JSON.stringify(prev);
       if(!isWorkflowOnly){showNotice(`यो परियोजना "${prevWf.status}" अवस्थामा लक गरिएको छ — सम्पादन गर्न सकिँदैन। (This project is locked at "${prevWf.status}" — editing is disabled.)`);return prev;}
     }
     if(next===prev)return prev;
     /* Ward standardization: when the user actually edits the ward field
        (Project Details, hero Project Particulars, summary report,
        Workbook Settings, IPC header), the stored value is normalized to
        an official ward 1..totalWards or Unassigned. Unrelated edits leave
        a legacy stored value untouched — it is never rewritten on load. */
     const wardEdited=next.project.location!==prev.project.location;
     const normalizedLocation=wardEdited?normalizeWardLocation(next.project.location,next.totalWards):next.project.location;
     const nextWithWard=normalizedLocation===next.project.location?next:{...next,project:{...next.project,location:normalizedLocation}};
     const {globalData:nextGlobal,workspaceState:nextWorkspace}=splitState(nextWithWard);
     setPortfolio(p=>{
       const activeId=p.activeProjectId;
       const projectsList=p.projectsList.map(rec=>{
         if(rec.id!==activeId)return rec;
         const status=deriveStatus(nextWorkspace);
         const metaChanged=nextWorkspace.project.name!==rec.projectName||nextWorkspace.project.location!==rec.wardLocation||nextWorkspace.project.year!==rec.fiscalYear;
         return {...rec,workspaceState:nextWorkspace,status,workflowStatus:workflowStatusOf(nextWorkspace),projectName:metaChanged?nextWorkspace.project.name:rec.projectName,wardLocation:metaChanged?nextWorkspace.project.location:rec.wardLocation,fiscalYear:metaChanged?nextWorkspace.project.year:rec.fiscalYear};
       });
       return {...p,globalData:{...nextGlobal,projects:syncRegistry(projectsList)},projectsList};
     });
     return nextWithWard;
   });
 };
 /* --- Execution Mode (कार्यान्वयन विधि): switching applies the statutory rule set --- */
 const applyExecutionMode=(s:State,mode:ExecutionMode):State=>{const ded=ipcDeductionsForMode(mode);return {...s,executionMode:mode,vatMode:mode==="user_committee"?"selective":"full",fees:{...s.fees,overhead:mode==="contract"},quotedRates:mode==="user_committee"?{}:s.quotedRates,ipcBills:s.ipcBills.map(b=>({...b,retentionPct:ded.retentionPct,tdsPct:ded.tdsPct}))};};
 const setExecutionMode=(mode:ExecutionMode)=>{update(s=>applyExecutionMode(s,mode));setLanguage(languageForExecutionMode(mode));};
 const setPublicContributionPct=(pct:number)=>update(s=>({...s,aoc:{...s.aoc,publicContributionPct:clampPublicContributionPct(pct)}}));
 /* Official Thekka Bill header needs completion particulars (contract mode) — passed to RunningBill below. */
 const runningBillCompletion = data.completion;
 void runningBillCompletion;
 /* (completion prop is threaded into RunningBill via printHeader.completion fallback in RunningBill) */
 const openNewProject=()=>{setNewProjectForm({name:"",location:"",year:data.project.year||fiscalYearLongFor(municipalityProfile),executionMode:"user_committee"});setNewProjectOpen(true);};
 const createNewProject=()=>{const name=newProjectForm.name.trim();if(!name){showNotice("परियोजनाको नाम आवश्यक छ (Project name is required)");return;}const mode=newProjectForm.executionMode;const location=normalizeWardLocation(newProjectForm.location,globalData.totalWards);const year=newProjectForm.year.trim()||data.project.year;const workspace:WorkspaceState={project:{...data.project,name,location,year},signatures:data.signatures,rows:{building:[],road:[]},measurements:{},crossSections:{},aoc:{...DEFAULT_AOC},ipcBills:[],activeIpcIndex:0,completion:data.completion,finalBill:data.finalBill,quotedRates:{},executionMode:mode,workflow:{status:"Draft (Sub-Engineer)"},detail:{...DEFAULT_PROJECT_DETAIL,photos:{...DEFAULT_PROJECT_DETAIL.photos}}};const record:ProjectRecord={id:uid(),projectCode:"",projectName:name,wardLocation:location,fiscalYear:year,allocatedBudget:0,status:deriveStatus(workspace),workflowStatus:"Draft (Sub-Engineer)",createdBy:cloudUserIdRef.current,workspaceState:workspace};setPortfolio(p=>{const projectsList=[...p.projectsList,record];return {...p,globalData:{...p.globalData,projects:syncRegistry(projectsList)},projectsList,activeProjectId:record.id};});setData(applyExecutionMode(mergeState(portfolio.globalData,workspace),mode));setNewProjectOpen(false);setTab("dashboard");setLanguage(languageForExecutionMode(mode));autoLangKeyRef.current=`${record.id}:${mode}`;showNotice(`नयाँ परियोजना थपियो: ${name} — ${EXECUTION_MODE_LABELS[mode].full}`);};
 const selectProject=(id:string)=>{if(id==="__active__")return;openProject(id);};
 const changeProjectMode=(id:string,mode:ExecutionMode)=>{if(id===portfolio.activeProjectId){setExecutionMode(mode);}else{setPortfolio(p=>{const projectsList=p.projectsList.map(rec=>{if(rec.id!==id)return rec;const {workspaceState}=splitState(applyExecutionMode(mergeState(p.globalData,rec.workspaceState),mode));return {...rec,workspaceState,status:deriveStatus(workspaceState)};});return {...p,globalData:{...p.globalData,projects:syncRegistry(projectsList)},projectsList};});}showNotice("Execution Mode: "+EXECUTION_MODE_LABELS[mode].full);};
 /* --- Portfolio navigation: open a project workspace / return to the landing list --- */
 const openProject=(id:string)=>{const rec=portfolio.projectsList.find(p=>p.id===id);if(!rec)return;const normalized=normalizeModeState(mergeState(portfolio.globalData,rec.workspaceState));setPortfolio(p=>({...p,activeProjectId:id,projectsList:p.projectsList.map(x=>x.id===id?{...x,workspaceState:splitState(normalized).workspaceState}:x)}));setData(normalized);setTab("dashboard");setLanguage(languageForExecutionMode(normalized.executionMode==="user_committee"?"user_committee":"contract"));autoLangKeyRef.current=`${id}:${normalized.executionMode==="user_committee"?"user_committee":"contract"}`;};
 const backToList=()=>{setPortfolio(p=>({...p,activeProjectId:null}));setSidebarMobileOpen(false);};
 /* Global navigation: sidebar card click closes the current project and
    immediately opens the selected project's workspace at Tab 0. */
 const openProjectFromSidebar=(id:string)=>{openProject(id);setSidebarMobileOpen(false);};
 /* Project List "Open": select the project and land on Tab 1 (Project Details)
    of the 9-Tab Project Workspace. */
 const openProjectAtDetail=(id:string)=>{openProject(id);setTab("detail");setSidebarMobileOpen(false);};
 const addPortfolioProject=(rec:ProjectRecord)=>{setPortfolio(p=>{const projectsList=[...p.projectsList,rec];return {...p,globalData:{...p.globalData,projects:syncRegistry(projectsList)},projectsList};});};
 const importPortfolioProjects=(recs:ProjectRecord[])=>{setPortfolio(p=>{const projectsList=[...p.projectsList,...recs];return {...p,globalData:{...p.globalData,projects:syncRegistry(projectsList)},projectsList};});};
 const deletePortfolioProject=async(id:string):Promise<boolean>=>{if(supabase&&isSupabaseConfigured){const result=await deleteCloudProject(id);if(result==="deleted"){setPortfolio(p=>{const projectsList=p.projectsList.filter(x=>x.id!==id);return {...p,globalData:{...p.globalData,projects:syncRegistry(projectsList)},projectsList,activeProjectId:p.activeProjectId===id?null:p.activeProjectId};});return true;}else{showNotice("तपाईंले यो आयोजना delete गर्न पाउनुहुन्न।");return false;}}setPortfolio(p=>{const projectsList=p.projectsList.filter(x=>x.id!==id);return {...p,globalData:{...p.globalData,projects:syncRegistry(projectsList)},projectsList,activeProjectId:p.activeProjectId===id?null:p.activeProjectId};});return true;};
 const updatePortfolioProject=(id:string,patch:Partial<ProjectRecord>)=>{setPortfolio(p=>{const projectsList=p.projectsList.map(x=>{if(x.id!==id)return x;const next={...x,...patch};/* Ward standardization: an explicit ward edit is stored only as an official ward 1..totalWards or Unassigned; patches that don't touch the ward leave the stored value untouched. */if(patch.wardLocation!==undefined)next.wardLocation=normalizeWardLocation(patch.wardLocation,p.globalData.totalWards);if(patch.projectName!==undefined||patch.wardLocation!==undefined||patch.fiscalYear!==undefined){next.workspaceState={...x.workspaceState,project:{...x.workspaceState.project,name:patch.projectName??x.workspaceState.project.name,location:next.wardLocation??x.workspaceState.project.location,year:patch.fiscalYear??x.workspaceState.project.year}};}return next;});return {...p,globalData:{...p.globalData,projects:syncRegistry(projectsList)},projectsList};});};
 const duplicatePortfolioProject=(src:ProjectRecord)=>{const copy:ProjectRecord={...src,id:uid(),projectCode:src.projectCode?`${src.projectCode}-COPY`:"",projectName:`${src.projectName} (Copy)`,status:deriveStatus(src.workspaceState),workflowStatus:"Draft (Sub-Engineer)",createdBy:cloudUserIdRef.current,workspaceState:(()=>{const ws=normalizeWorkspaceState(JSON.parse(JSON.stringify(src.workspaceState??{})));ws.workflow={status:"Draft (Sub-Engineer)"};return ws;})()};setPortfolio(p=>{const projectsList=[...p.projectsList,copy];return {...p,globalData:{...p.globalData,projects:syncRegistry(projectsList)},projectsList};});};
 const normById=(id:string)=>norms.find(n=>n.id===id);
 /* unitCost MUST be declared before every calculation that uses it
    (estimateItems deptRate badges, subTotal, aocLines, deptItems, exports).
    A function declaration is hoisted, so it can never hit the TDZ
    ("Cannot access 'unitCost' before initialization") even if a future
    useMemo/effect above this point starts referencing it. */
 /* Per-project Tab 3 rate resolution: a row-level override (rateOverrides)
    wins over the shared master rate; otherwise the master rate auto-matches
    the norm's resource key. Overrides are per-project only — master_settings
    is never written from Tab 3 edits. */
 const effectiveRate=(rowId:string|undefined,key:string):number=>{const ov=rowId?data.rateOverrides?.[rowId]?.[key]:undefined;if(ov!==undefined)return ov;/* Resolve through the name→rate-key mapping (nested district schedule) so mapped resources calculate non-zero; unmapped resources stay 0 here and are flagged "No rate mapped" in the UI. */return resolveResourceRate(key,data.rates,data.districtRates as unknown)??0;};
 const hasMappedRate=(key:string):boolean=>resolveResourceRate(key,data.rates,data.districtRates as unknown)!==undefined;
 const setRateOverride=(rowId:string,key:string,value:number)=>update(s=>{const next={...(s.rateOverrides||{})};const rowMap={...(next[rowId]||{})};if(Number.isFinite(value))rowMap[key]=value;else delete rowMap[key];if(Object.keys(rowMap).length)next[rowId]=rowMap;else delete next[rowId];return {...s,rateOverrides:next};});
 const clearRateOverrides=(rowId:string)=>update(s=>{const next={...(s.rateOverrides||{})};delete next[rowId];return {...s,rateOverrides:next};});
 function unitCost(norm:Norm,rowId?:string):number{return Object.entries(norm.resources).reduce((sum,[k,v])=>{const c=v*effectiveRate(rowId,k);return sum+(Number.isFinite(c)?c:0);},0);}
 /* Stamp live unit rates (normId → NRs.) on <body> for the EstimateSheet smart picker,
    which sits on a giant single-line JSX block where props cannot be passed. */
 useEffect(()=>{const m:Record<string,number>={};norms.forEach(n=>{m[n.id]=unitCost(n);});document.body.dataset.normRates=JSON.stringify(m);},[norms,data.rates]);
 /* Stamp official NRM/DOR codes (normId → "NRM320 · DWSSM 17-2") on <body> for the
    EstimateSheet smart picker, whose usage sits on a giant single-line JSX block
    where props cannot be passed. The picker also falls back to OFFICIAL_CODE_BY_REF. */
 useEffect(()=>{const m:Record<string,string>={};norms.forEach(n=>{const {ref}=splitNormDescription(n.desc);const official=OFFICIAL_CODE_BY_REF[ref];const codes=[n.nrmId||official?.nrmId,n.dorCode||official?.dorCode].filter(Boolean).join(" · ");if(codes)m[n.id]=codes;});document.body.dataset.normCodes=JSON.stringify(m);},[norms]);
 /* Admin-only Import/Update Norms (.xlsx/.json) — NormsImporter (in NormsManager)
    dispatches this event; merge by description, preserving existing IDs so BOQ
    rows keep working, then re-apply exact coefficients + official codes. */
 useEffect(()=>{const handler=(e:Event)=>{const rows=(e as CustomEvent<{rows:ImportedNormRow[]}>).detail?.rows;if(!Array.isArray(rows)||!rows.length)return;if(currentRoleRef.current!=="engineer"){showNotice(MASTER_LOCK_TOOLTIP);return;}let added=0,updated=0;update(s=>{const byDesc=new Map<string,Norm>();s.norms.forEach(n=>byDesc.set(n.desc,n));const customByDesc=new Map<string,Norm>();s.custom.forEach(n=>customByDesc.set(n.desc,n));const nextNorms=[...s.norms];const nextCustom=[...s.custom];const mergeInto=(list:Norm[],existing:Norm|undefined,row:ImportedNormRow):Norm=>{const base:Norm=existing||{id:`custom-${uid()}`,sheet:row.sheet||1,desc:row.desc,unit:row.unit||"Cum",resources:{}};const merged:Norm={...base,desc:row.desc,unit:row.unit||base.unit,sheet:row.sheet||base.sheet,nrmId:row.nrmId||base.nrmId,dorCode:row.dorCode||base.dorCode,nameNe:row.nameNe||base.nameNe,ucRate:typeof row.ucRate==="number"?row.ucRate:base.ucRate,contractorRate:typeof row.contractorRate==="number"?row.contractorRate:base.contractorRate,resources:row.resources?{...base.resources,...row.resources}:base.resources};if(existing){const idx=list.findIndex(n=>n.id===existing.id);if(idx>=0)list[idx]=merged;}else list.push(merged);return merged;};rows.forEach(row=>{if(!row.desc)return;const inNorms=byDesc.get(row.desc);const inCustom=customByDesc.get(row.desc);if(inNorms){mergeInto(nextNorms,inNorms,row);updated++;}else if(inCustom){mergeInto(nextCustom,inCustom,row);updated++;}else{mergeInto(nextCustom,undefined,row);added++;}});return {...s,norms:applyExactCoefficients(nextNorms),custom:nextCustom};});showNotice(`नर्म्स आयात भयो: ${updated} अद्यावधिक, ${added} नयाँ (Norms imported: ${updated} updated, ${added} added)`);};window.addEventListener(IMPORT_NORMS_EVENT,handler);return ()=>window.removeEventListener(IMPORT_NORMS_EVENT,handler);},[]);
 const addRow=(sheet:1|2,normId?:string,quantity=1)=>update(s=>({...s,rows:sheet===1?{...s.rows,building:[...s.rows.building,{id:uid(),normId:normId||"",quantity}]}:{...s.rows,road:[...s.rows.road,{id:uid(),normId:normId||"",quantity}]}}));
 const rowsFor=(sheet:1|2)=>sheet===1?data.rows.building:data.rows.road;
 const openUpload=(target:1|2=tab==="road"?2:1)=>{setUploadSheet(target);setUploadItems([]);setWorkbook(null);setSourceSheet("");setUploadOpen(true);window.setTimeout(()=>fileInput.current?.click(),50);};
 const matchUploadedNorm=(description:string,target:1|2)=>{const text=String(description??"").toLowerCase();const descOf=(n:Norm)=>String(n?.desc??"");const choose=(id:string)=>norms.find(n=>n.sheet===target&&descOf(n).toLowerCase().startsWith(`norms ${id.toLowerCase()} `))?.id||"";if(/fe\s*500|reinforcement|rebar|reinforcing steel|steel reinforcement/i.test(text))return choose("20.9");if(/m\s*15|1\s*:\s*2\s*:\s*4/.test(text))return choose("20.2(A)");if(/m\s*20|1\s*:\s*1\.5\s*:\s*3/.test(text))return choose("20.2(C)");if(/m\s*10|1\s*:\s*3\s*:\s*6/.test(text))return choose("20.1");if(/formwork|shuttering|form work/i.test(text))return choose("18.7(c)")||norms.find(n=>n.sheet===target&&/formwork/i.test(descOf(n)))?.id||"";if(/stone soling/i.test(text))return target===1?choose("24.21(B-2)"):choose("10.8");if(/excavat/i.test(text))return target===1?choose("9.4 I-A(i)"):choose("9.1(I-A)");if(/brick|masonry/i.test(text))return norms.find(n=>n.sheet===target&&/stone masonry/i.test(descOf(n)))?.id||"";if(/plaster/i.test(text))return norms.find(n=>n.sheet===target&&/pointing/i.test(descOf(n)))?.id||"";if(/gabion/i.test(text))return norms.find(n=>n.sheet===target&&/gabion wall/i.test(descOf(n)))?.id||"";return norms.filter(n=>n.sheet===target).map(n=>({n,score:descOf(n).toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>2&&text.includes(w)).length})).sort((a,b)=>b.score-a.score)[0]?.score?norms.filter(n=>n.sheet===target).map(n=>({n,score:descOf(n).toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>2&&text.includes(w)).length})).sort((a,b)=>b.score-a.score)[0].n.id:"";};
 const parseWorkbookSheet=(book:XLSX.WorkBook,sheetName:string,target:1|2)=>{const matrix=XLSX.utils.sheet_to_json<(string|number|null)[]>(book.Sheets[sheetName],{header:1,defval:"",raw:true});const clean=(v:unknown)=>String(v??"").trim();const metadata:{name?:string;location?:string;year?:string;executionMode?:ExecutionMode}={};for(const row of matrix.slice(0,12)){const line=row.map(clean).join(" ");const project=line.match(/project\s*(?:name)?\s*[:\-]\s*(.+?)(?=\s+(?:location|fiscal|f\/y)\b|$)/i);const location=line.match(/location\s*[:\-]\s*(.+?)(?=\s+(?:project|fiscal|f\/y)\b|$)/i);const year=line.match(/(?:fiscal\s*year|f\/y|fy)\s*[:\-]?\s*(20\d{2}\s*\/\s*\d{3})/i);if(project)metadata.name=project[1].trim();/* Ward standardization: an uploaded "Location:" header is stored only as an official ward 1..totalWards or Unassigned — never as free text. */if(location)metadata.location=normalizeWardLocation(location[1].trim(),globalData.totalWards);if(year)metadata.year=year[1].replace(/\s/g,"");const mode=detectExecutionMode(line);if(mode)metadata.executionMode=mode;}const parseQty=(v:unknown):number=>{if(typeof v==="number")return v;const s=String(v??"").replace(/,/g,"").trim();if(!s)return NaN;const n=Number(s);return Number.isFinite(n)?n:NaN;};
 const headerRows=matrix.slice(0,25);let headerIndex=-1,descIndex=-1,unitIndex=-1,qtyIndex=-1;for(let ri=0;ri<headerRows.length;ri++){const h=headerRows[ri].map(v=>clean(v).toLowerCase());const d=h.findIndex(v=>/description|particulars|item description|work description|brief description|name of work/.test(v));const q=h.findIndex(v=>/quantity|qty|measured qty|no\. of quantity/.test(v));if(d>=0&&q>=0){headerIndex=ri;descIndex=d;qtyIndex=q;unitIndex=h.findIndex(v=>/^unit$|unit of measure|uom/.test(v));break;}}if(headerIndex<0){let best=-1;matrix.slice(0,15).forEach((row,ri)=>row.forEach((cell,ci)=>{const v=clean(cell).toLowerCase();if(/description|particulars|item description|work description/.test(v)){headerIndex=ri;descIndex=ci;best=ri;}}));if(best>=0){const headers=matrix[best].map(clean).map(v=>v.toLowerCase());qtyIndex=headers.findIndex(v=>/quantity|qty/.test(v));unitIndex=headers.findIndex(v=>/^unit$|uom/.test(v));}}
 if(headerIndex<0||descIndex<0||qtyIndex<0){showNotice("Could not find description and quantity columns in this sheet.");setUploadItems([]);return;}
 const skipped=/^(?:a\.?\s*)?(?:provisional\s+sum|sub\s*total|subtotal|vat|grand\s+total|total|section\s+[a-z0-9]+)/i;const parsed:UploadItem[]=[];for(const row of matrix.slice(headerIndex+1)){const description=clean(row[descIndex]);const rawQty=parseQty(row[qtyIndex]);const unit=unitIndex>=0?clean(row[unitIndex]):"";if(!description||!Number.isFinite(rawQty)||rawQty<=0||skipped.test(description))continue;const normId=matchUploadedNorm(description,target);const convert=!!normId&&norms.find(n=>n.id===normId)?.id===norms.find(n=>n.desc.toLowerCase().startsWith("norms 20.9 "))?.id&&/^kg|kilogram/i.test(unit);parsed.push({description,quantity:convert?rawQty/1000:rawQty,unit:convert?"Tonne":unit,normId,converted:convert,selected:!!normId});}setUploadItems(parsed);const projectPatch={...data.project,...(metadata.name?{name:metadata.name}:{}),...(metadata.location?{location:metadata.location}:{}),...(metadata.year?{year:metadata.year}:{})};if(Object.keys(metadata).length)update(s=>{const withProject={...s,project:projectPatch};return metadata.executionMode?applyExecutionMode(withProject,metadata.executionMode):withProject;});};
 const handleUploadFile=async(file:File)=>{if(file.size>10*1024*1024){showNotice("फाइल धेरै ठूलो छ (अधिकतम 10 MB) — File too large (max 10 MB).");return;}try{const bytes=await file.arrayBuffer();const book=XLSX.read(bytes,{type:"array"});if(!book.SheetNames.length){showNotice("No readable worksheets found.");return;}setWorkbook(book);setSourceSheet(book.SheetNames[0]);parseWorkbookSheet(book,book.SheetNames[0],uploadSheet);}catch{showNotice("Unable to read this file. Please select a valid Excel or CSV file.");}};const handleUploadChange=(e:React.ChangeEvent<HTMLInputElement>)=>{const file=e.target.files?.[0];if(file)void handleUploadFile(file);e.currentTarget.value="";};
 const confirmUpload=()=>{const rows=uploadItems.filter(item=>item.selected&&item.normId).map(item=>({id:uid(),normId:item.normId,quantity:item.quantity}));if(!rows.length){showNotice("Select at least one matched BOQ item to import.");return;}update(s=>({...s,rows:uploadSheet===1?{...s.rows,building:[...s.rows.building,...rows]}:{...s.rows,road:[...s.rows.road,...rows]}}));setUploadOpen(false);showNotice(`${rows.length} BOQ items imported`);};
 const patchRow=(sheet:1|2,id:string,patch:Partial<Row>)=>update(s=>({ ...s,rows:sheet===1?{...s.rows,building:s.rows.building.map(r=>r.id===id?{...r,...patch}:r)}:{...s.rows,road:s.rows.road.map(r=>r.id===id?{...r,...patch}:r)} }));
 const deleteRow=(sheet:1|2,id:string)=>update(s=>{const measurements={...s.measurements};delete measurements[id];const crossSections={...s.crossSections};delete crossSections[id];const quotedRates={...s.quotedRates};delete quotedRates[id];return {...s,measurements,crossSections,quotedRates,rows:sheet===1?{...s.rows,building:s.rows.building.filter(r=>r.id!==id)}:{...s.rows,road:s.rows.road.filter(r=>r.id!==id)}};});
  const duplicateRow=(sheet:1|2,id:string)=>update(s=>{const list=sheet===1?s.rows.building:s.rows.road;const idx=list.findIndex(r=>r.id===id);if(idx<0)return s;const copy={...list[idx],id:uid()};const next=[...list.slice(0,idx+1),copy,...list.slice(idx+1)];const measurements={...s.measurements};if(s.measurements[id])measurements[copy.id]=(Array.isArray(s.measurements[id])?s.measurements[id]:[]).map(m=>({...m,id:uid()}));const crossSections={...s.crossSections};if(s.crossSections[id])crossSections[copy.id]={...s.crossSections[id],rows:(Array.isArray(s.crossSections[id].rows)?s.crossSections[id].rows:[]).map(r=>({...r,id:uid()}))};const quotedRates=s.quotedRates[id]!==undefined?{...s.quotedRates,[copy.id]:s.quotedRates[id]}:s.quotedRates;return {...s,measurements,crossSections,quotedRates,rows:sheet===1?{...s.rows,building:next}:{...s.rows,road:next}};});
 /* --- Estimate Sheet (नापी खाता) handlers: measurement totals sync into BOQ quantity --- */
 const syncQty=(s:State,sheet:1|2,rowId:string,measurements:Record<string,MeasureRow[]>):State=>{const rows=measurements[rowId]||[];if(!hasMeasurements(rows))return s;const total=measuredTotal(rows);const patch=(list:Row[])=>list.map(r=>r.id===rowId?{...r,quantity:total}:r);return {...s,rows:sheet===1?{...s.rows,building:patch(s.rows.building)}:{...s.rows,road:patch(s.rows.road)}};};
 const estimateAddItem=(sheet:1|2,normId:string)=>{const id=uid();update(s=>({...s,rows:sheet===1?{...s.rows,building:[...s.rows.building,{id,normId,quantity:0}]}:{...s.rows,road:[...s.rows.road,{id,normId,quantity:0}]}}));showNotice("BOQ item added from Estimate Sheet — नापी खाताबाट BOQ आइटम थपियो");};
 const estimateRemoveItem=(sheet:1|2,rowId:string)=>deleteRow(sheet,rowId);
 const estimateChangeNorm=(sheet:1|2,rowId:string,normId:string)=>patchRow(sheet,rowId,{normId});
 const estimateUpdateRow=(sheet:1|2,rowId:string,mId:string,patch:Partial<MeasureRow>)=>update(s=>{const measurements={...s.measurements,[rowId]:(s.measurements[rowId]||[]).map(m=>m.id===mId?{...m,...patch}:m)};return syncQty({...s,measurements},sheet,rowId,measurements);});
 const estimateAddRow=(sheet:1|2,rowId:string,rebar:boolean)=>update(s=>{const row:MeasureRow={id:uid(),description:"",no:1,length:0,breadth:0,height:0,deduction:false,...(rebar?{rebar:true,dia:12,bars:0,cutLength:0}:{})};const measurements={...s.measurements,[rowId]:[...(s.measurements[rowId]||[]),row]};return syncQty({...s,measurements},sheet,rowId,measurements);});
 const estimateDeleteRow=(sheet:1|2,rowId:string,mId:string)=>update(s=>{const measurements={...s.measurements,[rowId]:(s.measurements[rowId]||[]).filter(m=>m.id!==mId)};return syncQty({...s,measurements},sheet,rowId,measurements);});
 const estimateToggleRebar=(sheet:1|2,rowId:string,mId:string,on:boolean)=>update(s=>{const measurements={...s.measurements,[rowId]:(s.measurements[rowId]||[]).map(m=>m.id===mId?{...m,rebar:on,dia:m.dia||12,bars:m.bars||0,cutLength:m.cutLength||0}:m)};return syncQty({...s,measurements},sheet,rowId,measurements);});
 const estimatePasteRows=(sheet:1|2,rowId:string,pasted:PastedMeasureRow[])=>update(s=>{const fresh:PastedMeasureRow[] = pasted;const newRows:MeasureRow[]=fresh.map(p=>({id:uid(),description:p.description,no:p.no||1,length:p.length,breadth:p.breadth,height:p.height,remarks:p.remarks,deduction:p.deduction}));const measurements={...s.measurements,[rowId]:[...(s.measurements[rowId]||[]),...newRows]};return syncQty({...s,measurements},sheet,rowId,measurements);});
 /* Bridge: EstimateSheet dispatches this event on Ctrl+V when no onPasteRows prop is passed (its usage sits on a giant single-line JSX block). */
 useEffect(()=>{const handler=(e:Event)=>{const d=(e as CustomEvent<{sheet:1|2;rowId:string;rows:PastedMeasureRow[]}>).detail;if(d?.rowId&&d.rows?.length)estimatePasteRows(d.sheet,d.rowId,d.rows);};window.addEventListener("estimate-sheet-paste",handler);return ()=>window.removeEventListener("estimate-sheet-paste",handler);},[]);
 /* Bridge: EstimateSheet "View Rate Analysis" link — jump to Tab 3 and focus that item. */
 useEffect(()=>{const handler=(e:Event)=>{const d=(e as CustomEvent<{rowId:string}>).detail;if(d?.rowId){document.body.dataset.focusRateRow=d.rowId;setTab("resources");}};window.addEventListener("estimate-view-rate-analysis",handler);return ()=>window.removeEventListener("estimate-view-rate-analysis",handler);},[]);
 /* Bridge: EstimateSheet smart picker "Create Custom Item" — create a custom norm + BOQ row. */
 useEffect(()=>{const handler=(e:Event)=>{const d=(e as CustomEvent<{sheet:1|2;query:string}>).detail;const sheet=d?.sheet===2?2:1;const desc=(d?.query||"").trim()||"Custom Item";const normId=`custom-${uid()}`;const rowId=uid();const norm:Norm={id:normId,sheet,desc,unit:"Cum",resources:{skilled_md:0,semiskilled_md:0,unskilled_md:0}};update(s=>({...s,custom:[...s.custom,norm],rows:sheet===1?{...s.rows,building:[...s.rows.building,{id:rowId,normId,quantity:0}]}:{...s.rows,road:[...s.rows.road,{id:rowId,normId,quantity:0}]}}));showNotice("Custom item added — edit its Rate Analysis in Tab 3");};window.addEventListener("estimate-create-custom-item",handler);return ()=>window.removeEventListener("estimate-create-custom-item",handler);},[]);
 /* --- Road Cross-Section (Average End Area) handlers: linked volume syncs into BOQ quantity --- */
 const syncCrossQty=(s:State,sheet:1|2,rowId:string,crossSections:Record<string,CrossSectionData>):State=>{const cs=crossSections[rowId];if(!hasCrossSection(cs))return s;const total=crossSectionLinkedQty(cs);const patch=(list:Row[])=>list.map(r=>r.id===rowId?{...r,quantity:total}:r);return {...s,rows:sheet===1?{...s.rows,building:patch(s.rows.building)}:{...s.rows,road:patch(s.rows.road)}};};
 const estimateCrossSectionChange=(sheet:1|2,rowId:string,cs:CrossSectionData)=>update(s=>{const crossSections={...s.crossSections,[rowId]:cs};return syncCrossQty({...s,crossSections},sheet,rowId,crossSections);});
 const estimateCrossSectionPaste=(sheet:1|2,rowId:string,pasted:PastedCrossSectionRow[])=>update(s=>{const existing=s.crossSections[rowId]||{rows:[],linkTo:"cut" as const};const newRows=pasted.map(p=>({id:uid(),chainage:p.chainage,cutArea:p.cutArea,fillArea:p.fillArea}));const crossSections={...s.crossSections,[rowId]:{...existing,rows:[...(Array.isArray(existing.rows)?existing.rows:[]),...newRows]}};return syncCrossQty({...s,crossSections},sheet,rowId,crossSections);});
 useEffect(()=>{const h1=(e:Event)=>{const d=(e as CustomEvent<{sheet:1|2;rowId:string;data:CrossSectionData}>).detail;if(d?.rowId&&d.data)estimateCrossSectionChange(d.sheet,d.rowId,d.data);};const h2=(e:Event)=>{const d=(e as CustomEvent<{sheet:1|2;rowId:string;rows:PastedCrossSectionRow[]}>).detail;if(d?.rowId&&d.rows?.length)estimateCrossSectionPaste(d.sheet,d.rowId,d.rows);};window.addEventListener("estimate-cross-section-change",h1);window.addEventListener("estimate-cross-section-paste",h2);return ()=>{window.removeEventListener("estimate-cross-section-change",h1);window.removeEventListener("estimate-cross-section-paste",h2);};},[]);
 const estimateItems:EstimateItem[]=[...data.rows.building.map(r=>({rowId:r.id,sheet:1 as const,normId:r.normId,normDesc:normById(r.normId)?.desc||"",unit:normById(r.normId)?.unit||"",quantity:r.quantity,measurements:data.measurements[r.id]||[],crossSection:data.crossSections[r.id],deptRate:normById(r.normId)?unitCost(normById(r.normId)!):0})),...data.rows.road.map(r=>({rowId:r.id,sheet:2 as const,normId:r.normId,normDesc:normById(r.normId)?.desc||"",unit:normById(r.normId)?.unit||"",quantity:r.quantity,measurements:data.measurements[r.id]||[],crossSection:data.crossSections[r.id],deptRate:normById(r.normId)?unitCost(normById(r.normId)!):0}))];
 const flat=[...data.rows.building.map(r=>({...r,sheet:1 as const})),...data.rows.road.map(r=>({...r,sheet:2 as const}))].map(r=>({...r,norm:normById(r.normId)})).filter(r=>r.norm);
 const totals=useMemo(()=>{const m:Record<string,number>={};flat.forEach(r=>Object.entries(r.norm!.resources).forEach(([k,v])=>{const qty=v*r.quantity;if(Number.isFinite(qty)&&qty!==0)m[k]=(m[k]||0)+qty;})); return m;},[data.rows,data.norms,data.custom]);
 const executionMode:ExecutionMode=data.executionMode==="user_committee"?"user_committee":"contract";
 const effectiveVatMode:VatMode=executionMode==="user_committee"?"selective":"full";
 const publicContributionPct=clampPublicContributionPct(data.aoc.publicContributionPct);
 const safe=(n:number)=>Number.isFinite(n)?n:0; const subTotal=safe(flat.reduce((sum,r)=>sum+r.quantity*unitCost(r.norm!,r.id),0)); const labour=safe(Object.entries(totals).filter(([k])=>rateCategoryOf(k)==="labour").reduce((sum,[k,v])=>sum+v*(data.rates[k]||0),0)); const tp=data.fees.tp?labour*.03:0; const overhead=executionMode==="contract"?(subTotal+tp)*.15:0; const localCost=safe(Object.entries(totals).filter(([k])=>!isVatableOf(k)).reduce((sum,[k,v])=>sum+v*(data.rates[k]||0),0)); const vatableCost=safe(subTotal-localCost); const vatBase=effectiveVatMode==="full"?subTotal+tp+overhead:vatableCost+tp+overhead*(subTotal>0?vatableCost/subTotal:0); const vat=data.fees.vat?safe(vatBase*.13):0; const grand=safe(subTotal+tp+overhead+vat);
  const aocLines=groupAoc(flat.map(r=>({desc:r.norm!.desc,sheet:r.sheet,amount:r.quantity*unitCost(r.norm!,r.id)})),subTotal);
   const aocTotals=computeAocTotals({direct:subTotal,tp,overhead,vatBase,vat,aoc:data.aoc,executionMode});
  /* --- Summary of Cost (Grant vs Public Participation) — live in ribbon + Tab 4 --- */
  const summaryOfCost=computeSummaryOfCost({direct:subTotal,contingencyAmount:aocTotals.contingency,contingencyPct:data.aoc.contingencyPct,totalProjectCost:aocTotals.grand,allocatedBudget:activeProject?.allocatedBudget||0,executionMode});
  const patchAoc=(patch:Partial<AocSettings>)=>update(s=>{const aoc={...s.aoc,...patch};if(patch.contingencyPct!==undefined)aoc.contingencyPct=clampContingencyPct(patch.contingencyPct);return {...s,aoc};});
  const patchDetail=(patch:Partial<ProjectDetail>)=>update(s=>({...s,detail:{...normalizeProjectDetail(s.detail),...patch}}));
  /* (summaryOfCost / patchAoc / patchDetail are used by the ribbon + SuiteModules below) */
  /* --- Suite: IPC / Completion derived data --- */
  /* AoC/BoQ descriptions auto-fill with the Norm + Specification bracket
     reference: `${desc} [Norms ${normRefCode || splitNormRef(desc).ref} · Spec: ${dorCode}]`
     (dorCode/nrmId pulled from OFFICIAL_CODE_BY_REF when missing on the norm).
     Idempotent — re-renders/reloads never stack duplicate brackets. Only the
     description text changes; qty × rate calculations are untouched. */
  const deptItems:IpcBoqItem[]=flat.map(r=>{const rate=unitCost(r.norm!,r.id);const desc=withNormSpecBracket(r.norm!.desc,{desc:r.norm!.desc,normRefCode:(r.norm as NormItem).normRefCode,dorCode:r.norm!.dorCode,nrmId:r.norm!.nrmId});return {rowId:r.id,desc,unit:r.norm!.unit,qty:r.quantity,rate,breakdownSources:buildBreakdownSources({rowId:r.id,desc:r.norm!.desc,unit:r.norm!.unit,qty:r.quantity,rate,measurements:data.measurements[r.id],crossSection:data.crossSections[r.id]})};});
  /* Consolidated BOQ (Tabs 4/5/6/7): identical norm + unit + rate lines merge
     into one accumulated row (deductions net in). Tab 2 rows/measurements and
     saved quotedRates/IPC quantities stay keyed by the original row ids —
     consolidation only aggregates them via sourceRowIds. */
  const consolidatedDeptItems:IpcBoqItem[]=consolidateBoqItems(deptItems);
  /* --- Intelligent Technical Specification Generator (Tabs 4/5) ---
     Per consolidated line: the underlying norm's Rate Analysis breakdown
     (manpower/materials/equipment) feeds generateSmartItemDescription.
     Engineer edits persist in workspace_state.customDescriptions keyed by
     smartSpecItemKey, so AoC and BoQ stay synchronized across reloads. */
  const specInputFor=(norm:Norm):SmartSpecInput=>{const {ref,name}=splitSmartNormDesc(norm.desc);const official=OFFICIAL_CODE_BY_REF[ref];const normCode=String((norm as NormItem).normRefCode||norm.dorCode||official?.dorCode||ref||"").trim();const normCategory=String((norm as NormItem).category||(norm as NormItem).authority||"");const resOf=(want:"labour"|"material"|"equipment")=>Object.entries(norm.resources||{}).filter(([k])=>rateCategoryOf(k)===want).map(([k,v])=>({key:k,label:rateLabel(k,language),unit:rateUnit(k),qty:v}));return {normCode,category:normCategory,baseDescription:name||norm.desc,unit:norm.unit,desc:norm.desc,sheet:norm.sheet,manpower:resOf("labour"),materials:resOf("material"),equipment:resOf("equipment")};};
  const specSources:Record<string,SmartSpecInput>={};flat.forEach(r=>{if(r.norm)specSources[r.id]=specInputFor(r.norm);});
  const customDescriptions:Record<string,string>=data.customDescriptions||{};
  const setCustomDescription=(key:string,text:string)=>update(s=>{const next={...(s.customDescriptions||{})};if(text.trim()==="")delete next[key];else next[key]=text;return {...s,customDescriptions:next};});
  /* Bridge for the giant single-line SuiteModules render (same pattern as
     the norm-selector / executionMode stamps): stamp the spec inputs +
     persisted descriptions on <body> and persist edits dispatched by
     SmartSpecCell ("smart-spec-descriptions" events). */
  useEffect(()=>{document.body.dataset.smartSpecInputs=JSON.stringify(specSources);document.body.dataset.customDescriptions=JSON.stringify(customDescriptions);},[JSON.stringify(specSources),JSON.stringify(customDescriptions)]);
  useEffect(()=>{const h=(e:Event)=>{const entries=(e as CustomEvent<{entries?:Record<string,string>}>).detail?.entries;if(!entries||typeof entries!=="object")return;update(s=>{const next={...(s.customDescriptions||{})};Object.entries(entries).forEach(([k,v])=>{if(String(v).trim()==="")delete next[k];else next[k]=String(v);});return {...s,customDescriptions:next};});};window.addEventListener("smart-spec-descriptions",h);return ()=>window.removeEventListener("smart-spec-descriptions",h);},[]);
  const contractCalc=computeContractBoq(consolidatedDeptItems,data.quotedRates,{executionMode,publicContributionPct,vatableShare:subTotal>0?vatableCost/subTotal:1});
  const contractItems:IpcBoqItem[]=contractCalc.items;
  const ipcItems:IpcBoqItem[]=contractItems;
  const vatableShare=subTotal>0?vatableCost/subTotal:1;
  const activeIpcIndex=data.ipcBills.length?Math.min(Math.max(0,data.activeIpcIndex||0),data.ipcBills.length-1):0;
  const ipcCalcs=computeIpcItems(ipcItems,data.ipcBills,activeIpcIndex);
  const ipcSummary=computeIpcSummary({items:ipcCalcs,bills:data.ipcBills,billIndex:activeIpcIndex,vatMode:effectiveVatMode,vatableShare,executionMode,publicContributionPct});
  const completionRows=computeCompletionItems(ipcItems,data.ipcBills);
  const completionTotals=computeCompletionTotals(completionRows);
  const executiveSummary=computeExecutiveSummary({items:ipcItems,bills:data.ipcBills,vatMode:effectiveVatMode,vatableShare,executionMode,publicContributionPct});
  const resourceRows=(cat:RateCategory)=>Object.entries(totals).filter(([k])=>rateCategoryOf(k)===cat).map(([k,v])=>{const resolved=resolveResourceRate(k,data.rates,data.districtRates as unknown);const rate=resolved??0;return {key:k,label:rateLabel(k,language),unit:rateUnit(k),qty:v,rate,amount:v*rate,unmapped:resolved===undefined};});
  /* Tab 3 per-item resources use the row-effective rate (override ?? master)
     via effectiveRate() in the RateAnalysisPanel itemResources mapping. */
  const addIpcBill=()=>update(s=>{const n=s.ipcBills.length+1;const label=n===1?"IPC-1":`IPC-${n}`;const bill=buildIpcBillFromEstimate({id:uid(),label,estimateMeasurements:s.measurements,makeId:uid});const ded=ipcDeductionsForMode(s.executionMode);return {...s,ipcBills:[...s.ipcBills,{...bill,retentionPct:ded.retentionPct,tdsPct:ded.tdsPct}],activeIpcIndex:s.ipcBills.length};});
  const deleteIpcBill=(index:number)=>update(s=>{const ipcBills=s.ipcBills.filter((_,i)=>i!==index);return {...s,ipcBills,activeIpcIndex:Math.max(0,Math.min(s.activeIpcIndex,ipcBills.length-1))};});
  const updateIpcBill=(index:number,patch:Partial<IpcBill>)=>update(s=>({...s,ipcBills:s.ipcBills.map((b,i)=>i===index?{...b,...patch}:b)}));
  const updateIpcQty=(billIndex:number,rowId:string,qty:number)=>update(s=>({...s,ipcBills:s.ipcBills.map((b,i)=>i===billIndex?{...b,quantities:{...b.quantities,[rowId]:qty},measurementMode:{...(b.measurementMode||{}),[rowId]:"lump" as const}}:b)}));
  const syncIpcFromEstimate=(billIndex:number)=>update(s=>{const target=s.ipcBills[billIndex];if(!target)return s;const {bill,added}=syncBillFromEstimate(target,s.measurements,uid);if(added>0)showNotice(`${added} item${added===1?"":"s"} synced from Estimate Sheet — Estimate बाट ${added} आइटम सिंक भयो`);else showNotice("No new Estimate items to sync — सबै आइटम पहिले नै सिंक भइसकेका छन्");return {...s,ipcBills:s.ipcBills.map((b,i)=>i===billIndex?bill:b)};});
  /* Per-item pull: "add" appends only Estimate rows not yet in the IPC
     (edited IPC rows untouched); "replace" re-clones after confirmation. */
  const pullIpcItemFromEstimate=(billIndex:number,rowId:string,mode:"add"|"replace")=>update(s=>{const target=s.ipcBills[billIndex];if(!target)return s;const {bill,added}=pullEstimateRowsIntoBill(target,rowId,s.measurements?.[rowId],uid,mode);if(added>0)showNotice(mode==="replace"?`Estimate rows replaced for this item — इस्टिमेटका नापीहरूले प्रतिस्थापन भयो`:`${added} new Estimate row${added===1?"":"s"} pulled into this IPC — इस्टिमेटबाट ${added} नयाँ नापी तानियो`);else showNotice("No new Estimate rows for this item — यो आइटममा नयाँ इस्टिमेट नापी छैन");return added>0?{...s,ipcBills:s.ipcBills.map((b,i)=>i===billIndex?bill:b)}:s;});
  /* Auto-clone on IPC open: any item whose IPC sub-measurements are still
     empty/uninitialized deep-clones its Estimate rows automatically.
     Runs when the IPC tab is shown or the active bill changes; only
     writes state when something was actually cloned (no render loops). */
  useEffect(()=>{if(tab!=="runningbill"&&tab!=="thekkabill"&&tab!=="ipc"||!data.ipcBills.length)return;const idx=Math.min(Math.max(0,data.activeIpcIndex||0),data.ipcBills.length-1);const target=data.ipcBills[idx];if(!target)return;const {bill,added}=autoCloneMissingIpcRows(target,data.measurements,uid);if(added>0){update(s=>({...s,ipcBills:s.ipcBills.map((b,i)=>i===idx?autoCloneMissingIpcRows(b,s.measurements,uid).bill:b)}));showNotice(`${added} item${added===1?"":"s"} auto-filled from Estimate Sheet — इस्टिमेटबाट स्वतः नापी भरियो`);}/* eslint-disable-next-line react-hooks/exhaustive-deps */},[tab,data.activeIpcIndex,data.ipcBills.length]);
  const updateIpcSubRow=(billIndex:number,rowId:string,mId:string,patch:Partial<MeasureRow>)=>update(s=>({...s,ipcBills:s.ipcBills.map((b,i)=>{if(i!==billIndex)return b;const rows=(b.measurements?.[rowId]||[]).map(m=>m.id===mId?{...m,...patch}:m);const total=measuredTotal(rows);return {...b,measurements:{...(b.measurements||{}),[rowId]:rows},quantities:{...b.quantities,[rowId]:total},measurementMode:{...(b.measurementMode||{}),[rowId]:"rows" as const}};})}));
  const addIpcSubRow=(billIndex:number,rowId:string)=>update(s=>({...s,ipcBills:s.ipcBills.map((b,i)=>i===billIndex?{...b,measurements:{...(b.measurements||{}),[rowId]:[...(b.measurements?.[rowId]||[]),{id:uid(),description:"",no:1,length:0,breadth:0,height:0,deduction:false}]},measurementMode:{...(b.measurementMode||{}),[rowId]:"rows" as const}}:b)}));
  const deleteIpcSubRow=(billIndex:number,rowId:string,mId:string)=>update(s=>({...s,ipcBills:s.ipcBills.map((b,i)=>{if(i!==billIndex)return b;const rows=(b.measurements?.[rowId]||[]).filter(m=>m.id!==mId);return {...b,measurements:{...(b.measurements||{}),[rowId]:rows},quantities:{...b.quantities,[rowId]:measuredTotal(rows)}};})}));
  const printActiveReport=()=>{const map:Record<string,string>={detail:"detail",dashboard:"dashboard",estimate:"estimate",boq:"boq",resources:"resources",aoc:"aoc",contractboq:"contractboq",ipc:"ipc",runningbill:"ipc",thekkabill:"ipc",completion:"completion",summary:"summary",building:"building",road:"road",rates:"rates"};document.body.dataset.printTab=map[tab]||"aoc";try{window.print();}catch{/* print dialog unavailable — ignore */}finally{delete document.body.dataset.printTab;}};
  /* Technical Specification (Bid Document Section VI) — print only that
     document regardless of the active tab. The always-mounted print host
     below renders it so the header Print menu works from any tab. */
  const printTechnicalSpecification=()=>{try{window.dispatchEvent(new Event(TECHSPEC_FLUSH_EVENT));}catch{/* flush unavailable — print current state */}window.setTimeout(()=>{document.body.dataset.printTab="techspec";try{window.print();}catch{/* print dialog unavailable — ignore */}finally{delete document.body.dataset.printTab;}},0);};
  const [techSpecPrintOpen,setTechSpecPrintOpen]=useState(false);
  /* Close the header Technical Specification menu on outside click / Escape. */
  useEffect(()=>{if(!techSpecPrintOpen)return;const onDown=(e:MouseEvent)=>{const host=document.getElementById("techspec-print-menu-host");if(host&&!host.contains(e.target as Node))setTechSpecPrintOpen(false);};const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape")setTechSpecPrintOpen(false);};document.addEventListener("mousedown",onDown);document.addEventListener("keydown",onKey);return ()=>{document.removeEventListener("mousedown",onDown);document.removeEventListener("keydown",onKey);};},[techSpecPrintOpen]);
  const setTechnicalSpecifications=(next:TechnicalSpecifications|null)=>update(s=>({...s,technicalSpecifications:next?normalizeTechnicalSpecifications(next):{}}));
  /* Bridge: TechnicalSpecification (BoQ sub-view + always-mounted print host)
     dispatches TECHSPEC_EVENT when no direct callback is passed. */
  useEffect(()=>{const h=(e:Event)=>{const next=(e as CustomEvent<{next?:TechnicalSpecifications|null}>).detail?.next;setTechnicalSpecifications(next??null);};window.addEventListener(TECHSPEC_EVENT,h);return ()=>window.removeEventListener(TECHSPEC_EVENT,h);},[]);
  /* Stamp Technical Specification inputs on <body> for the print host +
     BoQ sub-view (same bridge pattern as smartSpecInputs). */
  useEffect(()=>{document.body.dataset.technicalSpecifications=JSON.stringify(data.technicalSpecifications||{});document.body.dataset.techspecProject=JSON.stringify({projectName:data.project.name,projectCode:activeProject?.projectCode||"",wardLocation:activeProject?.wardLocation||data.project.location||"",fiscalYear:data.project.year,municipalityNameNp:municipalityProfile.nameNp,municipalityNameEn:municipalityProfile.nameEn});document.body.dataset.techspecSignatures=JSON.stringify({directory:staffDirectory,workflow:normalizeWorkflow(data.workflow),signatures:data.signatures});},[data.technicalSpecifications,data.project.name,data.project.location,data.project.year,activeProject?.projectCode,activeProject?.wardLocation,municipalityProfile.nameNp,municipalityProfile.nameEn,staffDirectory,data.workflow,data.signatures]);
  /* Clear the print-tab marker after each print so a stale value never leaks into the next print. */
  useEffect(()=>{const clear=()=>{delete document.body.dataset.printTab;delete document.body.dataset.bundlePrint;setBundleSections([]);};window.addEventListener("afterprint",clear);return ()=>window.removeEventListener("afterprint",clear);},[]);
  /* --- Print Full Estimate Package (Bid Book Bundle) ---
     The bundle root (#full-estimate-bundle-print) is rendered ONLY while
     bundleSections is non-empty. Confirming the selector stamps
     body[data-bundle-print="1"] (hiding the normal single-tab UI in
     @media print), then prints; window.onafterprint above restores the
     normal view immediately. Read-only: workspace_state and
     master_settings are never touched. */
  const printFullBundle=(sections:BundleSectionId[])=>{
    if(!sections.length)return;
    setBundleOpen(false);
    setBundleSections(sections);
    /* Neutralize the single-tab print marker so no stale tab panel can
       resurrect during the bundle print (bundle CSS also guards this). */
    delete document.body.dataset.printTab;
    document.body.dataset.bundlePrint="1";
    /* Wait for React to commit the bundle DOM before opening the dialog. */
    window.setTimeout(()=>{try{window.print();}catch{/* print dialog unavailable — ignore */}},250);
  };
  /* Browser Ctrl+P / menu Print (no button click): stamp the active tab onto
     <body data-print-tab> in beforeprint so @media print shows the right
     module instead of a blank page. Mirrors printActiveReport's map. */
  useEffect(()=>{const stamp=()=>{if(document.body.dataset.bundlePrint==="1")return;if(document.body.dataset.printTab==="techspec")return;const map:Record<string,string>={detail:"detail",dashboard:"dashboard",estimate:"estimate",boq:"boq",resources:"resources",aoc:"aoc",contractboq:"contractboq",ipc:"ipc",runningbill:"ipc",thekkabill:"ipc",completion:"completion",summary:"summary",building:"building",road:"road",rates:"rates"};document.body.dataset.printTab=map[tab]||"aoc";};window.addEventListener("beforeprint",stamp);return ()=>window.removeEventListener("beforeprint",stamp);},[tab]);
  const SuiteModules=()=>{if(tab==="detail")return <div className="suite-panel print-area" data-print-area="detail"><OfficialLetterhead letterhead={data.letterhead}/><div className="panel-heading"><div><div className="section-eyebrow">{executionMode==="user_committee"?"१. योजना विवरण":"1. PROJECT DETAIL"}</div><h2>{executionMode==="user_committee"?"योजना विवरण":"Project Detail"}</h2><p>{executionMode==="user_committee"?"बजेट, स्थान, उपभोक्ता समिति, मितिहरू र प्रगति फोटोहरू।":"Budget, location, contractor, dates and progress photos."}</p></div></div><ProjectDetailPanel detail={normalizeProjectDetail(data.detail)} onChange={patchDetail} allocatedBudget={activeProject?.allocatedBudget||0} onBudgetChange={v=>updatePortfolioProject(activeProject!.id,{allocatedBudget:v})} wardLocation={activeProject?.wardLocation||data.project.location||""} onWardChange={v=>{updatePortfolioProject(activeProject!.id,{wardLocation:v});update(s=>({...s,project:{...s.project,location:v}}));}} totalWards={normalizeTotalWards(data.totalWards)} municipality={municipalityProfile} precision={precision} language={language} onNotify={showNotice} contingencyPct={data.aoc.contingencyPct} onContingencyChange={pct=>patchAoc({contingencyPct:pct})} summary={summaryOfCost} projectId={activeProject?.id} executionMode={executionMode}/></div>;if(tab==="dashboard")return <ProjectWorkspaceDashboard projectName={data.project.name} projectCode={activeProject?.projectCode||""} fiscalYear={data.project.year} wardLocation={activeProject?.wardLocation||data.project.location||""} totalWards={normalizeTotalWards(globalData.totalWards)} executionMode={executionMode} workflowStatus={workflowStatusOf(splitState(data).workspaceState)} allocatedBudget={activeProject?.allocatedBudget||0} items={ipcItems} bills={data.ipcBills} agreementGrandTotal={contractCalc.grandTotal} directSubtotal={contractCalc.subtotal} vatMode={effectiveVatMode} vatableShare={vatableShare} precision={precision} language={language} publicContributionPct={publicContributionPct} signatures={data.signatures} onGoTab={setTab}/>;if(tab==="boq")return <BoqRates items={deptItems} precision={precision} onOpenUpload={()=>openUpload()} executionMode={executionMode}/>;if(tab==="resources")return <RateAnalysisPanel items={deptItems} itemResources={flat.map(r=>({rowId:r.id,desc:r.norm!.desc,unit:r.norm!.unit,qty:r.quantity,rate:unitCost(r.norm!,r.id),nrmId:r.norm!.nrmId,dorCode:r.norm!.dorCode,resources:Object.entries(r.norm!.resources).map(([k,v])=>({key:k,label:rateLabel(k,language),unit:rateUnit(k),qty:v*r.quantity,rate:effectiveRate(r.id,k),amount:v*r.quantity*effectiveRate(r.id,k)}))}))} materials={resourceRows("material")} labour={resourceRows("labour")} equipment={resourceRows("equipment")} precision={precision} language={language} executionMode={executionMode} rates={data.rates} rateOverrides={data.rateOverrides||{}} onRateOverride={setRateOverride} onClearRateOverrides={clearRateOverrides} isAdmin={isAdmin} summaryRows={norms.map(n=>{const {ref,name}=splitNormDescription(n.desc);const official=OFFICIAL_CODE_BY_REF[ref];return {nrmId:n.nrmId||official?.nrmId||"",code:n.dorCode||official?.dorCode||"",name,nameNe:n.nameNe||official?.nameNe,unit:n.unit,computedRate:unitCost(n),ucRate:n.ucRate??official?.ucRate,contractorRate:n.contractorRate??official?.contractorRate,verified:!!(n.nrmId||official?.nrmId)};})} staffDirectory={staffDirectory} workflow={normalizeWorkflow(data.workflow)} signatures={data.signatures} letterhead={data.letterhead} municipality={municipalityProfile} fiscalYear={data.project.year} onOpenDorCalculator={()=>setDorOpen(true)}/>;if(tab==="aoc")return <CostEstimatePanel items={contractCalc.items.map(it=>({rowId:it.rowId,desc:it.desc,unit:it.unit,qty:it.qty,rate:it.deptRate,quotedRate:it.rate,amount:it.qty*it.deptRate,breakdownSources:it.breakdownSources}))} totals={aocTotals} aoc={data.aoc} onChange={patchAoc} vatMode={effectiveVatMode} amountWordsEn={amountInWords(aocTotals.grand)} amountWordsNe={amountInWordsNe(aocTotals.grand)} precision={precision} executionMode={executionMode} allocatedBudget={activeProject?.allocatedBudget||0} language={language} staffDirectory={staffDirectory} workflow={normalizeWorkflow(data.workflow)} signatures={data.signatures} letterhead={data.letterhead} onGenerateMaterialEstimate={()=>setTab("resources")} onPrintReport={printActiveReport}/>;if(tab==="contractboq")return <ContractBoq deptItems={contractCalc.items} quotedRates={data.quotedRates} onChangeQuotedRates={rates=>update(s=>({...s,quotedRates:rates}))} completion={data.completion} onChangeCompletion={patch=>update(s=>({...s,completion:{...s.completion,...patch}}))} precision={precision} amountWords={n=>amountWords(n,language)} executionMode={executionMode} publicContributionPct={publicContributionPct} vatableShare={vatableShare} letterhead={data.letterhead} municipality={municipalityProfile}/>;if(tab==="ipc"||tab==="runningbill"||tab==="thekkabill")return <RunningBill items={ipcItems} bills={data.ipcBills} activeIndex={activeIpcIndex} onSelectBill={i=>update(s=>({...s,activeIpcIndex:i}))} onAddBill={addIpcBill} onDeleteBill={deleteIpcBill} onUpdateBill={updateIpcBill} onUpdateQty={updateIpcQty} onUpdateSubRow={updateIpcSubRow} onAddSubRow={addIpcSubRow} onDeleteSubRow={deleteIpcSubRow} onSyncFromEstimate={syncIpcFromEstimate} estimateMeasurements={data.measurements} onPullItemFromEstimate={pullIpcItemFromEstimate} initialSubView={tab==="thekkabill"?"summary":tab==="runningbill"?"measure":undefined} onNavigateTab={setTab} vatMode={effectiveVatMode} vatableShare={vatableShare} precision={precision} amountWords={n=>amountWords(n,language)} executionMode={executionMode} publicContributionPct={publicContributionPct} onChangePublicContributionPct={setPublicContributionPct} totalWards={normalizeTotalWards(globalData.totalWards)} printHeader={{officeName:data.project.officeName||municipalityProfile.nameEn,projectName:data.project.name,location:data.project.location,fiscalYear:data.project.year,completion:data.completion,letterhead:data.letterhead,municipality:municipalityProfile}} staffDirectory={staffDirectory} workflow={normalizeWorkflow(data.workflow)}/>;if(tab==="completion")return <CompletionSheet items={ipcItems} bills={data.ipcBills} completion={data.completion} onChangeCompletion={patch=>update(s=>({...s,completion:{...s.completion,...patch}}))} finalBill={data.finalBill} onChangeFinalBill={patch=>update(s=>({...s,finalBill:{...s.finalBill,...patch}}))} vatMode={effectiveVatMode} vatableShare={vatableShare} precision={precision} amountWords={n=>amountWords(n,language)} executionMode={executionMode} publicContributionPct={publicContributionPct} totalWards={normalizeTotalWards(globalData.totalWards)} staffDirectory={staffDirectory} workflow={normalizeWorkflow(data.workflow)} signatures={data.signatures} photos={normalizeProjectDetail(data.detail).photos} printHeader={{officeName:data.project.officeName||municipalityProfile.nameEn,officeAddress:data.project.officeAddress||municipalityProfile.address,projectName:data.project.name,location:data.project.location,fiscalYear:data.project.year,letterhead:data.letterhead,municipality:municipalityProfile}}/>;return null;};
  /* Inject selector props into the RateAnalysisPanel rendered by SuiteModules
     (its usage sits on a giant single-line JSX block). The panel's own
     "Select Norm" button stamps the target row on <body> and dispatches
     this event; the selector then applies to that row. */
  useEffect(()=>{
    if(tab!=="resources"){const d=document.getElementById("rate-selector-host") as any;if(d?.__root)d.__root.render(null);return;}
    const host=document.querySelector(".content-area");
    if(!host)return;
    let div=document.getElementById("rate-selector-host") as HTMLDivElement|null;
    if(!div){div=document.createElement("div");div.id="rate-selector-host";host.prepend(div);}
    const root=(div as any).__root||((div as any).__root=createRoot(div));
    root.render(<RateAnalysisNormSelector open={selectorOpen} onClose={()=>setSelectorOpen(false)} norms={selectorNorms} rates={data.rates} resourceLabel={(key:string)=>rateLabel(key,language)} resourceCategory={(key:string)=>rateCategoryOf(key)} precision={precision} executionMode={executionMode} isAdmin={isAdmin} isDraft={normalizeWorkflow(data.workflow).status==="Draft (Sub-Engineer)"} dorEquipmentInputs={normalizeDistrictEquipmentInputs(data.dorEquipmentInputs)} onSaveDorEquipmentInputs={saveDorEquipmentInputs} onApplyToMasterRates={rates=>{if(!isAdmin){showNotice(MASTER_LOCK_TOOLTIP);return;}update(s=>({...s,rates:{...s.rates,...rates},customRates:s.customRates.map(r=>rates[r.key]!==undefined?{...r,rate:rates[r.key]}:r)}));showNotice(language==="ne"?"DoR दरहरू मास्टर रेटमा लागू भयो":"DoR equipment rates applied to Master Rates");}} onSelectNorm={norm=>{const rowId=document.body.dataset.focusRateRow||"";if(rowId)handleSelectorChangeNorm(rowId,norm.id);}} onApplyEquipment={(norm,totalHourlyRate)=>{const rowId=document.body.dataset.focusRateRow||"";if(rowId)handleSelectorApplyEquipment(rowId,norm,totalHourlyRate);}} pendingNormIds={myPendingNormIds} canPropose={currentRole==="subeng"} onProposeNorm={()=>{setSettingsOpen(true);}}/>);
  },[tab,selectorOpen,selectorNorms,myPendingNormIds,currentRole,norms,data.rates,data.dorEquipmentInputs,executionMode,isAdmin,language,precision,data.workflow]);
  useEffect(()=>{const h=(e:Event)=>{const rowId=(e as CustomEvent<{rowId:string}>).detail?.rowId;if(rowId){document.body.dataset.focusRateRow=rowId;setSelectorOpen(true);}};window.addEventListener("rate-analysis-open-selector",h);return ()=>window.removeEventListener("rate-analysis-open-selector",h);},[]);
  /* Stamp executionMode on <body> so NormsManager (rendered on a giant
     single-line JSX block) can read it as a fallback when the prop is
     not passed inline. The prop is also passed directly where possible. */
  useEffect(()=>{document.body.dataset.executionMode=executionMode;document.body.dataset.isAdmin=isAdmin?"1":"0";},[executionMode,isAdmin]);
  /* Stamp AOC Provisional Sum on <body> so CompletionSheet (rendered on a
     giant single-line JSX block) can read it as the VO totals default
     without editing that line. Explicit VO override still wins. */
  useEffect(()=>{document.body.dataset.aocProvisionalSum=String(Number(data.aoc?.provisionalSum)||0);},[data.aoc?.provisionalSum]);
  useEffect(()=>{const h=(e:Event)=>{const t=e.target as HTMLElement;const btn=t.closest("button");if(btn&&/Print report|Print \/ PDF/.test(btn.textContent||"")){e.preventDefault();e.stopPropagation();printActiveReport();}};document.addEventListener("click",h,true);return ()=>document.removeEventListener("click",h,true);},[tab]);
  /* --- DWRI/DOR/DUDBC selector bridges (RateAnalysisPanel → workspace) --- */
  const handleSelectorChangeNorm=(rowId:string,normId:string)=>{const sheet=data.rows.building.some(r=>r.id===rowId)?1:2;patchRow(sheet,rowId,{normId});showNotice(language==="ne"?"नर्म्स परिवर्तन भयो":"Norm changed");};
  const handleSelectorApplyEquipment=(rowId:string,norm:DorEquipmentNorm,totalHourlyRate:number)=>{const key=`dor_${norm.sn}_hr`;const label=language==="ne"?norm.equipmentNp:norm.equipment;update(s=>{const exists=s.customRates.some(r=>r.key===key);const customRates=exists?s.customRates.map(r=>r.key===key?{...r,rate:totalHourlyRate}:r):[...s.customRates,{key,category:"equipment" as const,name_ne:norm.equipmentNp,name_en:norm.equipment,unit:"Hour",rate:totalHourlyRate,isDefault:false,isVatable:true}];const rates={...s.rates,[key]:totalHourlyRate};const removedRateKeys=s.removedRateKeys.filter(k=>k!==key);const targetNormId=([...s.rows.building,...s.rows.road].find(r=>r.id===rowId)?.normId||"");const patchNorm=(n:Norm)=>{if(!targetNormId||n.id!==targetNormId)return n;return {...n,resources:{...n.resources,[key]:(n.resources[key]||0)+1}};};return {...s,rates,customRates,removedRateKeys,norms:s.norms.map(patchNorm),custom:s.custom.map(patchNorm)};});showNotice(language==="ne"?`${label} दर विश्लेषणमा थपियो`:`${label} added to Rate Analysis`);};
  const backupInputRef=useRef<HTMLInputElement>(null);
  /* --- Freeze-overlay body scroll lock: while any modal is open the
     window is locked (html overflow hidden) but the page column keeps
     scrolling — wheel/touch/keyboard gestures over the transparent
     backdrop are forwarded to it (see bodyScrollLock.ts). The hook
     cleanup releases the lock on close/unmount so scroll can never
     stay frozen after the overlay is gone. The mobile project-sidebar
     drawer is included so its scrim also scrolls the page through. --- */
  const anyModalOpen=loginOpen||usersOpen||settingsOpen||newProjectOpen||uploadOpen||!!paste||customOpen||addRateOpen||!!restorePending||!!adminResetTarget||dorOpen||selectorOpen||bundleOpen||sidebarMobileOpen;
  useBodyScrollLock(anyModalOpen);
  /* --- Keyboard shortcuts: Ctrl+P print active report · Ctrl+S export Excel · Esc closes modals --- */
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{
      const mod=e.ctrlKey||e.metaKey;
      if(mod&&(e.key==="p"||e.key==="P")){e.preventDefault();printActiveReport();return;}
      if(mod&&(e.key==="s"||e.key==="S")){e.preventDefault();exportExcel();return;}
      if(e.key==="Escape"){
        /* Do NOT call setBodyOverflow(false) here: flipping the modal
           state below releases the reference-counted lock exactly once
           via the useBodyScrollLock cleanup. A manual decrement would
           unlock the page while an outer overlay is still open. */
        if(loginOpen){closeLoginModal();return;}
        if(usersOpen){setUsersOpen(false);return;}
        if(settingsOpen){setSettingsOpen(false);return;}
        if(newProjectOpen){setNewProjectOpen(false);return;}
        if(uploadOpen){setUploadOpen(false);return;}
        if(paste){setPaste(null);return;}
        if(customOpen){setCustomOpen(false);return;}
        if(addRateOpen){setAddRateOpen(false);return;}
        if(restorePending){setRestorePending(null);return;}
        if(bundleOpen){setBundleOpen(false);return;}
      }
    };
    window.addEventListener("keydown",onKey);
    return ()=>window.removeEventListener("keydown",onKey);
  },[tab,loginOpen,usersOpen,settingsOpen,newProjectOpen,uploadOpen,paste,customOpen,addRateOpen,restorePending,data,portfolio]);
  useEffect(()=>{if(!activeProject)return;const host=document.querySelector(".content-area");if(!host)return;let div=document.getElementById("suite-modules-host") as HTMLDivElement|null;if(!div){div=document.createElement("div");div.id="suite-modules-host";host.prepend(div);}const root=(div as any).__root||((div as any).__root=createRoot(div));root.render(<SuiteModules/>);},[tab,data.ipcBills,data.completion,data.aoc,data.rows,data.rates,effectiveVatMode,language,precision,data.customRates,data.vatOverrides,data.fees,data.quotedRates,data.finalBill,data.executionMode,data.projects,data.project,data.detail,data.norms,data.custom,data.workflow,data.signatures,data.measurements,data.crossSections,data.totalWards,staffDirectory,activeProject]);
  /* Sticky Project Ribbon (ProjectRibbon) is rendered inline in the
     workspace JSX below — the single consolidated Project Context bar:
     Back · Name · ID · Mode · Allocated Budget (inline ✏️ edit) ·
     Total Estimated Cost (final Grand Total) · Budget Status pill ·
     live UCP% (Summary of Cost, UC mode only) · language locked by mode.
     The former duplicate upper BudgetBar row was removed so there is one
     consistent post-VAT budget figure everywhere. */
  /* Bridge: read-only Execution Mode badge in the Project Header (mode is set on the Dashboard only) */
  useEffect(()=>{if(!activeProject)return;const host=document.querySelector(".content-area");if(!host)return;let div=document.getElementById("exec-mode-host") as HTMLDivElement|null;if(!div){div=document.createElement("div");div.id="exec-mode-host";host.prepend(div);}const root=(div as any).__root||((div as any).__root=createRoot(div));const isUC=executionMode==="user_committee";const modeLabel=isUC?EXECUTION_MODE_LABELS.user_committee.ne:EXECUTION_MODE_LABELS.contract.en;root.render(<div className="exec-mode-header print:hidden"><div className="exec-mode-header-title">{isUC?<Users size={18}/>:<FileSignature size={18}/>}<div>{isUC?"कार्यान्वयन विधि":"Execution Mode"}<small>{isUC?"उपभोक्ता समिति — ओभरहेड ०% · छनौट VAT · जनसहभागिता · धरौटी/TDS ०%":"Contract — Overhead 15% · Full VAT · Retention 5% · TDS 1.5%"}</small></div></div><span className={`exec-mode-badge exec-mode-header-badge ${isUC?"exec-mode-uc":"exec-mode-contract"}`}>{isUC?"मोड: ":"Mode: "}{modeLabel}</span><p className="exec-mode-note">{isUC?<><b>उपभोक्ता समिति नियम:</b> निर्माण व्यवसायी ओभरहेड ०% · खरिद गरिएका सामग्रीमा मात्र १३% VAT (छनौट) · जनसहभागिता {fmt(publicContributionPct)}% लागत सारांश र बिलबाट कट्टी · धरौटी ०% · TDS ०%।</>:<><b>Contract Rules:</b> Contractor Overhead 15% on Direct Cost + T&P · VAT 13% on the full total (Full) · Contractor Quoted Rates · Retention 5% · TDS 1.5%.</>}</p><p className="exec-mode-note">{isUC?"मोड परियोजना सूची ड्यासबोर्डबाट मात्र परिवर्तन हुन्छ — सूचीमा फर्कनुहोस्।":"Mode is set once on the Project List Dashboard — go back to the list to change it."}</p></div>);},[executionMode,publicContributionPct,precision,activeProject]);
  /* Always-mounted Technical Specification print host: renders the Bid
     Document Section VI inside .content-area so the Top Header "Print
     Technical Specification" works from ANY tab. Screen-hidden; shown
     only when body[data-print-tab="techspec"] (see TechSpec.css). */
  useEffect(()=>{if(!activeProject)return;const host=document.querySelector(".content-area");if(!host)return;let div=document.getElementById("techspec-print-host") as HTMLDivElement|null;if(!div){div=document.createElement("div");div.id="techspec-print-host";host.appendChild(div);}const root=(div as any).__root||((div as any).__root=createRoot(div));root.render(<div className="techspec-print-host-screen"><TechnicalSpecification items={consolidatedDeptItems} specInputs={specSources} executionMode={executionMode} technicalSpecifications={data.technicalSpecifications} onChangeTechnicalSpecifications={setTechnicalSpecifications} projectName={data.project.name} projectCode={activeProject?.projectCode||""} wardLocation={activeProject?.wardLocation||data.project.location||""} fiscalYear={data.project.year} municipality={municipalityProfile} letterhead={data.letterhead} staffDirectory={staffDirectory} workflow={normalizeWorkflow(data.workflow)} signatures={data.signatures} onPrint={printTechnicalSpecification}/></div>);},[activeProject?.id,consolidatedDeptItems,specSources,executionMode,data.technicalSpecifications,data.project.name,data.project.location,data.project.year,data.letterhead,staffDirectory,data.workflow,data.signatures,municipalityProfile]);
  /* Top Header Print menu: "Print Technical Specification" entry injected
     next to the existing Print report button (same host pattern). */
  useEffect(()=>{if(!activeProject)return;const host=document.querySelector(".top-actions");if(!host)return;let wrap=document.getElementById("techspec-print-menu-host") as HTMLDivElement|null;if(!wrap){wrap=document.createElement("div");wrap.id="techspec-print-menu-host";wrap.className="techspec-print-menu-wrap print:hidden";const printBtn=Array.from(host.querySelectorAll("button")).find(b=>/Print report/.test(b.textContent||""));if(printBtn&&printBtn.parentElement===host)host.insertBefore(wrap,printBtn.nextSibling);else host.appendChild(wrap);}const root=(wrap as any).__root||((wrap as any).__root=createRoot(wrap));const isUC=executionMode==="user_committee";root.render(<><button type="button" className="btn btn-outline" onClick={()=>setTechSpecPrintOpen(v=>!v)} title={isUC?"प्राविधिक स्पेसिफिकेसन प्रिन्ट विकल्पहरू":"Technical Specification print options"}><Printer size={15}/> {isUC?"प्राविधिक स्पेसिफिकेसन":"Technical Specification"}</button>{techSpecPrintOpen&&<div className="techspec-print-menu" role="menu"><button type="button" role="menuitem" onClick={()=>{setTechSpecPrintOpen(false);printTechnicalSpecification();}}><Printer size={14}/> {isUC?"प्राविधिक स्पेसिफिकेसन प्रिन्ट गर्नुहोस्":"Print Technical Specification"}</button><button type="button" role="menuitem" onClick={()=>{setTechSpecPrintOpen(false);document.body.dataset.openTechspec="1";setTab("boq");}}><BookOpen size={14}/> {isUC?"BOQ मा हेर्नुहोस् / सम्पादन गर्नुहोस्":"View / Edit in BoQ (Tab 5)"}</button></div>}</>);},[activeProject?.id,executionMode,techSpecPrintOpen,tab]);
  /* Top Header "Export Linked Excel" button: injected next to the existing
     Export Excel button (same host pattern as the TechSpec print menu) so
     the giant single-line workspace JSX stays untouched. The injected
     button calls the same exportExcel() handler (Ctrl+S still works) and
     the original flat-export button is hidden so only the upgraded
     linked-workbook action remains visible. */
  useEffect(()=>{if(!activeProject)return;const host=document.querySelector(".top-actions");if(!host)return;let wrap=document.getElementById("linked-excel-host") as HTMLDivElement|null;if(!wrap){wrap=document.createElement("div");wrap.id="linked-excel-host";wrap.className="linked-excel-wrap print:hidden";const excelBtn=Array.from(host.querySelectorAll("button")).find(b=>/Export Excel/.test(b.textContent||""));if(excelBtn&&excelBtn.parentElement===host){excelBtn.style.display="none";host.insertBefore(wrap,excelBtn.nextSibling);}else host.appendChild(wrap);}const root=(wrap as any).__root||((wrap as any).__root=createRoot(wrap));const isUC=executionMode==="user_committee";root.render(<button type="button" className="btn btn-outline" onClick={()=>exportExcel()} title={isUC?"लिङ्क गरिएको बहु-पाना एक्सेल वर्कबुक (Summary · District_Rates · Rate_Analysis · Quantity_Estimate · AoC · BoQ) डाउनलोड गर्नुहोस्":"Download the linked multi-sheet Excel workbook (Summary · District_Rates · Rate_Analysis · Quantity_Estimate · AoC · BoQ)"}><FileSpreadsheet size={15}/> {isUC?"लिङ्क गरिएको एक्सेल निर्यात":"Export Linked Excel"}</button>);},[activeProject?.id,executionMode,language,data.project,data.rows,data.rates,data.norms,data.custom,data.measurements,data.crossSections,data.aoc,data.quotedRates,data.customDescriptions,data.rateOverrides,data.fees,data.signatures,data.letterhead,activeProject?.allocatedBudget,activeProject?.projectCode,rateRegistry,specSources]);
  /* Freeze Panes: the topbar and project ribbon/tabs
     all live inside ONE .sticky-header-stack (Portfolio.css) — a single
     sticky block at top:0 with static, solid-white inner bars. No JS
     measurement or CSS-var offsets: nothing to lag or mismatch while
     scrolling. Table headers intentionally pin at top:0 inside their
     own .table-wrap scroll container (see Portfolio.css) — they must
     never use a freeze offset, which shoved the thead down over the
     first body rows. */
 const ratesEdit=(key:string,value:string)=>{if(!isAdmin)return;const parsed=Number(String(value).replace(/,/g,""));const rateValue=Number.isFinite(parsed)?parsed:0;update(s=>({...s,rates:{...s.rates,[key]:rateValue},customRates:s.customRates.map(r=>r.key===key?{...r,rate:rateValue}:r)}));};
 const addCustomRate=()=>{if(!isAdmin){showNotice(MASTER_LOCK_TOOLTIP);return;}const nameNe=rateForm.name_ne.trim();if(!nameNe){showNotice("नेपाली नाम आवश्यक छ (Nepali name is required)");return;}const nameEn=rateForm.name_en.trim()||nameNe;const parsedRate=Number(String(rateForm.rate).replace(/,/g,""));const rateValue=Number.isFinite(parsedRate)?parsedRate:0;const existing=new Set([...Object.keys(defaultRates),...data.customRates.map(r=>r.key)]);const key=slugifyRateKey(nameEn,nameNe,existing);const item:RateItem={key,category:rateForm.category,name_ne:nameNe,name_en:nameEn,unit:rateForm.unit.trim()||"No",rate:rateValue,isDefault:false,isVatable:rateForm.isVatable};update(s=>({...s,customRates:[...s.customRates,item],rates:{...s.rates,[key]:rateValue},removedRateKeys:s.removedRateKeys.filter(k=>k!==key)}));setAddRateOpen(false);setRateForm({category:"material",name_ne:"",name_en:"",unit:"No",rate:"",isVatable:true});setRateFilter("all");showNotice(`नयाँ दररेट थपियो: ${nameNe} (New rate added)`);};
 const deleteRate=(key:string)=>{if(!isAdmin){showNotice(MASTER_LOCK_TOOLTIP);return;}const item=rateByKey[key];const inUse=flat.some(r=>r.norm&&r.norm.resources[key]!==undefined);const label=item?rateLabel(key,language):key;if(inUse){if(!confirm(`यो दररेट हालको BOQ मा प्रयोग भइरहेको छ। के तपाईं साँच्चै हटाउन चाहनुहुन्छ? "${label}"`))return;}else if(!confirm(`"${label}" हटाउनुहोस्? (Delete this rate?)`))return;update(s=>{const rates={...s.rates};delete rates[key];const strip=(n:Norm)=>{if(n.resources[key]===undefined)return n;const resources={...n.resources};delete resources[key];return {...n,resources};};return {...s,rates,customRates:s.customRates.filter(r=>r.key!==key),removedRateKeys:item&&item.isDefault?[...s.removedRateKeys,key]:s.removedRateKeys,norms:s.norms.map(strip),custom:s.custom.map(strip)};});showNotice(`दररेट हटाइयो: ${label} (Rate deleted)`);};
 const resetRates=()=>{if(!isAdmin){showNotice(MASTER_LOCK_TOOLTIP);return;}if(!confirm("पुरानो दररेट कायम गर्नुहोस्? सबै दररेटहरू "+municipalityProfile.nameEn+" F/Y "+municipalityProfile.fiscalYear+" मूल दररेटमा फर्कनेछन् र थपिएका दररेटहरू हटाइनेछन्। (Reset all rates to original "+municipalityProfile.nameEn+" F/Y "+municipalityProfile.fiscalYear+" defaults? Custom rates will be removed.)"))return;update(s=>({...s,rates:{...defaultRates},customRates:[],removedRateKeys:[],vatOverrides:{}}));showNotice("पुरानो दररेट कायम गरियो (Default rates restored)");};
 /* showNotice is a hoisted function declaration (not a const arrow) so it is
    initialized before every handler/effect above that references it — a
    const here would be in the TDZ for any earlier render-time call. */
 function showNotice(text:string){setNotice(text);window.setTimeout(()=>setNotice(""),2600);}
 const loadSample=()=>update(s=>{const b1={id:uid(),normId:"7",quantity:18};const b2={id:uid(),normId:"13",quantity:.75};const b3={id:uid(),normId:"23",quantity:12};const r1={id:uid(),normId:"44",quantity:85};const r2={id:uid(),normId:"50",quantity:20};const r3={id:uid(),normId:"55",quantity:36};const measurements:Record<string,MeasureRow[]>={[b1.id]:[{id:uid(),description:"Grid A-1 to A-4 Footing",no:4,length:1.5,breadth:1.5,height:2,deduction:false},{id:uid(),description:"Grid B-1 to B-4 Footing",no:4,length:1.5,breadth:1.5,height:2,deduction:false}], [b2.id]:[{id:uid(),description:"Column C1–C4 bars (Ø12mm)",no:0,length:0,breadth:0,height:0,deduction:false,rebar:true,dia:12,bars:48,cutLength:3.2}], [r1.id]:[{id:uid(),description:"Left Side Retaining Wall",no:1,length:25,breadth:1,height:1.5,deduction:false},{id:uid(),description:"Right Side Retaining Wall",no:1,length:25,breadth:1,height:1.5,deduction:false},{id:uid(),description:"Less: drain opening",no:1,length:2,breadth:1,height:1.5,deduction:true}]};const crossSections:Record<string,CrossSectionData>={[r2.id]:{linkTo:"cut",rows:[{id:uid(),chainage:0,cutArea:2.4,fillArea:0},{id:uid(),chainage:20,cutArea:3.1,fillArea:0.4},{id:uid(),chainage:40,cutArea:2.8,fillArea:0.9},{id:uid(),chainage:60,cutArea:1.9,fillArea:1.6},{id:uid(),chainage:80,cutArea:2.2,fillArea:1.1},{id:uid(),chainage:100,cutArea:1.5,fillArea:0.6}]}};return {...s,rows:{building:[b1,b2,b3],road:[r1,r2,r3]},measurements,crossSections};});
 /* --- Project Backup & Restore (.json): full backup, single-project share, merge-safe restore --- */
 const downloadBackup=()=>{
   downloadJson(buildFullBackup(portfolio),fullBackupFileName(new Date(),municipalitySlug(municipalityProfile)));
   showNotice(`ब्याकअप डाउनलोड भयो: ${portfolio.projectsList.length} योजना (Backup downloaded — ${portfolio.projectsList.length} projects)`);
 };
 const shareProjectById=(id:string)=>{
   const rec=id==="__active__"?activeProject:portfolio.projectsList.find(p=>p.id===id);
   if(!rec){showNotice("योजना भेटिएन (Project not found)");return;}
   downloadJson(buildSingleProjectFile(rec,portfolio.globalData),singleProjectFileName(rec));
   showNotice(`साझा फाइल डाउनलोड भयो: ${rec.projectName} (Project file downloaded)`);
 };
 const restoreBackup=(file:File)=>{
   if(file.size>25*1024*1024){showNotice("Backup file too large (max 25 MB) — ब्याकअप फाइल धेरै ठूलो छ (अधिकतम 25 MB)");return;}
   const reader=new FileReader();
   reader.onload=()=>{
     try{
       const parsed=parseBackupText(String(reader.result||""));
       if(!parsed){showNotice("Invalid backup file — अमान्य ब्याकअप फाइल");return;}
       setRestorePending({parsed,fileName:file.name});
     }catch{showNotice("Could not read backup file — ब्याकअप फाइल पढ्न सकिएन");}
   };
   reader.readAsText(file);
 };
 const applyRestore=(mode:RestoreMode)=>{
   if(!restorePending)return;
   const {parsed}=restorePending;
   const {portfolio:nextPortfolio,summary}=applyBackup(portfolio,parsed,mode,uid,cloudUserIdRef.current);
   /* Land on the Project List Dashboard after a restore (activeProjectId=null). */
   nextPortfolio.activeProjectId=null;
   setPortfolio(nextPortfolio);
   if(supabase&&isSupabaseConfigured&&cloudUserIdRef.current){void (async()=>{for(const rec of nextPortfolio.projectsList){const pushed=await pushCloudProject(rec,cloudUserIdRef.current);if(pushed)lastProjectPushRef.current[rec.id]=JSON.stringify(rec);}if(currentRoleRef.current==="engineer"){const pushed=await pushMasterSettings(nextPortfolio.globalData,cloudUserIdRef.current);if(pushed){lastMasterPushRef.current=JSON.stringify({rates:nextPortfolio.globalData.rates,norms:nextPortfolio.globalData.norms,custom:nextPortfolio.globalData.custom,customRates:nextPortfolio.globalData.customRates,removedRateKeys:nextPortfolio.globalData.removedRateKeys,vatOverrides:nextPortfolio.globalData.vatOverrides,vatMode:nextPortfolio.globalData.vatMode,fees:nextPortfolio.globalData.fees,precision:nextPortfolio.globalData.precision,totalWards:nextPortfolio.globalData.totalWards,letterhead:nextPortfolio.globalData.letterhead,municipality:nextPortfolio.globalData.municipality,dorEquipmentInputs:nextPortfolio.globalData.dorEquipmentInputs});masterBaselineRef.current={rates:JSON.stringify(nextPortfolio.globalData.rates),norms:JSON.stringify({norms:nextPortfolio.globalData.norms,custom:nextPortfolio.globalData.custom,customRates:nextPortfolio.globalData.customRates,removedRateKeys:nextPortfolio.globalData.removedRateKeys,vatMode:nextPortfolio.globalData.vatMode,fees:nextPortfolio.globalData.fees,precision:nextPortfolio.globalData.precision}),vatOverrides:JSON.stringify(nextPortfolio.globalData.vatOverrides),letterhead:JSON.stringify(nextPortfolio.globalData.letterhead),totalWards:JSON.stringify(nextPortfolio.globalData.totalWards),municipality:JSON.stringify(nextPortfolio.globalData.municipality)};}}})();}
   const act=nextPortfolio.projectsList.find(x=>x.id===nextPortfolio.activeProjectId);
   setData(normalizeModeState(act?mergeState(nextPortfolio.globalData,act.workspaceState):initial));
   setRestorePending(null);
   if(summary.mode==="replace")showNotice(`ब्याकअप पुनर्स्थापना भयो: ${summary.replaced} योजना (Backup restored — ${summary.replaced} projects replaced)`);
   else showNotice(`ब्याकअप थपियो: ${summary.added} योजना (Backup merged — ${summary.added} project${summary.added===1?"":"s"} added, existing work untouched)`);
 };
 const restoreDialog=restorePending?(()=>{const p=restorePending.parsed;const count=p.type==="full"?p.portfolio.projectsList.length:1;const label=p.type==="full"?"सबै योजना (All Projects)":`"${p.project.projectName}"`;const isSingle=p.type==="single";return <div className="modal-backdrop print:hidden" onClick={()=>setRestorePending(null)}><div className="modal restore-modal gov-modal" onClick={e=>e.stopPropagation()}><div className="modal-head gov-modal-head"><div><span className="section-eyebrow gov-eyebrow">BACKUP RESTORE · ब्याकअप रिस्टोर</span><h3>ब्याकअप रिस्टोर गर्नुहोस् (Restore Backup)</h3><p>{restorePending.fileName} — {count} योजना भेटियो ({count} project{count===1?"":"s"} found): {label}{p.exportedAt?` · निर्यात मिति: ${p.exportedAt.slice(0,10)}`:""}</p></div><button type="button" className="icon-btn" onClick={()=>setRestorePending(null)} aria-label="Close (बन्द गर्नुहोस्)"><X size={18}/></button></div><div className="restore-options"><button type="button" className="restore-option restore-option-merge" onClick={()=>applyRestore("merge")}><b><DatabaseZap size={15}/> Merge / Add to Existing Projects (थप्नुहोस् - Overwrite हुँदैन)</b><small>हालका योजनाहरू सुरक्षित रहन्छन्। ब्याकअपका योजनाहरू नयाँ ID सहित थपिन्छन् — तपाईंको हालको काम कहिल्यै मेटिँदैन। (Your existing projects stay untouched; backup projects are added with fresh IDs.)</small></button>{!isSingle&&<button type="button" className="restore-option restore-option-replace" onClick={()=>{if(confirm("Replace ALL current projects with this backup? Current projects will be removed. (सबै हालका योजनाहरू ब्याकअपले प्रतिस्थापन हुनेछन्)"))applyRestore("replace");}}><b><DatabaseBackup size={15}/> Replace All Projects (प्रतिस्थापन गर्नुहोस्)</b><small>हालको योजना सूची ब्याकअपले पूर्ण रूपमा बदलिन्छ। (The current project list is fully replaced by the backup.)</small></button>}{isSingle&&<p className="form-hint">यो एकल योजना साझा फाइल हो — Merge गर्दा यो योजना तपाईंको सूचीमा थपिन्छ। (Single-project share file — Merge adds it to your list.)</p>}</div><div className="modal-actions"><button type="button" className="btn btn-outline" onClick={()=>setRestorePending(null)}>रद्द गर्नुहोस् (Cancel)</button></div></div></div>;})():null;
 const exportCSV=()=>{
   const L=(key:string)=>t(key,language);
   /* Official letterhead (आधिकारिक लेटरप्याड) text lines for the export header — empty when disabled/unset. */
   const lhLines=(()=>{const lh=normalizeLetterhead(data.letterhead);return lh.enabled?[lh.line1,lh.line2,lh.line3,lh.line4].map(s=>s.trim()).filter(Boolean):[];})();
   const lhPrefix=lhLines.length?lhLines.join(" · ")+" — ":"";
   const lines:string[][]=[...lhLines.map(s=>[s]),...(data.project.officeName||data.project.officeAddress?[[data.project.officeName.toUpperCase()],...(data.project.officeAddress?[[data.project.officeAddress]]:[])]:[]),[lhPrefix+(data.project.officeName?data.project.officeName.toUpperCase()+" — DETAILED COST ESTIMATE & RESOURCE REPORT":"DETAILED COST ESTIMATE & RESOURCE REPORT")],[L("Project"),data.project.name],[L("Ward No. (वडा नं.)"),normalizeWardLocation(data.project.location,globalData.totalWards)],[L("Fiscal Year"),data.project.year],[L("Prepared By"),data.project.prepared],[L("Date"),new Date().toLocaleDateString("en-GB")],[""],[L("Itemized BOQ")],[L("S.N."),L("Category"),L("Norms No. & Work Description"),L("Unit"),L("Quantity"),L("Unit Rate (NRs.)"),L("Total Amount (NRs.)")]];
   consolidatedDeptItems.forEach((it,i)=>{const srcSheet=flat.find(r=>r.id===boqSourceIds(it)[0])?.sheet||1;lines.push([String(i+1),t(srcSheet===1?"Building":"Road",language),it.desc,it.unit,fmt(it.qty),money(it.rate),money(it.qty*it.rate)]);});
   lines.push([""],[L("Consolidated Materials")],[L("Material"),L("Unit"),L("Quantity"),L("Rate (NRs.)"),L("Amount (NRs.)"),L("Remarks / Equivalent")]);
   Object.entries(totals).filter(([k])=>rateCategoryOf(k)==="material").forEach(([k,v])=>lines.push([rateLabel(k,language),rateUnit(k),fmt(v),money(data.rates[k]||0),money(v*(data.rates[k]||0)),k==="cement_tonne"?`${fmt(v*20)} x 50kg bags @ NRs. 690.00`:""]));
   lines.push([""],[L("Manpower Summary")],[L("Labour"),L("Man-days"),L("Daily Rate (NRs.)"),L("Total Cost (NRs.)")]);
   Object.entries(totals).filter(([k])=>rateCategoryOf(k)==="labour").forEach(([k,v])=>lines.push([rateLabel(k,language),fmt(v),money(data.rates[k]||0),money(v*(data.rates[k]||0))]));
   lines.push([""],[L("Equipment Summary")],[L("Equipment"),L("Hours"),L("Hourly Rate (NRs.)"),L("Total Cost (NRs.)")]);
   Object.entries(totals).filter(([k])=>rateCategoryOf(k)==="equipment").forEach(([k,v])=>lines.push([rateLabel(k,language),fmt(v),money(data.rates[k]||0),money(v*(data.rates[k]||0))]));
   lines.push([""],[L("Direct cost"),money(subTotal)],[L("T&P"),money(tp)],[L("Contractor overhead"),money(overhead)],[L("Total Local Material Cost (VAT-Exempt)"),money(localCost)],[L("Total VAT-Applicable Cost"),money(vatableCost)],[L("VAT Mode"),effectiveVatMode==="full"?"Full Contract VAT (ठेक्का बिल अनुसार - कुल जम्मा रकममा १३%)":"Selective VAT (आइटम अनुसार - VAT लाग्ने सामग्रीमा मात्र १३%)"],[L("VAT"),money(vat)],[L("Grand total"),money(grand)],[L("Amount in words"),amountWords(grand,language)]);
   lines.push([""],[L("Execution Mode"),modeLabel(executionMode,language)]);
   if(executionMode==="user_committee")lines.push([L("Total Cost incl. Material VAT"),money(aocTotals.grand)],[`${L("Less: User Committee Public Contribution")} (${fmt(publicContributionPct)}%)`,money(aocTotals.publicContribution)],[L("Net Municipality Payable Amount"),money(aocTotals.netPayable)]);
   lines.push([""],[L("Detailed Measurement Sheet")],["S.N.","Norms No. & Work Description","Unit","Sub-Description / Location","No.","Length (L)","Breadth (B)","Height / Depth (H)","Deduction","Row Qty","Total Measured Qty"]);
   estimateItems.forEach((item,idx)=>{const rows=item.measurements;if(!rows.length){lines.push([String(idx+1),item.normDesc,item.unit,"","","","","","","",fmt(item.quantity)]);return;}rows.forEach((m,mi)=>{const q=measuredTotal(rows);lines.push([mi===0?String(idx+1):"",mi===0?item.normDesc:"",mi===0?item.unit:"",m.description,m.rebar?"":((Number(m.no)||0)===0?"":fmt(m.no)),m.rebar?"":((Number(m.length)||0)===0?"":fmt(m.length)),m.rebar?"":((Number(m.breadth)||0)===0?"":fmt(m.breadth)),m.rebar?"":((Number(m.height)||0)===0?"":fmt(m.height)),m.deduction?"Yes":"",fmt(Math.abs((()=>{if(m.rebar)return (m.bars||0)*(m.cutLength||0)*(((m.dia||0)*(m.dia||0))/162)/1000;const L=m.length||0,B=m.breadth||0,H=m.height||0;return (L===0&&B===0&&H===0)?0:(m.no||1)*(L||1)*(B||1)*(H||1);})())),mi===rows.length-1?fmt(q):""]);});});
   lines.push([""],[L("Abstract of Cost (AOC)")],["Sub-Head No.","Description of Work Head","Amount (NRs.)","% of Total Cost"]);
   aocLines.forEach(l=>lines.push([l.head.no,`${l.head.titleEn} · ${l.head.titleNe}`,money(l.amount),`${fmt(l.pct)}%`]));
   lines.push([L("Total Civil / Direct Cost (A)"),money(aocTotals.direct)],[L("Tools & Plants (T&P - 3% on Labour)"),money(aocTotals.tp)],[L("Contractor Overhead & Profit (15%)"),money(aocTotals.overhead)],[`Physical Contingency (${fmt(data.aoc.contingencyPct)}%)`,money(aocTotals.contingency)],[`Provisional Sum (PS)${data.aoc.provisionalNote?` — ${data.aoc.provisionalNote}`:""}`,money(aocTotals.provisionalSum)],[L("Value Added Tax (VAT - 13%)"),money(aocTotals.vat)],["GRAND TOTAL COST AS PER AOC (NRs.)",money(aocTotals.grand)],[L("Amount in words (English)"),amountInWords(aocTotals.grand)],[L("Amount in words (Nepali)"),amountInWordsNe(aocTotals.grand)]);
   lines.push([""],[L("Execution Mode"),modeLabel(executionMode,language)]);
   if(executionMode==="user_committee")lines.push([L("Total Cost incl. Material VAT"),money(aocTotals.grand)],[`${L("Less: User Committee Public Contribution")} (${fmt(publicContributionPct)}%)`,money(aocTotals.publicContribution)],[L("Net Municipality Payable Amount"),money(aocTotals.netPayable)]);
   lines.push([""],[L("Contract BOQ")],[L("Contractor"),data.completion.contractorName],[L("Agreement No."),data.completion.agreementNo],[L("Agreement Date"),data.completion.agreementDate],[L("Work Order No."),data.completion.workOrderNo],["S.N.","Norms No. & Work Description","Unit","Agreement Qty","Departmental Estimate Rate (NRs.)","Contractor Quoted Rate (NRs.)","Agreement Amount (NRs.)"]);
   contractCalc.items.forEach((it,i)=>lines.push([String(i+1),it.desc,it.unit,fmt(it.qty),money(it.deptRate),money(it.rate),money(it.qty*it.rate)]));
   lines.push([L("Agreement Subtotal (Qty × Quoted Rate)"),money(contractCalc.subtotal)],[`Add: VAT 13% (${effectiveVatMode==="full"?"Full Contract":"Selective"})`,money(contractCalc.vat)],[L("Total Contract Agreement Amount"),money(contractCalc.grandTotal)],[L("Amount in words"),amountWords(contractCalc.grandTotal,language)]);
   lines.push([""],[L("Execution Mode"),modeLabel(executionMode,language)]);
   if(executionMode==="user_committee")lines.push([`${L("Less: User Committee Public Contribution")} (${fmt(publicContributionPct)}%)`,money(contractCalc.publicContribution)],[L("Net Municipality Payable Amount"),money(contractCalc.netPayable)]);
   const csv=lines.map(row=>row.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(",")).join("\r\n");
   const link=document.createElement("a");link.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));link.download=municipalitySlug(municipalityProfile)+"-cost-report.csv";link.click();const csvUrl=link.href;window.setTimeout(()=>URL.revokeObjectURL(csvUrl),1000);
 };
 const exportExcel=()=>{
   /* Dynamically linked multi-sheet workbook (Summary · District_Rates ·
      Rate_Analysis · Quantity_Estimate · AoC · BoQ) with live Excel
      formulas — built by src/lib/excelWorkbook.ts. Read-only: never
      writes workspace_state or master_settings. */
   const fileName=downloadEstimateWorkbook({
     executionMode,
     language,
     project:{name:data.project.name,code:activeProject.projectCode||"",location:normalizeWardLocation(data.project.location,globalData.totalWards),year:data.project.year,prepared:data.project.prepared,officeName:data.project.officeName,municipality:data.project.municipality,officeAddress:data.project.officeAddress,reportDate:data.project.reportDate},
     allocatedBudget:activeProject.allocatedBudget||0,
     letterhead:data.letterhead,
     municipality:municipalityProfile,
     signatures:data.signatures,
     rateRegistry,
     rates:data.rates,
     rateOverrides:data.rateOverrides||{},
     resolveRate:(key:string)=>effectiveRate(undefined,key),
     hasMappedRate,
     rateLabel:(key:string,lang:Language)=>rateLabel(key,lang),
     rateUnit,
     rateCategoryOf,
     isVatableOf,
     norms:norms.map(n=>({id:n.id,sheet:n.sheet,desc:n.desc,unit:n.unit,resources:n.resources,nrmId:n.nrmId,dorCode:n.dorCode,nameNe:n.nameNe,authority:(n as NormItem).authority,baseQuantity:(n as NormItem).baseQuantity,outputUnit:(n as NormItem).outputUnit})),
     rows:flat.map(r=>({id:r.id,normId:r.normId,quantity:r.quantity,sheet:r.sheet})),
     measurements:data.measurements,
     crossSections:data.crossSections,
     aoc:data.aoc,
     summaryOfCost:{allocatedBudget:summaryOfCost.allocatedBudget,netGrant:summaryOfCost.netGrant,publicParticipation:summaryOfCost.publicParticipation,publicParticipationPct:summaryOfCost.publicParticipationPct},
     quotedRates:data.quotedRates,
     customDescriptions:data.customDescriptions||{},
     specInputs:specSources,
     amountInWordsEn:amountInWords,
     amountInWordsNe:amountInWordsNe,
     fees:data.fees,
   });
   showNotice(executionMode==="user_committee"?`लिङ्क गरिएको एक्सेल वर्कबुक डाउनलोड भयो: ${fileName}`:`Linked Excel workbook downloaded: ${fileName}`);
   return;
   const L=(key:string)=>t(key,language);
   /* Official letterhead (आधिकारिक लेटरप्याड) prefix for sheet titles — prepended to the
      existing title cell only (no rows inserted), so every live formula row offset stays valid. */
   const lhLines=(()=>{const lh=normalizeLetterhead(data.letterhead);return lh.enabled?[lh.line1,lh.line2,lh.line3,lh.line4].map(s=>s.trim()).filter(Boolean):[];})();
   const lhPrefix=lhLines.length?lhLines.join(" · ")+" — ":"";
   const wb=XLSX.utils.book_new();
   /* --- Build the Measurement Sheet first so BOQ quantities can reference its totals with live formulas --- */
   const MEAS_SHEET="1. Measurement Sheet";
   const measHeader=[L("S.N."),L("Norms No. & Work Description"),L("Unit"),L("Sub-Description / Location"),L("No."),L("Length (L)"),L("Breadth (B)"),L("Height / Depth (H)"),L("Deduction"),L("Row Qty"),L("Total Measured Qty"),L("Remarks")];
   /* --- Road Cross-Section sheet (Average End Area) with live formulas — built FIRST so the Measurement Sheet can reference its totals --- */
   const CS_SHEET="Road Cross-Section";
   const csHeader=[L("S.N."),L("Chainage (m)"),L("Cutting Area A1/A2 (Sqm)"),L("Filling Area A1/A2 (Sqm)"),L("Interval Length L (m)"),L("Mean Cutting Area (Sqm)"),L("Cutting Volume (Cum)"),L("Mean Filling Area (Sqm)"),L("Filling Volume (Cum)"),L("BOQ Item"),L("Linked Volume (Cum)"),L("Remarks")];
   const csRows:(string|number)[][]=[];
   const csTotalRowByRowId:Record<string,number>={};
   let csRowIdx=6; /* header row 5, first data row 6 */
   estimateItems.filter(i=>hasCrossSection(i.crossSection)).forEach((item,bi)=>{
     const cs=item.crossSection!;
     const firstDataRow=csRowIdx;
     cs.rows.forEach((r,ri)=>{
       const er=csRowIdx;
       const prevEr=er-1;
       const intervalCell=r.interval!==undefined&&r.interval!==null?Number(r.interval):ri===0?0:{f:`B${er}-B${prevEr}`} as unknown as number;
       const meanCutFormula=ri===0?0:{f:`(C${prevEr}+C${er})/2`} as unknown as number;
       const cutVolFormula=ri===0?0:{f:`F${er}*E${er}`} as unknown as number;
       const meanFillFormula=ri===0?0:{f:`(D${prevEr}+D${er})/2`} as unknown as number;
       const fillVolFormula=ri===0?0:{f:`H${er}*E${er}`} as unknown as number;
       csRows.push([ri===0?bi+1:"",{v:Number(r.chainage)||0,t:"n",z:'0"+"000'} as unknown as number,Number(r.cutArea)||0,Number(r.fillArea)||0,intervalCell,meanCutFormula,cutVolFormula,meanFillFormula,fillVolFormula,ri===0?item.normDesc:"",ri===0?{f:`${cs.linkTo==="fill"?"I":"G"}${er}`} as unknown as number:"",ri===0?(cs.linkTo==="fill"?"Filling":"Cutting")+" volume → BOQ":""]);
       csRowIdx+=1;
     });
     const lastDataRow=csRowIdx-1;
     const totalCutRow=csRowIdx;
     csRows.push(["",L("Total Cutting Volume (Cum)"),"","","","",{f:`SUM(G${firstDataRow}:G${lastDataRow})`} as unknown as number,"","",item.normDesc,"",""]);
     csRowIdx+=1;
     const totalFillRow=csRowIdx;
     csRows.push(["",L("Total Filling Volume (Cum)"),"","","","","",{f:`SUM(I${firstDataRow}:I${lastDataRow})`} as unknown as number,item.normDesc,"",""]);
     csRowIdx+=1;
     csTotalRowByRowId[item.rowId]=cs.linkTo==="fill"?totalFillRow:totalCutRow;
     csRows.push([]);
     csRowIdx+=1;
   });
   const csSheet=XLSX.utils.aoa_to_sheet([[lhPrefix+(data.project.officeName?data.project.officeName.toUpperCase()+" — ROAD CROSS-SECTION (AVERAGE END AREA METHOD)":"ROAD CROSS-SECTION (AVERAGE END AREA METHOD)")],[L("Project"),data.project.name],[L("Ward No. (वडा नं.)"),normalizeWardLocation(data.project.location,globalData.totalWards)],[L("Fiscal Year"),data.project.year],[],csHeader,...csRows]);
   csSheet["!cols"]=[{wch:6},{wch:14},{wch:20},{wch:20},{wch:18},{wch:20},{wch:20},{wch:20},{wch:20},{wch:44},{wch:18},{wch:30}];
   XLSX.utils.book_append_sheet(wb,csSheet,CS_SHEET);
   const measRows:(string|number)[][]=[];
   const measTotalCellByRowId:Record<string,string>={};
   let measRowIdx=6; /* 1-based Excel row of the first data row (header is row 5) */
   estimateItems.forEach((item,idx)=>{
     const rows=item.measurements;
     const csLinked=hasCrossSection(item.crossSection);
     if(csLinked){measRows.push([idx+1,item.normDesc,item.unit,"Road Cross-Section (Average End Area)","","","","","","",{f:`'Road Cross-Section'!${item.crossSection!.linkTo==="fill"?"I":"G"}${csTotalRowByRowId[item.rowId]}`} as unknown as number,""]);measTotalCellByRowId[item.rowId]=`K${measRowIdx}`;measRowIdx+=1;return;}
     if(!rows.length){measRows.push([idx+1,item.normDesc,item.unit,"","","","","","","",item.quantity,""]);measTotalCellByRowId[item.rowId]=`K${measRowIdx}`;measRowIdx+=1;return;}
     const firstRow=measRowIdx;
     rows.forEach((m,mi)=>{
       const r=measRowIdx;
       const isDed=!!m.deduction;
       const qtyFormula=m.rebar?`IF(OR(E${r}="",F${r}=""),0,E${r}*F${r}*(G${r}^2/162)/1000)`:`IF(AND(E${r}="",F${r}="",G${r}="",H${r}=""),0,IF(E${r}="",1,E${r})*IF(F${r}="",1,F${r})*IF(G${r}="",1,G${r})*IF(H${r}="",1,H${r}))`;
       const signedQty=isDed?`-${qtyFormula}`:qtyFormula;
       measRows.push([mi===0?idx+1:"",mi===0?item.normDesc:"",mi===0?item.unit:"",m.description+(m.rebar?` (Ø${m.dia||12}mm × ${m.bars||0} bars × ${m.cutLength||0} m)`:""),m.rebar?"":((Number(m.no)||0)===0?"":m.no),m.rebar?"":((Number(m.length)||0)===0?"":m.length),m.rebar?"":((Number(m.breadth)||0)===0?"":m.breadth),m.rebar?"":((Number(m.height)||0)===0?"":m.height),isDed?"Yes":"",{f:signedQty} as unknown as number,mi===rows.length-1?{f:`SUM(J${firstRow}:J${r})`} as unknown as number:"",m.remarks||""]);
       measRowIdx+=1;
     });
     measTotalCellByRowId[item.rowId]=`K${measRowIdx-1}`;
   });
   const meas=XLSX.utils.aoa_to_sheet([[lhPrefix+(data.project.officeName?data.project.officeName.toUpperCase()+" — DETAILED MEASUREMENT SHEET (नापी खाता)":"DETAILED MEASUREMENT SHEET (नापी खाता)")],[L("Project"),data.project.name],[L("Ward No. (वडा नं.)"),normalizeWardLocation(data.project.location,globalData.totalWards)],[L("Fiscal Year"),data.project.year],[],measHeader,...measRows]);
   meas["!cols"]=[{wch:6},{wch:52},{wch:10},{wch:36},{wch:8},{wch:12},{wch:12},{wch:16},{wch:11},{wch:14},{wch:18},{wch:24}];
   XLSX.utils.book_append_sheet(wb,meas,MEAS_SHEET);
   /* --- BOQ sheet: consolidated lines (identical norm + unit + rate merged);
          Quantity sums the live Measurement Sheet totals of every source row;
          Amount = Quantity × Rate. Σ amounts identical to the unconsolidated BOQ. --- */
   const boqRows:(string|number)[][]=consolidatedDeptItems.map((it,i)=>{
     const srcIds=boqSourceIds(it);
     const cells=srcIds.map(id=>measTotalCellByRowId[id]).filter(Boolean);
     const qtyCell:unknown=cells.length?{f:cells.map(c=>`'${MEAS_SHEET}'!${c}`).join("+")}:(srcIds.reduce((s,id)=>{const r=flat.find(x=>x.id===id);return s+(r?Number(r.quantity)||0:0);},0));
     const excelRow=i+11; /* header row 10, first data row 11 (row 7 = Execution Mode) */
     const srcSheet=flat.find(r=>r.id===srcIds[0])?.sheet||1;
     return [String(i+1),t(srcSheet===1?"Building":"Road",language),it.desc,it.unit,qtyCell as number,it.rate,{f:`E${excelRow}*F${excelRow}`} as unknown as number];
   });
   /* Direct-cost total row sits right after the BOQ data (blank separator row first) */
   const directRow=12+boqRows.length+1;
   const directCostFormula=`SUM(G11:G${directRow-2})`;
   const boq=XLSX.utils.aoa_to_sheet([[lhPrefix+(data.project.officeName?data.project.officeName.toUpperCase()+" — DETAILED COST ESTIMATE & RESOURCE REPORT":"DETAILED COST ESTIMATE & RESOURCE REPORT")],[L("Project"),data.project.name],[L("Ward No. (वडा नं.)"),normalizeWardLocation(data.project.location,globalData.totalWards)],[L("Fiscal Year"),data.project.year],[L("Prepared By"),data.project.prepared],[L("Date"),new Date().toLocaleDateString("en-GB")],[L("Execution Mode"),modeLabel(executionMode,language)],[],[L("Itemized BOQ")],[L("S.N."),L("Category"),L("Norms No. & Work Description"),L("Unit"),L("Quantity"),L("Unit Rate (NRs.)"),L("Total Amount (NRs.)")],...boqRows,[],[L("Direct cost"),{f:directCostFormula} as unknown as number],[L("T&P"),tp],[L("Contractor overhead"),overhead],[L("Total Local Material Cost (VAT-Exempt)"),localCost],[L("Total VAT-Applicable Cost"),vatableCost],[L("VAT Mode"),effectiveVatMode==="full"?"Full Contract VAT (ठेक्का बिल अनुसार - कुल जम्मा रकममा १३%)":"Selective VAT (आइटम अनुसार - VAT लाग्ने सामग्रीमा मात्र १३%)"],[L("VAT"),vat],[L("Grand total"),grand],[L("Amount in words"),amountWords(grand,language)],...(executionMode==="user_committee"?[[L("Total Cost incl. Material VAT"),aocTotals.grand],[`${L("Less: User Committee Public Contribution")} (${fmt(publicContributionPct)}%)`,aocTotals.publicContribution],[L("Net Municipality Payable Amount"),aocTotals.netPayable]]:[])]);
   boq["!cols"]=[{wch:6},{wch:12},{wch:64},{wch:10},{wch:14},{wch:16},{wch:18}];
   XLSX.utils.book_append_sheet(wb,boq,"3. BOQ & Cost Summary");
   /* Sheet 2: Abstract of Cost (AOC) */
   const aocRows:(string|number)[][]=aocLines.map(l=>[l.head.no,`${l.head.titleEn} · ${l.head.titleNe}`,l.amount,Number((Number(l.pct)||0).toFixed(2))]);
   const aocSheet=XLSX.utils.aoa_to_sheet([[lhPrefix+(data.project.officeName?data.project.officeName.toUpperCase()+" — ABSTRACT OF COST (AOC)":"ABSTRACT OF COST (AOC)")],[L("Project"),data.project.name],[L("Ward No. (वडा नं.)"),normalizeWardLocation(data.project.location,globalData.totalWards)],[L("Fiscal Year"),data.project.year],[L("Execution Mode"),modeLabel(executionMode,language)],[],[L("Sub-Head No."),L("Description of Work Head"),L("Amount (NRs.)"),L("% of Total Cost")],...aocRows,[],[L("Total Civil / Direct Cost (A)"),"",aocTotals.direct],[L("Tools & Plants (T&P - 3% on Labour)"),"",aocTotals.tp],[L("Contractor Overhead & Profit (15%)"),"",aocTotals.overhead],[`Physical Contingency (${fmt(data.aoc.contingencyPct)}%)`,"",aocTotals.contingency],[`Provisional Sum (PS)${data.aoc.provisionalNote?` — ${data.aoc.provisionalNote}`:""}`,"",aocTotals.provisionalSum],[L("Value Added Tax (VAT - 13%)"),"",aocTotals.vat],["GRAND TOTAL COST AS PER AOC (NRs.)","",aocTotals.grand],[L("Amount in words (English)"),amountInWords(aocTotals.grand)],[L("Amount in words (Nepali)"),amountInWordsNe(aocTotals.grand)],...(executionMode==="user_committee"?[[L("Total Cost incl. Material VAT"),"",aocTotals.grand],[`${L("Less: User Committee Public Contribution")} (${fmt(publicContributionPct)}%)`,"",aocTotals.publicContribution],[L("Net Municipality Payable Amount"),"",aocTotals.netPayable]]:[])]);
   aocSheet["!cols"]=[{wch:14},{wch:64},{wch:20},{wch:16}];
   XLSX.utils.book_append_sheet(wb,aocSheet,"2. Abstract of Cost");
   const matRows=Object.entries(totals).filter(([k])=>rateCategoryOf(k)==="material").map(([k,v])=>[rateLabel(k,language),rateUnit(k),v,data.rates[k]||0,v*(data.rates[k]||0),k==="cement_tonne"?`${fmt(v*20)} x 50kg bags @ NRs. 690.00`:""]);
   const mat=XLSX.utils.aoa_to_sheet([...(lhLines.length?[[lhPrefix.replace(/ — $/,"")]]:[]),[L("Consolidated Materials")],[L("Material"),L("Unit"),L("Quantity"),L("Rate (NRs.)"),L("Amount (NRs.)"),L("Remarks / Equivalent")],...matRows]);
   mat["!cols"]=[{wch:34},{wch:10},{wch:14},{wch:16},{wch:18},{wch:30}];
   XLSX.utils.book_append_sheet(wb,mat,"4. Materials Summary");
   const labRows=Object.entries(totals).filter(([k])=>rateCategoryOf(k)==="labour").map(([k,v])=>[rateLabel(k,language),v,data.rates[k]||0,v*(data.rates[k]||0)]);
   const lab=XLSX.utils.aoa_to_sheet([...(lhLines.length?[[lhPrefix.replace(/ — $/,"")]]:[]),[L("Manpower Summary")],[L("Labour"),L("Man-days"),L("Daily Rate (NRs.)"),L("Total Cost (NRs.)")],...labRows,[L("Total labour cost"),"", "",labour]]);
   lab["!cols"]=[{wch:28},{wch:14},{wch:18},{wch:18}];
   XLSX.utils.book_append_sheet(wb,lab,"4. Manpower Summary");
   const eqRows=Object.entries(totals).filter(([k])=>rateCategoryOf(k)==="equipment").map(([k,v])=>[rateLabel(k,language),v,data.rates[k]||0,v*(data.rates[k]||0)]);
   const eq=XLSX.utils.aoa_to_sheet([...(lhLines.length?[[lhPrefix.replace(/ — $/,"")]]:[]),[L("Equipment Summary")],[L("Equipment"),L("Hours"),L("Hourly Rate (NRs.)"),L("Total Cost (NRs.)")],...eqRows]);
   eq["!cols"]=[{wch:36},{wch:14},{wch:18},{wch:18}];
   XLSX.utils.book_append_sheet(wb,eq,"4. Equipment Summary");
   /* ===== Suite sheets: Summary, Running Bill (IPC), Work Completion, Materials & Manpower ===== */
   const BOQ_SHEET="3. BOQ & Cost Summary";
   const boqFirstRow=11; const boqLastRow=boqFirstRow+boqRows.length-1; void boqLastRow;
   const boqAmountCell=(i:number)=>`'${BOQ_SHEET}'!G${boqFirstRow+i}`;
   const boqQtyCell=(i:number)=>`'${BOQ_SHEET}'!E${boqFirstRow+i}`;
   const boqRateCell=(i:number)=>`'${BOQ_SHEET}'!F${boqFirstRow+i}`;
   /* --- Contract BOQ sheet (ठेक्का BOQ): quantities link live to the BOQ sheet;
          Contractor Quoted Rates are the billing rates for IPC + Completion below. --- */
   const CB_SHEET="Contract BOQ";
   const cbFirstRow=12; /* header row 11, first data row 12 (rows 5-9: execution mode + contractor/agreement details) */
   const cbRows:(string|number)[][]=contractCalc.items.map((it,i)=>{
     const er=cbFirstRow+i;
     return [i+1,it.desc,it.unit,{f:boqQtyCell(i)} as unknown as number,{f:boqRateCell(i)} as unknown as number,it.rate,{f:`D${er}*F${er}`} as unknown as number];
   });
   const cbLastRow=cbFirstRow+cbRows.length-1;
   const cbSubtotalRow=cbLastRow+2;
   const cbVatRow=cbSubtotalRow+1;
   const cbGrandRow=cbVatRow+1;
   cbRows.push([]);
   cbRows.push([L("Agreement Subtotal (Qty × Quoted Rate)"),"","","","",{f:`SUM(G${cbFirstRow}:G${cbLastRow})`} as unknown as number]);
   cbRows.push([`Add: VAT 13% (${effectiveVatMode==="full"?"Full Contract":"Selective"})`,"","","","",{f:`F${cbSubtotalRow}*${effectiveVatMode==="full"?1:vatableShare}*0.13`} as unknown as number]);
   cbRows.push([L("Total Contract Agreement Amount"),"","","","",{f:`F${cbSubtotalRow}+F${cbVatRow}`} as unknown as number]);
   if(executionMode==="user_committee"){cbRows.push([`${L("Less: User Committee Public Contribution")} (${fmt(publicContributionPct)}%)`,"","","","",{f:`F${cbGrandRow}*${publicContributionPct}/100`} as unknown as number]);cbRows.push([L("Net Municipality Payable Amount"),"","","","",{f:`F${cbGrandRow}-F${cbGrandRow+1}`} as unknown as number]);}
   const cbSheet=XLSX.utils.aoa_to_sheet([[lhPrefix+(data.project.officeName?data.project.officeName.toUpperCase()+" — "+L("Contract BOQ"):L("Contract BOQ"))],[L("Project"),data.project.name],[L("Ward No. (वडा नं.)"),normalizeWardLocation(data.project.location,globalData.totalWards)],[L("Fiscal Year"),data.project.year],[L("Execution Mode"),modeLabel(executionMode,language)],[L("Contractor"),data.completion.contractorName],[L("Agreement No."),data.completion.agreementNo],[L("Agreement Date"),data.completion.agreementDate],[L("Work Order No."),data.completion.workOrderNo],[],[L("S.N."),L("Norms No. & Work Description"),L("Unit"),L("Agreement Qty"),L("Departmental Estimate Rate (NRs.)"),L("Contractor Quoted Rate (NRs.)"),L("Agreement Amount (NRs.)")],...cbRows]);
   cbSheet["!cols"]=[{wch:6},{wch:52},{wch:10},{wch:16},{wch:24},{wch:24},{wch:22}];
   /* Appended later (just before the IPC sheets) so the workbook order reads
      … BOQ → AOC → Resources → Contract BOQ → Running Bill (IPC) … */
   const cbQtyCell=(i:number)=>`'${CB_SHEET}'!D${cbFirstRow+i}`;
   const cbRateCell=(i:number)=>`'${CB_SHEET}'!F${cbFirstRow+i}`;
   /* --- IPC Measurement Sheet: detailed No×L×B×H rows per bill with live formulas.
          This Bill Qty totals feed the Thekka Bill Abstract below (and the Completion sheet). --- */
   const IPC_MEAS_SHEET="IPC Measurement Sheet";
   const ipcMeasRows:(string|number)[][]=[];
   const ipcThisQtyCell:Record<string,string>={}; /* `${billIndex}:${rowId}` -> cell ref on this sheet */
   let ipcMeasRowIdx=7; /* header row 6, first data row 7 */
   data.ipcBills.forEach((bill,bi)=>{
     ipcMeasRows.push([`${bill.label} — ${bill.date||""}`]); ipcMeasRowIdx+=1;
     ipcMeasRows.push([L("S.N."),L("BOQ Item Description"),L("Unit"),L("Sub-Description / Location"),L("No."),L("Length (L)"),L("Breadth (B)"),L("Height / Depth (H)"),L("Deduction"),L("Row Qty"),L("This Bill Qty"),L("Remarks")]); ipcMeasRowIdx+=1;
     ipcItems.forEach((item,ci)=>{
       /* Consolidated line: emit every source row's sub-measurements (tagged
          by source) and sum them into one This Bill Qty cell. */
       const srcIds=boqSourceIds(item);
       const mode=ipcItemModeForItem(bill,item);
       const subGroups=srcIds.map(id=>({sourceId:id,rows:bill.measurements?.[id]||[]}));
       const subRows=subGroups.flatMap(g=>g.rows);
       if(mode==="rows"&&subRows.length){
         const firstRow=ipcMeasRowIdx;
         let flatIdx=0;
         subGroups.forEach((g,gi)=>{
           g.rows.forEach((m)=>{
             const r=ipcMeasRowIdx;
             const isDed=!!m.deduction;
             const qtyFormula=m.rebar?`IF(OR(E${r}="",F${r}=""),0,E${r}*F${r}*(G${r}^2/162)/1000)`:`IF(AND(E${r}="",F${r}="",G${r}="",H${r}=""),0,IF(E${r}="",1,E${r})*IF(F${r}="",1,F${r})*IF(G${r}="",1,G${r})*IF(H${r}="",1,H${r}))`;
             const signedQty=isDed?`-${qtyFormula}`:qtyFormula;
             const srcTag=srcIds.length>1?` [Src ${gi+1}]`:"";
             ipcMeasRows.push([flatIdx===0?ci+1:"",flatIdx===0?item.desc:"",flatIdx===0?item.unit:"",m.description+srcTag+(m.rebar?` (Ø${m.dia||12}mm × ${m.bars||0} bars × ${m.cutLength||0} m)`:""),m.rebar?"":((Number(m.no)||0)===0?"":m.no),m.rebar?"":((Number(m.length)||0)===0?"":m.length),m.rebar?"":((Number(m.breadth)||0)===0?"":m.breadth),m.rebar?"":((Number(m.height)||0)===0?"":m.height),isDed?"Yes":"",{f:signedQty} as unknown as number,flatIdx===subRows.length-1?{f:`SUM(J${firstRow}:J${r})`} as unknown as number:"",m.remarks||""]);
             ipcMeasRowIdx+=1; flatIdx+=1;
           });
         });
         ipcThisQtyCell[`${bi}:${item.rowId}`]=`K${ipcMeasRowIdx-1}`;
       } else {
         const lumpQty=ipcEffectiveQtyForItem(bill,item);
         ipcMeasRows.push([ci+1,item.desc,item.unit,mode==="lump"?"Lump Sum Qty":"No measurement rows","","","","","","",lumpQty,""]);
         ipcThisQtyCell[`${bi}:${item.rowId}`]=`K${ipcMeasRowIdx}`;
         ipcMeasRowIdx+=1;
       }
     });
     ipcMeasRows.push([]); ipcMeasRowIdx+=1;
   });
   if(!data.ipcBills.length){ipcMeasRows.push([L("No running bills yet — create IPC-1 in the Running Bill module.")]);}
   const ipcMeasSheet=XLSX.utils.aoa_to_sheet([[lhPrefix+(data.project.officeName?data.project.officeName.toUpperCase()+" — "+L("IPC Measurement Sheet"):L("IPC Measurement Sheet"))],[L("Project"),data.project.name],[L("Ward No. (वडा नं.)"),normalizeWardLocation(data.project.location,globalData.totalWards)],[L("Fiscal Year"),data.project.year],[L("Execution Mode"),modeLabel(executionMode,language)],[],...ipcMeasRows]);
   ipcMeasSheet["!cols"]=[{wch:6},{wch:52},{wch:10},{wch:36},{wch:8},{wch:12},{wch:12},{wch:16},{wch:11},{wch:14},{wch:16},{wch:24}];
   XLSX.utils.book_append_sheet(wb,cbSheet,CB_SHEET);
   XLSX.utils.book_append_sheet(wb,ipcMeasSheet,IPC_MEAS_SHEET);
   /* --- Thekka Bill Abstract: one block per bill. Previous/Current quantities pull live
          from the IPC Measurement Sheet totals; amounts link to the BOQ sheet. --- */
   const IPC_SHEET="Running Bill (IPC)";
   const ipcRows:(string|number)[][]=[];
   const ipcBlockTotalRow:Record<number,number>={}; void ipcBlockTotalRow;
   const ipcBlockNetRow:Record<number,number>={}; void ipcBlockNetRow;
   let ipcRowIdx=7;
   data.ipcBills.forEach((bill,bi)=>{
     const calcs=computeIpcItems(ipcItems,data.ipcBills,bi);
     const sum=computeIpcSummary({items:calcs,bills:data.ipcBills,billIndex:bi,vatMode:effectiveVatMode,vatableShare,executionMode,publicContributionPct});
     ipcRows.push([`${bill.label} — ${bill.date||""}`]);
     ipcRows.push([L("S.N."),L("BOQ Item Description"),L("Unit"),L("Agreement Qty"),L("Previous Bill Qty"),L("Current Bill Qty"),L("Up-to-Date Qty"),L("Remaining Qty"),L("Rate (NRs.)"),L("Up-to-Date Amount (NRs.)")]);
     ipcRowIdx+=2;
     const firstData=ipcRowIdx;
     calcs.forEach((c,ci)=>{
       const er=ipcRowIdx;
       const thisCell=ipcThisQtyCell[`${bi}:${c.item.rowId}`];
       const prevCellFormula=bi===0?0:{f:Array.from({length:bi},(_,pi)=>`'${IPC_MEAS_SHEET}'!${ipcThisQtyCell[`${pi}:${c.item.rowId}`]}`).join("+")} as unknown as number;
       ipcRows.push([ci+1,c.item.desc,c.item.unit,{f:cbQtyCell(ci)} as unknown as number,prevCellFormula,thisCell?{f:`'${IPC_MEAS_SHEET}'!${thisCell}`} as unknown as number:c.currentQty,{f:`E${er}+F${er}`} as unknown as number,{f:`D${er}-G${er}`} as unknown as number,{f:cbRateCell(ci)} as unknown as number,{f:`G${er}*I${er}`} as unknown as number]);
       ipcRowIdx+=1;
     });
     const lastData=ipcRowIdx-1;
     const totalRow=ipcRowIdx;
     ipcRows.push(["",L("Total Up-to-Date Work Done Value"),"","","","","",{f:`SUM(J${firstData}:J${lastData})`} as unknown as number]);
     ipcBlockTotalRow[bi]=totalRow;
     ipcRowIdx+=1;
     const prevCertRow=ipcRowIdx;
     ipcRows.push([L("Gross Work Done Value (Up-to-Date)"),"",{f:`J${totalRow}`} as unknown as number]); ipcRowIdx+=1;
     ipcRows.push([L("Less: Previous Certified Amount"),"",bi===0?0:{f:Array.from({length:bi},(_,pi)=>`J${ipcBlockTotalRow[pi]}`).join("+")} as unknown as number]); ipcRowIdx+=1;
     const currGrossRow=ipcRowIdx;
     ipcRows.push([L("Current Gross Bill Amount"),"",{f:`C${prevCertRow}-C${prevCertRow+1}`} as unknown as number]); ipcRowIdx+=1;
     const vatRow=ipcRowIdx;
     const vatShare=effectiveVatMode==="full"?1:vatableShare;
     ipcRows.push([`Add: VAT 13% (${effectiveVatMode==="full"?"Full Contract":"Selective"})`,"",{f:`C${currGrossRow}*${vatShare}*0.13`} as unknown as number]); ipcRowIdx+=1;
     const retRow=ipcRowIdx;
     ipcRows.push([`${L("Less: Retention Money")} ${bill.retentionPct}%`,"",{f:`C${currGrossRow}*${bill.retentionPct}/100`} as unknown as number]); ipcRowIdx+=1;
     const tdsRow=ipcRowIdx;
     ipcRows.push([`${L("Less: Advance Income Tax / TDS")} ${bill.tdsPct}%`,"",{f:`C${currGrossRow}*${bill.tdsPct}/100`} as unknown as number]); ipcRowIdx+=1;
     const mobRow=ipcRowIdx;
     ipcRows.push([L("Less: Mobilization Advance Recovery"),"",bill.mobAdvanceRecovery]); ipcRowIdx+=1;
     const netRow=ipcRowIdx;
     ipcRows.push([L("Net Payable Amount to Contractor"),"",{f:`C${currGrossRow}+C${vatRow}-C${retRow}-C${tdsRow}-C${mobRow}`} as unknown as number]);
     ipcBlockNetRow[bi]=netRow;
     ipcRowIdx+=1;
     if(executionMode==="user_committee"){const pcRow=ipcRowIdx;ipcRows.push([`${L("Less: User Committee Public Contribution")} (${fmt(publicContributionPct)}%)`,"",{f:`C${netRow}*${publicContributionPct}/100`} as unknown as number]);ipcRowIdx+=1;ipcRows.push([L("Net Municipality Payable Amount"),"",{f:`C${netRow}-C${pcRow}`} as unknown as number]);ipcRowIdx+=1;}
     ipcRows.push([]); ipcRowIdx+=1;
     void sum;
   });
   if(!data.ipcBills.length){ipcRows.push([L("No running bills yet — create IPC-1 in the Running Bill module.")]);}
   const ipcSheet=XLSX.utils.aoa_to_sheet([[lhPrefix+(data.project.officeName?data.project.officeName.toUpperCase()+" — "+L("Thekka Bill Abstract"):L("Thekka Bill Abstract"))],[L("Project"),data.project.name],[L("Ward No. (वडा नं.)"),normalizeWardLocation(data.project.location,globalData.totalWards)],[L("Fiscal Year"),data.project.year],[L("Execution Mode"),modeLabel(executionMode,language)],[],...ipcRows]);
   ipcSheet["!cols"]=[{wch:8},{wch:52},{wch:10},{wch:16},{wch:18},{wch:16},{wch:16},{wch:16},{wch:16},{wch:22}];
   XLSX.utils.book_append_sheet(wb,ipcSheet,IPC_SHEET);
   /* --- Work Completion sheet: Agreement vs Executed with variation formulas --- */
   const COMP_SHEET="Work Completion";
   const compRows:(string|number)[][]=[];
   const compFirstRow=7;
   completionRows.forEach((r,ci)=>{
     const er=compFirstRow+ci;
     compRows.push([ci+1,r.item.desc,r.item.unit,{f:cbQtyCell(ci)} as unknown as number,r.executedQty,{f:`E${er}-D${er}`} as unknown as number,{f:cbRateCell(ci)} as unknown as number,{f:`D${er}*G${er}`} as unknown as number,{f:`E${er}*G${er}`} as unknown as number,{f:`I${er}-H${er}`} as unknown as number,{f:`IF(D${er}=0,0,F${er}/D${er})`} as unknown as number]);
   });
   const compLastRow=compFirstRow+completionRows.length-1;
   const compTotalRow=compLastRow+1;
   compRows.push([L("TOTAL"),"","","",{f:`SUM(D${compFirstRow}:D${compLastRow})`} as unknown as number,{f:`SUM(E${compFirstRow}:E${compLastRow})`} as unknown as number,{f:`SUM(F${compFirstRow}:F${compLastRow})`} as unknown as number,"",{f:`SUM(H${compFirstRow}:H${compLastRow})`} as unknown as number,{f:`SUM(I${compFirstRow}:I${compLastRow})`} as unknown as number,{f:`SUM(J${compFirstRow}:J${compLastRow})`} as unknown as number,{f:`IF(H${compTotalRow}=0,0,J${compTotalRow}/H${compTotalRow})`} as unknown as number]);
   const compSheet=XLSX.utils.aoa_to_sheet([[lhPrefix+(data.project.officeName?data.project.officeName.toUpperCase()+" — "+L("Work Completion / Variation Statement"):L("Work Completion / Variation Statement"))],[data.completion.certificateTitle],[L("Project"),data.project.name],[L("Ward No. (वडा नं.)"),normalizeWardLocation(data.project.location,globalData.totalWards)],[L("Fiscal Year"),data.project.year],[L("Execution Mode"),modeLabel(executionMode,language)],[L("S.N."),L("BOQ Item Description"),L("Unit"),L("Agreement Qty"),L("Executed Qty"),L("Variation Qty"),L("Rate (NRs.)"),L("Agreement Amount (NRs.)"),L("Executed Amount (NRs.)"),L("Variation Amount (NRs.)"),L("% Variation")],...compRows]);
   compSheet["!cols"]=[{wch:8},{wch:52},{wch:10},{wch:16},{wch:16},{wch:16},{wch:16},{wch:20},{wch:20},{wch:20},{wch:14}];
   XLSX.utils.book_append_sheet(wb,compSheet,COMP_SHEET);
   /* --- Final Bill sheet: contract settlement with retention release (live formulas) --- */
   const FB_SHEET="Final Bill";
   const fbCalc=computeFinalBill({items:ipcItems,bills:data.ipcBills,vatMode:effectiveVatMode,vatableShare,settings:data.finalBill,executionMode,publicContributionPct});
   const fbRows:(string|number)[][]=[
     [lhPrefix+(data.project.officeName?data.project.officeName.toUpperCase()+" — "+L("Final Bill Statement"):L("Final Bill Statement"))],
     [L("Project"),data.project.name],
     [L("Ward No. (वडा नं.)"),normalizeWardLocation(data.project.location,globalData.totalWards)],
     [L("Fiscal Year"),data.project.year],
     [L("Execution Mode"),modeLabel(executionMode,language)],
     [L("Contractor"),data.completion.contractorName],
     [L("Agreement No."),data.completion.agreementNo],
     [L("Final Bill Date"),data.finalBill.finalBillDate],
     [],
     [L("Total Gross Work Done Value (all running bills)"),"",fbCalc.totalGross],
     [L("Add: Total VAT Paid (13%)"),"",fbCalc.totalVat],
     [L("Less: Total Retention Deducted"),"",fbCalc.totalRetention],
     [L("Less: Total TDS Deducted"),"",fbCalc.totalTds],
     [L("Less: Total Mobilization Advance Recovered"),"",fbCalc.totalMobRecovery],
     [L("Net Paid through Running Bills"),"",{f:"C10+C11-C12-C13-C14"} as unknown as number],
     ...(executionMode==="user_committee"?[[`${L("Less: Total Public Contribution")} (${fmt(publicContributionPct)}%)`,"",fbCalc.totalPublicContribution],[L("Net Municipality Payable"),"",fbCalc.netMunicipalityPayable]]:[]),
     [L("Add: Retention Money Released with Final Bill"),"",data.finalBill.retentionRelease],
     [L("Add / Less: Other Final Adjustments"),"",data.finalBill.otherAdjustments],
     [L("Final Payable Amount"),"",{f:`C${executionMode==="user_committee"?18:16}+C${executionMode==="user_committee"?19:17}`} as unknown as number],
     [L("Total Contract Value Settled (Net Paid + Final Payable)"),"",{f:`C15+C${executionMode==="user_committee"?20:18}`} as unknown as number],
     [L("Retention Still Held"),"",data.finalBill.retentionHeld],
     [L("Defect Liability Period (months)"),"",data.finalBill.dlpMonths],
     [],
     [L("Remarks"),data.finalBill.finalBillRemarks],
     [L("Amount in words (Final Payable)"),amountWords(fbCalc.finalPayable,language)],
   ];
   const fbSheet=XLSX.utils.aoa_to_sheet(fbRows);
   fbSheet["!cols"]=[{wch:56},{wch:30},{wch:22}];
   XLSX.utils.book_append_sheet(wb,fbSheet,FB_SHEET);
   /* --- Materials & Manpower sheet (consolidated resources) --- */
   const MM_SHEET="Materials & Manpower";
   const mmRows:(string|number)[][]=[...(lhLines.length?[[lhPrefix.replace(/ — $/,"")]]:[]),[L("Execution Mode"),modeLabel(executionMode,language)],[],[L("Consolidated Materials")],[L("Material"),L("Unit"),L("Quantity"),L("Rate (NRs.)"),L("Amount (NRs.)"),L("Remarks / Equivalent")]];
   Object.entries(totals).filter(([k])=>rateCategoryOf(k)==="material").forEach(([k,v])=>mmRows.push([rateLabel(k,language),rateUnit(k),v,data.rates[k]||0,v*(data.rates[k]||0),k==="cement_tonne"?`${fmt(v*20)} x 50kg bags @ NRs. 690.00`:""]));
   mmRows.push([],[L("Manpower Summary")],[L("Labour"),L("Man-days"),L("Daily Rate (NRs.)"),L("Total Cost (NRs.)")]);
   Object.entries(totals).filter(([k])=>rateCategoryOf(k)==="labour").forEach(([k,v])=>mmRows.push([rateLabel(k,language),v,data.rates[k]||0,v*(data.rates[k]||0)]));
   mmRows.push([],[L("Equipment Summary")],[L("Equipment"),L("Hours"),L("Hourly Rate (NRs.)"),L("Total Cost (NRs.)")]);
   Object.entries(totals).filter(([k])=>rateCategoryOf(k)==="equipment").forEach(([k,v])=>mmRows.push([rateLabel(k,language),v,data.rates[k]||0,v*(data.rates[k]||0)]));
   const mmSheet=XLSX.utils.aoa_to_sheet(mmRows);
   mmSheet["!cols"]=[{wch:36},{wch:12},{wch:16},{wch:18},{wch:20},{wch:32}];
   XLSX.utils.book_append_sheet(wb,mmSheet,MM_SHEET);
   /* --- Summary sheet (Master Executive Summary) — built last, references BOQ/IPC/Completion --- */
   const SUM_SHEET="Summary";
   const sumRows:(string|number)[][]=[
     [lhPrefix+(data.project.officeName?data.project.officeName.toUpperCase()+" — MASTER EXECUTIVE SUMMARY":"MASTER EXECUTIVE SUMMARY")],
     [L("Project"),data.project.name],
     [L("Ward No. (वडा नं.)"),normalizeWardLocation(data.project.location,globalData.totalWards)],
     [L("Fiscal Year"),data.project.year],
     [L("Execution Mode"),modeLabel(executionMode,language)],
     [L("Prepared By"),data.project.prepared],
     [],
     [L("Agreement Amount (As per Contract BOQ)"),"",{f:`'${CB_SHEET}'!F${cbGrandRow}`} as unknown as number],
     [L("Total Billed Amount (Gross Work Done)"),"",data.ipcBills.length?{f:`'${IPC_SHEET}'!J${ipcBlockTotalRow[data.ipcBills.length-1]}`} as unknown as number:0],
     [L("Total VAT"),"",executiveSummary.totalVat],
     [L("Total Retention Money"),"",executiveSummary.totalRetention],
     [L("Total TDS"),"",executiveSummary.totalTds],
     [L("Total Mobilization Advance Recovery"),"",executiveSummary.totalMobRecovery],
     [L("Net Paid to Contractor"),"",executiveSummary.netPaid],
     ...(executionMode==="user_committee"?[[`${L("Less: Total Public Contribution")} (${fmt(publicContributionPct)}%)`,"",executiveSummary.totalPublicContribution],[L("Net Municipality Payable"),"",executiveSummary.netMunicipalityPayable]]:[]),
     [L("Physical Progress %"),"",Number(((Number(executiveSummary.physicalProgressPct)||0)/100).toFixed(4))],
     [L("Financial Progress %"),"",Number(((Number(executiveSummary.financialProgressPct)||0)/100).toFixed(4))],
     [],
     [L("Amount in words"),amountWords(executionMode==="user_committee"?executiveSummary.netMunicipalityPayable:executiveSummary.netPaid,language)],
   ];
   const sumSheet=XLSX.utils.aoa_to_sheet(sumRows);
   sumSheet["!cols"]=[{wch:44},{wch:30},{wch:22}];
   XLSX.utils.book_append_sheet(wb,sumSheet,SUM_SHEET);
   XLSX.writeFile(wb,municipalitySlug(municipalityProfile)+"-cost-report.xlsx");
 };
 const bulkAdd=()=>{if(!paste)return; const sheet=paste; const items=bulk.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{const [label,q]=line.split(/[\t,;]/).map(v=>v.trim());const n=norms.find(x=>x.sheet===sheet&&(x.desc.toLowerCase().includes(label.toLowerCase())||label.toLowerCase()===x.id.toLowerCase()||x.desc.toLowerCase().includes(`norms ${label.toLowerCase()}`)));const qty=Number(String(q??"").replace(/,/g,""));return n&&Number.isFinite(qty)&&qty>0?{id:uid(),normId:n.id,quantity:qty}:null;}).filter(Boolean) as Row[];if(items.length)update(s=>({...s,rows:sheet===1?{...s.rows,building:[...s.rows.building,...items]}:{...s.rows,road:[...s.rows.road,...items]}}));setBulk("");setPaste(null);showNotice(`${items.length} BOQ rows imported`);};
 const createCustom=()=>{if(!isAdmin){showNotice(MASTER_LOCK_TOOLTIP);return;}if(!customForm.desc.trim())return;const norm:Norm={id:`custom-${uid()}`,sheet:customForm.sheet,desc:customForm.desc.trim(),unit:customForm.unit,resources:{skilled_md:0,semiskilled_md:0,unskilled_md:0}};update(s=>({...s,custom:[...s.custom,norm]}));setCustomOpen(false);setCustomForm({...customForm,desc:""});showNotice("Custom norm created. Edit its resources below.");};
 /* Exact 9-tab sequential workspace navigation (left → right):
    Dashboard · 1 Project Details · 2 BOQ & Rates · 3 Quantity Estimate ·
    4 Rate Analysis · 5 AoC · 6 Running Bill (IPC) · 7 Thekka Bill ·
    8 Work Completion. BOQ & Rates sits BEFORE the Detail Quantity
    Estimate so the measurement sheet links straight into it.
    Legacy ids (contractboq / building / road / summary / rates) stay routable
    via setTab() from in-page buttons but are intentionally NOT rendered here. */
 const tabLabels=workspaceTabLabels(executionMode);
 const tabOptions=[{id:"dashboard",label:tabLabels.dashboard,icon:Gauge},{id:"detail",label:tabLabels.detail,icon:ClipboardList},{id:"boq",label:tabLabels.boq,icon:ClipboardList},{id:"estimate",label:tabLabels.estimate,icon:Ruler},{id:"resources",label:tabLabels.resources,icon:Package},{id:"aoc",label:tabLabels.aoc,icon:FileSpreadsheet},{id:"runningbill",label:tabLabels.runningbill,icon:ReceiptText},{id:"thekkabill",label:tabLabels.thekkabill,icon:ListOrdered},{id:"completion",label:tabLabels.completion,icon:BadgeCheck}];
 const stepTabIds=["detail","boq","estimate","resources","aoc","runningbill","thekkabill","completion"];
 const settingsModal=<SettingsModal open={settingsOpen} onClose={()=>setSettingsOpen(false)} data={data} update={update} ratesEdit={ratesEdit} precision={precision} isAdmin={isAdmin} onDownloadBackup={downloadBackup} onRestoreClick={()=>backupInputRef.current?.click()} staffDirectory={staffDirectory} onStaffDirectoryChange={setStaffDirectory} cloudProfiles={cloudProfiles} staffForm={staffForm} setStaffForm={setStaffForm} staffBusy={staffBusy} staffError={staffError} onCreateStaff={createStaffAccount} onUpdateCloudProfile={updateCloudProfile} cloudStatus={cloudStatus} onOpenNormsImport={()=>{setSettingsOpen(false);setTab("rates");}} norms={norms} resourceLabel={(key:string)=>rateLabel(key,language)} resourceCategory={(key:string)=>rateCategoryOf(key)} executionMode={executionMode} onSaveNorm={edited=>update(s=>edited.id.startsWith("custom-")?{...s,custom:s.custom.map(n=>n.id===edited.id?edited:n)}:{...s,norms:s.norms.map(n=>n.id===edited.id?edited:n)})} onDuplicateNorm={copy=>update(s=>({...s,custom:[...s.custom,copy]}))} onResetNorms={()=>update(s=>({...s,norms:applyExactCoefficients(s.norms)}))} rateRegistry={rateRegistry} toggleVatable={toggleVatable} onAddCustomRate={item=>{if(!isAdmin){showNotice(MASTER_LOCK_TOOLTIP);return;}update(s=>({...s,customRates:[...s.customRates,item],rates:{...s.rates,[item.key]:item.rate},removedRateKeys:s.removedRateKeys.filter(k=>k!==item.key)}));showNotice(`नयाँ दररेट थपियो: ${item.name_ne} (New rate added)`);}} pendingNorms={pendingNormsList} currentUserId={cloudUserId} currentUserName={cloudProfile?.fullName||cloudProfile?.email||""} currentRole={currentRole} pendingResourceOptions={pendingResourceOptions} onProposePendingNorm={handleProposePendingNorm} onApprovePendingNorm={handleApprovePendingNorm} onRejectPendingNorm={handleRejectPendingNorm} onUsePendingLocally={handleUsePendingLocally}/>;
 /* --- DoR Equipment Rate Calculator (full-screen overlay): applies the
        calculated hourly rates into Master Rates (global rates).
        District inputs save to master_settings.rates.dor_equipment_inputs
        via pushDorEquipmentInputs (engineer_admin only) — existing rates
        are never overwritten by saving inputs. --- */
 const saveDorEquipmentInputs=(inputs:DistrictEquipmentInputs)=>{if(!isAdmin){showNotice(MASTER_LOCK_TOOLTIP);return;}const normalized=normalizeDistrictEquipmentInputs(inputs);update(s=>({...s,dorEquipmentInputs:normalized}));if(supabase&&isSupabaseConfigured&&cloudUserIdRef.current){void pushDorEquipmentInputs(normalized,cloudUserIdRef.current).then(ok=>{if(ok)showNotice(language==="ne"?"जिल्ला दरहरू क्लाउडमा सुरक्षित भयो":"District rates saved to cloud");});}showNotice(language==="ne"?"जिल्ला दरहरू पूर्वनिर्धारितका रूपमा सुरक्षित भयो":"District defaults saved");};
 const applyDorEquipmentToRateAnalysis=(norm:DorEquipmentNorm,totalHourlyRate:number)=>{const key=`dor_${norm.sn}_hr`;const label=language==="ne"?norm.equipmentNp:norm.equipment;update(s=>{const exists=s.customRates.some(r=>r.key===key);const customRates=exists?s.customRates.map(r=>r.key===key?{...r,rate:totalHourlyRate}:r):[...s.customRates,{key,category:"equipment" as const,name_ne:norm.equipmentNp,name_en:norm.equipment,unit:"Hour",rate:totalHourlyRate,isDefault:false,isVatable:true}];const rates={...s.rates,[key]:totalHourlyRate};const removedRateKeys=s.removedRateKeys.filter(k=>k!==key);const targetRowId=document.body.dataset.focusRateRow||"";const targetNormId=targetRowId?([...s.rows.building,...s.rows.road].find(r=>r.id===targetRowId)?.normId||""):"";const patchNorm=(n:Norm)=>{if(!targetNormId||n.id!==targetNormId)return n;return {...n,resources:{...n.resources,[key]:(n.resources[key]||0)+1}};};return {...s,rates,customRates,removedRateKeys,norms:s.norms.map(patchNorm),custom:s.custom.map(patchNorm)};});showNotice(language==="ne"?`${label} दर विश्लेषणमा थपियो`:`${label} added to Rate Analysis`);};
 const dorModal=<DorEquipmentCalculatorModal open={dorOpen} onClose={()=>setDorOpen(false)} language={language} precision={precision} canEdit={isAdmin} savedInputs={normalizeDistrictEquipmentInputs(data.dorEquipmentInputs)} onSaveInputs={saveDorEquipmentInputs} onApplyToMasterRates={rates=>{if(!isAdmin){showNotice(MASTER_LOCK_TOOLTIP);return;}update(s=>({...s,rates:{...s.rates,...rates},customRates:s.customRates.map(r=>rates[r.key]!==undefined?{...r,rate:rates[r.key]}:r)}));showNotice(language==="ne"?"DoR दरहरू मास्टर रेटमा लागू भयो":"DoR equipment rates applied to Master Rates");}} onApplyToRateAnalysis={applyDorEquipmentToRateAnalysis}/>;
 /* --- Admin User Management modal (Engineer Admin only): list every
        registered user with role dropdown, activate/deactivate toggle and
        delete. The Admin cannot deactivate or delete their own account. --- */
 const usersModal=usersOpen&&isAdmin?<div className="modal-backdrop print:hidden" onClick={()=>setUsersOpen(false)}><div className="modal users-modal gov-modal" onClick={e=>e.stopPropagation()}><div className="modal-head gov-modal-head"><div><span className="section-eyebrow gov-eyebrow">ADMIN · कर्मचारी व्यवस्थापन</span><h3>कर्मचारी व्यवस्थापन (Users)</h3><p>सबै दर्ता भएका प्रयोगकर्ताहरू — भूमिका परिवर्तन, सक्रिय/निष्क्रिय, पासवर्ड रिसेट र हटाउने कार्य यहाँबाट गर्नुहोस्। (All registered users — change roles, activate/deactivate, reset password, or delete.)</p></div><button type="button" className="icon-btn" onClick={()=>setUsersOpen(false)} aria-label="Close users"><X size={18}/></button></div><div className="table-wrap users-table-wrap"><table className="report-table users-table"><thead><tr><th>Full Name (पूरा नाम)</th><th>Designation (पद)</th><th>Email (इमेल)</th><th>Role (भूमिका)</th><th>Status (स्थिति)</th><th className="print:hidden">Actions (कार्य)</th></tr></thead><tbody>{cloudProfiles.map(p=>{const isSelf=!!cloudProfile&&p.id===cloudProfile.id;const busy=usersBusyId===p.id;return <tr key={p.id} className={p.isActive?"":"user-row-inactive"}><td><b>{p.fullName||"—"}</b>{isSelf&&<span className="user-self-badge">तपाईं (You)</span>}</td><td>{p.designation||"—"}</td><td>{p.email}</td><td><select className="user-role-select" value={p.role} disabled={busy||isSelf} title={isSelf?"तपाईं आफ्नो भूमिका परिवर्तन गर्न सक्नुहुन्न। (You cannot change your own role.)":undefined} onChange={e=>void handleAdminChangeRole(p.id,e.target.value as SupabaseRole)} aria-label={`Role for ${p.email}`}><option value="sub_engineer">Sub-Engineer / Operator (sub_engineer)</option><option value="engineer_admin">Engineer - Admin (engineer_admin)</option><option value="cao">CAO (cao)</option></select></td><td><span className={`user-status-badge ${p.isActive?"status-active":"status-inactive"}`}>{p.isActive?"सक्रिय (Active)":"निष्क्रिय (Inactive)"}</span></td><td className="print:hidden"><div className="user-row-actions"><button type="button" className="btn btn-outline user-reset-btn" disabled={busy} title="Reset Password (पासवर्ड फेर्नुहोस्) — इमेल नपठाई तुरुन्तै नयाँ पासवर्ड सेट गर्नुहोस् (Instant reset, no email)" onClick={()=>openAdminResetPassword(p)}><KeyRound size={14}/> Reset Password (पासवर्ड फेर्नुहोस्)</button><button type="button" className={`btn btn-outline user-toggle-btn ${p.isActive?"is-active":"is-inactive"}`} disabled={busy||isSelf} title={isSelf?"तपाईं आफ्नो खाता निष्क्रिय गर्न सक्नुहुन्न। (You cannot deactivate your own account.)":p.isActive?"निष्क्रिय गर्नुहोस् (Deactivate)":"सक्रिय गर्नुहोस् (Activate)"} onClick={()=>void handleAdminToggleActive(p)}>{p.isActive?"निष्क्रिय (Deactivate)":"सक्रिय (Activate)"}</button><button type="button" className="btn btn-outline user-delete-btn" disabled={busy||isSelf} title={isSelf?"तपाईं आफ्नो खाता हटाउन सक्नुहुन्न। (You cannot delete your own account.)":"हटाउनुहोस् (Delete)"} onClick={()=>void handleAdminDeleteUser(p)}><Trash2 size={14}/> हटाउनुहोस्</button></div></td></tr>;})}{!cloudProfiles.length&&<tr><td colSpan={6} className="muted-cell">प्रयोगकर्ताहरू लोड हुँदैछन्… (Loading users…)</td></tr>}</tbody></table></div><div className="modal-actions"><button type="button" className="btn btn-outline" onClick={()=>{void refreshCloudProfiles();}}><RefreshCw size={14}/> Refresh</button><button type="button" className="btn btn-primary" onClick={()=>setUsersOpen(false)}><Check size={15}/> Done</button></div></div></div>:null;
 /* --- Admin Instant Password Reset modal (Engineer Admin only): sets a
        new password for the selected staff member via the
        `admin_reset_user_password` RPC — no email is sent, so Supabase's
        2-email/hour free rate limit never applies. --- */
 const adminResetModal=adminResetTarget&&isAdmin?<div className="modal-backdrop print:hidden admin-reset-backdrop" onClick={closeAdminResetPassword}><div className="modal admin-reset-modal gov-modal" onClick={e=>e.stopPropagation()}><div className="modal-head gov-modal-head"><div><span className="section-eyebrow gov-eyebrow">ADMIN · तुरुन्त पासवर्ड रिसेट (Instant Reset)</span><h3>Reset Password (पासवर्ड फेर्नुहोस्)</h3><p><b>{adminResetTarget.fullName||adminResetTarget.email}</b> ({adminResetTarget.email}) — नयाँ पासवर्ड राख्नुहोस्, इमेल पठाइँदैन। (Set a new password — no email is sent.)</p></div><button type="button" className="icon-btn" onClick={closeAdminResetPassword} aria-label="Close password reset"><X size={18}/></button></div><form onSubmit={e=>{e.preventDefault();e.stopPropagation();void submitAdminResetPassword();}}><label className="field modal-field login-field"><span>New Password (नयाँ पासवर्ड) — min. 6 characters</span><span className="password-wrap login-input-wrap"><KeyRound size={16}/><input autoFocus type={adminResetShow?"text":"password"} value={adminResetPassword} onChange={e=>setAdminResetPassword(e.target.value)} placeholder="•••••••• (min. 6 characters)" autoComplete="new-password"/><button type="button" className="password-eye" onClick={()=>setAdminResetShow(v=>!v)} title={adminResetShow?"Password लुकाउनुहोस् (Hide password)":"Password देखाउनुहोस् (Show password)"} aria-label={adminResetShow?"Hide password":"Show password"}>{adminResetShow?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label><label className="field modal-field login-field"><span>Confirm Password (पासवर्ड पुष्टि)</span><span className="password-wrap login-input-wrap"><KeyRound size={16}/><input type={adminResetShow?"text":"password"} value={adminResetConfirm} onChange={e=>setAdminResetConfirm(e.target.value)} placeholder="••••••••" autoComplete="new-password"/></span></label>{adminResetError&&<p className="pin-error login-error"><CircleAlert size={15}/><span>{adminResetError}</span></p>}<p className="form-hint">यो पासवर्ड तुरुन्तै लागू हुन्छ — प्रयोगकर्ताले नयाँ पासवर्डबाट लगइन गर्न सक्छन्। (Takes effect instantly — the user can log in with the new password right away.)</p><div className="modal-actions login-actions"><button type="button" className="btn btn-outline" onClick={closeAdminResetPassword}>Cancel</button><button type="submit" className="btn btn-primary login-submit" disabled={adminResetBusy}>{adminResetBusy?<Loader2 size={15} className="spin-once"/>:<KeyRound size={15}/>} {adminResetBusy?"रिसेट हुँदैछ… (Resetting…)":"Reset Password (पासवर्ड फेर्नुहोस्)"}</button></div></form></div></div>:null;
 const newProjectModal=newProjectOpen?<div className="modal-backdrop print:hidden" onClick={()=>setNewProjectOpen(false)}><div className="modal gov-modal" onClick={e=>e.stopPropagation()}><div className="modal-head gov-modal-head"><div><span className="section-eyebrow gov-eyebrow">PROJECT LIST · परियोजना सूची</span><h3>Add New Project (नयाँ परियोजना थप्नुहोस्)</h3><p>Choose the execution mode — overhead, VAT, public contribution and IPC deductions follow automatically.</p></div><button className="icon-btn" onClick={()=>setNewProjectOpen(false)}><X size={18}/></button></div><label className="field modal-field"><span>Project name (परियोजनाको नाम)</span><input autoFocus value={newProjectForm.name} onChange={e=>setNewProjectForm({...newProjectForm,name:e.target.value})} placeholder="e.g. Ward Road Gravelling"/></label><label className="field modal-field"><span>Ward No. (वडा नं.)</span><select value={normalizeWardLocation(newProjectForm.location,globalData.totalWards)} onChange={e=>setNewProjectForm({...newProjectForm,location:e.target.value})} aria-label="Ward No. (वडा नं.)">{buildWardOptions(normalizeTotalWards(globalData.totalWards)).map(w=><option key={w} value={w}>{w}</option>)}<option value={UNASSIGNED_WARD_VALUE}>{UNASSIGNED_WARD_VALUE}</option></select></label><label className="field modal-field"><span>Fiscal year (आर्थिक वर्ष)</span><input value={newProjectForm.year} onChange={e=>setNewProjectForm({...newProjectForm,year:e.target.value})} placeholder="2083/084"/></label><span className="field modal-field"><span>Execution Mode (कार्यान्वयन विधि)</span></span><div className="new-project-mode"><button type="button" className={`new-project-mode-btn ${newProjectForm.executionMode==="user_committee"?"active-uc":""}`} onClick={()=>setNewProjectForm({...newProjectForm,executionMode:"user_committee"})}><b><Users size={14}/> उपभोक्ता समिति (User Committee)</b><small>Overhead 0% · Selective VAT on purchased materials · जनसहभागिता {fmt(publicContributionPct)}% · Retention/TDS 0%</small></button><button type="button" className={`new-project-mode-btn ${newProjectForm.executionMode==="contract"?"active-contract":""}`} onClick={()=>setNewProjectForm({...newProjectForm,executionMode:"contract"})}><b><FileSignature size={14}/> ठेक्का (Contract / Tender)</b><small>Overhead 15% · Full 13% VAT · Contractor Quoted Rates · Retention 5% · TDS 1.5%</small></button></div><div className="modal-actions"><button className="btn btn-outline" onClick={()=>setNewProjectOpen(false)}>Cancel</button><button className="btn btn-primary" onClick={createNewProject}><Plus size={15}/> Add Project</button></div></div></div>:null;
  const loginModal=loginOpen?<div className="modal-backdrop print:hidden" onClick={closeLoginModal}><div className="modal login-modal gov-modal" onClick={e=>e.stopPropagation()} onSubmit={e=>{e.preventDefault();e.stopPropagation();}}><div className="login-hero gov-modal-head"><span className="login-hero-icon"><Lock size={22}/></span><div className="login-hero-text"><span className="section-eyebrow gov-eyebrow">SUPABASE AUTH · लगइन / दर्ता</span><h3>{resetMode==="setnew"?"नयाँ पासवर्ड सेट गर्नुहोस् (Set New Password)":resetMode==="forgot"?"पासवर्ड बिर्सनुभयो? (Forgot Password)":authTab==="signup"?"नयाँ दर्ता (Sign Up)":"लगइन (Login)"}</h3><p>{resetMode==="setnew"?"नयाँ Password राख्नुहोस्। (Enter your new password.)":resetMode==="forgot"?"आफ्नो Email लेख्नुहोस् — Password reset link पठाइनेछ। (Enter your email — a reset link will be sent.)":authTab==="signup"?"नयाँ खाता बनाउनुहोस् — सबै नयाँ प्रयोगकर्ता Sub-Engineer / Operator (sub_engineer) का रूपमा दर्ता हुन्छन्। (Create your account — every new user registers as Sub-Engineer / Operator.)":"आफ्नो Email र Password राख्नुहोस् — भूमिका तपाईंको Supabase profile बाट स्वतः आउँछ। (Enter your email & password — your role comes from your Supabase profile.)"}</p></div><button className="icon-btn login-close" onClick={closeLoginModal} aria-label="Close login"><X size={18}/></button></div>{resetMode==="setnew"?<form onSubmit={e=>{e.preventDefault();e.stopPropagation();void handleSetNewPassword();}}><label className="field modal-field login-field"><span>New Password (नयाँ पासवर्ड)</span><span className="password-wrap login-input-wrap"><KeyRound size={16}/><input autoFocus type={showPassword?"text":"password"} value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="••••••••" autoComplete="new-password"/><button type="button" className="password-eye" onClick={()=>setShowPassword(v=>!v)} title={showPassword?"Password लुकाउनुहोस् (Hide password)":"Password देखाउनुहोस् (Show password)"} aria-label={showPassword?"Hide password":"Show password"}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label><label className="field modal-field login-field"><span>Confirm Password (पासवर्ड पुष्टि)</span><span className="password-wrap login-input-wrap"><KeyRound size={16}/><input type={showPassword?"text":"password"} value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="••••••••" autoComplete="new-password"/></span></label>{resetError&&<p className="pin-error login-error"><CircleAlert size={15}/><span>{resetError}</span></p>}<div className="modal-actions login-actions"><button type="button" className="btn btn-outline" onClick={closeLoginModal}>Cancel</button><button type="submit" className="btn btn-primary login-submit" disabled={resetBusy}>{resetBusy?<Loader2 size={15} className="spin-once"/>:<KeyRound size={15}/>} {resetBusy?"सेभ हुँदैछ… (Saving…)":"Set New Password"}</button></div></form>:<><div className="auth-tabs" role="tablist" aria-label="Login or Sign Up"><button type="button" role="tab" aria-selected={authTab==="login"} className={`auth-tab ${authTab==="login"?"active":""}`} onClick={()=>{setAuthTab("login");setResetMode("login");setLoginError("");setSignupError("");setSignupMsg("");setLoginCaptcha("");setLoginCaptchaError("");setLoginTurnstileToken("");setLoginCaptchaRefresh(n=>n+1);}}><LogIn size={15}/> लगइन (Login)</button><button type="button" role="tab" aria-selected={authTab==="signup"} className={`auth-tab ${authTab==="signup"?"active":""}`} onClick={()=>{setAuthTab("signup");setResetMode("login");setLoginError("");setSignupError("");setSignupMsg("");setSignupCaptcha("");setSignupCaptchaError("");setSignupTurnstileToken("");setSignupCaptchaRefresh(n=>n+1);}}><UserPlus size={15}/> नयाँ दर्ता (Sign Up)</button></div>{authTab==="signup"?<form onSubmit={e=>{e.preventDefault();e.stopPropagation();void submitSignup();}}><label className="field modal-field login-field"><span>Full Name (पूरा नाम)</span><span className="login-input-wrap"><UserRound size={16}/><input autoFocus value={signupForm.fullName} onChange={e=>setSignupForm({...signupForm,fullName:e.target.value})} placeholder="e.g. Er. Ram Bahadur Thapa" autoComplete="name"/></span></label><label className="field modal-field login-field"><span>Designation (पद - e.g., Sub-Engineer / Computer Operator)</span><span className="login-input-wrap"><Briefcase size={16}/><input value={signupForm.designation} onChange={e=>setSignupForm({...signupForm,designation:e.target.value})} placeholder="e.g. Sub-Engineer / Computer Operator" autoComplete="organization-title"/></span></label><label className="field modal-field login-field"><span>Personal Email / Gmail (व्यक्तिगत इमेल)</span><span className="login-input-wrap"><Mail size={16}/><input value={signupForm.email} onChange={e=>setSignupForm({...signupForm,email:e.target.value})} placeholder="you@gmail.com" autoComplete="email" inputMode="email"/></span></label><label className="field modal-field login-field"><span>Password (पासवर्ड)</span><span className="password-wrap login-input-wrap"><KeyRound size={16}/><input type={showPassword?"text":"password"} value={signupForm.password} onChange={e=>setSignupForm({...signupForm,password:e.target.value})} placeholder="•••••••• (min. 6 characters)" autoComplete="new-password"/><button type="button" className="password-eye" onClick={()=>setShowPassword(v=>!v)} title={showPassword?"Password लुकाउनुहोस् (Hide password)":"Password देखाउनुहोस् (Show password)"} aria-label={showPassword?"Hide password":"Show password"}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label><p className="login-role-hint">नयाँ दर्ता स्वतः <b>Sub-Engineer / Operator (sub_engineer)</b> का रूपमा हुन्छ। Engineer (Admin) ले पछि भूमिका परिवर्तन गर्न सक्नुहुन्छ। (New accounts always start as Sub-Engineer / Operator — the Engineer Admin can change roles later.)</p><SecurityCaptcha id="modal-signup-captcha-input" value={signupCaptcha} onChange={v=>{setSignupCaptcha(v);if(signupCaptchaError)setSignupCaptchaError("");}} onCodeChange={setSignupCaptchaCode} refreshSignal={signupCaptchaRefresh} failedSignal={signupCaptchaFailed} onExpired={()=>setSignupCaptchaError(CAPTCHA_EXPIRED_MESSAGE)} onLockedChange={setSignupCaptchaLocked} disabled={signupBusy} invalid={!!signupCaptchaError}/><TurnstileCaptcha onTokenChange={setSignupTurnstileToken} resetSignal={signupCaptchaRefresh} disabled={signupBusy}/>{signupCaptchaError&&<p className="pin-error login-error login-error-alert" role="alert"><CircleAlert size={15}/><span>{signupCaptchaError}</span></p>}{signupError&&<p className="pin-error login-error"><CircleAlert size={15}/><span>{signupError}</span></p>}{signupMsg&&<div className="signup-confirm-box" role="status"><Mail size={18}/><span>{signupMsg}</span></div>}<div className="modal-actions login-actions"><button type="button" className="btn btn-outline" onClick={closeLoginModal}>Cancel</button><button type="submit" className="btn btn-primary login-submit" disabled={signupBusy||signupCaptchaLocked}>{signupBusy?<Loader2 size={15} className="spin-once"/>:<UserPlus size={15}/>} {signupBusy?"दर्ता हुँदैछ… (Signing up…)":"नयाँ दर्ता (Sign Up)"}</button></div></form>:<><p className="login-role-hint"><b>☁️ Cloud Mode</b> — Email & Password बाट लगइन गर्नुहोस्। तपाईंको भूमिका (Sub-Engineer / Engineer Admin / CAO) Supabase <b>user_profiles</b> बाट स्वतः निर्धारण हुन्छ।</p><form onSubmit={e=>{e.preventDefault();e.stopPropagation();if(resetMode==="forgot"){void handleForgotPassword();}else{void submitLogin();}}}><label className="field modal-field login-field"><span>Email Address (इमेल)</span><span className="login-input-wrap"><UserRound size={16}/><input autoFocus value={loginId} onChange={e=>setLoginId(e.target.value)} placeholder={municipalityProfile.email&&municipalityProfile.email.includes("@")?"you@"+municipalityProfile.email.split("@")[1]:"you@example.gov.np"} autoComplete="username" inputMode="email"/></span></label>{resetMode==="login"&&<><label className="field modal-field login-field"><span>Password (पासवर्ड)</span><span className="password-wrap login-input-wrap"><KeyRound size={16}/><input type={showPassword?"text":"password"} value={loginPassword} onChange={e=>setLoginPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password"/><button type="button" className="password-eye" onClick={()=>setShowPassword(v=>!v)} title={showPassword?"Password लुकाउनुहोस् (Hide password)":"Password देखाउनुहोस् (Show password)"} aria-label={showPassword?"Hide password":"Show password"}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label><button type="button" className="forgot-password-link" onClick={()=>{setResetMode("forgot");setResetError("");setResetMsg("");setLoginError("");}}>पासवर्ड बिर्सनुभयो? (Forgot Password)</button><SecurityCaptcha id="modal-login-captcha-input" value={loginCaptcha} onChange={v=>{setLoginCaptcha(v);if(loginCaptchaError)setLoginCaptchaError("");}} onCodeChange={setLoginCaptchaCode} refreshSignal={loginCaptchaRefresh} failedSignal={loginCaptchaFailed} onExpired={()=>setLoginCaptchaError(CAPTCHA_EXPIRED_MESSAGE)} onLockedChange={setLoginCaptchaLocked} disabled={loginBusy} invalid={!!loginCaptchaError}/><TurnstileCaptcha onTokenChange={setLoginTurnstileToken} resetSignal={loginCaptchaRefresh} disabled={loginBusy}/>{loginCaptchaError&&<p className="pin-error login-error login-error-alert" role="alert"><CircleAlert size={15}/><span>{loginCaptchaError}</span></p>}</>}{resetMode==="forgot"&&<p className="login-role-hint">Email लेखेर <b>Send Reset Link</b> थिच्नुहोस् — Supabase बाट reset link आउँछ। (Enter your email and tap Send Reset Link — Supabase will email you a reset link.)</p>}{loginError&&<p className="pin-error login-error login-error-alert"><CircleAlert size={15}/><span>{loginError}</span></p>}{resetError&&<p className="pin-error login-error"><CircleAlert size={15}/><span>{resetError}</span></p>}{resetMsg&&<p className="login-success-msg"><Mail size={15}/><span>{resetMsg}</span></p>}{signupMsg&&<div className="signup-confirm-box" role="status"><Mail size={18}/><span>{signupMsg}</span></div>}<div className="modal-actions login-actions">{resetMode==="forgot"?<><button type="button" className="btn btn-outline" onClick={()=>{setResetMode("login");setResetError("");setResetMsg("");}}>← Back to Login</button><button type="submit" className="btn btn-primary login-submit" disabled={resetBusy}>{resetBusy?<Loader2 size={15} className="spin-once"/>:<Mail size={15}/>} {resetBusy?"पठाउँदैछ… (Sending…)":"Send Reset Link"}</button></>:<><button type="button" className="btn btn-outline" onClick={closeLoginModal}>Cancel</button><button type="submit" className="btn btn-primary login-submit" disabled={loginBusy||loginCaptchaLocked}>{loginBusy?<Loader2 size={15} className="spin-once"/>:<Lock size={15}/>} {loginBusy?"लगइन हुँदैछ… / Signing in…":"Login"}</button></>}</div></form></>}</>}<p className="login-footnote"><ShieldCheck size={13}/> परिवर्तनहरू स्वतः Supabase Cloud मा Sync हुन्छन् — सबै कर्मचारीले तुरुन्तै देख्छन्। (Changes auto-sync to Supabase Cloud — visible to all staff instantly.)</p></div></div>:null;
/* --- LOGIN GATE: while the initial session hydrates show the centered
   loading spinner; when logged out (`!user`) render the full-screen
   Government Login Portal INSTEAD of the dashboard. The dashboard
   below only opens after successful authentication. --- */
if(authLoading&&!isRecoverySession&&!authInFlight){return <PortalLoadingScreen/>;}
if((!isAuthenticated||authInFlight)&&!isRecoverySession){return <GovernmentLoginPortal language={language} setLanguage={setLanguage} letterhead={globalData.letterhead} municipality={municipalityProfile} authTab={authTab} setAuthTab={setAuthTab} resetMode={resetMode} setResetMode={setResetMode} loginId={loginId} setLoginId={setLoginId} loginPassword={loginPassword} setLoginPassword={setLoginPassword} showPassword={showPassword} setShowPassword={setShowPassword} loginError={loginError} loginBusy={loginBusy} loginCaptcha={loginCaptcha} setLoginCaptcha={setLoginCaptcha} loginCaptchaCode={loginCaptchaCode} setLoginCaptchaCode={setLoginCaptchaCode} loginCaptchaRefresh={loginCaptchaRefresh} setLoginCaptchaRefresh={setLoginCaptchaRefresh} loginCaptchaFailed={loginCaptchaFailed} setLoginCaptchaFailed={setLoginCaptchaFailed} loginCaptchaLocked={loginCaptchaLocked} setLoginCaptchaLocked={setLoginCaptchaLocked} loginTurnstileToken={loginTurnstileToken} setLoginTurnstileToken={setLoginTurnstileToken} onSubmitLogin={()=>void submitLogin()} onForgotPassword={()=>void handleForgotPassword()} signupForm={signupForm} setSignupForm={setSignupForm} signupError={signupError} signupMsg={signupMsg} signupBusy={signupBusy} signupCaptcha={signupCaptcha} setSignupCaptcha={setSignupCaptcha} signupCaptchaCode={signupCaptchaCode} setSignupCaptchaCode={setSignupCaptchaCode} signupCaptchaRefresh={signupCaptchaRefresh} setSignupCaptchaRefresh={setSignupCaptchaRefresh} signupCaptchaFailed={signupCaptchaFailed} setSignupCaptchaFailed={setSignupCaptchaFailed} signupCaptchaLocked={signupCaptchaLocked} setSignupCaptchaLocked={setSignupCaptchaLocked} signupTurnstileToken={signupTurnstileToken} setSignupTurnstileToken={setSignupTurnstileToken} onSubmitSignup={()=>void submitSignup()} resetBusy={resetBusy} resetMsg={resetMsg} resetError={resetError} newPassword={newPassword} setNewPassword={setNewPassword} confirmPassword={confirmPassword} setConfirmPassword={setConfirmPassword} onSetNewPassword={()=>void handleSetNewPassword()} isSupabaseConfigured={isSupabaseConfigured}/>; }
if(!activeProject){return <main className="app-shell gov-portal gov-portal-with-sidebar"><ProjectSidebar projects={portfolio.projectsList} activeProjectId={null} onSelectProject={openProjectFromSidebar} onGoHome={()=>{backToList();setPortalView("dashboard");}} onOpenProjectList={()=>setPortalView("project-list")} portalView={portalView} language={language} mobileOpen={sidebarMobileOpen} onCloseMobile={()=>setSidebarMobileOpen(false)} collapsed={sidebarCollapsed} onToggleCollapse={()=>setSidebarCollapsed(v=>!v)} userName={cloudProfile?.fullName||cloudProfile?.email} userDesignation={cloudProfile?.designation} userRole={currentRole} onLogout={logoutAdmin} onOpenSettings={()=>setSettingsOpen(true)} onOpenUsers={isAdmin?()=>{setUsersOpen(true);void refreshCloudProfiles();}:undefined} isAdmin={isAdmin} municipalityName={municipalityNameFor(municipalityProfile,language)} municipality={municipalityProfile} fiscalYearLabel={data.project.year||municipalityProfile.fiscalYear} logoSrc={globalData.letterhead?.rightLogo||globalData.letterhead?.leftLogo}/><div className="gov-portal-main"><input ref={backupInputRef} type="file" accept=".json,application/json" className="file-input" onChange={e=>{const f=e.target.files?.[0];if(f)restoreBackup(f);e.target.value="";}}/>{settingsModal}{usersModal}{adminResetModal}{loginModal}{newProjectModal}{restoreDialog}<header className="topbar gov-topbar"><div className="topbar-left"><button type="button" className="ec-collapse-btn print:hidden" onClick={()=>setSidebarCollapsed(v=>!v)} title={language==="ne"?"साइडबार खुम्च्याउनुहोस् / विस्तार गर्नुहोस्":"Collapse / expand sidebar"} aria-label={language==="ne"?"साइडबार टगल":"Toggle sidebar"}><PanelLeft size={16}/></button><button type="button" className="btn btn-outline sidebar-open-btn" onClick={()=>setSidebarMobileOpen(true)}><Layers size={15}/> {language==="ne"?"आयोजनाहरू":"Projects"}</button><div className="brand-mark gov-brand-mark"><Building2 size={20}/></div><span className="ec-crumb print:hidden">Dashboard</span><span className="ec-crumb print:hidden">Executive Console <b>/</b> {portalView==="project-list"?(language==="ne"?"आयोजना सूची":"Project List"):(language==="ne"?"समग्र ड्यासबोर्ड":"Overall Dashboard")}</span><span className="ec-topbar-title" title={language==="ne"?"योजना तथा लागत अनुमान व्यवस्थापन प्रणाली":"Project & Cost Estimate Management System"}>{portalView==="project-list"?(language==="ne"?"आयोजना सूची":"Project List"):(language==="ne"?"समग्र ड्यासबोर्ड":"Overall Dashboard")}</span>{isSupabaseConfigured?cloudStatusPill:<span className="save-status"><span className="online-dot"/> Saved locally</span>}{cloudStatusPillMobile}</div><div className="topbar-right">{portalView==="dashboard"&&<><label className="ec-filter print:hidden"><span>{language==="ne"?"आ.व.":"F/Y"}</span><select value={dashFiscalYear} onChange={e=>setDashFiscalYear(e.target.value)} aria-label={language==="ne"?"आर्थिक वर्ष":"Fiscal Year"}>{["all",...Array.from(new Set(portfolio.projectsList.map(p=>p.fiscalYear).filter(Boolean))).sort()].map(y=><option key={y} value={y}>{y==="all"?(language==="ne"?"सबै आ.व.":"All F/Y"):y}</option>)}</select></label><label className="ec-filter print:hidden"><span>{language==="ne"?"वडा":"Ward"}</span><select value={dashWard} onChange={e=>setDashWard(e.target.value)} aria-label={language==="ne"?"वडा":"Ward"}><option value="all">{language==="ne"?"सबै वडा":"All Wards"}</option>{dashWardOptions.map(w=><option key={w} value={w}>{w}</option>)}</select></label></>}<button type="button" className="ec-theme-btn print:hidden" onClick={()=>setEcTheme(v=>v==="dark"?"light":"dark")} title={ecTheme==="dark"?"Light theme":"Dark theme"} aria-label="Toggle theme">{ecTheme==="dark"?<Sun size={15}/>:<Moon size={15}/>}<span className="ec-side-hide">{ecTheme==="dark"?"Light":"Dark"}</span></button><LanguageToggle language={language} setLanguage={setLanguage} /></div></header><div className="page-wrap">{portalView==="project-list"?<WardProjectList projects={portfolio.projectsList} globalData={globalData} precision={precision} language={language} onOpenProject={openProjectAtDetail} onAddProject={openNewProject} onDeleteProject={deletePortfolioProject} onNotify={showNotice} currentUserId={cloudUserId} userRole={currentRole}/>:<OverallDashboard projects={portfolio.projectsList} globalData={globalData} baseState={data} precision={precision} language={language} onOpenProject={openProjectFromSidebar} onAddProject={openNewProject} onImportProjects={importPortfolioProjects} onDeleteProject={deletePortfolioProject} onDuplicateProject={duplicatePortfolioProject} onDownloadBackup={downloadBackup} onRestoreClick={()=>backupInputRef.current?.click()} onNotify={showNotice} currentUserId={cloudUserId} userRole={currentRole} search={dashSearch} setSearch={setDashSearch} fiscalYear={dashFiscalYear} setFiscalYear={setDashFiscalYear} wardFilter={dashWard} setWardFilter={setDashWard}/>}<footer className="ec-footer print:hidden">{municipalityProfile.appTitleNp?.trim() || "योजना व्यवस्थापन प्रणाली"} • {municipalityProfile.developerCredit?.trim() || "Proudly Developed by Sudip"}</footer></div>{notice&&<div className="toast-notice print:hidden"><Check size={15}/>{notice}</div>}</div></main>;}
 return <main className="app-shell gov-workspace gov-workspace-with-sidebar"><ProjectSidebar projects={portfolio.projectsList} activeProjectId={portfolio.activeProjectId} onSelectProject={openProjectFromSidebar} onGoHome={()=>{backToList();setPortalView("dashboard");}} onOpenProjectList={()=>{backToList();setPortalView("project-list");}} portalView={portalView} language={language} mobileOpen={sidebarMobileOpen} onCloseMobile={()=>setSidebarMobileOpen(false)} collapsed={sidebarCollapsed} onToggleCollapse={()=>setSidebarCollapsed(v=>!v)} userName={cloudProfile?.fullName||cloudProfile?.email} userDesignation={cloudProfile?.designation} userRole={currentRole} onLogout={logoutAdmin} onOpenSettings={()=>setSettingsOpen(true)} onOpenUsers={isAdmin?()=>{setUsersOpen(true);void refreshCloudProfiles();}:undefined} isAdmin={isAdmin} municipalityName={municipalityNameFor(municipalityProfile,language)} municipality={municipalityProfile} fiscalYearLabel={data.project.year||municipalityProfile.fiscalYear} logoSrc={globalData.letterhead?.rightLogo||globalData.letterhead?.leftLogo}/><div className="gov-workspace-main"><div className="print-running-head"><b>{data.project.officeName||data.project.municipality||municipalityProfile.nameEn}</b> — {data.project.name} · F/Y {data.project.year}</div><div className="print-running-foot"><span>{data.project.officeName||data.project.municipality||municipalityProfile.nameEn} · {data.project.name}</span><span className="print-page-num">Page </span></div><input ref={backupInputRef} type="file" accept=".json,application/json" className="file-input" onChange={e=>{const f=e.target.files?.[0];if(f)restoreBackup(f);e.target.value="";}}/>{settingsModal}{usersModal}{adminResetModal}{loginModal}{newProjectModal}{restoreDialog}{dorModal}<BundleSectionSelector open={bundleOpen} executionMode={executionMode} onClose={()=>setBundleOpen(false)} onGenerate={printFullBundle}/>{bundleSections.length>0&&<FullEstimateBundle sections={bundleSections} executionMode={executionMode} precision={precision} municipality={municipalityProfile} letterhead={data.letterhead} projectName={data.project.name} projectCode={activeProject.projectCode||""} wardLocation={normalizeWardLocation(activeProject.wardLocation||data.project.location,globalData.totalWards)} fiscalYear={data.project.year} allocatedBudget={activeProject.allocatedBudget||0} directCost={aocTotals.direct} tp={aocTotals.tp} overhead={aocTotals.overhead} contingency={aocTotals.contingency} provisionalSum={aocTotals.provisionalSum} vat={aocTotals.vat} totalCost={aocTotals.grand} summaryOfCost={summaryOfCost} publicContributionPct={publicContributionPct} detail={normalizeProjectDetail(data.detail)} aocNode={<AbstractOfCost lines={aocLines} totals={aocTotals} aoc={data.aoc} onChange={patchAoc} vatMode={effectiveVatMode} amountWordsEn={amountInWords(aocTotals.grand)} amountWordsNe={amountInWordsNe(aocTotals.grand)} precision={precision} executionMode={executionMode} staffDirectory={staffDirectory} workflow={normalizeWorkflow(data.workflow)} signatures={data.signatures} summaryOfCost={summaryOfCost} letterhead={data.letterhead} onGenerateMaterialEstimate={()=>setTab("resources")} onPrintReport={printActiveReport}/>} boqNode={<BoqRates items={deptItems} precision={precision} onOpenUpload={()=>openUpload()} executionMode={executionMode}/>} measurementNode={<PrintMeasurementSheet items={estimateItems} precision={precision}/>} rateAnalysisNode={<RateAnalysisPanel items={deptItems} itemResources={flat.map(r=>({rowId:r.id,desc:r.norm!.desc,unit:r.norm!.unit,qty:r.quantity,rate:unitCost(r.norm!,r.id),nrmId:r.norm!.nrmId,dorCode:r.norm!.dorCode,resources:Object.entries(r.norm!.resources).map(([k,v])=>({key:k,label:rateLabel(k,language),unit:rateUnit(k),qty:v*r.quantity,rate:effectiveRate(r.id,k),amount:v*r.quantity*effectiveRate(r.id,k)}))}))} materials={resourceRows("material")} labour={resourceRows("labour")} equipment={resourceRows("equipment")} precision={precision} language={language} executionMode={executionMode} rates={data.rates} rateOverrides={data.rateOverrides||{}} onRateOverride={setRateOverride} onClearRateOverrides={clearRateOverrides} isAdmin={isAdmin} summaryRows={norms.map(n=>{const {ref,name}=splitNormDescription(n.desc);const official=OFFICIAL_CODE_BY_REF[ref];return {nrmId:n.nrmId||official?.nrmId||"",code:n.dorCode||official?.dorCode||"",name,nameNe:n.nameNe||official?.nameNe,unit:n.unit,computedRate:unitCost(n),ucRate:n.ucRate??official?.ucRate,contractorRate:n.contractorRate??official?.contractorRate,verified:!!(n.nrmId||official?.nrmId)};})} staffDirectory={staffDirectory} workflow={normalizeWorkflow(data.workflow)} signatures={data.signatures} letterhead={data.letterhead} municipality={municipalityProfile} fiscalYear={data.project.year} onOpenDorCalculator={()=>setDorOpen(true)}/>} specItems={consolidatedDeptItems.map(it=>({rowId:it.rowId,desc:it.desc,unit:it.unit}))} staffDirectory={staffDirectory} workflow={normalizeWorkflow(data.workflow)} signatures={data.signatures} amountWords={amountWords(aocTotals.grand,language)}/>}<div className="sticky-header-stack print:hidden"><div className="sticky-top-shell print:hidden"><header className="topbar gov-topbar"><div className="brand"><div className="brand-mark gov-brand-mark"><Building2 size={23}/><span/></div><div><input className="brand-name brand-title-input gov-brand-name" value={data.project.title} onChange={e=>update(s=>({...s,project:{...s.project,title:e.target.value}}))} aria-label="Workbook title" placeholder={DEFAULT_WORKBOOK_TITLE}/><div className="brand-sub brand-muni gov-brand-sub"><input className="brand-sub-input" value={data.project.municipality} onChange={e=>update(s=>({...s,project:{...s.project,municipality:e.target.value}}))} aria-label="Municipality" placeholder={municipalityProfile.nameEn}/><span> · {language==="ne"?"लागत अनुमान कार्यपुस्तिका":"Estimating Workbook"}</span></div></div></div><div className="top-actions"><button type="button" className="ec-theme-btn print:hidden" onClick={()=>setEcTheme(v=>v==="dark"?"light":"dark")} title={ecTheme==="dark"?"Light theme":"Dark theme"} aria-label="Toggle theme">{ecTheme==="dark"?<Sun size={15}/>:<Moon size={15}/>}</button><button type="button" className="ec-collapse-btn print:hidden" onClick={()=>setSidebarCollapsed(v=>!v)} title="Toggle sidebar" aria-label="Toggle sidebar"><PanelLeft size={16}/></button><button type="button" className="btn btn-outline sidebar-open-btn" onClick={()=>setSidebarMobileOpen(true)}><Layers size={15}/> {language==="ne"?"आयोजनाहरू":"Projects"}</button><span className="save-status"><span className="online-dot"/> Saved locally</span>{cloudStatusPill}{cloudStatusPillMobile}<LanguageToggle language={language} setLanguage={setLanguage} /><button className="btn btn-outline upload-header-btn" onClick={()=>openUpload()}><Upload size={15}/> Upload BOQ</button><button className="btn btn-outline" onClick={()=>window.print()}><Printer size={15}/> Print report</button><button type="button" className="btn btn-primary print:hidden" onClick={()=>setBundleOpen(true)} title={executionMode==="user_committee"?"सम्पूर्ण इस्टिमेट बन्डल A4 मा एकै क्लिकमा प्रिन्ट गर्नुहोस्":"Print the complete estimate book (cover + all sections) on A4 in one click"}><Package size={15}/> {executionMode==="user_committee"?"सम्पूर्ण इस्टिमेट बन्डल प्रिन्ट":"Print Full Package"}</button><button className="btn btn-outline" onClick={exportExcel}><FileSpreadsheet size={15}/> Export Excel</button><button className="btn btn-primary" onClick={exportCSV}><Download size={15}/> Export CSV</button></div></header></div>
 <div className="sticky-subheader print:hidden"><ProjectRibbon projectName={data.project.name} projectId={activeProject.projectCode||activeProject.id} executionMode={executionMode} allocatedBudget={activeProject.allocatedBudget} estimatedCost={aocTotals.grand} publicParticipationPct={summaryOfCost.publicParticipationPct} precision={precision} language={language} setLanguage={setLanguage} onBack={backToList} onBudgetChange={(v)=>updatePortfolioProject(activeProject.id,{allocatedBudget:v})}/></div></div>
 <div className="page-wrap"><section className="hero"><WorkflowBar workflow={workflow} role={currentRole} directory={staffDirectory} locked={projectLocked} onSubmitToEngineer={handleSubmitToEngineer} onVerifyForward={handleVerifyForward} onReturnToSubEngineer={handleReturnToSubEngineer} onApprove={handleApprove} onUnlock={handleUnlockForRevision}/><div className="pf-workspace-head-actions print:hidden"><button type="button" className="btn btn-outline pf-back-btn" onClick={backToList}><ArrowLeft size={15}/> ← गृह / समग्र ड्यासबोर्डमा फर्कनुहोस् (Back to Global Dashboard)</button><button type="button" className="btn btn-outline" onClick={()=>shareProjectById(activeProject.id)} title="Share / Export File (.json) — यो योजनाको पूर्ण फाइल डाउनलोड गर्नुहोस्"><Share2 size={15}/> Share / Export File (.json)</button><button type="button" className="btn btn-outline" onClick={downloadBackup} title="सबै योजना, दररेट र नर्म्सको ब्याकअप डाउनलोड गर्नुहोस् (Download backup of all projects, rates & norms)"><DatabaseBackup size={15}/> ब्याकअप डाउनलोड (Backup All .json)</button><button type="button" className="btn btn-outline" onClick={()=>backupInputRef.current?.click()} title="ब्याकअप फाइल (.json) बाट पुनर्स्थापना गर्नुहोस् (Restore from a backup .json file)"><DatabaseZap size={15}/> ब्याकअप रिस्टोर (Restore .json)</button></div><div className="hero-kicker"><label className="fy-inline"><span>F/Y</span><input value={data.project.year} onChange={e=>update(s=>({...s,project:{...s.project,year:e.target.value}}))} aria-label="Fiscal year" placeholder="2083/084"/></label></div><div className="hero-row"><div><h1>Project estimate<span>.</span></h1><p>Rate analysis & resource planning workbook</p></div><div className="hero-tools"><button className="btn btn-subtle" onClick={loadSample}><Layers size={15}/> Load sample</button><button className="btn btn-subtle danger-text" onClick={()=>{if(confirm("Clear all BOQ rows and project data?"))update(s=>({...s,rows:{building:[],road:[]},measurements:{},crossSections:{}}));}}><Trash2 size={15}/> Clear all</button></div></div>
 <div className="project-card"><div className="project-heading"><span className="section-eyebrow">PROJECT PARTICULARS</span><span className="project-tag">DRAFT ESTIMATE</span></div><div className="project-fields"><label className="field wide"><span>Project name</span><input value={data.project.name} onChange={e=>update(s=>({...s,project:{...s.project,name:e.target.value}}))}/></label><label className="field wide"><span>Ward No. (वडा नं.)</span><select value={normalizeWardLocation(data.project.location,globalData.totalWards)} onChange={e=>update(s=>({...s,project:{...s.project,location:e.target.value}}))} aria-label="Ward No. (वडा नं.)">{buildWardOptions(normalizeTotalWards(globalData.totalWards)).map(w=><option key={w} value={w}>{w}</option>)}<option value={UNASSIGNED_WARD_VALUE}>{UNASSIGNED_WARD_VALUE}</option></select></label><label className="field"><span>Fiscal year</span><input value={data.project.year} onChange={e=>update(s=>({...s,project:{...s.project,year:e.target.value}}))}/></label><label className="field"><span>Prepared by</span><input placeholder="Name / designation" value={data.project.prepared} onChange={e=>update(s=>({...s,project:{...s.project,prepared:e.target.value}}))}/></label></div></div>
 <div className="labour-bar"><div className="labour-title"><HardHat size={17}/><div><b>Live labour rates</b><small>NRs. per man-day</small></div></div>{[["skilled_md","Skilled"],["semiskilled_md","Semi-skilled"],["unskilled_md","Unskilled"]].map(([key,label])=><label className="labour-input" key={key}><span>{label}</span><div><span>रू</span><input type="number" value={data.rates[key]||""} placeholder="—" readOnly={!isAdmin} disabled={!isAdmin} title={!isAdmin?MASTER_LOCK_TOOLTIP:undefined} onFocus={e=>e.currentTarget.select()} onChange={e=>ratesEdit(key,e.target.value)}/></div></label>)}<div className="labour-note"><Check size={13}/> Rates update live</div></div></section>
 <nav className="tabs gov-steps" aria-label="Workbook sections">{tabOptions.map((t,ti)=>{const isStep=stepTabIds.includes(t.id);const stepNum=isStep?stepTabIds.indexOf(t.id)+1:0;const isActive=tab===t.id;return <button key={t.id} type="button" aria-current={isActive?"page":undefined} className={`gov-tab ${isStep?"gov-step-tab":"tab"} ${isActive?"active":""} ${!isActive&&isStep&&stepTabIds.indexOf(tab)>stepTabIds.indexOf(t.id)?"done":""}`} onClick={()=>setTab(t.id)}>{isStep&&<span className="gov-step-num">{stepNum}</span>}<t.icon size={16}/><span className="gov-tab-label">{t.label}</span>{isActive&&<span className="gov-tab-active-badge" aria-hidden="true">●</span>}{t.id==="estimate"&&flat.length>0?<em className="gov-tab-count">{flat.length}</em>:t.id==="boq"&&flat.length>0?<em className="gov-tab-count">{flat.length}</em>:t.id==="building"&&data.rows.building.length>0?<em className="gov-tab-count">{data.rows.building.length}</em>:t.id==="road"&&data.rows.road.length>0?<em className="gov-tab-count">{data.rows.road.length}</em>:null}</button>;})}</nav></div>
 <div className="workspace-scroll-body"><div className="sheet-print-letterhead"><OfficialLetterhead letterhead={data.letterhead}/></div>
 <section className="content-area">{tab==="estimate"&&<EstimateSheet items={estimateItems} norms={norms.map(n=>({id:n.id,desc:n.desc,unit:n.unit,sheet:n.sheet,nrmId:n.nrmId,dorCode:n.dorCode,nameNe:n.nameNe}))} precision={precision} onAddItem={estimateAddItem} onRemoveItem={estimateRemoveItem} onChangeNorm={estimateChangeNorm} onUpdateRow={estimateUpdateRow} onAddRow={estimateAddRow} onDeleteRow={estimateDeleteRow} onToggleRebar={estimateToggleRebar} onGoBoq={sheet=>setTab(sheet===1?"building":"road")} letterhead={data.letterhead}/>}{(tab==="building"||tab==="road")&&(()=>{const sheet=tab==="building"?1:2;const list=rowsFor(sheet);return <div className="sheet-panel"><div className="panel-heading"><div><div className="section-eyebrow">SHEET {sheet} · {sheet===1?"BUILDING WORKS":"ROAD & PROTECTION WORKS"}</div><h2>{sheet===1?"Building works estimator":"Road & protection estimator"}</h2><p>Enter quantities against the approved F/Y {data.project.year} rate analysis norms.</p></div><div className="heading-actions print:hidden"><button className="btn btn-outline" onClick={()=>{setPaste(sheet);setBulk("")}}><ClipboardPaste size={15}/> Paste BOQ</button><button className="btn btn-primary" onClick={()=>addRow(sheet)}><Plus size={16}/> Add item</button></div></div><div className="table-wrap"><table className="boq-table"><thead><tr><th className="sn">S.N.</th><th>Norms no. & work description</th><th className="unit-col">Unit</th><th className="qty-col">Quantity</th><th className="amount-col">Amount (NRs.)</th><th className="actions-col print:hidden">Actions</th></tr></thead><tbody>{list.map((row,i)=>{const norm=normById(row.normId);const isExpanded=expanded.includes(row.id);const linked=hasMeasurements(data.measurements[row.id]);return <tr key={row.id} className={isExpanded?"row-expanded":""}><td>{String(i+1).padStart(2,"0")}</td><td><div className="norm-picker"><Search size={14}/><select value={row.normId} onChange={e=>patchRow(sheet,row.id,{normId:e.target.value})}><option value="">Select a norm…</option>{norms.filter(n=>n.sheet===sheet).map(n=><option value={n.id} key={n.id}>{n.desc}</option>)}</select></div>{isExpanded&&norm&&<div className="resource-detail"><div className="resource-heading">RESOURCE QUANTITIES <span>per {fmt(row.quantity)} {norm.unit}</span></div><div className="resource-chips">{Object.entries(norm.resources).map(([key,val])=><span className="resource-chip" key={key}><b>{rateLabel(key,language)}</b><span>{fmt(val*row.quantity)} {rateUnit(key)}</span></span>)}</div></div>}</td><td>{norm?.unit||"—"}</td><td><div className="qty-linked-wrap"><input className="qty-input" type="number" min="0" step="any" value={row.quantity||""} placeholder="—" onFocus={e=>e.currentTarget.select()} onChange={e=>patchRow(sheet,row.id,{quantity:Number(e.target.value)||0})}/>{linked&&<span className="qty-linked-badge"><Link2 size={10}/> Linked from Estimate Sheet</span>}</div></td><td className="num strong">{norm?money(row.quantity*unitCost(norm)):"—"}</td><td className="print:hidden"><div className="row-actions"><button className={`icon-btn ${isExpanded?"selected":""}`} title="Expand resource quantities" onClick={()=>setExpanded(x=>x.includes(row.id)?x.filter(v=>v!==row.id):[...x,row.id])}>{isExpanded?<ChevronDown size={16}/>:<ChevronRight size={16}/>}</button><button className="icon-btn" title="Duplicate row" onClick={()=>duplicateRow(sheet,row.id)}><Copy size={14}/></button><button className="icon-btn delete" title="Delete row" onClick={()=>deleteRow(sheet,row.id)}><Trash2 size={15}/></button></div></td></tr>})}{!list.length&&<tr><td colSpan={6}><div className="empty-state"><div className="empty-icon"><FileSpreadsheet size={26}/></div><b>Your estimate starts here</b><span>Add a norm and enter its quantity, or paste multiple BOQ rows from Excel.</span><button className="btn btn-primary" onClick={()=>addRow(sheet)}><Plus size={15}/> Add first item</button></div></td></tr>}</tbody></table></div><div className="sheet-footer print:hidden"><span><b>{list.length}</b> line items <i/> Rates and amounts appear in the consolidated cost report.</span><button className="text-action" onClick={()=>setTab("summary")}>View cost report <ChevronRight size={15}/></button></div></div>})()}<div id="printable-estimate-report" className={`report-panel ${tab==="summary"?"":"report-screen-hidden"}`}><div className="panel-heading"><div><div className="section-eyebrow">CONSOLIDATED SUMMARY & COST REPORT</div><h2>Estimate summary</h2><p>Combined quantities, live unit pricing and statutory additions.</p></div><div className="heading-actions hide-print print:hidden"><button className="btn btn-outline" onClick={exportExcel}><FileSpreadsheet size={15}/> Export Excel</button><button className="btn btn-outline" onClick={exportCSV}><Download size={15}/> Export CSV</button><button className="btn btn-primary" onClick={()=>window.print()}><Printer size={15}/> Print / PDF</button></div></div><div className="print-letterhead"><OfficialLetterhead letterhead={data.letterhead}/>{(data.project.officeName||data.project.officeAddress)&&<div className="print-office"><b>{data.project.officeName}</b>{data.project.officeAddress&&<span>{data.project.officeAddress}</span>}</div>}<div className="report-project"><div><small>PROJECT</small><input className="report-field-input" value={data.project.name} onChange={e=>update(s=>({...s,project:{...s.project,name:e.target.value}}))} aria-label="Project name" placeholder="Project name"/></div><div><small>WARD NO. (वडा नं.)</small><select className="report-field-input" value={normalizeWardLocation(data.project.location,globalData.totalWards)} onChange={e=>update(s=>({...s,project:{...s.project,location:e.target.value}}))} aria-label="Ward No. (वडा नं.)">{buildWardOptions(normalizeTotalWards(globalData.totalWards)).map(w=><option key={w} value={w}>{w}</option>)}<option value={UNASSIGNED_WARD_VALUE}>{UNASSIGNED_WARD_VALUE}</option></select></div><div><small>FISCAL YEAR</small><input className="report-field-input" value={data.project.year} onChange={e=>update(s=>({...s,project:{...s.project,year:e.target.value}}))} aria-label="Fiscal year" placeholder="2083/084"/></div><div><small>PREPARED BY</small><input className="report-field-input" value={data.project.prepared} onChange={e=>update(s=>({...s,project:{...s.project,prepared:e.target.value}}))} aria-label="Prepared by" placeholder="Name / designation"/></div><div><small>DATE</small><input className="report-field-input print-date-input" value={data.project.reportDate||new Date().toLocaleDateString("en-GB")} onChange={e=>update(s=>({...s,project:{...s.project,reportDate:e.target.value}}))} aria-label="Report date" placeholder="DD/MM/YYYY"/></div></div></div><div className="metric-row print:hidden"><div className="metric-card"><span>Direct estimate</span><b>NRs. {money(subTotal)}</b><small>Materials, labour & equipment</small></div><div className="metric-card"><span>Total line items</span><b>{flat.length}</b><small>Building {data.rows.building.length} · Road {data.rows.road.length}</small></div><div className="metric-card highlight"><span>Grand total</span><b>NRs. {money(grand)}</b><small>Including applicable additions</small></div></div>
 <div className="report-section print-section"><div className="report-title"><div><span className="report-letter print:hidden">A</span><div><h3>Itemized BOQ & unit rate analysis</h3><p className="print:hidden">Combined schedule · Building and road works</p></div></div><span className="row-count print:hidden">{flat.length} items</span></div><div className="table-wrap"><table className="report-table"><thead><tr><th>S.N.</th><th>Category</th><th>Norms no. & work description</th><th>Unit</th><th className="num">Quantity</th><th className="num">Unit rate (NRs.)</th><th className="num">Total amount (NRs.)</th></tr></thead><tbody>{flat.map((r,i)=><tr key={r.id}><td>{String(i+1).padStart(2,"0")}</td><td><span className={`category ${r.sheet===1?"building":"road"}`}>{r.sheet===1?"Building":"Road"}</span></td><td>{r.norm!.desc}</td><td>{r.norm!.unit}</td><td className="num">{fmt(r.quantity)}</td><td className="num">{money(unitCost(r.norm!))}</td><td className="num strong">{money(r.quantity*unitCost(r.norm!))}</td></tr>)}{!flat.length&&<tr><td colSpan={7} className="muted-cell">Add BOQ items to either estimator sheet to build this report.</td></tr>}</tbody></table></div></div>
 <div className="report-grid"><div className="report-section print-section"><div className="report-title"><div><span className="report-letter print:hidden">B</span><div><h3>Consolidated bill of materials</h3><p className="print:hidden">Total physical quantities & material cost</p></div></div></div><div className="table-wrap"><table className="report-table"><thead><tr><th>Material</th><th>Unit</th><th className="num">Quantity</th><th className="num">Unit rate</th><th className="num">Amount (NRs.)</th></tr></thead><tbody>{Object.entries(totals).filter(([k])=>rateCategoryOf(k)==="material").map(([k,v])=><tr key={k}><td>{rateLabel(k,language)} <span className={`vat-tag ${isVatableOf(k)?"vat-tag-on":"vat-tag-off"}`}>{isVatableOf(k)?"VAT":"Local"}</span></td><td>{rateUnit(k)}</td><td className="num">{fmt(v)}{k==="cement_tonne"&&<small className="bag-note">{fmt(v*20)} bags</small>}</td><td className="num">{money(data.rates[k]||0)}</td><td className="num">{money(v*(data.rates[k]||0))}</td></tr>)}{!Object.keys(totals).some(k=>rateCategoryOf(k)==="material")&&<tr><td colSpan={5} className="muted-cell">Materials appear as you add norms.</td></tr>}</tbody></table></div><div className="cement-note"><span>●</span> Cement shown in tonnes and 50 kg bags · 20 bags / tonne · NRs. 690 per bag</div></div>
 <div className="report-section print-section"><div className="report-title"><div><span className="report-letter print:hidden">C</span><div><h3>Manpower & wage schedule</h3><p className="print:hidden">Man-days × editable daily rate</p></div></div></div><div className="table-wrap"><table className="report-table"><thead><tr><th>Labour category</th><th className="num">Man-days</th><th className="num">Daily rate (NRs.)</th><th className="num">Cost (NRs.)</th></tr></thead><tbody>{Object.entries(totals).filter(([k])=>rateCategoryOf(k)==="labour").map(([k,v])=><tr key={k}><td>{rateLabel(k,language)}</td><td className="num">{fmt(v)}</td><td className="num"><RateInput value={data.rates[k]||0} precision={precision} readOnly={!isAdmin} onChange={v=>ratesEdit(k,v)}/></td><td className="num">{money(v*(data.rates[k]||0))}</td></tr>)}{!Object.keys(totals).some(k=>rateCategoryOf(k)==="labour")&&<tr><td colSpan={4} className="muted-cell">Labour appears as you add norms.</td></tr>}</tbody><tfoot><tr><td colSpan={3}>Total labour cost</td><td className="num strong">{money(labour)}</td></tr></tfoot></table></div></div></div>
 <div className="report-section print-section"><div className="report-title"><div><span className="report-letter print:hidden">D</span><div><h3>Equipment & machinery hire</h3><p className="print:hidden">Operating hours × hourly hire rate</p></div></div></div><div className="table-wrap"><table className="report-table"><thead><tr><th>Equipment / machinery</th><th>Unit</th><th className="num">Total hours</th><th className="num">Hourly hire rate (NRs.)</th><th className="num">Total cost (NRs.)</th></tr></thead><tbody>{Object.entries(totals).filter(([k])=>rateCategoryOf(k)==="equipment").map(([k,v])=><tr key={k}><td>{rateLabel(k,language)}</td><td>{rateUnit(k)}</td><td className="num">{fmt(v)}</td><td className="num">{money(data.rates[k]||0)}</td><td className="num">{money(v*(data.rates[k]||0))}</td></tr>)}{!Object.keys(totals).some(k=>rateCategoryOf(k)==="equipment")&&<tr><td colSpan={5} className="muted-cell">Equipment hire quantities will appear here.</td></tr>}</tbody></table></div></div>
 <PrintMeasurementSheet items={estimateItems} precision={precision}/>
 {/* NormsManager executionMode is injected below via the rates-tab host effect */}
 <AbstractOfCost lines={aocLines} totals={aocTotals} aoc={data.aoc} onChange={patchAoc} vatMode={effectiveVatMode} amountWordsEn={amountInWords(aocTotals.grand)} amountWordsNe={amountInWordsNe(aocTotals.grand)} precision={precision} executionMode={executionMode} staffDirectory={staffDirectory} workflow={normalizeWorkflow(data.workflow)} signatures={data.signatures} summaryOfCost={summaryOfCost} letterhead={data.letterhead} onGenerateMaterialEstimate={()=>setTab("resources")} onPrintReport={printActiveReport}/>
 <div className="grand-card print-section"><div className="grand-top"><div><span className="section-eyebrow print:hidden">ESTIMATED PROJECT COST</span><h3>Cost summary & statutory additions</h3></div><div className="grand-value">NRs. {money(grand)}</div></div><div className="cost-lines"><div><span>Direct cost (materials + labour + equipment)</span><b>NRs. {money(subTotal)}</b></div><div className="fee-line"><label><input className="print:hidden" type="checkbox" checked={data.fees.tp} onChange={e=>update(s=>({...s,fees:{...s.fees,tp:e.target.checked}}))}/> Tools & Plants (T&P) <small>3% of labour cost</small></label><b>NRs. {money(tp)}</b></div><div className="fee-line"><label><input className="print:hidden" type="checkbox" checked={executionMode==="contract"} disabled title={executionMode==="user_committee"?"User Committee mode — Contractor Overhead is 0% (मोड अनुसार स्वतः)":"Contract mode — Contractor Overhead 15% (मोड अनुसार स्वतः)"}/> Contractor overhead <small>{executionMode==="user_committee"?"0% — User Committee (उपभोक्ता समिति)":"15% on direct cost + T&P"}</small></label><b>NRs. {money(overhead)}</b></div><div className="vat-breakdown"><div><span>Total Local Material Cost (VAT-Exempt)</span><b>NRs. {money(localCost)}</b></div><div><span>Total VAT-Applicable Cost</span><b>NRs. {money(vatableCost)}</b></div></div><div className="vat-mode-selector print:hidden"><span className="vat-mode-title">VAT Mode (मोड अनुसार स्वतः)</span><span className={`exec-mode-badge ${executionMode==="user_committee"?"exec-mode-uc":"exec-mode-contract"}`}>{effectiveVatMode==="full"?"Full Contract VAT (ठेक्का बिल अनुसार - कुल जम्मा रकममा १३%)":"Selective VAT (आइटम अनुसार - VAT लाग्ने सामग्रीमा मात्र १३%)"}</span></div><div className="fee-line"><label><input className="print:hidden" type="checkbox" checked={data.fees.vat} onChange={e=>update(s=>({...s,fees:{...s.fees,vat:e.target.checked}}))}/> Value added tax (VAT) <small>{effectiveVatMode==="full"?"13% on total (Full Contract VAT)":"13% on VAT-applicable items only (Selective VAT)"}</small></label><b>NRs. {money(vat)}</b></div></div><div className="grand-bottom"><span>GRAND TOTAL · NEPALESE RUPEES</span><b>NRs. {money(grand)}</b></div><div className="amount-words"><span>Amount in words</span><b>{amountWords(grand,language)}</b></div></div><div className="signature-row print-signatures">{([["prepared","Prepared by"],["checked","Checked by"],["approved","Approved by"]] as const).map(([role,label])=>{const sig=data.signatures[role];const setSig=(field:keyof Signature,value:string)=>update(s=>({...s,signatures:{...s.signatures,[role]:{...s.signatures[role],[field]:value}}}));return <div key={role} className="signature-col"><span>{label}</span><i/><input className="sig-input sig-name" value={sig.name} onChange={e=>setSig("name",e.target.value)} placeholder="Name" aria-label={`${label} name`}/><input className="sig-input sig-designation" value={sig.designation} onChange={e=>setSig("designation",e.target.value)} placeholder="Designation" aria-label={`${label} date`}/><input className="sig-input sig-date" value={sig.date} onChange={e=>setSig("date",e.target.value)} placeholder="Date" aria-label={`${label} date`}/></div>;})}</div></div>{tab==="rates"&&<div className="rates-panel">{!isAdmin&&<div className="locked-banner print:hidden" title={MASTER_LOCK_TOOLTIP}><Lock size={16}/><span><b>Read-Only:</b> {MASTER_LOCK_TOOLTIP} — Master Rates र Norms हेर्न मात्र सकिन्छ। (Master Rates & Norms are read-only.)</span></div>}<div className="panel-heading"><div><div className="section-eyebrow">MASTER RATE & CUSTOM NORMS MANAGER</div><h2>Rates & norms library</h2><p>F/Y {municipalityProfile.fiscalYear} · {municipalityProfile.district} District rates. Changes are saved automatically.</p></div><button className="btn btn-outline" disabled={!isAdmin} title={!isAdmin?MASTER_LOCK_TOOLTIP:undefined} onClick={resetRates}><RotateCcw size={15}/> पुरानो दररेट कायम गर्नुहोस् (Reset Defaults)</button></div><div className="rate-summary"><div><span>Verified district rates</span><b>{rateRegistry.length} rates</b></div><div><span>Standard norms</span><b>{N.length} norms</b></div><div><span>Custom norms</span><b>{data.custom.length} added</b></div><button className="btn btn-primary" disabled={!isAdmin} title={!isAdmin?MASTER_LOCK_TOOLTIP:undefined} onClick={()=>setCustomOpen(true)}><Plus size={15}/> Add custom norm</button></div><div className="report-section master-rates"><div className="report-title"><div><span className="report-letter">रू</span><div><h3>मुख्य दररेट तालिका (Master Rate Database)</h3><p>दररेट सम्पादन गर्नुहोस्, नयाँ थप्नुहोस् वा हटाउनुहोस् — परिवर्तनहरू तुरुन्तै Norms Editor र Cost Report मा लागू हुन्छन्।</p></div></div><span className="row-count print:hidden">{rateRegistry.length} rates</span></div><div className="master-rate-tools print:hidden"><div className="rate-pills">{([["all","सबै / All"],["material","सामग्री / Materials"],["labour","जनशक्ति / Labour"],["equipment","मेसिनरी / Equipment"]] as const).map(([value,label])=><button key={value} className={`rate-pill ${rateFilter===value?"active":""}`} onClick={()=>setRateFilter(value)}>{label}</button>)}</div><label className="norm-search rate-search"><Search size={15}/><input value={rateSearch} onChange={e=>setRateSearch(e.target.value)} placeholder="दररेट खोज्नुहोस्…"/></label><button className="btn btn-primary" disabled={!isAdmin} title={!isAdmin?MASTER_LOCK_TOOLTIP:undefined} onClick={()=>setAddRateOpen(true)}><Plus size={15}/> + नयाँ दररेट थप्नुहोस् (Add New Rate)</button></div><div className="table-wrap"><table className="report-table master-rate-table"><thead><tr><th>वर्ग (Category)</th><th>विवरण (Item)</th><th>एकाइ (Unit)</th><th className="num">दररेट रु. (Rate NRs.)</th><th>VAT / Local</th><th className="print:hidden">कार्य (Action)</th></tr></thead><tbody>{rateRegistry.filter(r=>(rateFilter==="all"||r.category===rateFilter)&&`${r.name_ne} ${r.name_en} ${r.key}`.toLowerCase().includes(rateSearch.toLowerCase())).map(r=><tr key={r.key}><td><span className={`rate-cat-badge cat-${r.category}`}>{r.category==="material"?"सामग्री":r.category==="labour"?"जनशक्ति":"मेसिनरी"}</span>{!r.isDefault&&<span className="rate-custom-badge">Custom</span>}</td><td><b>{language==="ne"?r.name_ne:r.name_en||r.name_ne}</b><small className="rate-key">{r.key}</small></td><td>{r.unit}</td><td className="num"><span className="rate-inline-wrap"><b>रु.</b><input type="number" min="0" step="any" value={(data.rates[r.key]??r.rate)||""} placeholder="—" onFocus={e=>e.currentTarget.select()} readOnly={!isAdmin} disabled={!isAdmin} title={!isAdmin?MASTER_LOCK_TOOLTIP:undefined} onChange={e=>ratesEdit(r.key,e.target.value)} aria-label={`Rate for ${r.name_en}`}/></span></td><td><button type="button" className={`vat-toggle-badge ${r.isVatable?"vat-on":"vat-off"}`} disabled={!isAdmin} title={!isAdmin?MASTER_LOCK_TOOLTIP:(r.isVatable?"VAT लाग्ने (13% VAT) — क्लिक गरेर लोकल बनाउनुहोस्":"लोकल / VAT नलाग्ने (Local) — क्लिक गरेर VAT लाग्ने बनाउनुहोस्")} onClick={()=>toggleVatable(r.key)}>{r.isVatable?"VAT लाग्ने (13% VAT)":"लोकल / VAT नलाग्ने (Local)"}</button></td><td className="print:hidden"><button className="btn btn-outline rate-delete-btn" disabled={!isAdmin} title={!isAdmin?MASTER_LOCK_TOOLTIP:"हटाउनुहोस् (Delete)"} onClick={()=>deleteRate(r.key)}><Trash2 size={14}/> हटाउनुहोस्</button></td></tr>)}{!rateRegistry.filter(r=>(rateFilter==="all"||r.category===rateFilter)&&`${r.name_ne} ${r.name_en} ${r.key}`.toLowerCase().includes(rateSearch.toLowerCase())).length&&<tr><td colSpan={6} className="muted-cell">मिल्ने दररेट भेटिएन। (No rates match this filter.)</td></tr>}</tbody></table></div></div><div className="custom-norms"><div className="custom-heading"><div><h3>Custom norms</h3><p>Add project-specific work items and define resource coefficients.</p></div><button className="btn btn-outline" disabled={!isAdmin} title={!isAdmin?MASTER_LOCK_TOOLTIP:undefined} onClick={()=>setCustomOpen(true)}><Plus size={14}/> Add / paste custom norms</button></div>{data.custom.length?data.custom.map(n=><div className="custom-row" key={n.id}><div><b>{n.desc}</b><small>Sheet {n.sheet} · {n.unit}</small></div><select value={n.sheet} disabled={!isAdmin} title={!isAdmin?MASTER_LOCK_TOOLTIP:undefined} onChange={e=>update(s=>({...s,custom:s.custom.map(x=>x.id===n.id?{...x,sheet:Number(e.target.value) as 1|2}:x)}))}><option value={1}>Building sheet</option><option value={2}>Road sheet</option></select><input value={n.unit} readOnly={!isAdmin} disabled={!isAdmin} title={!isAdmin?MASTER_LOCK_TOOLTIP:undefined} onChange={e=>update(s=>({...s,custom:s.custom.map(x=>x.id===n.id?{...x,unit:e.target.value}:x)}))} aria-label="Unit"/><button className="icon-btn delete" disabled={!isAdmin} title={!isAdmin?MASTER_LOCK_TOOLTIP:"हटाउनुहोस् (Delete)"} onClick={()=>update(s=>({...s,custom:s.custom.filter(x=>x.id!==n.id)}))}><Trash2 size={14}/></button></div>):<p className="muted-cell">No custom norms yet. Add a norm to make it available in either BOQ sheet.</p>}</div></div>}</section>{tab==="rates"&&<NormsManager norms={norms} rates={data.rates} resourceLabel={(key:string)=>rateLabel(key,language)} resourceCategory={(key:string)=>rateCategoryOf(key)} precision={precision} isAdmin={isAdmin} onSave={edited=>update(s=>edited.id.startsWith("custom-")?{...s,custom:s.custom.map(n=>n.id===edited.id?edited:n)}:{...s,norms:s.norms.map(n=>n.id===edited.id?edited:n)})} onDuplicate={copy=>update(s=>({...s,custom:[...s.custom,copy]}))} onReset={()=>update(s=>({...s,norms:applyExactCoefficients(N)}))}/>}<footer className="app-footer print:hidden"><span>{municipalityProfile.nameEn} <i/> Rate Analysis & Estimate Workbook</span><span>F/Y {data.project.year} <i/> Autosaved in this browser</span></footer></div>
 {uploadOpen&&<div className="modal-backdrop upload-backdrop print:hidden" onClick={()=>setUploadOpen(false)}><div className="modal upload-modal gov-modal" onClick={e=>e.stopPropagation()}><div className="modal-head gov-modal-head"><div><span className="section-eyebrow gov-eyebrow">SMART BOQ IMPORT</span><h3>Upload & map BOQ</h3><p>Choose an Excel workbook or CSV file to detect quantities and match norms.</p></div><button className="icon-btn" onClick={()=>setUploadOpen(false)} aria-label="Close (बन्द गर्नुहोस्)"><X size={18}/></button></div><input ref={fileInput} type="file" accept=".xlsx,.xls,.csv" className="file-input" onChange={handleUploadChange}/><div className="upload-controls"><label className="field"><span>Import into estimator</span><select value={uploadSheet} onChange={e=>{const value=Number(e.target.value) as 1|2;setUploadSheet(value);if(workbook&&sourceSheet)parseWorkbookSheet(workbook,sourceSheet,value);}}><option value={1}>Sheet 1 · Building works</option><option value={2}>Sheet 2 · Road & protection</option></select></label><button className="btn btn-outline" onClick={()=>fileInput.current?.click()}><Upload size={15}/>{workbook?"Choose another file":"Choose .xlsx / .xls / .csv"}</button></div>{workbook&&<><div className="upload-file-info"><FileSpreadsheet size={16}/><span>{workbook.SheetNames.length} worksheet{workbook.SheetNames.length===1?"":"s"} found</span><label>Source sheet<select value={sourceSheet} onChange={e=>{setSourceSheet(e.target.value);parseWorkbookSheet(workbook,e.target.value,uploadSheet);}}>{workbook.SheetNames.map(name=><option key={name}>{name}</option>)}</select></label></div><div className="upload-preview"><table className="report-table"><thead><tr><th><input type="checkbox" checked={uploadItems.length>0&&uploadItems.every(i=>i.selected)} onChange={e=>setUploadItems(items=>items.map(i=>({...i,selected:e.target.checked})))}/></th><th>Original BOQ description</th><th>Extracted quantity & unit</th><th>Matched norm</th></tr></thead><tbody>{uploadItems.map((item,index)=><tr key={`${index}-${item.description}`}><td><input type="checkbox" checked={item.selected} onChange={e=>setUploadItems(items=>items.map((x,i)=>i===index?{...x,selected:e.target.checked}:x))}/></td><td>{item.description}</td><td><span>{fmt(item.quantity)} {item.unit||"—"}</span>{item.converted&&<small className="conversion-warning">Converted from kg to tonnes</small>}</td><td><select className="mapping-select" value={item.normId} onChange={e=>setUploadItems(items=>items.map((x,i)=>i===index?{...x,normId:e.target.value,selected:!!e.target.value}:x))}><option value="">Skip / no match</option>{norms.filter(n=>n.sheet===uploadSheet).map(n=><option value={n.id} key={n.id}>{n.desc}</option>)}</select></td></tr>)}{!uploadItems.length&&<tr><td colSpan={4} className="muted-cell">Select a workbook worksheet with description, unit and quantity columns.</td></tr>}</tbody></table></div><div className="upload-footer"><span>{uploadItems.filter(i=>i.selected&&i.normId).length} mapped item{uploadItems.filter(i=>i.selected&&i.normId).length===1?"":"s"} ready to import</span><button className="btn btn-primary" onClick={confirmUpload}><Check size={15}/> Import selected items</button></div></>}</div></div>}{paste&&<div className="modal-backdrop print:hidden" onClick={()=>setPaste(null)}><div className="modal gov-modal" onClick={e=>e.stopPropagation()}><div className="modal-head gov-modal-head"><div><span className="section-eyebrow gov-eyebrow">SHEET {paste} · BULK IMPORT</span><h3>Paste BOQ from Excel</h3><p>Paste norm number or description, then a tab or comma and quantity.</p></div><button className="icon-btn" onClick={()=>setPaste(null)} aria-label="Close (बन्द गर्नुहोस्)"><X size={18}/></button></div><div className="paste-example">9.13&nbsp;&nbsp;&nbsp; 24<br/>20.1&nbsp;&nbsp;&nbsp; 8.5<br/>Norms 18.1(a)&nbsp;&nbsp;&nbsp; 32</div><textarea autoFocus value={bulk} onChange={e=>setBulk(e.target.value)} placeholder="Norms No. [tab] Quantity"/><div className="modal-actions"><button className="btn btn-outline" onClick={()=>setPaste(null)}>Cancel</button><button className="btn btn-primary" onClick={bulkAdd}><ClipboardPaste size={15}/> Import rows</button></div></div></div>}{customOpen&&<div className="modal-backdrop print:hidden" onClick={()=>setCustomOpen(false)}><div className="modal gov-modal" onClick={e=>e.stopPropagation()}><div className="modal-head gov-modal-head"><div><span className="section-eyebrow gov-eyebrow">CUSTOM NORMS MANAGER</span><h3>Add a custom norm</h3><p>Create a resource breakdown for a project-specific item.</p></div><button className="icon-btn" onClick={()=>setCustomOpen(false)} aria-label="Close (बन्द गर्नुहोस्)"><X size={18}/></button></div><label className="field modal-field"><span>Work description</span><input autoFocus value={customForm.desc} onChange={e=>setCustomForm({...customForm,desc:e.target.value})} placeholder="e.g. Local stone pitching"/></label><div className="modal-fields"><label className="field"><span>Assigned sheet</span><select value={customForm.sheet} onChange={e=>setCustomForm({...customForm,sheet:Number(e.target.value) as 1|2})}><option value={1}>Building works</option><option value={2}>Road & protection</option></select></label><label className="field"><span>Unit</span><input value={customForm.unit} onChange={e=>setCustomForm({...customForm,unit:e.target.value})}/></label></div><p className="form-hint">New norms are created with zero resource coefficients. Add the norm to the BOQ, expand its resource breakdown, then edit coefficients below.</p><div className="modal-actions"><button className="btn btn-outline" onClick={()=>setCustomOpen(false)}>Cancel</button><button className="btn btn-primary" onClick={createCustom}><Plus size={15}/> Create norm</button></div></div></div>}{addRateOpen&&<div className="modal-backdrop print:hidden" onClick={()=>setAddRateOpen(false)}><div className="modal add-rate-modal gov-modal" onClick={e=>e.stopPropagation()}><div className="modal-head gov-modal-head"><div><span className="section-eyebrow gov-eyebrow">MASTER RATE DATABASE</span><h3>+ नयाँ दररेट थप्नुहोस् (Add New Rate)</h3><p>नयाँ दररेट तुरुन्तै Norms Editor र Cost Report मा उपलब्ध हुन्छ।</p></div><button className="icon-btn" onClick={()=>setAddRateOpen(false)} aria-label="Close (बन्द गर्नुहोस्)"><X size={18}/></button></div><label className="field modal-field"><span>वर्ग (Category)</span><select value={rateForm.category} onChange={e=>setRateForm({...rateForm,category:e.target.value as RateCategory})}><option value="material">सामग्री (Material)</option><option value="labour">जनशक्ति (Labour)</option><option value="equipment">मेसिनरी (Equipment)</option></select></label><label className="field modal-field"><span>नेपाली नाम (Item Name in Nepali)</span><input autoFocus value={rateForm.name_ne} onChange={e=>setRateForm({...rateForm,name_ne:e.target.value})} placeholder="उदा. चाइनिज इँटा"/></label><label className="field modal-field"><span>English Name <small>(optional — खाली छोडेमा नेपाली नाम प्रयोग हुन्छ)</small></span><input value={rateForm.name_en} onChange={e=>setRateForm({...rateForm,name_en:e.target.value})} placeholder="e.g. Chinese Brick"/></label><div className="modal-fields"><label className="field"><span>एकाइ (Unit)</span><select value={rateForm.unit} onChange={e=>setRateForm({...rateForm,unit:e.target.value})}><option>No</option><option>Cum</option><option>Sqm</option><option>Kg</option><option>Ltr</option><option>Rm</option><option>md</option><option>Hour</option><option>Tonne</option><option>Set</option><option>KL</option></select></label><label className="field"><span>दररेट रु. (Rate in NRs.)</span><input type="number" min="0" step="any" value={rateForm.rate} onChange={e=>setRateForm({...rateForm,rate:e.target.value})} placeholder="0.00"/></label></div><label className="vat-checkbox-field"><input type="checkbox" checked={rateForm.isVatable} onChange={e=>setRateForm({...rateForm,isVatable:e.target.checked})}/> VAT लाग्ने सामग्री हो? (Subject to 13% VAT)</label><p className="form-hint">Key auto-generated: <b>{slugifyRateKey(rateForm.name_en,rateForm.name_ne,new Set([...Object.keys(defaultRates),...data.customRates.map(r=>r.key)]))}</b></p><div className="modal-actions"><button className="btn btn-outline" onClick={()=>setAddRateOpen(false)}>रद्द गर्नुहोस् (Cancel)</button><button className="btn btn-primary" onClick={addCustomRate}><Plus size={15}/> दररेट थप्नुहोस् (Add Rate)</button></div></div></div>}{notice&&<div className="toast-notice print:hidden"><Check size={15}/>{notice}</div>}</div></main>;
};
function RateInput({value,onChange,precision,readOnly}:{value:number;onChange:(v:string)=>void;precision:Precision;readOnly?:boolean}){
 const [focused,setFocused]=useState(false);
 const display=focused?(value?String(value):""):formatNum(value,precision);
 return <input className="rate-inline" type="text" inputMode="decimal" value={display} placeholder="—" readOnly={readOnly} disabled={readOnly} title={readOnly?MASTER_LOCK_TOOLTIP:undefined} onFocus={e=>{setFocused(true);e.currentTarget.select();}} onBlur={()=>setFocused(false)} onChange={e=>onChange(e.target.value.replace(/,/g,""))}/>;
}
function SettingsModal({open,onClose,data,update,ratesEdit,precision,isAdmin,onDownloadBackup,onRestoreClick,staffDirectory:staffDirectoryProp,onStaffDirectoryChange,cloudProfiles,staffForm,setStaffForm,staffBusy,staffError,onCreateStaff,onUpdateCloudProfile,cloudStatus,onOpenNormsImport,norms,resourceLabel,resourceCategory,executionMode,onSaveNorm,onDuplicateNorm,onResetNorms,rateRegistry,toggleVatable,onAddCustomRate,pendingNorms,currentUserId,currentUserName,currentRole,pendingResourceOptions,onProposePendingNorm,onApprovePendingNorm,onRejectPendingNorm,onUsePendingLocally}:{open:boolean;onClose:()=>void;data:State;update:(fn:(s:State)=>State)=>void;ratesEdit:(key:string,value:string)=>void;precision:Precision;isAdmin:boolean;onDownloadBackup:()=>void;onRestoreClick:()=>void;staffDirectory:StaffDirectory;onStaffDirectoryChange:(d:StaffDirectory)=>void;cloudProfiles:UserProfile[];staffForm:{email:string;password:string;fullName:string;designation:string;role:SupabaseRole};setStaffForm:(f:{email:string;password:string;fullName:string;designation:string;role:SupabaseRole})=>void;staffBusy:boolean;staffError:string;onCreateStaff:()=>void;onUpdateCloudProfile:(id:string,patch:Partial<Pick<UserProfile,"role"|"fullName"|"designation"|"isActive">>)=>void;cloudStatus:CloudSyncStatus;onOpenNormsImport?:()=>void;norms?:Norm[];resourceLabel?:(key:string)=>string;resourceCategory?:(key:string)=>RateCategory;executionMode?:ExecutionMode;onSaveNorm?:(norm:Norm)=>void;onDuplicateNorm?:(norm:Norm)=>void;onResetNorms?:()=>void;rateRegistry?:RateItem[];toggleVatable?:(key:string)=>void;onAddCustomRate?:(item:RateItem)=>void;pendingNorms?:PendingNorm[];currentUserId?:string|null;currentUserName?:string;currentRole?:RoleId|null;pendingResourceOptions?:PendingNormResourceOption[];onProposePendingNorm?:(norm:PendingNorm)=>Promise<boolean>;onApprovePendingNorm?:(norm:PendingNorm)=>Promise<boolean>;onRejectPendingNorm?:(normId:string,remark?:string)=>Promise<boolean>;onUsePendingLocally?:(norm:PendingNorm)=>void}){
 /* Defensive: normalize the incoming directory so every role row has
    name/designation strings even if older saved state was partial. */
 const staffDirectory=normalizeStaffDirectory(staffDirectoryProp);
 const setPrecision=(p:Precision)=>{if(!isAdmin)return;update(s=>({...s,precision:p}));};
 const setTotalWards=(v:number)=>{if(!isAdmin)return;update(s=>({...s,totalWards:normalizeTotalWards(v),municipality:normalizeMunicipality({...(s.municipality&&typeof s.municipality==="object"?s.municipality:{}),totalWards:normalizeTotalWards(v)})}));};
 const SETTINGS_LOCK_NOTICE="मुख्य सेटिङ तथा दररेटहरू Engineer (Admin) ले मात्र परिवर्तन गर्न मिल्छ।";
 const lockProps=!isAdmin?{disabled:true,readOnly:true,title:SETTINGS_LOCK_NOTICE}:{};
 const letterhead=normalizeLetterhead(data.letterhead);
 const municipalityProfileSettings=normalizeMunicipality(data.municipality);
 const muniLetterheadLines=letterheadLinesFromMunicipality(municipalityProfileSettings);
 const setMunicipality=(patch:Partial<MunicipalityProfile>)=>{if(!isAdmin)return;update(s=>{const cur=normalizeMunicipality(s.municipality);const next=normalizeMunicipality({...cur,...patch,totalWards:patch.totalWards!==undefined?patch.totalWards:cur.totalWards});const lines=letterheadLinesFromMunicipality(next);return {...s,municipality:next,totalWards:next.totalWards,letterhead:{...normalizeLetterhead(s.letterhead),...lines}};});};
 /* Logo upload state lives here (SettingsModal scope) — previously declared
    inside App, which made `letterheadUploading` a ReferenceError at runtime. */
 const [settingsTab,setSettingsTab]=useState<"general"|"norms"|"rates"|"pending">("general");
 const [masterRateSearch,setMasterRateSearch]=useState("");
 const [masterRateGroup,setMasterRateGroup]=useState<DistrictRateGroup|"all">("all");
 const [newRateForm,setNewRateForm]=useState<{group:DistrictRateGroup;nameEn:string;nameNp:string;unit:string;rate:string;isVatable:boolean}>({group:"materials",nameEn:"",nameNp:"",unit:"No",rate:"",isVatable:true});
 const [letterheadUploading,setLetterheadUploading]=useState<"leftLogo"|"rightLogo"|null>(null);
 const [letterheadLogoSizes,setLetterheadLogoSizes]=useState<Partial<Record<"leftLogo"|"rightLogo",number>>>({});
 const setLetterhead=(patch:Partial<LetterheadSettings>)=>{if(!isAdmin)return;update(s=>({...s,letterhead:{...normalizeLetterhead(s.letterhead),...patch}}));};
 const onLetterheadLogo=(side:"leftLogo"|"rightLogo")=>async(e:React.ChangeEvent<HTMLInputElement>)=>{const file=e.target.files?.[0];e.currentTarget.value="";if(!file||!isAdmin)return;if(!isAcceptedLogoFile(file)){alert("कृपया PNG, JPG वा SVG लोगो छान्नुहोस्। (Please choose a PNG, JPG or SVG logo.)");return;}if(file.size>LETTERHEAD_LOGO_MAX_BYTES){alert("लोगो धेरै ठूलो छ (अधिकतम 5 MB)। (Logo is too large — max 5 MB.)");return;}setLetterheadUploading(side);try{const res=await compressAndUploadImage(file,{maxWidth:LOGO_MAX_DIMENSION,folder:"letterhead",baseName:side==="leftLogo"?"left-emblem":"right-municipality-logo"});setLetterhead({[side]:res.src} as Partial<LetterheadSettings>);setLetterheadLogoSizes(s=>({...s,[side]:res.sizeBytes}));}catch{alert("लोगो पढ्न सकिएन। (Could not read the logo file.)");}finally{setLetterheadUploading(null);}};
 const letterheadLogoField=(side:"leftLogo"|"rightLogo",label:string)=>{const src=letterhead[side];const busy=letterheadUploading===side;const sizeBytes=letterheadLogoSizes[side]??dataUrlByteSize(src);return <div className="letterhead-logo-field"><span className="letterhead-logo-label">{label}</span>{src?<div className="letterhead-logo-current"><img src={src} alt="" className="letterhead-logo-thumb"/><span className="media-size-badge" title={src.startsWith("data:")?"Stored locally (compressed Base64)":"Stored in Supabase Storage (project-media)"}>{formatFileSize(sizeBytes)}{src.startsWith("data:")?" · Local":" · Cloud"}</span><button type="button" className="btn btn-outline letterhead-remove-btn" disabled={!isAdmin||busy} title={!isAdmin?"Engineer (Admin) मात्र (Engineer Admin only)":undefined} onClick={()=>{setLetterhead({[side]:""} as Partial<LetterheadSettings>);setLetterheadLogoSizes(s=>({...s,[side]:0}));}}><Trash2 size={14}/> Remove</button></div>:<p className="form-hint">लोगो छैन (No logo uploaded)</p>}{busy&&<span className="media-uploading" role="status"><RefreshCw size={13} className="spin-once"/> Compressing &amp; Uploading…</span>}<label className={`btn btn-outline letterhead-upload-btn ${!isAdmin||busy?"disabled":""}`} title={!isAdmin?"Engineer (Admin) मात्र (Engineer Admin only)":undefined}><Upload size={14}/> {busy?"Uploading…":src?"Change Logo":"Upload Logo"}<input type="file" accept={LETTERHEAD_LOGO_ACCEPT} disabled={!isAdmin||busy} onChange={onLetterheadLogo(side)} hidden/></label><small className="form-hint">PNG / JPG / SVG · max 5 MB · स्वतः compress + resize हुन्छ (auto-compressed, max {LOGO_MAX_DIMENSION}px)</small></div>;};
 const letterheadSection=<div className="settings-section letterhead-settings"><h4>आधिकारिक लेटरप्याड सेटिङ (Official Print Letterhead)</h4><p className="form-hint">यो लेटरप्याड सबै A4 प्रिन्टआउटहरू (Estimate / Measurement, AOC, Contract BOQ, Running Bill IPC, Work Completion & Summary) को माथि छापिन्छ। (This letterhead prints at the top of every A4 report.)</p><label className="letterhead-toggle" title={!isAdmin?"Engineer (Admin) मात्र (Engineer Admin only)":undefined}><input type="checkbox" checked={letterhead.enabled} disabled={!isAdmin} onChange={e=>setLetterhead({enabled:e.target.checked})}/><span className="letterhead-toggle-track"><span className="letterhead-toggle-thumb"/></span><span><b>Enable Official Letterhead on Print</b><small>प्रिन्टमा लेटरप्याड देखाउनुहोस् (Show letterhead on print)</small></span></label><div className="letterhead-logos">{letterheadLogoField("leftLogo","बायाँ लोगो / National Emblem")}{letterheadLogoField("rightLogo","दायाँ लोगो / Municipality Logo")}</div><label className="field modal-field"><span>Line 1 — Office / Municipality Name</span><input value={letterhead.line1} {...lockProps} onChange={e=>setLetterhead({line1:e.target.value})} placeholder={municipalityProfileSettings.nameNp+" / "+municipalityProfileSettings.nameEn}/></label><label className="field modal-field"><span>Line 2 — Executive / Department Subtitle</span><input value={letterhead.line2} {...lockProps} onChange={e=>setLetterhead({line2:e.target.value})} placeholder={muniLetterheadLines.line2}/></label><label className="field modal-field"><span>Line 3 — Address & Province</span><input value={letterhead.line3} {...lockProps} onChange={e=>setLetterhead({line3:e.target.value})} placeholder={muniLetterheadLines.line3}/></label><label className="field modal-field"><span>Line 4 — Optional Contact / Email / Slogan</span><input value={letterhead.line4} {...lockProps} onChange={e=>setLetterhead({line4:e.target.value})} placeholder="फोन / इमेल / नारा (optional)"/></label><div className="letterhead-preview-wrap"><span className="letterhead-preview-label">Live Preview (प्रत्यक्ष पूर्वावलोकन)</span>{letterhead.enabled?<OfficialLetterhead letterhead={letterhead} variant="preview"/>:<p className="form-hint">लेटरप्याड बन्द छ — प्रिन्टमा देखिँदैन। (Letterhead is OFF — it will not print.)</p>}</div>{!isAdmin&&<p className="form-hint">मुख्य सेटिङ तथा दररेटहरू Engineer (Admin) ले मात्र परिवर्तन गर्न मिल्छ।</p>}</div>;
 /* SETTINGS_LOCK_NOTICE + lockProps are declared above (before letterheadSection) to avoid a TDZ error. */
 const municipalitySection=<div className="settings-section municipality-settings"><h4>पालिका प्रोफाइल (Municipality Profile) <small>Engineer (Admin) मात्र</small></h4><p className="form-hint">यो प्रोफाइलले लगइन स्क्रिन, साइडबार, प्रिन्ट लेटरप्याड र ब्राउजर टाइटलमा पालिकाको नाम/ठेगाना देखाउँछ। परिवर्तनहरू स्वतः Cloud मा सुरक्षित हुन्छन्। (This profile drives the login screen, sidebar, print letterhead and browser title. Changes save to the cloud automatically.)</p><div className="modal-fields"><label className="field"><span>पालिकाको नाम (नेपाली)</span><input value={municipalityProfileSettings.nameNp} {...lockProps} onChange={e=>setMunicipality({nameNp:e.target.value})} placeholder="गाउँपालिका / नगरपालिकाको नाम"/></label><label className="field"><span>Municipality Name (English)</span><input value={municipalityProfileSettings.nameEn} {...lockProps} onChange={e=>setMunicipality({nameEn:e.target.value})} placeholder="Rural Municipality / Municipality"/></label></div><div className="modal-fields"><label className="field"><span>पालिका प्रकार (Type)</span><select value={municipalityProfileSettings.type} disabled={!isAdmin} title={!isAdmin?SETTINGS_LOCK_NOTICE:undefined} onChange={e=>setMunicipality({type:e.target.value as MunicipalityType})}>{MUNICIPALITY_TYPES.map(tp=><option key={tp.value} value={tp.value}>{tp.labelNp} / {tp.labelEn}</option>)}</select></label><label className="field"><span>जिल्ला (District)</span><input value={municipalityProfileSettings.district} {...lockProps} onChange={e=>setMunicipality({district:e.target.value})} placeholder="District"/></label></div><div className="modal-fields"><label className="field"><span>प्रदेश (Province)</span><input value={municipalityProfileSettings.province} {...lockProps} onChange={e=>setMunicipality({province:e.target.value})} placeholder="Province"/></label><label className="field"><span>ठेगाना (Address)</span><input value={municipalityProfileSettings.address} {...lockProps} onChange={e=>setMunicipality({address:e.target.value})} placeholder="Address"/></label></div><div className="modal-fields"><label className="field"><span>फोन (Phone)</span><input value={municipalityProfileSettings.phone} {...lockProps} onChange={e=>setMunicipality({phone:e.target.value})} placeholder="Phone"/></label><label className="field"><span>इमेल (Email)</span><input value={municipalityProfileSettings.email} {...lockProps} onChange={e=>setMunicipality({email:e.target.value})} placeholder="info@example.gov.np"/></label></div><div className="modal-fields"><label className="field"><span>वेबसाइट (Website)</span><input value={municipalityProfileSettings.website} {...lockProps} onChange={e=>setMunicipality({website:e.target.value})} placeholder="www.example.gov.np"/></label><label className="field"><span>PAN नं. (PAN No.)</span><input value={municipalityProfileSettings.panNo} {...lockProps} onChange={e=>setMunicipality({panNo:e.target.value})} placeholder="PAN"/></label></div><div className="modal-fields"><label className="field"><span>आर्थिक वर्ष (Fiscal Year)</span><input value={municipalityProfileSettings.fiscalYear} {...lockProps} onChange={e=>setMunicipality({fiscalYear:e.target.value})} placeholder="083/84"/></label><label className="field"><span>कुल वडा (Total Wards)</span><input type="number" min={1} max={35} step={1} value={municipalityProfileSettings.totalWards} {...lockProps} onChange={e=>setMunicipality({totalWards:Number(e.target.value)})} onBlur={e=>setMunicipality({totalWards:Number(e.target.value)})}/></label></div><div className="modal-fields"><label className="field"><span>एप शीर्षक (नेपाली)</span><input value={municipalityProfileSettings.appTitleNp} {...lockProps} onChange={e=>setMunicipality({appTitleNp:e.target.value})} placeholder="योजना व्यवस्थापन प्रणाली"/></label><label className="field"><span>App Title (English)</span><input value={municipalityProfileSettings.appTitleEn} {...lockProps} onChange={e=>setMunicipality({appTitleEn:e.target.value})} placeholder="Project Management System"/></label></div><label className="field modal-field"><span>Developer Credit (फुटरमा देखिन्छ — खाली राख्न सकिन्छ)</span><input value={municipalityProfileSettings.developerCredit} {...lockProps} onChange={e=>setMunicipality({developerCredit:e.target.value})} placeholder="Proudly Developed by …"/></label>{!isAdmin&&<p className="form-hint">{SETTINGS_LOCK_NOTICE}</p>}</div>;
 const onboardingItems=[
  {key:"profile",done:hasMunicipalityBlock(data.municipality),label:"पालिका प्रोफाइल भर्नुहोस् (Fill the Municipality Profile above)"},
  {key:"logo",done:!!(letterhead.leftLogo||letterhead.rightLogo),label:"लोगो अपलोड गर्नुहोस् (Upload logo in Official Letterhead below)"},
  {key:"wards",done:normalizeTotalWards(data.totalWards)===municipalityProfileSettings.totalWards,label:"कुल वडा संख्या पुष्टि गर्नुहोस् (Confirm total wards)"},
  {key:"rates",done:Object.keys(data.rates||{}).length>0,label:"जिल्ला दररेट जाँच गर्नुहोस् (Verify district rates in the Master Rates tab)"},
  {key:"staff",done:cloudProfiles.length>0,label:"कर्मचारी खाताहरू बनाउनुहोस् (Create staff accounts below)"},
  {key:"project",done:(data.projects||[]).length>0,label:"परीक्षण योजना बनाएर प्रिन्ट जाँच गर्नुहोस् (Create a test project and check print)"},
 ];
 const onboardingChecklist=isAdmin?<div className="settings-section onboarding-checklist"><h4>नयाँ पालिका सेटअप चेकलिस्ट (New Palika Setup Checklist)</h4><p className="form-hint">नयाँ पालिका स्थापना गर्दा यी चरणहरू पूरा गर्नुहोस्। (Complete these steps when setting up a new palika.)</p><ul className="onboarding-list">{onboardingItems.map(item=><li key={item.key} className={item.done?"done":"pending"}>{item.done?<Check size={15}/>:<CircleAlert size={15}/>}<span>{item.label}</span></li>)}</ul></div>:null;
 const normsImportSection=<div className="settings-section"><h4>नर्म्स आयात / अद्यावधिक (Import / Update Norms) <small>Engineer (Admin) मात्र</small></h4><p className="form-hint">.xlsx वा .json फाइलबाट नर्म्स गुणांक, NRM ID, DOR/DUDBC कोड र स्वीकृत UC/Contractor दरहरू अद्यावधिक गर्नुहोस्। Description मिल्ने नर्म्स अपडेट हुन्छन्, नयाँहरू थपिन्छन्। (Update norm coefficients, NRM IDs, DOR/DUDBC codes and approved UC/Contractor rates from an .xlsx/.json file. Matching descriptions update; new ones are added.)</p><div className="backup-actions"><button type="button" className="btn btn-outline" disabled={!isAdmin} title={!isAdmin?SETTINGS_LOCK_NOTICE:undefined} onClick={onOpenNormsImport}><Upload size={15}/> नर्म्स आयात गर्नुहोस् (Import Norms…)</button></div>{!isAdmin&&<p className="form-hint">{SETTINGS_LOCK_NOTICE}</p>}</div>;
 const normsManagerSection=isAdmin&&norms&&onSaveNorm&&onDuplicateNorm&&onResetNorms?<div className="settings-section norms-manager-section"><h4>मुख्य दररेट तथा नर्म्स (Master Rates & Norms) <small>DWRI 2081 · DOR 2075 · DUDBC — Engineer (Admin) मात्र</small></h4><NormsManager norms={norms} rates={data.rates} resourceLabel={resourceLabel??((key:string)=>key)} resourceCategory={resourceCategory} precision={precision} isAdmin={isAdmin} executionMode={executionMode??"contract"} onSave={onSaveNorm} onDuplicate={onDuplicateNorm} onReset={onResetNorms}/></div>:null;
 /* --- Master Rates tab: grouped district schedule (manpower / materials /
    equipment_rental / transportation) over the live flat registry. Editing
    a rate writes the flat map (and the grouped payload on cloud save);
    VAT toggles write vatOverrides. Engineer (Admin) only. --- */
 const GROUP_LABELS: Record<DistrictRateGroup,{ne:string;en:string}> = {
   manpower:{ne:"कामदार (Manpower)",en:"Manpower"},
   materials:{ne:"निर्माण सामग्री (Materials)",en:"Materials"},
   equipment_rental:{ne:"मेसिनरी भाडा (Equipment Rental)",en:"Equipment Rental"},
   transportation:{ne:"ढुवानी (Transportation)",en:"Transportation"},
 };
 const groupOfItem=(item:RateItem):DistrictRateGroup=>{
   const grouped=data.districtRates;
   if(grouped){for(const g of DISTRICT_RATE_GROUPS){if(grouped[g]?.[item.key])return g;}}
   return item.category==="labour"?"manpower":item.category==="equipment"?"equipment_rental":"materials";
 };
 const masterRateGroups: Array<{group:DistrictRateGroup;items:RateItem[]}> = DISTRICT_RATE_GROUPS.map(group=>{
   const items=(rateRegistry??[]).filter(r=>groupOfItem(r)===group).filter(r=>{const q=masterRateSearch.trim().toLowerCase();return !q||`${r.name_ne} ${r.name_en} ${r.key} ${r.unit}`.toLowerCase().includes(q);});
   return {group,items};
 }).filter(g=>masterRateGroup==="all"||g.group===masterRateGroup);
 const addMasterRate=()=>{
   if(!isAdmin||!onAddCustomRate)return;
   const nameEn=newRateForm.nameEn.trim();const nameNp=newRateForm.nameNp.trim();
   if(!nameEn&&!nameNp)return;
   const parsed=Number(String(newRateForm.rate).replace(/,/g,""));const rateValue=Number.isFinite(parsed)?parsed:0;
   const existing=new Set([...Object.keys(defaultRates),...(rateRegistry??[]).map(r=>r.key)]);
   const key=slugifyRateKey(nameEn||nameNp,nameNp||nameEn,existing);
   onAddCustomRate({key,category:DISTRICT_GROUP_CATEGORY[newRateForm.group],name_ne:nameNp||nameEn,name_en:nameEn||nameNp,unit:newRateForm.unit.trim()||"No",rate:rateValue,isDefault:false,isVatable:newRateForm.isVatable});
   setNewRateForm({group:newRateForm.group,nameEn:"",nameNp:"",unit:"No",rate:"",isVatable:true});
 };
 const masterRatesSection=<div className="settings-section master-rates-section"><h4>मुख्य दररेट (Master Rates) <small>{districtRatesLabel(municipalityProfileSettings)} — Engineer (Admin) मात्र</small></h4><p className="form-hint">दररेट सम्पादन गर्नुहोस् — परिवर्तनहरू तुरुन्तै Tab 3 दर विश्लेषण र सबै BOQ लागतमा लागू हुन्छन् र Cloud मा सुरक्षित हुन्छन्। (Edit rates — changes apply instantly to Tab 3 Rate Analysis and all BOQ costs, and save to the cloud.)</p><div className="master-rate-tools print:hidden"><div className="rate-pills">{([["all","सबै / All"],...DISTRICT_RATE_GROUPS.map(g=>[g,GROUP_LABELS[g].ne] as const)] as Array<[DistrictRateGroup|"all",string]>).map(([value,label])=><button key={value} type="button" className={`rate-pill ${masterRateGroup===value?"active":""}`} onClick={()=>setMasterRateGroup(value)}>{label}</button>)}</div><label className="norm-search rate-search"><Search size={15}/><input value={masterRateSearch} onChange={e=>setMasterRateSearch(e.target.value)} placeholder="दररेट खोज्नुहोस्… (Search rates)"/></label></div>{masterRateGroups.map(({group,items})=>items.length?<div key={group} className="master-rate-group"><h5>{GROUP_LABELS[group].ne} <span className="row-count">{items.length}</span></h5><div className="table-wrap"><table className="report-table master-rate-table"><thead><tr><th>नाम (Name EN/NP)</th><th>एकाइ (Unit)</th><th className="num">दररेट रु. (Rate NRs, Excl. VAT)</th><th>VAT / Local</th></tr></thead><tbody>{items.map(r=><tr key={r.key}><td><b>{r.name_en||r.name_ne}</b><small className="rate-key">{r.name_ne} · {r.key}</small></td><td>{r.unit}</td><td className="num"><span className="rate-inline-wrap"><b>रु.</b><input type="number" min="0" step="any" value={(data.rates[r.key]??r.rate)||""} placeholder="—" onFocus={e=>e.currentTarget.select()} readOnly={!isAdmin} disabled={!isAdmin} title={!isAdmin?SETTINGS_LOCK_NOTICE:undefined} onChange={e=>ratesEdit(r.key,e.target.value)} aria-label={`Rate for ${r.name_en}`}/></span></td><td><button type="button" className={`vat-toggle-badge ${r.isVatable?"vat-on":"vat-off"}`} disabled={!isAdmin||!toggleVatable} title={!isAdmin?SETTINGS_LOCK_NOTICE:(r.isVatable?"VAT लाग्ने (13% VAT) — क्लिक गरेर लोकल बनाउनुहोस्":"लोकल / VAT नलाग्ने (Local) — क्लिक गरेर VAT लाग्ने बनाउनुहोस्")} onClick={()=>toggleVatable?.(r.key)}>{r.isVatable?"VAT लाग्ने (13% VAT)":"लोकल / VAT नलाग्ने (Local)"}</button></td></tr>)}</tbody></table></div></div>:null)}{!masterRateGroups.some(g=>g.items.length)&&<p className="muted-cell">मिल्ने दररेट भेटिएन। (No rates match this search.)</p>}{isAdmin&&onAddCustomRate&&<div className="add-master-rate"><h5>+ नयाँ दररेट थप्नुहोस् (Add Custom Rate)</h5><div className="modal-fields"><label className="field"><span>वर्ग (Group)</span><select value={newRateForm.group} onChange={e=>setNewRateForm({...newRateForm,group:e.target.value as DistrictRateGroup})}>{DISTRICT_RATE_GROUPS.map(g=><option key={g} value={g}>{GROUP_LABELS[g].ne}</option>)}</select></label><label className="field"><span>एकाइ (Unit)</span><input value={newRateForm.unit} onChange={e=>setNewRateForm({...newRateForm,unit:e.target.value})} placeholder="No"/></label></div><label className="field modal-field"><span>English Name</span><input value={newRateForm.nameEn} onChange={e=>setNewRateForm({...newRateForm,nameEn:e.target.value})} placeholder="e.g. Chinese Brick"/></label><label className="field modal-field"><span>नेपाली नाम (Nepali Name)</span><input value={newRateForm.nameNp} onChange={e=>setNewRateForm({...newRateForm,nameNp:e.target.value})} placeholder="उदा. चाइनिज इँटा"/></label><div className="modal-fields"><label className="field"><span>दररेट रु. (Rate NRs.)</span><input type="number" min="0" step="any" value={newRateForm.rate} onChange={e=>setNewRateForm({...newRateForm,rate:e.target.value})} placeholder="0.00"/></label><label className="vat-checkbox-field"><input type="checkbox" checked={newRateForm.isVatable} onChange={e=>setNewRateForm({...newRateForm,isVatable:e.target.checked})}/> VAT लाग्ने (13% VAT)</label></div><button type="button" className="btn btn-primary" onClick={addMasterRate}><Plus size={15}/> दररेट थप्नुहोस् (Add Rate)</button></div>}{!isAdmin&&<p className="form-hint">{SETTINGS_LOCK_NOTICE}</p>}</div>;
 const showNormsTab=isAdmin&&!!normsManagerSection;
 const showRatesTab=isAdmin&&!!rateRegistry;
 /* Custom Norm Proposal tab: sub_engineer proposes + tracks own norms;
    engineer_admin verifies. CAO never sees it (read-only on Rates & Norms). */
 const showPendingTab=(currentRole==="subeng"||currentRole==="engineer")&&!!onProposePendingNorm;
 const pendingTabCount=countPendingVerification(pendingNorms??[]);
 const pendingNormsSection=showPendingTab&&onProposePendingNorm&&onApprovePendingNorm&&onRejectPendingNorm?<PendingNormsPanel pendingNorms={pendingNorms??[]} currentUserId={currentUserId??null} currentUserName={currentUserName??""} role={currentRole??null} resourceOptions={pendingResourceOptions??[]} rates={data.rates} precision={precision} executionMode={executionMode??"contract"} onPropose={onProposePendingNorm} onApprove={onApprovePendingNorm} onReject={onRejectPendingNorm} onUseLocally={onUsePendingLocally}/>:null;
 const settingsTabsBar=(showNormsTab||showRatesTab||showPendingTab)?<div className="settings-tabs print:hidden" role="tablist" aria-label="Settings tabs"><button type="button" role="tab" aria-selected={settingsTab==="general"} className={`settings-tab ${settingsTab==="general"?"active":""}`} onClick={()=>setSettingsTab("general")}>सामान्य सेटिङ (General Settings)</button>{showRatesTab&&<button type="button" role="tab" aria-selected={settingsTab==="rates"} className={`settings-tab ${settingsTab==="rates"?"active":""}`} onClick={()=>setSettingsTab("rates")}>मुख्य दररेट (Master Rates)</button>}{showNormsTab&&<button type="button" role="tab" aria-selected={settingsTab==="norms"} className={`settings-tab ${settingsTab==="norms"?"active":""}`} onClick={()=>setSettingsTab("norms")}>मुख्य दररेट तथा नर्म्स (Master Rates & Norms)</button>}{showPendingTab&&<button type="button" role="tab" aria-selected={settingsTab==="pending"} className={`settings-tab ${settingsTab==="pending"?"active":""}`} onClick={()=>setSettingsTab("pending")}>{currentRole==="engineer"?"नर्म्स प्रमाणीकरण (Norm Verification)":"मेरा प्रस्तावित नर्म्स (My Proposed Norms)"}{currentRole==="engineer"&&pendingTabCount>0&&<span className="pn-count-badge" style={{marginLeft:6}}>{pendingTabCount}</span>}</button>}</div>:null;
 const settingsGeneralBody=<>{municipalitySection}{onboardingChecklist}<div className="settings-section"><h4>कुल वडा संख्या (Total Number of Wards)</h4><p className="form-hint">गाउँपालिकाको कुल वडा संख्या सेट गर्नुहोस् (१ देखि ३५ सम्म)। यो संख्या अनुसार सबै वडा ड्रपडाउनहरू (ड्यासबोर्ड फिल्टर, नयाँ योजना र सम्पादन फारम) स्वतः तयार हुन्छन्। (Set the total number of wards, 1 to 35. All ward dropdowns — dashboard filter, new-project and edit forms — are generated automatically from this number.)</p><label className="field modal-field"><span>कुल वडा संख्या (Total Number of Wards)</span><input type="number" min={1} max={35} step={1} value={normalizeTotalWards(data.totalWards)} {...lockProps} onChange={e=>setTotalWards(Number(e.target.value))} onBlur={e=>setTotalWards(Number(e.target.value))} placeholder="7"/></label>{!isAdmin&&<p className="form-hint">{SETTINGS_LOCK_NOTICE}</p>}</div>{letterheadSection}{normsImportSection}</>;
 const totalWardsSection=showPendingTab&&settingsTab==="pending"?<>{settingsTabsBar}{pendingNormsSection}</>:showRatesTab&&settingsTab==="rates"?<>{settingsTabsBar}{masterRatesSection}</>:showNormsTab&&settingsTab==="norms"?<>{settingsTabsBar}{normsManagerSection}</>:<>{settingsTabsBar}{settingsGeneralBody}</>;
 /* normsImportSection is declared below (after totalWardsSection) to avoid a TDZ error. */
 /* Strict Admin-Only Settings lock: ONLY engineer_admin may edit/save global
    settings (Office Name/Address, Fiscal Year, Decimal Precision, Default
    Labour Rates, Master Rates, Norms Editor, VAT Mode overrides). Everyone
    else (sub_engineer, cao, logged-out) sees disabled inputs + this notice. */
 if(!open)return null;
 /* normsImportSection is declared above (before totalWardsSection) and rendered inside it. */
 return <div className="modal-backdrop print:hidden" onClick={onClose}><div className="modal settings-modal gov-modal" onClick={e=>e.stopPropagation()}><div className="modal-head gov-modal-head"><div><span className="section-eyebrow gov-eyebrow">WORKBOOK SETTINGS</span><h3>Project & Labour Settings</h3><p>Project particulars, labour rates and display precision. Changes save automatically.</p></div><button className="icon-btn" onClick={onClose} aria-label="Close (बन्द गर्नुहोस्)"><X size={18}/></button></div>{!isAdmin&&<div className="locked-banner settings-lock-banner" title={SETTINGS_LOCK_NOTICE}><Lock size={16}/><span><b>Read-Only:</b> {SETTINGS_LOCK_NOTICE}</span></div>}{totalWardsSection}<div className="settings-section"><h4>Project particulars</h4><label className="field modal-field"><span>Project name</span><input value={data.project.name} {...lockProps} onChange={e=>update(s=>({...s,project:{...s.project,name:e.target.value}}))}/></label><label className="field modal-field"><span>Ward No. (वडा नं.)</span><select value={normalizeWardLocation(data.project.location,data.totalWards)} {...lockProps} onChange={e=>update(s=>({...s,project:{...s.project,location:e.target.value}}))} aria-label="Ward No. (वडा नं.)">{buildWardOptions(normalizeTotalWards(data.totalWards)).map(w=><option key={w} value={w}>{w}</option>)}<option value={UNASSIGNED_WARD_VALUE}>{UNASSIGNED_WARD_VALUE}</option></select></label><div className="modal-fields"><label className="field"><span>Fiscal year</span><input value={data.project.year} {...lockProps} onChange={e=>update(s=>({...s,project:{...s.project,year:e.target.value}}))} placeholder="2083/084"/></label><label className="field"><span>Prepared by</span><input value={data.project.prepared} {...lockProps} onChange={e=>update(s=>({...s,project:{...s.project,prepared:e.target.value}}))} placeholder="Name / designation"/></label></div></div><div className="settings-section"><h4>Office letterhead <small>optional — shown only on printed pages</small></h4><label className="field modal-field"><span>Office / Organization Name (कार्यालय / संस्थाको नाम)</span><input value={data.project.officeName} {...lockProps} onChange={e=>update(s=>({...s,project:{...s.project,officeName:e.target.value}}))} placeholder="Leave blank for no letterhead"/></label><label className="field modal-field"><span>Office Address (कार्यालयको ठेगाना)</span><input value={data.project.officeAddress} {...lockProps} onChange={e=>update(s=>({...s,project:{...s.project,officeAddress:e.target.value}}))} placeholder="Leave blank for no letterhead"/></label></div><div className="settings-section"><h4>Labour rates <small>NRs. per man-day</small></h4><div className="settings-labour-grid">{[["skilled_md","Skilled"],["semiskilled_md","Semi-skilled"],["unskilled_md","Unskilled"]].map(([key,label])=><label className="field" key={key}><span>{label}</span><input type="number" value={data.rates[key]||""} placeholder="—" onFocus={e=>e.currentTarget.select()} readOnly={!isAdmin} disabled={!isAdmin} title={!isAdmin?SETTINGS_LOCK_NOTICE:undefined} onChange={e=>ratesEdit(key,e.target.value)}/></label>)}</div>{!isAdmin&&<p className="form-hint">{SETTINGS_LOCK_NOTICE}</p>}</div><div className="settings-section"><h4>Decimal Precision</h4><p className="form-hint">Applies to all displayed quantities, unit rates, resource totals, manpower days, equipment hours and monetary amounts — including the print view and CSV export. Calculations always use full-precision values.</p><div className="precision-options">{([2,3,4] as Precision[]).map(p=><label key={p} className={`precision-option ${precision===p?"active":""} ${!isAdmin?"precision-locked":""}`} title={!isAdmin?SETTINGS_LOCK_NOTICE:undefined}><input type="radio" name="decimal-precision" checked={precision===p} disabled={!isAdmin} onChange={()=>setPrecision(p)}/><span><b>{p} Digits ({p===2?"0.00 - Recommended":p===3?"0.000":"0.0000"})</b><small>e.g. {formatNum(1234.5678,p)}</small></span></label>)}</div>{!isAdmin&&<p className="form-hint">{SETTINGS_LOCK_NOTICE}</p>}</div><div className="settings-section"><h4>Staff Directory / User Profiles <small>कर्मचारी विवरण — नाम र पद स्वतः प्रिन्ट हुन्छ (names & designations print automatically)</small></h4><p className="form-hint">यी नाम र पदहरू Estimate/AOC, Running Bill (IPC) र Completion का हस्ताक्षर ब्लकहरूमा स्वतः छापिन्छन्। (These names & designations print automatically on the Estimate/AOC, IPC and Completion signature blocks.)</p><div className="staff-directory">{ROLE_ORDER.map(role=>{const meta=ROLE_META[role];const prof=staffDirectory[role];return <div className="staff-row" key={role}><div className="staff-row-role"><b>{meta.badge}</b><small>{meta.title}</small></div><label className="field"><span>Name (नाम)</span><input value={prof.name} {...lockProps} onChange={e=>onStaffDirectoryChange({...staffDirectory,[role]:{...prof,name:e.target.value}})} onBlur={()=>onStaffDirectoryChange(normalizeStaffDirectory(staffDirectory))} placeholder={meta.defaultProfile.name}/></label><label className="field"><span>Designation (पद)</span><input value={prof.designation} {...lockProps} onChange={e=>onStaffDirectoryChange({...staffDirectory,[role]:{...prof,designation:e.target.value}})} onBlur={()=>onStaffDirectoryChange(normalizeStaffDirectory(staffDirectory))} placeholder={meta.defaultProfile.designation}/></label></div>;})}</div>{!isAdmin&&<p className="form-hint">{SETTINGS_LOCK_NOTICE}</p>}</div><div className="settings-section"><h4>☁️ Supabase Cloud Sync <small>क्लाउड सिङ्क — सबै कर्मचारीबीच स्वतः साझा (auto-shared with all staff)</small></h4>{isSupabaseConfigured?<><p className="form-hint">Status: <b>{cloudStatus==="synced"?"☁️ Cloud Synced":cloudStatus==="syncing"?"☁️ Syncing…":cloudStatus==="error"?"☁️ Sync Error (retrying)":"Connecting…"}</b> — Projects, Master Rates & Norms Supabase मा स्वतः सुरक्षित हुन्छन्। Engineer (Admin) ले दररेट/नर्म्स परिवर्तन गर्दा सबै Sub-Engineer र CAO ले तुरुन्तै पाउँछन्। (Projects, Master Rates & Norms auto-save to Supabase. When the Engineer updates a rate/norm, every Sub-Engineer & CAO gets it instantly.)</p>{isAdmin&&<><div className="staff-create-form"><label className="field"><span>Email (इमेल)</span><input value={staffForm.email} onChange={e=>setStaffForm({...staffForm,email:e.target.value})} placeholder={municipalityProfileSettings.email&&municipalityProfileSettings.email.includes("@")?"staff@"+municipalityProfileSettings.email.split("@")[1]:"staff@example.gov.np"} autoComplete="off"/></label><label className="field"><span>Password (पासवर्ड)</span><input type="password" value={staffForm.password} onChange={e=>setStaffForm({...staffForm,password:e.target.value})} placeholder="••••••••" autoComplete="new-password"/></label><label className="field"><span>Full Name (पूरा नाम)</span><input value={staffForm.fullName} onChange={e=>setStaffForm({...staffForm,fullName:e.target.value})} placeholder="e.g. Ram Bahadur Thapa"/></label><label className="field"><span>Designation (पद)</span><input value={staffForm.designation} onChange={e=>setStaffForm({...staffForm,designation:e.target.value})} placeholder="e.g. Sub-Engineer (5th Level)"/></label><label className="field"><span>Role (भूमिका)</span><select value={staffForm.role} onChange={e=>setStaffForm({...staffForm,role:e.target.value as SupabaseRole})}><option value="sub_engineer">Sub-Engineer (sub_engineer)</option><option value="engineer_admin">Engineer (Admin) (engineer_admin)</option><option value="cao">CAO (cao)</option></select></label><button type="button" className="btn btn-primary" disabled={staffBusy} onClick={onCreateStaff}><UserRound size={15}/> {staffBusy?"खाता बन्दैछ… (Creating…)":"Create Staff Account"}</button></div>{staffError&&<p className="pin-error login-error"><CircleAlert size={15}/><span>{staffError}</span></p>}{cloudProfiles.length>0&&<div className="cloud-profiles">{cloudProfiles.map(p=><div className="cloud-profile-row" key={p.id}><div className="cloud-profile-who"><b>{p.fullName||p.email}</b><small>{p.email}</small></div><select value={p.role} onChange={e=>onUpdateCloudProfile(p.id,{role:e.target.value as SupabaseRole})} aria-label="Staff role"><option value="sub_engineer">Sub-Engineer</option><option value="engineer_admin">Engineer (Admin)</option><option value="cao">CAO</option></select><input value={p.fullName} onChange={e=>onUpdateCloudProfile(p.id,{fullName:e.target.value})} placeholder="Full name" aria-label="Full name"/><input value={p.designation} onChange={e=>onUpdateCloudProfile(p.id,{designation:e.target.value})} placeholder="Designation" aria-label="Designation"/></div>)}</div>}</>}</>:<p className="form-hint">Supabase keys configured छैनन् — लगइन र Cloud Sync दुवै बन्द छन् (login is Supabase-only; there is no local/demo login)। सक्रिय गर्न <b>.env</b> मा <b>VITE_SUPABASE_URL</b> र <b>VITE_SUPABASE_ANON_KEY</b> राख्नुहोस्, <b>supabase_schema.sql</b> Supabase SQL Editor मा Run गर्नुहोस्, र redeploy गर्नुहोस्। (Set the two Supabase keys, run supabase_schema.sql once, and redeploy.)</p>}</div><div className="settings-section"><h4>Staff Accounts (Cloud) <small>कर्मचारी खाताहरू — Supabase</small></h4>{isSupabaseConfigured?<><p className="form-hint">Engineer (Admin) ले यहाँ नयाँ कर्मचारी खाता बनाउन र भूमिका/नाम/पद परिवर्तन गर्न सक्नुहुन्छ। परिवर्तनहरू सबै डिभाइसमा स्वतः Sync हुन्छन्। (Create staff logins and manage roles here. Changes sync to all devices.)</p><div className="cloud-staff-list">{cloudProfiles.length?cloudProfiles.map(p=><div className="cloud-staff-row" key={p.id}><div className="cloud-staff-id"><b>{p.fullName||p.email}</b><small>{p.email}</small></div><label className="field"><span>Role</span><select value={p.role} disabled={!isAdmin} onChange={e=>onUpdateCloudProfile(p.id,{role:e.target.value as SupabaseRole})}><option value="sub_engineer">Sub-Engineer</option><option value="engineer_admin">Engineer (Admin)</option><option value="cao">CAO</option></select></label><label className="field"><span>Designation (पद)</span><input value={p.designation} disabled={!isAdmin} onChange={e=>onUpdateCloudProfile(p.id,{designation:e.target.value})} placeholder="e.g. Sub-Engineer (5th Level)"/></label></div>):<p className="form-hint">अहिलेसम्म कुनै Cloud Staff Profile छैन। (No cloud staff profiles yet.)</p>}</div>{isAdmin&&<div className="cloud-staff-create"><h5>नयाँ Staff Account बनाउनुहोस् (Create Staff Account)</h5><div className="modal-fields"><label className="field"><span>Email</span><input type="email" value={staffForm.email} onChange={e=>setStaffForm({...staffForm,email:e.target.value})} placeholder="staff@example.com" autoComplete="off"/></label><label className="field"><span>Password</span><input type="password" value={staffForm.password} onChange={e=>setStaffForm({...staffForm,password:e.target.value})} placeholder="••••••••" autoComplete="new-password"/></label></div><div className="modal-fields"><label className="field"><span>Full Name (पूरा नाम)</span><input value={staffForm.fullName} onChange={e=>setStaffForm({...staffForm,fullName:e.target.value})} placeholder="Real name — prints on signatures"/></label><label className="field"><span>Role (भूमिका)</span><select value={staffForm.role} onChange={e=>setStaffForm({...staffForm,role:e.target.value as SupabaseRole})}><option value="sub_engineer">Sub-Engineer</option><option value="engineer_admin">Engineer (Admin)</option><option value="cao">CAO</option></select></label></div><label className="field modal-field"><span>Designation (पद)</span><input value={staffForm.designation} onChange={e=>setStaffForm({...staffForm,designation:e.target.value})} placeholder="e.g. Sub-Engineer (5th Level)"/></label>{staffError&&<p className="pin-error login-error"><CircleAlert size={15}/><span>{staffError}</span></p>}<button type="button" className="btn btn-primary" disabled={staffBusy} onClick={onCreateStaff}>{staffBusy?"बनाउँदैछ… (Creating…)":"Staff Account बनाउनुहोस् (Create Account)"}</button></div>}</>:<p className="form-hint">Cloud Mode सक्रिय छैन — Vercel मा <b>VITE_SUPABASE_URL</b> र <b>VITE_SUPABASE_ANON_KEY</b> सेट गर्नुहोस्। लगइन Supabase बाट मात्र हुन्छ — कुनै demo/local login छैन। (Cloud is off — set the Supabase keys in Vercel. Login is Supabase-only — there is no demo/local login.)</p>}</div><div className="settings-section"><h4>Backup & Restore <small>ब्याकअप र पुनर्स्थापना</small></h4><p className="form-hint">Download a JSON backup of the entire workbook (BOQ, measurements, IPC bills, rates & norms) or restore from a previous backup file.</p><div className="backup-actions"><button type="button" className="btn btn-outline" onClick={onDownloadBackup}><DatabaseBackup size={15}/> Download Backup (JSON)</button>{isAdmin&&<button type="button" className="btn btn-outline" onClick={onDownloadBackup}><Download size={15}/> Data Export — Projects + Settings (JSON)</button>}<button type="button" className="btn btn-outline" onClick={onRestoreClick}><DatabaseZap size={15}/> Restore Backup…</button></div></div><div className="modal-actions"><button className="btn btn-primary" onClick={onClose}><Check size={15}/> Done</button></div></div></div>;
}
export default App; // Supabase-only login (supabase.auth.signInWithPassword; role from public.user_profiles)
