import React from "react";
import { L } from "@/lib/translations";

interface BillingDocHeadProps {
  props: any;
  ctx: any;
  no: string;
  title: string;
  extraLine?: string;
}

export const BillingDocHead: React.FC<BillingDocHeadProps> = ({
  props,
  ctx,
  no,
  title,
  extraLine,
}) => {
  return (
    <div className="billing-doc-head">
      <div className="flex items-center justify-between mb-4">
        <div>
          <span className="text-sm text-slate-500">{L("बिल नं.", "Bill No.")} {no}</span>
          <h2 className="text-xl font-semibold mt-1">{title}</h2>
        </div>
        {extraLine && (
          <div className="text-right text-sm text-slate-600">{extraLine}</div>
        )}
      </div>
      <hr className="border-slate-300" />
    </div>
  );
};

export default BillingDocHead;