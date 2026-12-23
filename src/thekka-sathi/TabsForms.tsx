import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { parseMoney, fmt } from "./types";
import type { BidFormData, BankGuaranteeData, DeclarationData, PersonnelRow, EquipmentRow, BoqRow } from "./state";
import { useUiLang } from "./i18n";

export interface FormsTabProps {
  bidForm: BidFormData;
  setBidForm: (u: (p: BidFormData) => BidFormData) => void;
  declaration: DeclarationData;
  setDeclaration: (u: (p: DeclarationData) => DeclarationData) => void;
  bankGuarantee: BankGuaranteeData;
  setBankGuarantee: (u: (p: BankGuaranteeData) => BankGuaranteeData) => void;
  personnel: PersonnelRow[];
  equipment: EquipmentRow[];
  boqRows: BoqRow[];
  setBoqRows: (u: (p: BoqRow[]) => BoqRow[]) => void;
  boqTotal: number;
  flushLocalSave: () => void;
  isTypingRef: { current: boolean };
  [key: string]: unknown;
}

export function FormsTab({
  bidForm,
  setBidForm,
  declaration,
  setDeclaration,
  bankGuarantee,
    setBankGuarantee,
    personnel,
  equipment,
  boqRows,
  setBoqRows,
  boqTotal,
  flushLocalSave,
  isTypingRef,
}: FormsTabProps) {
  const [activeSection, setActiveSection] = useState<"section4" | "section6">("section4");
  const { current: _typingRef } = isTypingRef;
  const lang = useUiLang();
  const np = lang === "np";

  const onInputFocus = () => {
    isTypingRef.current = true;
  };

  const onInputBlur = () => {
    isTypingRef.current = false;
    flushLocalSave();
  };

  const setB = (patch: Partial<BidFormData>) => {
    setBidForm((previous) => ({ ...previous, ...patch }));
  };

  return (
    <div className="space-y-6" onFocus={onInputFocus} onBlur={onInputBlur}>
      <div className="mb-6 flex gap-4">
        <Button
          type="button"
          variant={activeSection === "section4" ? "default" : "outline"}
          aria-pressed={activeSection === "section4"}
          onClick={() => setActiveSection("section4")}
          className={cn(
            "flex-1",
            activeSection === "section4" ? "bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm" : "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white"
          )}
        >
          {np
            ? "Section IV: बोलपत्र फारमहरू (Letter of Bid / ELI / PER / EQU)"
            : "Section IV: Bidding Forms (Letter of Bid / ELI / PER / EQU)"}
        </Button>

        <Button
          type="button"
          variant={activeSection === "section6" ? "default" : "outline"}
          aria-pressed={activeSection === "section6"}
          onClick={() => setActiveSection("section6")}
          className={cn(
            "flex-1",
            activeSection === "section6" ? "bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm" : "bg-slate-900 text-slate-200 border border-slate-700 hover:bg-slate-800 hover:text-white"
          )}
        >
          {np
            ? "Section VI: दररेट तालिका (BOQ)"
            : "Section VI: Bill of Quantities (BOQ)"}
        </Button>
      </div>

      {activeSection === "section4" ? (
        <Card className="border-slate-700 bg-[#1e293b] text-slate-100">
          <CardHeader>
            <CardTitle className="text-base">
              {np
                ? "Section IV: बोलपत्र फारमहरू (Letter of Bid, Security & ELI-3)"
                : "Section IV: Bidding Forms"}
            </CardTitle>
          </CardHeader>

          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label className="text-sm font-semibold text-slate-200">{np ? "कबोल रकम (रु.)" : "Quoted Bid (NRs.)"}</Label>
              <Input
                className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400 rounded-xl h-10"
                value={bidForm.quotedBidAmount}
                onChange={(event) => setB({ quotedBidAmount: event.target.value })}
              />
            </div>

            <div>
                          <Label className="text-sm font-semibold text-slate-200">{np ? "बोलपत्र मान्य अवधि (दिन)" : "Bid Validity (Days)"}</Label>
                          <Select
                            value={bidForm.bidValidityDays || "90"}
                            onValueChange={(val) => setB({ bidValidityDays: val })}
                          >
                            <SelectTrigger className="rounded-xl h-10 bg-slate-900 border-slate-700 text-slate-100">
                              <SelectValue placeholder={np ? "९० दिन (90 Days)" : "90 Days"} />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="90">{np ? "९० दिन (90 Days)" : "90 Days"}</SelectItem>
                              <SelectItem value="120">{np ? "१२० दिन (120 Days)" : "120 Days"}</SelectItem>
                              {bidForm.bidValidityDays && !["90", "120"].includes(bidForm.bidValidityDays) && (
                                <SelectItem value={bidForm.bidValidityDays}>
                                  {np ? `${bidForm.bidValidityDays} दिन (Custom)` : `${bidForm.bidValidityDays} Days (Custom)`}
                                </SelectItem>
                              )}
                            </SelectContent>
                          </Select>
                        </div>

            <div>
              <Label className="text-sm font-semibold text-slate-200">{np ? "बोलपत्र जमानत (रु.)" : "Bid Security (NRs.)"}</Label>
              <Input
                className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400 rounded-xl h-10"
                value={bidForm.bidSecurityAmount}
                onChange={(event) => setB({ bidSecurityAmount: event.target.value })}
              />
            </div>

            <div>
              <Label className="text-sm font-semibold text-slate-200">{np ? "बैंकको नाम" : "Bank Name"}</Label>
              <Input
                className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400 rounded-xl h-10"
                value={bankGuarantee.bankName}
                onChange={(event) =>
                  setBankGuarantee((previous) => ({
                    ...previous,
                    bankName: event.target.value,
                  }))
                }
              />
            </div>

            <div>
              <Label className="text-sm font-semibold text-slate-200">{np ? "ग्यारेन्टी नं." : "Guarantee No."}</Label>
              <Input
                className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400 rounded-xl h-10"
                value={bankGuarantee.guaranteeNo}
                onChange={(event) =>
                  setBankGuarantee((previous) => ({
                    ...previous,
                    guaranteeNo: event.target.value,
                  }))
                }
              />
            </div>

            <div>
                          <Label className="text-sm font-semibold text-slate-200">
                            {np ? "चालु ठेक्का संख्या (ELI-3)" : "Running Contracts (ELI-3)"}
                          </Label>
                          <Input
                            className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400 rounded-xl h-10"
                            value={declaration.runningContracts}
                            onChange={(event) =>
                              setDeclaration((previous) => ({
                                ...previous,
                                runningContracts: event.target.value,
                              }))
                            }
                          />
                        </div>

            <div className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-900/60 p-3 text-xs text-slate-300">
              {np
                ? `Vault बाट जोडिएको: जनशक्ति (PER-1) = ${personnel.length} · उपकरण (EQP-1) = ${equipment.length}। अन्तिम सर्तहरू आधिकारिक SBD/BDS अनुसार जाँच्नुहोस्।`
                : `Vault Linked: PER-1 (${personnel.length}) · EQP-1 (${equipment.length}). Verify terms against official SBD/BDS.`}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-slate-700 bg-[#1e293b] text-slate-100">
          <CardContent className="space-y-4 overflow-x-auto pt-6">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-700 text-left text-slate-400">
                  <th className="break-words pb-2 leading-relaxed">{np ? "आइटम नं." : "Item No."}</th>
                  <th className="break-words pb-2 leading-relaxed">{np ? "विवरण" : "Description"}</th>
                  <th className="break-words pb-2 leading-relaxed">{np ? "एकाइ" : "Unit"}</th>
                  <th className="break-words pb-2 text-right leading-relaxed">{np ? "परिमाण" : "Quantity"}</th>
                  <th className="break-words pb-2 text-right leading-relaxed">{np ? "दररेट (NRs.)" : "Rate (NRs.)"}</th>
                  <th className="break-words pb-2 text-right leading-relaxed">{np ? "रकम (NRs.)" : "Amount (NRs.)"}</th>
                  <th className="break-words pb-2" />
                </tr>
              </thead>

              <tbody>
                {boqRows.map((row, index) => (
                  <tr key={index} className="border-b border-slate-700/50">
                    <td className="py-2 pr-2">
                      <Input
                        className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400 h-8 text-sm"
                        value={row.no}
                        onChange={(event) =>
                          setBoqRows((previous) =>
                            previous.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, no: event.target.value } : item,
                            ),
                          )
                        }
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <Input
                        className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400 h-8 text-sm"
                        value={row.desc}
                        onChange={(event) =>
                          setBoqRows((previous) =>
                            previous.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, desc: event.target.value } : item,
                            ),
                          )
                        }
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <Input
                        className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400 h-8 text-sm"
                        value={row.unit}
                        onChange={(event) =>
                          setBoqRows((previous) =>
                            previous.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, unit: event.target.value } : item,
                            ),
                          )
                        }
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <Input
                        className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400 h-8 text-right text-sm"
                        type="number"
                        value={row.qty}
                        placeholder="0"
                        onChange={(event) =>
                          setBoqRows((previous) =>
                            previous.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, qty: event.target.value } : item,
                            ),
                          )
                        }
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <Input
                        className="bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-400 h-8 text-right text-sm"
                        type="number"
                        value={row.rate}
                        placeholder="0"
                        onChange={(event) =>
                          setBoqRows((previous) =>
                            previous.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, rate: event.target.value } : item,
                            ),
                          )
                        }
                      />
                    </td>
                    <td className="py-2 text-right font-mono">
                      {fmt(parseMoney(row.qty) * parseMoney(row.rate))}
                    </td>
                    <td className="py-2 pl-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={boqRows.length <= 1}
                        aria-label={np ? "आइटम हटाउनुहोस्" : "Remove item"}
                        onClick={() =>
                          setBoqRows((previous) => previous.filter((_, itemIndex) => itemIndex !== index))
                        }
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-700 pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800 hover:text-white"
                onClick={() =>
                  setBoqRows((previous) => [
                    ...previous,
                    { no: String(previous.length + 1), desc: "", unit: "cum", qty: "", rate: "" },
                  ])
                }
              >
                <Plus className="mr-1.5 h-4 w-4" />
                {np ? "आइटम थप्नुहोस्" : "Add Item"}
              </Button>

              <div className="text-sm font-bold text-emerald-400">
                {np ? "जम्मा BOQ रकम:" : "Total BOQ Amount:"} NRs. {fmt(boqTotal)}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}