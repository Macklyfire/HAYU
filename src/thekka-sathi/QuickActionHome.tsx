import { Button } from "@/components/ui/button";
import { FileText, Folder, History, CheckCircle, Clock } from "lucide-react";

interface QuickActionHomeProps {
  onCreateTender: () => void;
  onActiveTenders: () => void;
  onVault: () => void;
  onApplications: () => void;
  onExpiring: () => void;
}

export function QuickActionHome({
  onCreateTender,
  onActiveTenders,
  onVault,
  onApplications,
  onExpiring,
}: QuickActionHomeProps) {
  return (
    <section className="mb-6">
      <h2 className="text-xl font-bold mb-4 text-slate-100">
        स्वागत गर्दछस् - तुरुन्त कामको सुरुवात
      </h2>
      <p className="text-sm text-slate-400 mb-4">
        निम्न कार्यहरूमा क्लिक गरेर आफ्नो ठेक्का तयार गर्नुहोस्
      </p>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Card 1: नयाँ ठेक्का तयार गर्ने */}
        <Button
          onClick={onCreateTender}
          className="flex flex-col items-start p-4 h-auto min-h-[56px] bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-xl text-left transition-all duration-200 text-emerald-200 hover:text-emerald-100"
        >
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 bg-emerald-500/20 rounded-lg flex items-center justify-center">
              <FileText className="h-5 w-5 text-emerald-400" />
            </div>
            <span className="text-lg font-semibold text-emerald-300">
              ठेक्का
            </span>
          </div>
          <span className="text-sm text-emerald-300 font-medium">
            नयाँ तयार गर्ने
          </span>
        </Button>

        {/* Card 2: मेरो चालु ठेक्का */}
        <Button
          onClick={onActiveTenders}
          className="flex flex-col items-start p-4 h-auto min-h-[56px] bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 rounded-xl text-left transition-all duration-200 text-sky-200 hover:text-sky-100"
        >
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 bg-sky-500/20 rounded-lg flex items-center justify-center">
              <History className="h-5 w-5 text-sky-400" />
            </div>
            <span className="text-lg font-semibold text-sky-300">
              चालु
            </span>
          </div>
          <span className="text-sm text-sky-300 font-medium">
            ठेक्का देखाउने
          </span>
        </Button>

        {/* Card 3: मेरो कागजात (Vault) */}
        <Button
          onClick={onVault}
          className="flex flex-col items-start p-4 h-auto min-h-[56px] bg-violet-500/10 hover:bg-violet-500/20 border border-violet-500/30 rounded-xl text-left transition-all duration-200 text-violet-200 hover:text-violet-100"
        >
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 bg-violet-500/20 rounded-lg flex items-center justify-center">
              <Folder className="h-5 w-5 text-violet-400" />
            </div>
            <span className="text-lg font-semibold text-violet-300">
              कागजात
            </span>
          </div>
          <span className="text-sm text-violet-300 font-medium">
            मेरो वॉल्ट
          </span>
        </Button>

        {/* Card 4: निवेदन तयार गर्ने */}
        <Button
          onClick={onApplications}
          className="flex flex-col items-start p-4 h-auto min-h-[56px] bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-xl text-left transition-all duration-200 text-amber-200 hover:text-amber-100"
        >
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 bg-amber-500/20 rounded-lg flex items-center justify-center">
              <CheckCircle className="h-5 w-5 text-amber-400" />
            </div>
            <span className="text-lg font-semibold text-amber-300">
              निवेदन
            </span>
          </div>
          <span className="text-sm text-amber-300 font-medium">
            तयार गर्ने
          </span>
        </Button>

        {/* Card 5: म्याद सकिन लागेका काम */}
        <Button
          onClick={onExpiring}
          className="flex flex-col items-start p-4 h-auto min-h-[56px] bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 rounded-xl text-left transition-all duration-200 text-red-200 hover:text-red-100"
        >
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 bg-red-500/20 rounded-lg flex items-center justify-center">
              <Clock className="h-5 w-5 text-red-400" />
            </div>
            <span className="text-lg font-semibold text-red-300">
              म्याद
            </span>
          </div>
          <span className="text-sm text-red-300 font-medium">
            सकिन लागेका
          </span>
        </Button>
      </div>
    </section>
  );
}