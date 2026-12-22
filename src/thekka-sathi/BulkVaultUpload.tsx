import React from "react";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useUiLang } from "./i18n";
import { uploadVaultDoc } from "./docStore";
import type { ContractorProfile } from "./proTypes";
import type { VaultDocKey } from "./docStore";

export function BulkVaultUpload({ profile, onProfileChange, userId, isDemo }: {
  profile: ContractorProfile;
  onProfileChange: (p: ContractorProfile) => void;
  userId: string | null;
  isDemo: boolean;
}) {
  const lang = useUiLang();
  const np = lang === "np";
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadStatus, setUploadStatus] = useState<Record<VaultDocKey, { status: "pending" | "uploading" | "success" | "error"; error?: string }>>({} as any);
  const docKeys: VaultDocKey[] = ["companyRegDoc", "vatPanDoc", "licenseRenewalDoc", "taxDoc", "auditDoc", "signatoryDoc"];

  const keywordMap: Record<string, VaultDocKey> = {
    tax: "taxDoc",
    कर: "taxDoc",
    audit: "auditDoc",
    अडिट: "auditDoc",
    license: "licenseRenewalDoc",
    इजाजत: "licenseRenewalDoc",
    pan: "vatPanDoc",
    vat: "vatPanDoc",
    reg: "companyRegDoc",
    दर्ता: "companyRegDoc",
    citizen: "signatoryDoc",
    नागरिकता: "signatoryDoc",
    sign: "signatoryDoc",
  };

  const matchDocKey = (filename: string): VaultDocKey | null => {
    const lower = filename.toLowerCase();
    for (const [keyword, key] of Object.entries(keywordMap)) {
      if (lower.includes(keyword)) return key;
    }
    return null;
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    setSelectedFiles(files);
    const newStatus: Record<VaultDocKey, { status: "pending" | "uploading" | "success" | "error"; error?: string }> = {} as any;
    files.forEach(file => {
      const key = matchDocKey(file.name);
      if (key) {
        if (!newStatus[key]) newStatus[key] = { status: "pending" };
      }
    });
    setUploadStatus(newStatus);
  };

  const processBulkUpload = async () => {
    setUploadStatus({} as any);
    const updates: Partial<ContractorProfile> = {};

    for (const file of selectedFiles) {
      const key = matchDocKey(file.name) || "signatoryDoc";
      setUploadStatus(prev => ({ ...prev, [key]: { status: "uploading" } }));
      try {
        const doc = await uploadVaultDoc(file, {
          userId,
          isDemo,
          docKey: key as VaultDocKey,
          docCategory: key,
        });
        setUploadStatus(prev => ({
          ...prev,
          [key]: { status: "success", doc },
        }));
        // Merge doc into updates
        ;(updates as any)[key as keyof ContractorProfile] = doc;
      } catch (err: any) {
        setUploadStatus(prev => ({
          ...prev,
          [key]: { status: "error", error: err.message },
        }));
      }
    }

    if (Object.keys(updates).length > 0) {
      onProfileChange({ ...profile, ...updates });
    }

    toast.success(
      np ? `${Object.keys(uploadStatus).length} कागजात अपलोड भयो` : `${Object.keys(uploadStatus).length} documents uploaded`
    );
  };

  return (
    <div className="space-y-4" role="dialog" aria-label="Bulk Vault Upload">
      <h3 className="font-bold text-lg text-[#0B1F3A]">
        {np ? "एकैपटक धेरै कागजात अपलोड (Bulk Vault Upload)" : "Bulk Vault Upload"}
      </h3>
      <p className="text-slate-500 text-sm">
        {np ? "फाइलहरू चुनें र स्वचालित रूपले सम्बन्धित स्लॉटमा भर्नुहोस्।" : "Select files and they will automatically be matched to corresponding slots."}
      </p>

      <div className="border rounded-lg border-slate-300 p-4 mb-4" style={{ maxHeight: "200px", overflowY: "auto" }}>
        {selectedFiles.length === 0 ? (
          <p className="text-slate-400 text-sm">{np ? "काही फाइलहरू चयन गर्नुहोस्" : "Select some files"}</p>
        ) : (
          <div className="space-y-2" style={{ maxHeight: "180px", overflowY: "auto" }}>
            {selectedFiles.map((file, idx) => {
              const key = matchDocKey(file.name) || "unmatched";
              const status = uploadStatus[key as keyof Record<string, any>] ?? { status: "pending" };
              return (
                <div
                  key={idx}
                  className="flex items-center gap-3 p-2 rounded"
                  style={{
                    border:
                      status.status === "success"
                        ? "border-emerald-500"
                        : status.status === "uploading"
                          ? "border-amber-500"
                          : "border-red-500",
                    backgroundColor:
                      status.status === "success"
                        ? "#ecfdf5"
                        : status.status === "uploading"
                          ? "#fffbeb"
                          : "#fef2f2",
                  }}
                >
                  <span
                    className="w-10 h-10 rounded flex items-center justify-center font-medium"
                    style={{
                      color:
                        status.status === "success"
                          ? "#059669"
                          : status.status === "uploading"
                            ? "#d97706"
                            : "#dc2626",
                      fontWeight: "500",
                    }}
                  >
                    {idx + 1}
                  </span>
                  <span className="truncate max-w-xs">{file.name}</span>
                  <span
                    className="text-xs capitalize"
                    style={{
                      color:
                        status.status === "success"
                          ? "#059669"
                          : status.status === "uploading"
                            ? "#d97706"
                            : "#dc2626",
                    }}
                  >
                    {status.status ?? "pending"}
                  </span>
                  {status.status === "error" && (
                    <span className="text-caption text-xs text-red-500">
                      {status.error ?? "Unknown error"}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {selectedFiles.length > 0 && (
          <Button
            onClick={processBulkUpload}
            className="w-full rounded-xl bg-[#0B1F3A] hover:bg-[#12305c] text-white font-medium py-2.5 mt-4"
            disabled={
              uploadStatus &&
              Object.values(uploadStatus).some((s: any) => s.status === "uploading")
            }
          >
            {np ? "सबै अपलोड गर्नुहोस्" : "Upload All"}
            {uploadStatus &&
              Object.values(uploadStatus).some((s: any) => s.status === "uploading") && (
                <span className="ml-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                </span>
              )}
          </Button>
        )}

        {selectedFiles.length > 0 && !uploadStatus && (
          <Button
            variant="outline"
            onClick={() => setSelectedFiles([])}
            className="w-full rounded-xl text-slate-400 hover:text-slate-600 py-2.5 mt-4"
          >
            {np ? "चुना reverted गर्नुहोस्" : "Revert Selection"}
          </Button>
        )}
      </div>
    </div>
  );
}