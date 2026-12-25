"use client";

import React, { useEffect, useState } from "react";
import { Construction, Loader2, Megaphone, PauseCircle } from "lucide-react";
import {
  fetchMaintenanceSettings,
  fetchSiteAnnouncement,
  fetchSubmissionPauseSettings,
  saveMaintenanceSettings,
  saveSiteAnnouncement,
  saveSubmissionPauseSettings,
} from "@/lib/firebase";

/**
 * Admin controls for the earner portal:
 *  - Site announcement banner (shown to every visitor + every dashboard)
 *  - Maintenance mode switch + message (blocks the whole portal)
 */
export function SiteControls() {
  const [announcement, setAnnouncement] = useState({
    message: "",
    active: false,
  });
  const [maintenance, setMaintenance] = useState({
    enabled: false,
    message: "",
  });
  const [pause, setPause] = useState({ paused: false, message: "" });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState<"ann" | "maint" | "pause" | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [ann, maint, subPause] = await Promise.all([
        fetchSiteAnnouncement(),
        fetchMaintenanceSettings(),
        fetchSubmissionPauseSettings(),
      ]);
      if (cancelled) return;
      setAnnouncement({ message: ann.message, active: ann.active });
      setMaintenance({ enabled: maint.enabled, message: maint.message });
      setPause({ paused: subPause.paused, message: subPause.message });
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const saveAnn = async () => {
    setSaving("ann");
    try {
      await saveSiteAnnouncement({
        message: announcement.message.trim(),
        active: announcement.active && announcement.message.trim().length > 0,
      });
      showToast("Announcement saved — live on the site now.");
    } catch {
      showToast("Failed to save announcement.");
    } finally {
      setSaving(null);
    }
  };

  const saveMaint = async () => {
    setSaving("maint");
    try {
      await saveMaintenanceSettings({
        enabled: maintenance.enabled,
        message: maintenance.message.trim(),
      });
      showToast(
        maintenance.enabled
          ? "Maintenance mode ON — the portal is now showing the maintenance screen."
          : "Maintenance mode OFF — the portal is live again."
      );
    } catch {
      showToast("Failed to save maintenance settings.");
    } finally {
      setSaving(null);
    }
  };

  const savePause = async () => {
    setSaving("pause");
    try {
      await saveSubmissionPauseSettings({
        paused: pause.paused,
        message: pause.message.trim(),
      });
      showToast(
        pause.paused
          ? "Task submissions PAUSED — earners can no longer submit tasks."
          : "Task submissions resumed — earners can submit again."
      );
    } catch {
      showToast("Failed to save submission pause settings.");
    } finally {
      setSaving(null);
    }
  };

  if (!loaded) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex items-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading site controls…</span>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-6 max-w-2xl space-y-6">
      {toast && (
        <div className="p-3 rounded-md bg-[#F0FDF4] border border-emerald-200 text-xs font-semibold text-[#14532D]">
          {toast}
        </div>
      )}

      {/* Site announcement */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-amber-500" />
          <h2 className="text-base font-bold text-slate-900">
            Site Announcement
          </h2>
        </div>
        <p className="text-[11px] text-slate-500">
          Shown as a top banner on the public homepage and at the top of
          every earner dashboard page. Everyone sees it.
        </p>
        <textarea
          rows={3}
          value={announcement.message}
          onChange={(e) =>
            setAnnouncement((p) => ({ ...p, message: e.target.value }))
          }
          placeholder="e.g. Scheduled maintenance this Sunday 2am–4am EAT. Withdrawals may be delayed."
          className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#16A34A]"
        />
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={announcement.active}
            onChange={(e) =>
              setAnnouncement((p) => ({ ...p, active: e.target.checked }))
            }
            className="w-4 h-4 accent-[#16A34A]"
          />
          Show announcement on site
        </label>
        <button
          type="button"
          onClick={saveAnn}
          disabled={saving === "ann"}
          className="px-4 py-2 text-xs font-semibold bg-[#16A34A] text-white rounded-md cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
        >
          {saving === "ann" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>Save Announcement</span>
        </button>
      </div>

      <div className="border-t border-slate-100" />

      {/* Maintenance mode */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Construction className="w-4 h-4 text-slate-500" />
          <h2 className="text-base font-bold text-slate-900">
            Maintenance Mode
          </h2>
        </div>
        <p className="text-[11px] text-slate-500">
          When ON, every page of the earner portal shows a maintenance
          screen instead of the site. The admin console is not affected.
        </p>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={maintenance.enabled}
            onChange={(e) =>
              setMaintenance((p) => ({ ...p, enabled: e.target.checked }))
            }
            className="w-4 h-4 accent-red-500"
          />
          <span className={maintenance.enabled ? "text-red-600" : ""}>
            {maintenance.enabled
              ? "Maintenance mode is ON — site is down for users"
              : "Maintenance mode is OFF — site is live"}
          </span>
        </label>
        <textarea
          rows={3}
          value={maintenance.message}
          onChange={(e) =>
            setMaintenance((p) => ({ ...p, message: e.target.value }))
          }
          placeholder="Message shown on the maintenance screen (optional)"
          className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#16A34A]"
        />
        <button
          type="button"
          onClick={saveMaint}
          disabled={saving === "maint"}
          className={`px-4 py-2 text-xs font-semibold text-white rounded-md cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5 ${
            maintenance.enabled
              ? "bg-red-600 hover:bg-red-700"
              : "bg-[#16A34A] hover:bg-[#15803d]"
          }`}
        >
          {saving === "maint" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>
            {maintenance.enabled
              ? "Save — Keep Maintenance ON"
              : "Save — Turn Maintenance ON"}
          </span>
        </button>
      </div>

      <div className="border-t border-slate-100" />

      {/* Task submission pause */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <PauseCircle className="w-4 h-4 text-orange-500" />
          <h2 className="text-base font-bold text-slate-900">
            Pause Task Submissions
          </h2>
        </div>
        <p className="text-[11px] text-slate-500">
          When ON, earners cannot submit new task work or resubmit revisions.
          Existing submissions, balances, and withdrawals are unaffected. The
          site stays up — only task submission is frozen.
        </p>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={pause.paused}
            onChange={(e) =>
              setPause((p) => ({ ...p, paused: e.target.checked }))
            }
            className="w-4 h-4 accent-orange-500"
          />
          <span className={pause.paused ? "text-orange-600" : ""}>
            {pause.paused
              ? "Submissions are PAUSED"
              : "Submissions are live"}
          </span>
        </label>
        <textarea
          rows={2}
          value={pause.message}
          onChange={(e) =>
            setPause((p) => ({ ...p, message: e.target.value }))
          }
          placeholder="Optional message shown to earners when submissions are paused"
          className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#16A34A]"
        />
        <button
          type="button"
          onClick={savePause}
          disabled={saving === "pause"}
          className={`px-4 py-2 text-xs font-semibold text-white rounded-md cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5 ${
            pause.paused
              ? "bg-orange-600 hover:bg-orange-700"
              : "bg-[#16A34A] hover:bg-[#15803d]"
          }`}
        >
          {saving === "pause" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>
            {pause.paused
              ? "Save — Keep Submissions Paused"
              : "Save — Pause Submissions"}
          </span>
        </button>
      </div>
    </div>
  );
}
