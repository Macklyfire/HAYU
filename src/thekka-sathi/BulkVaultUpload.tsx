import React, { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { Loader2, X, AlertCircle, CheckCircle2, Upload, FileText, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useUiLang } from "./i18n";
import { uploadVaultDoc, validateDocFile, type VaultDoc, type VaultDocKey } from "./docStore";
import type { ContractorProfile } from "./proTypes";

/** The six annual compliance vault slots that support bulk upload — readonly literal tuple with satisfies validation. */
const BULK_UPLOAD_KEYS = [
  "companyRegDoc",
  "vatPanDoc",
  "signatoryDoc",
  "licenseRenewalDoc",
  "taxDoc",
  "auditDoc",
] as const satisfies readonly VaultDocKey[];

/** Strict six-slot union for type-safe bulk targets, derived from the literal tuple. */
type BulkVaultDocKey = (typeof BULK_UPLOAD_KEYS)[number];

/** Human-readable labels for each slot (used in UI). */
const DOC_LABELS: Record<VaultDocKey, { np: string; en: string }> = {
  companyRegDoc: { np: "कम्पनी/फर्म दर्ता प्रमाणपत्र", en: "Company / Firm Registration Certificate" },
  vatPanDoc: { np: "मूल्य अभिवृद्धि कर तथा प्यान दर्ता प्रमाणपत्र", en: "VAT & PAN Registration Certificate" },
  signatoryDoc: { np: "अधिकृत हस्ताक्षरकर्ताको नागरिकता/परिचयपत्र र बोर्ड निर्णय", en: "Authorized Signatory Citizenship / ID & Board Resolution" },
  licenseRenewalDoc: { np: "नवीकरण गरिएको इजाजतपत्र र नवीकरण रसिद", en: "Renewed License & Renewal Receipt" },
  taxDoc: { np: "कर चुक्ता प्रमाणपत्र / आय विवरण प्रमाण / म्याद थप पत्र", en: "Tax Clearance / Return Evidence / Time Extension" },
  auditDoc: { np: "अडिट गरिएको बैलेंस शीट र आम्दानी विवरण", en: "Audited Balance Sheet & Income Statement" },
  // Not used in bulk upload but kept for type completeness
  logo: { np: "कम्पनी लोगो", en: "Company Logo" },
  signature: { np: "हस्ताक्षर", en: "Signature" },
  stamp: { np: "छाप", en: "Stamp" },
  letterpad: { np: "लेटरप्याड", en: "Letterpad" },
};

/** Storage category names used in object paths (must match ProVault single-slot uploads). */
const DOC_CATEGORIES: Record<VaultDocKey, string> = {
  companyRegDoc: "company_registration",
  vatPanDoc: "vat_pan",
  signatoryDoc: "signatory_id",
  licenseRenewalDoc: "license_renewal",
  taxDoc: "tax_clearance",
  auditDoc: "audited_balance_sheet",
  logo: "logo",
  signature: "signature",
  stamp: "stamp",
  letterpad: "letterpad",
};

/** Keywords for automatic filename matching (case-insensitive). */
const KEYWORD_MAP: Array<{ keywords: string[]; key: VaultDocKey }> = [
  { keywords: ["reg", "दर्ता", "registration", "company", "firm", "कम्पनी", "फर्म"], key: "companyRegDoc" },
  { keywords: ["vat", "pan", "मूल्य", "अभिवृद्धि", "प्यान", "taxreg"], key: "vatPanDoc" },
  { keywords: ["citizen", "नागरिकता", "signatory", "sign", "हस्ताक्षरकर्ता", "board", "बोर्ड", "resolution", "power", "attorney", "अटर्नी"], key: "signatoryDoc" },
  { keywords: ["license", "इजाजत", "renewal", "नवीकरण", "licence"], key: "licenseRenewalDoc" },
  { keywords: ["tax", "कर", "clearance", "चुक्ता", "return", "आय", "विवरण", "extension", "म्याद", "थप", "ird", "time"], key: "taxDoc" },
  { keywords: ["audit", "अडिट", "balance", "sheet", "बैलेंस", "income", "statement", "आम्दानी", "financial", "आर्थिक", "audited"], key: "auditDoc" },
];

/** Match a filename to a vault slot using keyword heuristics. */
function matchDocKey(filename: string): VaultDocKey | null {
  const lower = filename.toLowerCase();
  for (const { keywords, key } of KEYWORD_MAP) {
    if (keywords.some((k) => lower.includes(k.toLowerCase()))) {
      return key;
    }
  }
  return null;
}

/** Generate a unique stable ID for a file that never collides, even for identical files. */
function generateFileId(file: File, index: number): string {
  // Use crypto.randomUUID for guaranteed uniqueness; include index as fallback for very old browsers
  const uuid = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
  return `${uuid}-${index}`;
}

/** Per-file upload state. */
interface FileUploadState {
  file: File;
  fileId: string;                       // Stable unique identifier
  matchedKey: VaultDocKey | null;       // Auto-matched key (can be null)
  targetKey: BulkVaultDocKey | null;    // User-selected target (starts as matchedKey if valid bulk key)
  validationError: string | null;       // File-level validation error
  status: "pending" | "uploading" | "success" | "error";
  error?: string;
  doc?: VaultDoc;                       // Successful upload result
  existingDoc?: VaultDoc | null;        // Current profile document for this slot
  fiscalYear?: string;                  // Fiscal year for this slot (if applicable)
}

/** Props for the bulk upload component. */
export interface BulkVaultUploadProps {
  profile: ContractorProfile;
  onProfileChange: (p: ContractorProfile) => void;
  userId: string | null;
  isDemo: boolean;
  /** Optional callback to force immediate localStorage persistence and verify the write.
   *  Called with the updated profile after successful uploads. Returns true if write verified, false otherwise. */
  onFlush?: (updatedProfile: ContractorProfile) => boolean;
  /** Ref to the latest profile snapshot to avoid stale closure captures. */
  latestProfileRef?: React.MutableRefObject<ContractorProfile | null>;
}

export function BulkVaultUpload({ profile, onProfileChange, userId, isDemo, onFlush, latestProfileRef }: BulkVaultUploadProps) {
  const lang = useUiLang();
  const np = lang === "np";

  // Per-file state keyed by stable unique fileId
  const [fileStates, setFileStates] = useState<Record<string, FileUploadState>>({});
  const [isUploading, setIsUploading] = useState(false);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);

  // Synchronous lock to prevent duplicate submissions
  const uploadLockRef = useRef(false);

  // Track which files have been successfully uploaded in this session
  const completedFileIdsRef = useRef<Set<string>>(new Set());

  /** Get the current document from profile for a given vault key. */
  const getExistingDoc = useCallback((key: VaultDocKey): VaultDoc | null => {
    return profile[key as keyof ContractorProfile] as VaultDoc | null;
  }, [profile]);

  /** Get the fiscal year for a given vault key from the profile. */
  const getFiscalYear = useCallback((key: VaultDocKey): string | undefined => {
    switch (key) {
      case "licenseRenewalDoc":
        return profile.licenseRenewalFy || undefined;
      case "taxDoc":
        return profile.taxClearanceFy || undefined;
      case "auditDoc":
        return profile.auditFy || undefined;
      default:
        return undefined;
    }
  }, [profile]);

  /** Validate a single file and return error message or null. */
  const validateFile = useCallback((file: File): string | null => {
    return validateDocFile(file);
  }, []);

  /** Handle file input change — create per-file state entries with unique IDs. */
  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const newStates: Record<string, FileUploadState> = {};

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const fileId = generateFileId(file, i);
      const validationError = validateFile(file);
      const matchedKey = validationError ? null : matchDocKey(file.name);
      // Only allow matchedKey as initial target if it's one of the six bulk keys
      const initialTarget: BulkVaultDocKey | null =
        matchedKey && BULK_UPLOAD_KEYS.includes(matchedKey as BulkVaultDocKey) ? (matchedKey as BulkVaultDocKey) : null;
      const existingDoc = initialTarget ? getExistingDoc(initialTarget) : null;
      const fiscalYear = initialTarget ? getFiscalYear(initialTarget) : undefined;

      newStates[fileId] = {
        file,
        fileId,
        matchedKey,
        targetKey: initialTarget,
        validationError,
        status: validationError ? "error" : "pending",
        existingDoc,
        fiscalYear,
      };
    }

    setFileStates((prev) => ({ ...prev, ...newStates }));
    // Clear the input so the same file can be re-selected if needed
    e.target.value = "";
  }, [validateFile, getExistingDoc, getFiscalYear]);

  /** Update the target key for a specific file (user dropdown change). */
  const handleTargetChange = useCallback((fileId: string, newKey: BulkVaultDocKey | null) => {
    setFileStates((prev) => {
      const state = prev[fileId];
      if (!state) return prev;
      const existingDoc = newKey ? getExistingDoc(newKey) : null;
      const fiscalYear = newKey ? getFiscalYear(newKey) : undefined;
      return {
        ...prev,
        [fileId]: {
          ...state,
          targetKey: newKey,
          existingDoc,
          fiscalYear,
          status: newKey && !state.validationError ? "pending" : state.status,
        },
      };
    });
    setReviewConfirmed(false);
  }, [getExistingDoc, getFiscalYear]);

  /** Remove a file from the selection. */
  const handleRemoveFile = useCallback((fileId: string) => {
    setFileStates((prev) => {
      const next = { ...prev };
      delete next[fileId];
      return next;
    });
    completedFileIdsRef.current.delete(fileId);
    setReviewConfirmed(false);
  }, []);

  /** Clear all selected files. */
  const handleClearAll = useCallback(() => {
    setFileStates({});
    completedFileIdsRef.current.clear();
    setReviewConfirmed(false);
  }, []);

  /** Check for duplicate target assignments among valid files. */
  const getDuplicateTargets = useCallback((): BulkVaultDocKey[] => {
    const counts: Record<BulkVaultDocKey, number> = {} as Record<BulkVaultDocKey, number>;
    Object.values(fileStates).forEach((state) => {
      if (state.targetKey && !state.validationError) {
        counts[state.targetKey] = (counts[state.targetKey] || 0) + 1;
      }
    });
    return Object.entries(counts)
      .filter(([, count]) => count > 1)
      .map(([key]) => key as BulkVaultDocKey);
  }, [fileStates]);

  /** Check for files that have no target assigned (unmatched and user didn't pick one). */
  const getUnmatchedFiles = useCallback((): string[] => {
    return Object.entries(fileStates)
      .filter(([, state]) => !state.validationError && !state.targetKey)
      .map(([fileId]) => fileId);
  }, [fileStates]);

  /** Check for files that have validation errors. */
  const getValidationErrors = useCallback((): string[] => {
    return Object.entries(fileStates)
      .filter(([, state]) => state.validationError)
      .map(([fileId]) => fileId);
  }, [fileStates]);

  /** Check for files that would overwrite an existing document. */
  const getReplacements = useCallback((): string[] => {
    return Object.entries(fileStates)
      .filter(([, state]) => state.targetKey && state.existingDoc && !state.validationError)
      .map(([fileId]) => fileId);
  }, [fileStates]);

  /** Determine if the "Upload All" button should be enabled.
   *  STRICT VALIDATION: Block upload if ANY selected file has validationError, missing target, or duplicate target.
   *  Never silently skip invalid selected files. */
  const canUpload = useMemo(() => {
    if (isUploading) return false;
    if (Object.keys(fileStates).length === 0) return false;
    if (!reviewConfirmed) return false;

    // Strict validation: any invalid file blocks the entire upload
    const validationErrors = getValidationErrors();
    if (validationErrors.length > 0) return false;

    const unmatchedFiles = getUnmatchedFiles();
    if (unmatchedFiles.length > 0) return false;

    const duplicateTargets = getDuplicateTargets();
    if (duplicateTargets.length > 0) return false;

    // At least one file must be valid, have a target, and not already completed
    return Object.values(fileStates).some(
      (s) => !s.validationError && s.targetKey && !completedFileIdsRef.current.has(s.fileId) && s.status !== "uploading"
    );
  }, [fileStates, isUploading, reviewConfirmed, getValidationErrors, getUnmatchedFiles, getDuplicateTargets]);

  /** Upload a single file to its target slot. Does NOT remove old storage objects. */
  const uploadSingleFile = useCallback(
    async (fileId: string, state: FileUploadState): Promise<{ fileId: string; success: boolean; doc?: VaultDoc; error?: string }> => {
      if (!state.targetKey || state.validationError) {
        return { fileId, success: false, error: state.validationError || "No target slot assigned" };
      }

      const { targetKey, file, fiscalYear } = state;
      const docCategory = DOC_CATEGORIES[targetKey];

      try {
        const doc = await uploadVaultDoc(file, {
          userId,
          isDemo,
          docKey: targetKey,
          docCategory,
          fiscalYear,
        });

        // NOTE: Old storage object removal is DEFERRED and NOT AUTOMATIC.
        // Do NOT call removeVaultDoc here. The old document remains in storage indefinitely
        // until a separate manual or verified cleanup process runs.
        // This prevents data loss if profile persistence fails after upload.
        // The UI must NOT suggest cleanup has already happened.

        return { fileId, success: true, doc };
      } catch (err) {
        const message = err instanceof Error ? err.message : (np ? "अपलोड असफल भयो" : "Upload failed");
        return { fileId, success: false, error: message };
      }
    },
    [userId, isDemo, np],
  );

  /** Process all files sequentially with per-file status updates. */
  const processBulkUpload = useCallback(async () => {
    if (!canUpload) return;

    // Synchronous lock: prevent concurrent submissions
    if (uploadLockRef.current) return;
    uploadLockRef.current = true;

    setIsUploading(true);
    const fileIds = Object.keys(fileStates);
    const results: Array<{ fileId: string; success: boolean; doc?: VaultDoc; error?: string }> = [];

    try {
      // Upload files one by one
      for (const fileId of fileIds) {
        const state = fileStates[fileId];
        // Skip files with validation errors, no target, or already completed successfully
        if (state.validationError || !state.targetKey || completedFileIdsRef.current.has(fileId) || state.status === "success") continue;

        // Mark as uploading
        setFileStates((prev) => ({
          ...prev,
          [fileId]: { ...prev[fileId], status: "uploading" },
        }));

        const result = await uploadSingleFile(fileId, state);
        results.push(result);

        // Update per-file status
        setFileStates((prev) => ({
          ...prev,
          [fileId]: {
            ...prev[fileId],
            status: result.success ? "success" : "error",
            error: result.error,
            doc: result.doc,
          },
        }));

        // Track completed files to prevent re-upload
        if (result.success) {
          completedFileIdsRef.current.add(fileId);
        }

        // Small delay to let UI breathe
        await new Promise((r) => setTimeout(r, 100));
      }

      // Build profile updates ONLY from successful uploads
      const updates: Partial<ContractorProfile> = {};
      let successCount = 0;
      let failCount = 0;

      for (const result of results) {
        if (result.success && result.doc) {
          const state = fileStates[result.fileId];
          if (state.targetKey) {
            updates[state.targetKey as keyof ContractorProfile] = result.doc;
            successCount++;
          }
        } else {
          failCount++;
        }
      }

      // Apply profile updates using existing onProfileChange contract (local state merge only)
      // This does NOT persist to the database — the parent component handles persistence.
      let flushVerified = false;
      if (Object.keys(updates).length > 0) {
        // Use latestProfileRef to avoid stale profile prop from concurrent edits
        const baseProfile = latestProfileRef?.current ?? profile;
        const updatedProfile = { ...baseProfile, ...updates };
        onProfileChange(updatedProfile);
        // Force immediate localStorage persistence and verify the write
        if (onFlush) {
          flushVerified = onFlush(updatedProfile);
        }
      }

      // Show single summary toast with persistence status - distinguish local verified vs cloud
      const storageLabel = np ? "स्थानीय" : "local";
      if (successCount > 0 && failCount === 0) {
        if (flushVerified) {
          toast.success(np ? `${successCount} कागजात सफलतापूर्वक अपलोड भयो ✅ — ${storageLabel} सत्यापन ✅` : `${successCount} document(s) uploaded successfully ✅ — ${storageLabel} verified ✅`);
        } else if (onFlush) {
          // onFlush was provided but verification failed
          toast.warning(np ? `${successCount} कागजात अपलोड भयो ⚠️ — ${storageLabel} लेखन सत्यापन असफल` : `${successCount} uploaded ⚠️ — ${storageLabel} write verification failed`);
        } else {
          // No onFlush provided (should not happen in ProVault integration)
          toast.success(np ? `${successCount} कागजात सफलतापूर्वक अपलोड भयो ✅` : `${successCount} document(s) uploaded successfully ✅`);
        }
      } else if (successCount > 0 && failCount > 0) {
        if (flushVerified) {
          toast.warning(
            np
              ? `${successCount} सफल, ${failCount} असफल — ${storageLabel} सत्यापन ✅`
              : `${successCount} succeeded, ${failCount} failed — ${storageLabel} verified ✅`,
          );
        } else if (onFlush) {
          toast.warning(
            np
              ? `${successCount} सफल, ${failCount} असफल — ${storageLabel} लेखन सत्यापन असफल ⚠️`
              : `${successCount} succeeded, ${failCount} failed — ${storageLabel} write verification failed ⚠️`,
          );
        } else {
          toast.warning(
            np
              ? `${successCount} सफल, ${failCount} असफल — विवरण तल हेर्नुहोस्`
              : `${successCount} succeeded, ${failCount} failed — see details below`,
          );
        }
      } else if (failCount > 0) {
        toast.error(np ? `सबै ${failCount} अपलोड असफल भयो ❌` : `All ${failCount} upload(s) failed ❌`);
      }

      // Reset review confirmation but keep file states for review/retry
      setReviewConfirmed(false);
    } catch (batchError) {
      // Handle unexpected batch-level errors
      const message = batchError instanceof Error ? batchError.message : (np ? "ब्याक अपलोडमा अप्रत्याशित त्रुटि" : "Unexpected batch upload error");
      toast.error(message);
      // Ensure all pending uploads are marked as error
      setFileStates((prev) => {
        const next = { ...prev };
        for (const fileId of fileIds) {
          const state = next[fileId];
          if (state && state.status === "uploading") {
            next[fileId] = { ...state, status: "error", error: message };
          }
        }
        return next;
      });
    } finally {
      setIsUploading(false);
      uploadLockRef.current = false;
    }
    // Dependencies: all values referenced in the callback body must be included.
    // canUpload (derived from fileStates, reviewConfirmed, validation helpers)
    // fileStates (read directly in loop and for results)
    // onProfileChange, onFlush, np, uploadSingleFile (called directly)
    // latestProfileRef (ref, read via .current — included per dependency correctness)
    // profile (prop, used as fallback for latestProfileRef)
    // completedFileIdsRef, uploadLockRef (refs, stable identity)
    // setFileStates, setIsUploading, setReviewConfirmed (setState functions, stable)
    // toast, np (stable)
  }, [canUpload, fileStates, onProfileChange, onFlush, np, uploadSingleFile, profile, latestProfileRef]);

  /** Get display label for a vault key. */
  const getLabel = useCallback(
    (key: VaultDocKey) => (np ? DOC_LABELS[key].np : DOC_LABELS[key].en),
    [np],
  );

  /** Get available target options for dropdown (only the 6 bulk keys). */
  const targetOptions = useMemo(() => BULK_UPLOAD_KEYS, []);

  const duplicateTargets = getDuplicateTargets();
  const unmatchedFiles = getUnmatchedFiles();
  const validationErrorFiles = getValidationErrors();
  const replacements = getReplacements();
  const hasAnyValidFile = Object.values(fileStates).some((s) => !s.validationError);

  return (
    <div className="space-y-4" role="dialog" aria-label={np ? "एकमुश्त भल्ट अपलोड" : "Bulk Vault Upload"}>
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-lg text-emerald-500">
                  {np ? "एकमुश्त भल्ट अपलोड (Bulk Vault Upload)" : "Bulk Vault Upload"}
                </h3>
        {hasAnyValidFile && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClearAll}
            className="text-slate-500 hover:text-slate-700"
            disabled={isUploading}
          >
            {np ? "सबै हटाउनुहोस्" : "Clear All"}
          </Button>
        )}
      </div>

      <p className="text-slate-500 text-sm">
        {np
          ? "फाइलहरू चुन्नुहोस् — स्वचालित मिलान भएपछि, हरेक फाइलको लागि लक्ष्य स्लॉट पुष्टि गर्नुहोस् र \"अपलोड पुष्टि गर्नुहोस्\" चाप्नुहोस्।"
          : "Select files — after auto-match, confirm the target slot for each file, then click \"Confirm Upload\"."}
      </p>

      {/* File drop zone / input — click to browse only; drag-and-drop not implemented */}
            <div className="border-2 border-dashed rounded-xl p-6 text-center bg-slate-900 border-slate-700">
              <input
                type="file"
                id="bulk-vault-upload"
                accept="application/pdf,image/jpeg,image/png,image/jpg,.pdf,.jpg,.jpeg,.png"
                multiple
                onChange={handleFileSelect}
                className="hidden"
                disabled={isUploading}
              />
              <label
                htmlFor="bulk-vault-upload"
                className="cursor-pointer flex flex-col items-center gap-2"
              >
                <Upload className="h-10 w-10 text-emerald-500" />
                <span className="font-medium text-slate-300">
                  {np ? "फाइलहरू यहाँ क्लिक गरी छान्नुहोस्" : "Click to browse files"}
                </span>
                <span className="text-xs text-slate-400">
                  {np ? "PDF, JPG, PNG · बढीमा ५ MB प्रति फाइल · ६ स्लॉटहरू मात्र" : "PDF, JPG, PNG · max 5 MB per file · 6 slots only"}
                </span>
              </label>
            </div>

      {/* Selected files list */}
      {Object.keys(fileStates).length > 0 && (
        <div className="space-y-3" style={{ maxHeight: "400px", overflowY: "auto" }}>
          {Object.entries(fileStates).map(([fileId, state]) => {
            const isDuplicate = duplicateTargets.includes(state.targetKey as BulkVaultDocKey);
            const isUnmatched = !state.targetKey && !state.validationError;
            const isReplacement = replacements.includes(fileId);
            const isCompleted = completedFileIdsRef.current.has(fileId) || state.status === "success";
            const showTargetSelector = !state.validationError && !isCompleted && !isUploading;

            return (
              <div
                              key={fileId}
                              className={`flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl border transition-colors ${
                                state.status === "success"
                                  ? "border-emerald-500 bg-emerald-900/50"
                                  : state.status === "uploading"
                                    ? "border-amber-500 bg-amber-900/50"
                                    : state.status === "error"
                                      ? "border-red-500 bg-red-900/50"
                                      : isUnmatched
                                        ? "border-amber-500 bg-amber-900/50"
                                        : state.validationError
                                          ? "border-red-500 bg-red-900/50"
                                          : "border-slate-700 bg-slate-900"
                              }`}
              >
                {/* File icon & name */}
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div
                                      className={`w-10 h-10 rounded flex items-center justify-center font-bold flex-shrink-0 ${
                                        state.status === "success"
                                          ? "bg-emerald-500 text-slate-950"
                                          : state.status === "uploading"
                                            ? "bg-amber-500 text-slate-950 animate-pulse"
                                            : state.status === "error"
                                              ? "bg-red-500 text-slate-950"
                                              : state.validationError
                                                ? "bg-red-500 text-slate-950"
                                                : "bg-slate-700 text-slate-300"
                                      }`}
                  >
                    {state.status === "success" ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : state.status === "uploading" ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : state.status === "error" ? (
                      <AlertCircle className="h-5 w-5" />
                    ) : state.validationError ? (
                      <AlertCircle className="h-5 w-5" />
                    ) : (
                      <FileText className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm truncate text-slate-300" title={state.file.name}>
                                          {state.file.name}
                                        </p>
                                        <p className="text-xs text-slate-400">
                                          {(state.file.size / 1024).toFixed(1)} KB · {state.file.type || "unknown"}
                                        </p>
                                        {state.validationError && (
                                          <p className="text-xs text-red-400 flex items-center gap-1">
                                            <AlertCircle className="h-3 w-3" /> {state.validationError}
                                          </p>
                                        )}
                    {isReplacement && state.existingDoc && (
                      <p className="text-xs text-amber-700 flex items-center gap-1 mt-0.5">
                        <RotateCcw className="h-3 w-3" />
                        {np
                          ? `मौजूदा कागजात बदलिनेछ: ${state.existingDoc.fileName} (${new Date(state.existingDoc.uploadedAt).toLocaleDateString("en-GB")})`
                          : `Will replace existing: ${state.existingDoc.fileName} (${new Date(state.existingDoc.uploadedAt).toLocaleDateString("en-GB")})`}
                      </p>
                    )}
                    {isCompleted && (
                      <p className="text-xs text-emerald-700 flex items-center gap-1 mt-0.5">
                        <CheckCircle2 className="h-3 w-3" />
                        {np ? "अपलोड पूर्ण भयो — दुबारा अपलोड हुनेछैन" : "Upload complete — will not re-upload"}
                      </p>
                    )}
                  </div>
                </div>

                {/* Target selector / status */}
                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                  {showTargetSelector && (
                    <Select
                      value={state.targetKey ?? ""}
                      onValueChange={(v) => handleTargetChange(fileId, v as BulkVaultDocKey | null)}
                      disabled={isUploading}
                    >
                      <SelectTrigger className={`w-full sm:w-[220px] h-9 text-sm bg-slate-900 border-slate-700 text-slate-100 ${isUnmatched ? "border-amber-500" : isDuplicate ? "border-red-500" : state.validationError ? "border-red-500" : "border-slate-700"}`}>
                        <SelectValue placeholder={np ? "लक्ष्य स्लॉट छान्नुहोस्" : "Select target slot"} />
                      </SelectTrigger>
                      <SelectContent>
                        {targetOptions.map((key) => (
                          <SelectItem key={key} value={key}>
                            <div className="flex items-center gap-2">
                              {isDuplicate && state.targetKey === key && (
                                <AlertCircle className="h-3.5 w-3.5 text-red-500" />
                              )}
                              <span>{getLabel(key)}</span>
                              {profile[key as keyof ContractorProfile] && (
                                <span className="text-xs text-slate-400">✓ uploaded</span>
                              )}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}

                  {state.targetKey && !showTargetSelector && (
                    <span className="text-sm font-medium text-emerald-700 px-2 py-1 rounded bg-emerald-100">
                      {getLabel(state.targetKey)}
                    </span>
                  )}

                  {/* Status badge */}
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                      state.status === "success"
                                              ? "bg-emerald-900/50 text-emerald-300"
                                              : state.status === "uploading"
                                                ? "bg-amber-900/50 text-amber-300"
                                                : state.status === "error"
                                                  ? "bg-red-900/50 text-red-300"
                                                  : state.validationError
                                                    ? "bg-red-900/50 text-red-300"
                                                    : isUnmatched
                                                      ? "bg-amber-900/50 text-amber-300"
                                                      : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {state.status === "success"
                      ? np
                        ? "सफल"
                        : "Success"
                      : state.status === "uploading"
                        ? np
                          ? "अपलोड हुँदै…"
                          : "Uploading…"
                        : state.status === "error"
                          ? np
                            ? "असफल"
                            : "Error"
                          : state.validationError
                            ? np
                              ? "अमान्य फाइल"
                              : "Invalid file"
                            : isUnmatched
                              ? np
                                ? "स्लॉट छान्न बाँकी"
                                : "Select slot"
                              : np
                                ? "तयार"
                                : "Ready"}
                  </span>

                  {/* Remove file button — disabled for completed files during upload */}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-slate-400 hover:text-red-500"
                    onClick={() => handleRemoveFile(fileId)}
                    disabled={isUploading || isCompleted}
                    aria-label={np ? "फाइल हटाउनुहोस्" : "Remove file"}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {/* Error message */}
                {state.status === "error" && state.error && (
                  <div className="sm:pl-13 mt-1 text-xs text-red-600 flex items-center gap-1">
                    <AlertCircle className="h-3.5 w-3.5" /> {state.error}
                  </div>
                )}
              </div>
            );
          })}

          {/* Global validation warnings */}
                    {(duplicateTargets.length > 0 || unmatchedFiles.length > 0 || validationErrorFiles.length > 0) && (
                      <div className="p-3 rounded-xl bg-amber-900/50 border border-amber-700 space-y-2">
                        {duplicateTargets.length > 0 && (
                          <p className="text-sm text-amber-300 flex items-center gap-1.5">
                            <AlertCircle className="h-4 w-4" />
                            {np
                              ? `दुई वा बढी फाइलहरू एउटै स्लॉटमा नियुक्त: ${duplicateTargets.map(getLabel).join(", ")}`
                              : `Multiple files assigned to the same slot: ${duplicateTargets.map(getLabel).join(", ")}`}
                          </p>
                        )}
                        {unmatchedFiles.length > 0 && (
                          <p className="text-sm text-amber-300 flex items-center gap-1.5">
                            <AlertCircle className="h-4 w-4" />
                            {np ? `${unmatchedFiles.length} फाइलका लागि लक्ष्य स्लॉट छान्न बाँकी` : `${unmatchedFiles.length} file(s) missing target slot`}
                          </p>
                        )}
                        {validationErrorFiles.length > 0 && (
                          <p className="text-sm text-amber-300 flex items-center gap-1.5">
                            <AlertCircle className="h-4 w-4" />
                            {np ? `${validationErrorFiles.length} फाइल(हरू)मा प्रमाणीकरण त्रुटि छ — कृपया हटाउनुहोस् वा मान्य फाइल बदल्नुहोस्` : `${validationErrorFiles.length} file(s) have validation errors — please remove or replace with valid files`}
                          </p>
                        )}
                        <p className="text-xs text-amber-400">
                          {np ? "अपलोड सक्षम गर्न कृपया सबै समस्याहरू समाधान गर्नुहोस्।" : "Please resolve all issues to enable upload."}
                        </p>
                      </div>
                    )}

          {/* Replacement confirmation */}
                    {replacements.length > 0 && (
                      <div className="p-3 rounded-xl bg-slate-800/50 border border-slate-700 space-y-2">
                        <p className="text-sm text-slate-300 font-medium flex items-center gap-1.5">
                          <AlertCircle className="h-4 w-4 text-emerald-500" />
                          {np ? "खालको कागजातहरू बदलिनेछन्:" : "The following existing documents will be replaced:"}
                        </p>
                        <ul className="text-xs text-slate-400 space-y-1 pl-4">
                          {replacements.map((fileId) => {
                            const state = fileStates[fileId];
                            return (
                              <li key={fileId} className="flex items-center gap-1.5">
                                <span>• {state.file.name}</span>
                                {state.targetKey && state.existingDoc && (
                                  <span className="text-emerald-400">
                                    → {np ? "बदलिनेछ" : "replaces"} {state.existingDoc.fileName}
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                        <p className="text-xs text-emerald-400">
                          {np
                            ? "पुरानो स्टोरेज वस्तुहरू स्वचालित रूपमा हटाइन *छैनन्* — उनीहरू सुरक्षित रहन्छन् जबसम्म हस्तचालित वा पुष्ट सफाई प्रक्रिया चलाउन सकिँदैन।"
                            : "Old storage objects are NOT automatically removed — they remain intact until a separate manual or verified cleanup process runs."}
                        </p>
                      </div>
                    )}

          {/* Review confirmation checkbox */}
                    {hasAnyValidFile && !isUploading && (
                      <div className="flex items-start gap-2 p-3 rounded-xl bg-slate-900 border border-slate-700">
                        <input
                          type="checkbox"
                          id="review-confirmed"
                          checked={reviewConfirmed}
                          onChange={(e) => setReviewConfirmed(e.target.checked)}
                          className="mt-1 h-4 w-4 rounded border-slate-700 text-emerald-500 focus:ring-emerald-500"
                        />
                        <label htmlFor="review-confirmed" className="text-sm text-slate-300 leading-relaxed">
                          <strong>{np ? "म मैले सबै फाइलहरू र तिनका लक्ष्य स्लॉटहरू जाँचेँ।" : "I have reviewed all files and their target slots."}</strong>
                          {replacements.length > 0 && (
                            <span className="ml-2 text-amber-400">
                              {np ? " (कागजातहरू बदलिनेछन्)" : " (documents will be replaced)"}
                            </span>
                          )}
              </label>
            </div>
          )}

          {/* Upload button */}
          <Button
                      onClick={processBulkUpload}
                      className="w-full rounded-xl bg-emerald-500 text-slate-950 font-bold border-emerald-400 shadow-sm hover:bg-emerald-600 py-3 mt-4"
                      disabled={!canUpload || isUploading}
                    >
            {isUploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                {np ? "अपलोड हुँदै…" : "Uploading…"}
              </>
            ) : (
              <>
                {reviewConfirmed ? (
                  <>
                    <Upload className="h-4 w-4 mr-2" />
                    {np ? "अब अपलोड गर्नुहोस्" : "Upload Now"}
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-4 w-4 mr-2" />
                    {np ? "माथि पुष्टि गर्नुहोस्" : "Confirm above"}
                  </>
                )}
              </>
            )}
          </Button>
        </div>
      )}

      {/* Empty state */}
      {Object.keys(fileStates).length === 0 && (
        <div className="text-center py-8 text-slate-400">
          <FileText className="h-12 w-12 mx-auto mb-2 opacity-50" />
          <p>{np ? "अपलोड गर्न फाइलहरू छान्नुहोस्" : "Select files to upload"}</p>
        </div>
      )}
    </div>
  );
}