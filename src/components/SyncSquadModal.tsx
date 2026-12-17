"use client";

import React, { useState } from "react";
import {
  Camera,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { EnrichedPlayer, TransferPlan } from "@/lib/types";

interface SyncSquadModalProps {
  manager: any;
  currentSquad: EnrichedPlayer[];
  onClose: () => void;
  onSynced: (payload: {
    squad: EnrichedPlayer[];
    horizonPlans: TransferPlan[];
    managerUpdates?: Record<string, any>;
    sourceLabel: string;
  }) => void;
}

export default function SyncSquadModal({
  manager,
  currentSquad,
  onClose,
  onSynced,
}: SyncSquadModalProps) {
  const [tab, setTab] = useState<"screenshot" | "json">("screenshot");
  const [jsonInput, setJsonInput] = useState("");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string>("image/png");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);

  const teamId = manager?.id || "YOUR_ID";
  const myTeamApiUrl = `https://fantasy.premierleague.com/api/my-team/${teamId}/`;
  const bookmarkletCode = `javascript:(async()=>{try{const r=await fetch('${myTeamApiUrl}',{credentials:'include'});if(!r.ok)throw new Error('Sign into FPL first');const t=await r.text();await navigator.clipboard.writeText(t);alert('Copied live GW squad JSON! Paste it in Agentic FPL.');}catch(e){alert(e.message);}})();`;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageMime(file.type || "image/png");
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImagePreview(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCopyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(bookmarkletCode);
      setCopiedBookmarklet(true);
      setTimeout(() => setCopiedBookmarklet(false), 2500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSync = async () => {
    setLoading(true);
    setError(null);
    try {
      const payload =
        tab === "screenshot"
          ? {
              mode: "screenshot",
              imageBase64: imagePreview,
              mimeType: imageMime,
              manager,
              currentSquad,
            }
          : {
              mode: "json",
              myTeamJson: jsonInput,
              manager,
              currentSquad,
            };

      const res = await fetch("/api/fpl/sync-squad", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || "Sync failed");
      }

      onSynced({
        squad: data.squad,
        horizonPlans: data.horizonPlans,
        managerUpdates: data.managerUpdates,
        sourceLabel: tab === "screenshot" ? "Screenshot Sync" : "FPL Session JSON",
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to sync pre-deadline squad");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="relative w-full max-w-xl bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-[var(--border-subtle)]">
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">Sync Pre-Deadline Squad</h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Import your unplayed GW transfers before the official FPL deadline locks
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex gap-1 bg-[var(--bg-elevated)] rounded-xl p-1">
            <button
              type="button"
              onClick={() => {
                setTab("screenshot");
                setError(null);
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                tab === "screenshot"
                  ? "bg-[var(--bg-base)] text-emerald-700"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Screenshot Import
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("json");
                setError(null);
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                tab === "json"
                  ? "bg-[var(--bg-base)] text-emerald-700"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              FPL Session JSON / Bookmarklet
            </button>
          </div>

          {tab === "screenshot" ? (
            <div className="space-y-3">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Upload a screenshot of your <strong>Pick Team</strong> page from{" "}
                <span className="font-mono text-sky-700">fantasy.premierleague.com</span>. Gemini
                reads all 15 players, captain, and bench order and updates your pitch and solver.
              </p>

              <label className="block border-2 border-dashed border-[var(--border-default)] hover:border-emerald-600/50 rounded-xl p-6 text-center cursor-pointer transition-colors bg-[var(--bg-elevated)]">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                {imagePreview ? (
                  <div className="space-y-2">
                    <img
                      src={imagePreview}
                      alt="Uploaded squad preview"
                      className="max-h-48 mx-auto rounded-lg border border-[var(--border-subtle)]"
                    />
                    <span className="text-xs text-emerald-700 font-medium block">
                      Click to choose a different image
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 text-[var(--text-muted)]">
                    <Upload className="w-6 h-6 text-emerald-700" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      Click to upload Pick Team screenshot
                    </span>
                    <span className="text-[11px]">PNG, JPG, or WebP</span>
                  </div>
                )}
              </label>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3 space-y-2 text-xs">
                <div className="font-semibold text-[var(--text-primary)]">
                  Fastest exact sync (includes selling prices, bank, and FTs):
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[var(--text-secondary)]">
                  <li>
                    While logged into FPL in this browser, open{" "}
                    <a
                      href={myTeamApiUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-700 underline inline-flex items-center gap-1"
                    >
                      my-team API <ExternalLink className="w-3 h-3" />
                    </a>
                  </li>
                  <li>Copy all JSON text on that page and paste it below.</li>
                </ol>
                <div className="pt-1 flex items-center justify-between border-t border-[var(--border-subtle)]">
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Or copy a one-click bookmarklet:
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyBookmarklet}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] text-emerald-700 hover:border-emerald-600"
                  >
                    {copiedBookmarklet ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Copy Bookmarklet
                      </>
                    )}
                  </button>
                </div>
              </div>

              <textarea
                rows={5}
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                placeholder='Paste JSON from fantasy.premierleague.com/api/my-team/... here'
                className="w-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus:border-emerald-600 rounded-xl p-3 text-xs font-mono text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div className="bg-rose-50 border border-rose-500/20 rounded-xl px-3 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSync}
              disabled={
                loading ||
                (tab === "screenshot" ? !imagePreview : !jsonInput.trim())
              }
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#37003c] hover:bg-[#4e0454] text-white disabled:opacity-40 flex items-center gap-1.5"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {loading ? "Syncing..." : "Apply Pre-Deadline Squad"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
