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
      <h2 className="text-xl font-bold mb-4 text-navy-900 dark:text-navy-100">
        स्वागत गर्दछस् - तुरुन्त कामको सुरुवात
      </h2>
      <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
        निम्न कार्यहरूमा क्लिक गरेर आफ्नो ठेक्का तयार गर्नुहोस्
      </p>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Card 1: नयाँ ठेक्का तयार गर्ने */}
        <Button
          onClick={onCreateTender}
          className="flex flex-col items-start p-4 h-auto min-h-[56px] bg-green-50 hover:bg-green-100 dark:bg-green-900/20 dark:hover:bg-green-900/30 border border-green-200 dark:border-green-800 rounded-xl text-left transition-all duration-200"
        >
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center">
              <FileText className="h-5 w-5 text-green-600 dark:text-green-400" />
            </div>
            <span className="text-lg font-semibold text-green-800 dark:text-green-200">
              ठेक्का
            </span>
          </div>
          <span className="text-sm text-green-700 dark:text-green-300 font-medium">
            नयाँ तयार गर्ने
          </span>
        </Button>

        {/* Card 2: मेरो चालु ठेक्का */}
        <Button
          onClick={onActiveTenders}
          className="flex flex-col items-start p-4 h-auto min-h-[56px] bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/20 dark:hover:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-xl text-left transition-all duration-200"
        >
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center">
              <History className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <span className="text-lg font-semibold text-blue-800 dark:text-blue-200">
              चालु
            </span>
          </div>
          <span className="text-sm text-blue-700 dark:text-blue-300 font-medium">
            ठेक्का देखाउने
          </span>
        </Button>

        {/* Card 3: मेरो कागजात (Vault) */}
        <Button
          onClick={onVault}
          className="flex flex-col items-start p-4 h-auto min-h-[56px] bg-purple-50 hover:bg-purple-100 dark:bg-purple-900/20 dark:hover:bg-purple-900/30 border border-purple-200 dark:border-purple-800 rounded-xl text-left transition-all duration-200"
        >
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 bg-purple-100 dark:bg-purple-900/30 rounded-lg flex items-center justify-center">
              <Folder className="h-5 w-5 text-purple-600 dark:text-purple-400" />
            </div>
            <span className="text-lg font-semibold text-purple-800 dark:text-purple-200">
              कागजात
            </span>
          </div>
          <span className="text-sm text-purple-700 dark:text-purple-300 font-medium">
            मेरो वॉल्ट
          </span>
        </Button>

        {/* Card 4: निवेदन तयार गर्ने */}
        <Button
          onClick={onApplications}
          className="flex flex-col items-start p-4 h-auto min-h-[56px] bg-amber-50 hover:bg-amber-100 dark:bg-amber-900/20 dark:hover:bg-amber-900/30 border border-amber-200 dark:border-amber-800 rounded-xl text-left transition-all duration-200"
        >
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 bg-amber-100 dark:bg-amber-900/30 rounded-lg flex items-center justify-center">
              <CheckCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </div>
            <span className="text-lg font-semibold text-amber-800 dark:text-amber-200">
              निवेदन
            </span>
          </div>
          <span className="text-sm text-amber-700 dark:text-amber-300 font-medium">
            तयार गर्ने
          </span>
        </Button>

        {/* Card 5: म्याद सकिन लागेका ку work */}
        <Button
          onClick={onExpiring}
          className="flex flex-col items-start p-4 h-auto min-h-[56px] bg-red-50 hover:bg-red-100 dark:bg-red-900/20 dark:hover:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-xl text-left transition-all duration-200"
        >
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 bg-red-100 dark:bg-red-900/30 rounded-lg flex items-center justify-center">
              <Clock className="h-5 w-5 text-red-600 dark:text-red-400" />
            </div>
            <span className="text-lg font-semibold text-red-800 dark:text-red-200">
              म्याद
            </span>
          </div>
          <span className="text-sm text-red-700 dark:text-red-300 font-medium">
            सकिन लागेका
          </span>
        </Button>
      </div>
    </section>
  );
}