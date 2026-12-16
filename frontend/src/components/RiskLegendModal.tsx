import React from 'react';
import { ShieldCheck, X } from 'lucide-react';

interface RiskLegendModalProps {
  open: boolean;
  onClose: () => void;
}

export const RiskLegendModal: React.FC<RiskLegendModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#0B3A4A]" />
            <h2 className="text-base font-bold text-slate-900">
              Weather Risk, Load Weight &amp; Recommendation Rules
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs text-slate-700">
          {/* Weather Threshold Table */}
          <div>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Checkpoint Weather Thresholds
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-[11px] font-bold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Condition</th>
                    <th className="px-3 py-2 text-emerald-700">Low</th>
                    <th className="px-3 py-2 text-amber-700">Moderate</th>
                    <th className="px-3 py-2 text-orange-700">High</th>
                    <th className="px-3 py-2 text-red-700">Severe</th>
                    <th className="px-3 py-2 text-fuchsia-700">No Travel</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  <tr>
                    <td className="px-3 py-2 font-bold text-slate-900">Wind</td>
                    <td className="px-3 py-2">&lt;25 mph</td>
                    <td className="px-3 py-2">25–34 mph</td>
                    <td className="px-3 py-2">35–44 mph</td>
                    <td className="px-3 py-2">45–54 mph</td>
                    <td className="px-3 py-2 font-semibold">≥55 mph</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-bold text-slate-900">Rain</td>
                    <td className="px-3 py-2">&lt;0.10 in/hr</td>
                    <td className="px-3 py-2">0.10–0.25</td>
                    <td className="px-3 py-2">0.25–0.50</td>
                    <td className="px-3 py-2">0.50–1.00</td>
                    <td className="px-3 py-2 font-semibold">&gt;1.00 in/hr</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-bold text-slate-900">Snow</td>
                    <td className="px-3 py-2">&lt;0.5 in/hr</td>
                    <td className="px-3 py-2">0.5–1.0</td>
                    <td className="px-3 py-2">1.0–2.0</td>
                    <td className="px-3 py-2">2.0–3.0</td>
                    <td className="px-3 py-2 font-semibold">&gt;3.0 in/hr</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Load Rules & Recommendation Priority */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Truck Load Weight Rules
              </h3>
              <ul className="space-y-1 text-slate-700">
                <li>• Wind ≥55 mph → <strong>No Travel</strong> for any load</li>
                <li>• Wind 45–54 mph + &gt;30,000 lb → <strong>No Travel</strong></li>
                <li>• Wind 35–44 mph + &gt;40,000 lb → <strong>Severe</strong></li>
              </ul>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
              <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Route Recommendation Priority
              </h3>
              <ol className="list-inside list-decimal space-y-1 text-slate-700">
                <li>Avoid <strong>No Travel</strong> &amp; fewest <strong>Severe</strong> miles</li>
                <li>Fewest <strong>High</strong> miles</li>
                <li>Lowest average corridor risk</li>
                <li>Shortest travel time</li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
