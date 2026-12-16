/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { DisputePolicy, DisputePolicySettings } from "./disputeTypes";
import { ShieldCheck, HelpCircle, Save, Lock, AlertTriangle } from "lucide-react";

interface DisputeSettingsProps {
  tournamentId: string;
  currentSettings: DisputePolicySettings;
  onSaveSettings: (settings: DisputePolicySettings) => void;
  onSystemLog?: (text: string) => void;
}

export const DisputeSettings: React.FC<DisputeSettingsProps> = ({
  tournamentId,
  currentSettings,
  onSaveSettings,
  onSystemLog
}) => {
  const [selectedPolicy, setSelectedPolicy] = React.useState<DisputePolicy>(currentSettings.policy);
  const [saveSuccess, setSaveSuccess] = React.useState(false);

  React.useEffect(() => {
    setSelectedPolicy(currentSettings.policy);
  }, [currentSettings.policy]);

  const handleSave = () => {
    const updated: DisputePolicySettings = {
      ...currentSettings,
      policy: selectedPolicy
    };
    onSaveSettings(updated);
    setSaveSuccess(true);
    if (onSystemLog) {
      onSystemLog(`Dispute window policy updated to "${selectedPolicy}" for tournament.`);
    }
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const policies: { value: DisputePolicy; label: string; desc: string; recommended?: boolean }[] = [
    {
      value: "NEXT_ROUND",
      label: "Until Next Round Starts",
      desc: "Players can raise disputes on any match in the current round until the subsequent round goes LIVE. Once the next round begins, past matches are automatically locked.",
      recommended: true
    },
    {
      value: "15_MIN",
      label: "15 Minutes",
      desc: "A strict 15-minute countdown window starts as soon as a match is submitted. Players must raise dispute tickets immediately.",
    },
    {
      value: "30_MIN",
      label: "30 Minutes",
      desc: "Players have a 30-minute grace period following match completion to report issues and upload evidence.",
    },
    {
      value: "1_HOUR",
      label: "1 Hour",
      desc: "Standard 1-hour window. Offers a balanced timeframe for online tournaments, allowing competitors to review VODs before raising claims.",
    },
    {
      value: "MANUAL",
      label: "Manual Lock Only",
      desc: "Matches are never locked automatically. Organizers must manually lock and unlock matches using the Operations command room.",
    }
  ];

  return (
    <div className="bg-slate-950 border border-slate-850 rounded-2xl p-6 shadow-2xl font-sans text-left space-y-6" id="dispute-settings-panel">
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Tournament Dispute Policy Settings
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Configure how and when match results are locked down for disputes. These window constraints protect downstream matches from sudden bracket recalculations.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {policies.map((p) => {
          const isSelected = selectedPolicy === p.value;
          return (
            <button
              key={p.value}
              onClick={() => setSelectedPolicy(p.value)}
              className={`p-4 rounded-xl border text-left transition relative cursor-pointer group ${
                isSelected
                  ? "bg-blue-950/20 border-blue-600/60 shadow-lg shadow-blue-500/5"
                  : "bg-slate-900/40 border-slate-800 hover:border-slate-750 hover:bg-slate-900/60"
              }`}
              id={`policy-option-${p.value}`}
            >
              <div className="flex items-start gap-3">
                <div className={`mt-0.5 h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  isSelected ? "border-blue-500 bg-blue-500" : "border-slate-500"
                }`}>
                  {isSelected && <div className="h-1.5 w-1.5 rounded-full bg-slate-100"></div>}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-bold ${isSelected ? "text-blue-400" : "text-slate-200 group-hover:text-slate-100"}`}>
                      {p.label}
                    </span>
                    {p.recommended && (
                      <span className="text-[9px] font-mono font-bold bg-emerald-950/40 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-900">
                        RECOMMENDED
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
                    {p.desc}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="p-3 bg-blue-950/10 border border-blue-900/30 rounded-xl text-blue-300 text-xs flex gap-2.5">
        <HelpCircle className="h-4 w-4 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-blue-200">Enforcement Rules</p>
          <p className="leading-relaxed text-slate-400">
            Dispute window limits apply only to player-raised tickets. Organizers can always manually override, reopen, and force-edit any match results, even if locked by policy.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-slate-900">
        <div>
          {saveSuccess && (
            <span className="text-xs text-emerald-400 font-bold animate-fadeIn">
              ✓ Settings saved successfully!
            </span>
          )}
        </div>
        <button
          onClick={handleSave}
          className="h-10 px-5 bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs rounded-xl transition cursor-pointer flex items-center gap-2 shadow-lg shadow-blue-600/10"
          id="btn-save-dispute-settings"
        >
          <Save className="w-3.5 h-3.5" />
          Save Policy
        </button>
      </div>
    </div>
  );
};
