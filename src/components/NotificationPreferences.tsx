/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { NotificationPreferences } from "../notificationTypes";
import { 
  Bell, 
  Gamepad2, 
  Megaphone, 
  Users, 
  Award, 
  TrendingUp, 
  ShieldCheck,
  ToggleLeft,
  ToggleRight
} from "lucide-react";

interface NotificationPreferencesProps {
  preferences: NotificationPreferences;
  onPreferencesChange: (prefs: NotificationPreferences) => void;
}

export const NotificationPreferencesComponent: React.FC<NotificationPreferencesProps> = ({
  preferences,
  onPreferencesChange,
}) => {
  const togglePreference = (key: keyof NotificationPreferences) => {
    const updated = {
      ...preferences,
      [key]: !preferences[key],
    };
    onPreferencesChange(updated);
  };

  const preferenceItems = [
    {
      key: "matchReminders" as const,
      title: "Match Reminders",
      description: "Get alerts 30m/10m before your match, when your opponent checks in, or if a match is delayed.",
      icon: <Gamepad2 className="h-5 w-5 text-emerald-400" />,
    },
    {
      key: "tournamentAnnouncements" as const,
      title: "Tournament Announcements",
      description: "Receive updates regarding tournament rules, start delays, or general public schedule shifts.",
      icon: <Megaphone className="h-5 w-5 text-amber-400" />,
    },
    {
      key: "teamUpdates" as const,
      title: "Team & Roster Updates",
      description: "Stay updated on team invitations, approvals, roster checks, and captain transfers.",
      icon: <Users className="h-5 w-5 text-indigo-400" />,
    },
    {
      key: "results" as const,
      title: "Match & Score Results",
      description: "Receive notifications once scores are reported, approved by referees, or contested.",
      icon: <Award className="h-5 w-5 text-teal-400" />,
    },
    {
      key: "qualification" as const,
      title: "Qualification & Standing Updates",
      description: "Get notified when you advance to the next round, qualify for brackets, or get eliminated.",
      icon: <TrendingUp className="h-5 w-5 text-blue-400" />,
    },
    {
      key: "organizerAnnouncements" as const,
      title: "Host & Staff Announcements",
      description: "Important operational updates published directly by the lead tournament organizer.",
      icon: <ShieldCheck className="h-5 w-5 text-rose-400" />,
    },
  ];

  return (
    <div 
      className="bg-slate-950/45 backdrop-blur-md border border-slate-850 rounded-2xl p-6 space-y-6 text-left"
      id="notification-preferences-settings"
    >
      <div className="flex items-center gap-3 pb-4 border-b border-slate-900">
        <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
          <Bell className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-100 tracking-tight font-sans">
            Notification Preferences
          </h3>
          <p className="text-xs text-slate-400 font-sans mt-0.5">
            Configure how you receive operational and interactive updates.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {preferenceItems.map((item) => {
          const isEnabled = preferences[item.key];
          return (
            <div
              key={item.key}
              onClick={() => togglePreference(item.key)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  togglePreference(item.key);
                }
              }}
              tabIndex={0}
              role="checkbox"
              aria-checked={isEnabled}
              aria-label={item.title}
              className="flex items-start justify-between gap-4 p-4 rounded-xl bg-slate-900/40 hover:bg-slate-900/70 border border-slate-850 hover:border-slate-800 transition-all duration-200 cursor-pointer group outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-slate-950"
              id={`pref-item-${item.key}`}
            >
              <div className="flex gap-3.5 items-start">
                <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 group-hover:border-slate-700 transition">
                  {item.icon}
                </div>
                <div className="space-y-1">
                  <span className="block text-sm font-bold text-slate-200 group-hover:text-white transition">
                    {item.title}
                  </span>
                  <p className="text-xs text-slate-400 leading-relaxed font-sans max-w-xl">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="pt-1 shrink-0">
                {isEnabled ? (
                  <ToggleRight className="h-8 w-8 text-indigo-400" />
                ) : (
                  <ToggleLeft className="h-8 w-8 text-slate-500" />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="text-[10px] text-slate-500 text-center font-mono pt-2 border-t border-slate-900/50">
        In-App preferences applied dynamically. SMS & Discord integrations future-ready.
      </div>
    </div>
  );
};
