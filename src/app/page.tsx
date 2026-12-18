"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Award,
  Camera,
  ExternalLink,
  Info,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  User,
} from "lucide-react";
import CopilotChat from "@/components/CopilotChat";
import FixtureTicker from "@/components/FixtureTicker";
import HorizonPlanner from "@/components/HorizonPlanner";
import LiveMatchdayRadar from "@/components/LiveMatchdayRadar";
import ManagerStatsBar from "@/components/ManagerStatsBar";
import PepRoulette from "@/components/PepRoulette";
import Pitch from "@/components/Pitch";
import PlayerDetailModal from "@/components/PlayerDetailModal";
import PlayerInspector from "@/components/PlayerInspector";
import PriceWatch from "@/components/PriceWatch";
import RivalSpy from "@/components/RivalSpy";
import { SkeletonMainContent, SkeletonStatsBar } from "@/components/Skeletons";
import SyncSquadModal from "@/components/SyncSquadModal";
import TabBar, { TabId } from "@/components/TabBar";
import TransferSimulator from "@/components/TransferSimulator";
import WelcomeCard from "@/components/WelcomeCard";
import { extractTeamId } from "@/lib/fpl-utils";
import { EnrichedPlayer, PricePrediction, RotationRisk, TransferPlan } from "@/lib/types";

export default function Home() {
  const [managerId, setManagerId] = useState("");
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>("pitch");

  const [manager, setManager] = useState<any>(null);
  const [squad, setSquad] = useState<EnrichedPlayer[]>([]);
  const [horizonPlans, setHorizonPlans] = useState<TransferPlan[]>([]);
  const [pricePredictions, setPricePredictions] = useState<PricePrediction[]>([]);
  const [rotationRisks, setRotationRisks] = useState<RotationRisk[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<EnrichedPlayer | null>(null);
  const [deepInspectPlayer, setDeepInspectPlayer] = useState<EnrichedPlayer | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [squadNotice, setSquadNotice] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<{ displayName: string } | null>(null);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [preDeadlineSource, setPreDeadlineSource] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((d) => {
        if (d.authenticated && d.user) setAuthUser(d.user);
      })
      .catch(() => {});
  }, []);

  const handleSignOut = async () => {
    await fetch("/api/auth", { method: "DELETE" });
    setAuthUser(null);
  };

  const fetchData = async (idToFetch: string) => {
    const raw = idToFetch.trim();
    if (!raw) return;

    const parsedId = extractTeamId(raw);
    if (!parsedId) {
      setErrorMessage(
        `"${raw}" does not appear to contain a numeric Team ID. If you entered a team name or link, please enter your numeric FPL Team ID (e.g. 320069 or /entry/320069/).`
      );
      setManager(null);
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setSquadNotice(null);

    try {
      const managerRes = await fetch(`/api/fpl/manager?id=${parsedId}`);
      const managerData = await managerRes.json();

      if (managerData.success) {
        const storageKey = `agentic_fpl_override_${managerData.manager.id}`;
        let appliedOverride = false;
        try {
          const savedRaw = localStorage.getItem(storageKey);
          if (savedRaw) {
            const saved = JSON.parse(savedRaw);
            if (Array.isArray(saved.squad) && saved.squad.length >= 11) {
              setManager({ ...managerData.manager, ...(saved.managerUpdates || {}) });
              setSquad(saved.squad);
              setHorizonPlans(saved.horizonPlans || managerData.horizonPlans || []);
              setPreDeadlineSource(saved.sourceLabel || "Saved Pre-Deadline Squad");
              setSelectedPlayer(saved.squad[0]);
              appliedOverride = true;
            }
          }
        } catch {
          // Ignore malformed localStorage
        }

        if (!appliedOverride) {
          setManager(managerData.manager);
          setSquad(managerData.squad || []);
          setHorizonPlans(managerData.horizonPlans || []);
          setPreDeadlineSource(null);
          if (managerData.squad && managerData.squad.length > 0) {
            setSelectedPlayer(managerData.squad[0]);
          }
        }

        if (managerData.squadNote || managerData.squadNotice) {
          setSquadNotice(managerData.squadNote || managerData.squadNotice);
        }
      } else {
        setManager(null);
        setErrorMessage(
          managerData.error || `Could not find FPL manager #${parsedId}. Please verify your Team ID.`
        );
      }

      const bootRes = await fetch("/api/fpl/bootstrap");
      const bootData = await bootRes.json();
      if (bootData.success) {
        setPricePredictions(bootData.pricePredictions || []);
        setRotationRisks(bootData.rotationRisks || []);
      }
    } catch (e: any) {
      console.error("Error fetching FPL data:", e);
      setErrorMessage(
        e?.message || "Failed to connect to FPL servers. Please check your internet connection."
      );
    } finally {
      setLoading(false);
    }
  };

  const loadPresetTeam = (id: string) => {
    setInputValue(id);
    setManagerId(id);
    fetchData(id);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const id = inputValue.trim();
    if (!id) return;
    const cleanId = extractTeamId(id) || id;
    setManagerId(cleanId);
    fetchData(cleanId);
  };

  const hasManager = Boolean(manager) && !loading;
  const isInitial = !managerId && !loading;

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: "var(--bg-base)", color: "var(--text-primary)" }}
    >
      <header
        className="sticky top-0 z-50 glass border-b"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-3 flex flex-col sm:flex-row justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center glow-green-sm shrink-0"
              style={{
                background: "linear-gradient(135deg, rgba(55,0,60,0.9), rgba(90,0,100,0.8))",
                border: "1px solid rgba(0,255,135,0.35)",
              }}
            >
              <Sparkles className="w-4.5 h-4.5" style={{ color: "var(--green)" }} />
            </div>
            <div>
              <h1
                className="text-sm font-bold tracking-tight leading-none"
                style={{ color: "var(--text-primary)" }}
              >
                AGENTIC{" "}
                <span className="font-mono-num" style={{ color: "var(--green)" }}>
                  FPL
                </span>
                <span
                  className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded align-middle"
                  style={{
                    background: "rgba(55,0,60,0.8)",
                    border: "1px solid rgba(68,17,81,0.8)",
                    color: "var(--cyan)",
                  }}
                >
                  AI PLATFORM
                </span>
              </h1>
              <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                Game-Theory &amp; Multi-Agent Tactical Optimizer
              </p>
            </div>
          </div>

          <form onSubmit={handleSearch} className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Team ID or FPL link..."
                title="Enter your numeric Team ID (e.g. 542192) or paste your FPL browser URL"
                className="input-base pl-8 pr-3"
                style={{ paddingLeft: "2rem" }}
              />
            </div>
            <button
              type="submit"
              disabled={loading || !inputValue.trim()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all disabled:opacity-40"
              style={{
                background: loading ? "rgba(0,255,135,0.06)" : "rgba(0,255,135,0.1)",
                border: "1px solid rgba(0,255,135,0.25)",
                color: "var(--green)",
              }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              {loading ? "Loading..." : "Load"}
            </button>
            {authUser ? (
              <div className="flex items-center gap-2 shrink-0">
                <span className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-emerald-700 border border-emerald-600/30 bg-emerald-50">
                  <User className="w-3.5 h-3.5" />
                  <span>{authUser.displayName}</span>
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  title="Sign out"
                  className="p-2 rounded-lg text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <a
                href="/auth"
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-default)] bg-[var(--bg-elevated)] shrink-0"
                title="Sign in / Sign up"
              >
                <User className="w-3.5 h-3.5 text-emerald-700" />
                <span className="hidden sm:inline">Sign In</span>
              </a>
            )}
          </form>
        </div>
      </header>

      {loading && !manager && <SkeletonStatsBar />}
      {hasManager && <ManagerStatsBar manager={manager} />}
      {hasManager && <TabBar active={activeTab} onChange={setActiveTab} variant="mobile" />}

      <main className="max-w-7xl mx-auto w-full px-4 lg:px-8 py-6 flex-1">
        {errorMessage && (
          <div className="card p-5 mb-6 rounded-xl border border-rose-200 bg-rose-50">
            <div className="flex items-start gap-3.5">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                style={{
                  background: "rgba(239, 68, 68, 0.15)",
                  border: "1px solid rgba(239, 68, 68, 0.3)",
                }}
              >
                <AlertCircle className="w-4.5 h-4.5 text-rose-700" />
              </div>
              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-rose-700">Team ID Lookup Notice</h3>
                  <button
                    onClick={() => setErrorMessage(null)}
                    className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    Dismiss
                  </button>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{errorMessage}</p>
                <div className="pt-2 flex flex-wrap items-center gap-2 sm:gap-3">
                  <span className="text-xs text-[var(--text-muted)]">Try verified live teams:</span>
                  <button
                    onClick={() => loadPresetTeam("542192")}
                    className="px-2.5 py-1 rounded-md text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--green)] hover:border-[var(--green)] transition-colors"
                  >
                    #542192 (Omar Saadi)
                  </button>
                  <button
                    onClick={() => loadPresetTeam("320069")}
                    className="px-2.5 py-1 rounded-md text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--cyan)] hover:border-[var(--cyan)] transition-colors"
                  >
                    #320069 (Snickerpippets FC)
                  </button>
                  <a
                    href="https://fantasy.premierleague.com/points"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline ml-auto"
                  >
                    Official FPL Website <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {squadNotice && (
          <div className="card p-4 mb-5 rounded-xl border border-amber-200 bg-amber-50">
            <div className="flex items-start gap-3">
              <Info className="w-4.5 h-4.5 text-amber-700 shrink-0 mt-0.5" />
              <div className="flex-1 text-xs text-amber-900 leading-relaxed">{squadNotice}</div>
            </div>
          </div>
        )}

        {loading && <SkeletonMainContent />}

        {isInitial && <WelcomeCard onExampleLoad={() => loadPresetTeam("542192")} />}

        {!loading && managerId && !manager && !errorMessage && (
          <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center"
              style={{
                background: "rgba(251,191,36,0.08)",
                border: "1px solid rgba(251,191,36,0.2)",
              }}
            >
              <Award className="w-7 h-7" style={{ color: "var(--amber)" }} />
            </div>
            <div className="space-y-1.5 max-w-md">
              <p className="text-subheading font-semibold" style={{ color: "var(--text-primary)" }}>
                Manager #{managerId} not found
              </p>
              <p className="text-caption" style={{ color: "var(--text-secondary)" }}>
                FPL reassigns team IDs every season. Make sure this ID is for the active 2025/26 season.
                You can paste your browser URL (e.g.{" "}
                <code className="font-mono text-[var(--cyan)]">
                  fantasy.premierleague.com/entry/12345/
                </code>
                ) and it will be parsed automatically.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                onClick={() => loadPresetTeam("542192")}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold"
                style={{
                  background: "rgba(0,255,135,0.1)",
                  border: "1px solid rgba(0,255,135,0.3)",
                  color: "var(--green)",
                }}
              >
                Load verified team (#542192)
              </button>
              <a
                href="https://fantasy.premierleague.com/points"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]"
              >
                Go to fantasy.premierleague.com <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}

        {hasManager && (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs">
                {preDeadlineSource ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-600/30 font-semibold">
                    Active Pre-Deadline Squad ({preDeadlineSource})
                  </span>
                ) : (
                  <span className="text-[var(--text-secondary)]">
                    Showing last deadline public squad (GW{manager.current_event}). Made transfers for next GW?
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {preDeadlineSource && (
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.removeItem(`agentic_fpl_override_${manager.id}`);
                      setPreDeadlineSource(null);
                      fetchData(String(manager.id));
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset to Public GW
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowSyncModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-600/30"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Sync Pre-Deadline Squad
                </button>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row gap-6 items-start">
              <TabBar active={activeTab} onChange={setActiveTab} variant="desktop" />

              <div className="flex-1 min-w-0 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <div className="xl:col-span-7 flex flex-col gap-5">
                  {activeTab === "pitch" && (
                    <>
                      <Pitch
                        squad={squad}
                        selectedPlayerId={selectedPlayer?.id}
                        onSelectPlayer={(p) => setSelectedPlayer(p)}
                      />
                      {selectedPlayer && (
                        <PlayerInspector
                          player={selectedPlayer}
                          onInspectPlayer={(p) => setDeepInspectPlayer(p)}
                        />
                      )}
                    </>
                  )}

                  {activeTab === "rivals" && (
                    <RivalSpy
                      manager={manager}
                      squad={squad}
                      onInspectPlayer={(p) => setDeepInspectPlayer(p)}
                    />
                  )}
                  {activeTab === "matchday" && (
                    <LiveMatchdayRadar
                      squad={squad}
                      manager={manager}
                      onInspectPlayer={(p) => setDeepInspectPlayer(p)}
                    />
                  )}
                  {activeTab === "simulator" && (
                    <TransferSimulator
                      squad={squad}
                      manager={manager}
                      onApplySquad={(newSquad, newBankTenths, remainingFt) => {
                        const updates = {
                          last_deadline_bank: newBankTenths,
                          free_transfers: remainingFt,
                        };
                        setSquad(newSquad);
                        setManager((prev: any) => ({ ...prev, ...updates }));
                        setPreDeadlineSource("Transfer Sandbox");
                        localStorage.setItem(
                          `agentic_fpl_override_${manager.id}`,
                          JSON.stringify({
                            squad: newSquad,
                            horizonPlans,
                            managerUpdates: updates,
                            sourceLabel: "Transfer Sandbox",
                          })
                        );
                        setActiveTab("pitch");
                      }}
                    />
                  )}
                  {activeTab === "fixtures" && <FixtureTicker />}
                  {activeTab === "horizon" && (
                    <HorizonPlanner
                      plans={horizonPlans}
                      squad={squad}
                      onInspectPlayer={(p) => setDeepInspectPlayer(p)}
                    />
                  )}
                  {activeTab === "market" && (
                    <div className="space-y-5">
                      <PriceWatch
                        predictions={pricePredictions}
                        onInspectPlayer={(p) => setDeepInspectPlayer(p)}
                      />
                      <PepRoulette
                        risks={rotationRisks}
                        onInspectPlayer={(p) => setDeepInspectPlayer(p)}
                      />
                    </div>
                  )}
                </div>

                <div className="xl:col-span-5 sticky top-20">
                  <CopilotChat
                    squad={squad}
                    manager={manager}
                    onInspectPlayer={(p) => setDeepInspectPlayer(p)}
                  />
                </div>
              </div>
            </div>
          </>
        )}

        {deepInspectPlayer && (
          <PlayerDetailModal
            player={deepInspectPlayer}
            onClose={() => setDeepInspectPlayer(null)}
            onOpenInSandbox={() => {
              setDeepInspectPlayer(null);
              setActiveTab("simulator");
            }}
          />
        )}

        {showSyncModal && manager && (
          <SyncSquadModal
            manager={manager}
            currentSquad={squad}
            onClose={() => setShowSyncModal(false)}
            onSynced={({ squad: newSquad, horizonPlans: newPlans, managerUpdates, sourceLabel }) => {
              setSquad(newSquad);
              setHorizonPlans(newPlans);
              if (managerUpdates) {
                setManager((prev: any) => ({ ...prev, ...managerUpdates }));
              }
              if (newSquad.length > 0) setSelectedPlayer(newSquad[0]);
              setPreDeadlineSource(sourceLabel);
              localStorage.setItem(
                `agentic_fpl_override_${manager.id}`,
                JSON.stringify({
                  squad: newSquad,
                  horizonPlans: newPlans,
                  managerUpdates,
                  sourceLabel,
                })
              );
            }}
          />
        )}
      </main>

      <footer
        className="border-t py-6 px-4 lg:px-8 mt-8"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[var(--text-primary)]">Agentic FPL</span>
            <span>·</span>
            <span>&copy; {new Date().getFullYear()} All rights reserved.</span>
          </div>
          <div className="text-center sm:text-left">
            Independent Fantasy Premier League analytics tool. Not affiliated with the Premier League.
          </div>
          <div className="flex items-center gap-4">
            <a
              href="https://fantasy.premierleague.com"
              target="_blank"
              rel="noreferrer"
              className="text-emerald-700 font-medium hover:underline transition-colors"
            >
              Official FPL
            </a>
            <a href="/auth" className="text-[#37003c] font-medium hover:underline transition-colors">
              Account
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
