import { useState, useEffect, useCallback, useRef } from "react";
import {
  Newspaper, Megaphone, Coffee, MessageSquare, BarChart2, Users,
  ChevronDown, ChevronUp, Radio, ExternalLink, Play, Square,
} from "lucide-react";
import { StatsPanel } from "./stats-panel";

interface ChatMessage {
  id: string;
  authorName: string;
  authorPhoto: string;
  text: string;
  publishedAt: string;
  isMember: boolean;
  isModerator: boolean;
  isOwner: boolean;
}

interface StreamStats {
  subs: string | null;
  viewers: string | null;
  hasChat: boolean;
}

interface Stream {
  id: string;
  status: string;
  tiktokUsername: string;
  youtubeChannelId: string;
  youtubeSourceUrl: string;
  cameraDevice: string;
  sourceType: string;
}

interface OverlayPosition {
  x: number;
  y: number;
}

interface BroadcastState {
  newsActive: boolean;
  newsText: string;
  newsStyle: string;
  newsPosition: OverlayPosition;
  adActive: boolean;
  adText: string;
  adSub: string;
  adStyle: string;
  adPosition: OverlayPosition;
  breakActive: boolean;
  breakText: string;
  breakStyle: string;
  chatStyle: string;
  statsActive: boolean;
  statsPosition: OverlayPosition;
  subsOverlayActive: boolean;
  subsStyle: string;
  subsPosition: OverlayPosition;
  subsGoal: number;
  chatBurnActive: boolean;
  chatBurnStyle: string;
  chatBurnPosition: OverlayPosition;
}

interface ControlRoomProps {
  streams: Stream[];
  streamStats: Record<string, StreamStats>;
  streamChat: Record<string, ChatMessage[]>;
}

type Tab = "news" | "ads" | "break" | "chat" | "stats" | "subs";

const TABS: { id: Tab; label: string; icon: React.ReactNode; accent: string }[] = [
  { id: "stats",  label: "Stats",     icon: <BarChart2 size={13} />,     accent: "#a78bfa" },
  { id: "subs",   label: "Subs",      icon: <Users size={13} />,         accent: "#818cf8" },
  { id: "chat",   label: "Chat",      icon: <MessageSquare size={13} />, accent: "#34d399" },
  { id: "news",   label: "News",      icon: <Newspaper size={13} />,     accent: "#667eea" },
  { id: "ads",    label: "Ads",       icon: <Megaphone size={13} />,     accent: "#f093fb" },
  { id: "break",  label: "Break",     icon: <Coffee size={13} />,        accent: "#f59e0b" },
];

const NEWS_STYLES       = ["Ticker", "Breaking", "Lower Third", "Spotlight", "Crawl"] as const;
const AD_STYLES         = ["Banner", "Card", "Corner Pop", "Fullscreen", "Strip"] as const;
const BREAK_STYLES      = ["Countdown", "Wave", "Glass", "Neon", "Minimal"] as const;
const CHAT_STYLES       = ["TV", "Bubble", "Neon", "Glass", "Compact", "Toast"] as const;
const SUB_STYLES        = ["HUD", "Minimal", "Animated", "Card", "Goal"] as const;
const CHAT_BURN_STYLES  = ["Bubble", "Float", "Sidebar", "Highlight", "Ticker"] as const;

async function pushBroadcast(patch: Partial<BroadcastState>) {
  try {
    await fetch("/api/broadcast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(patch),
    });
  } catch {}
}

function StylePills({ styles, current, accent, onSelect }: {
  styles: readonly string[];
  current: string;
  accent: string;
  onSelect: (s: string) => void;
}) {
  return (
    <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
      {styles.map((s) => (
        <button
          key={s}
          onClick={() => onSelect(s)}
          style={{
            padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 600, cursor: "pointer",
            border: `1px solid ${current === s ? accent : "rgba(255,255,255,0.1)"}`,
            background: current === s ? `${accent}22` : "transparent",
            color: current === s ? "#fff" : "rgba(255,255,255,0.45)",
            transition: "all 0.18s ease",
          }}
        >
          {s}
        </button>
      ))}
    </div>
  );
}

function TextInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      style={{
        flex: 1, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
        borderRadius: 8, padding: "7px 12px", color: "#fff", fontSize: 12,
        outline: "none", fontFamily: "inherit",
      }}
    />
  );
}

function NumberInput({ value, onChange, placeholder }: { value: number; onChange: (v: number) => void; placeholder: string }) {
  return (
    <input
      type="number"
      value={value}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
      placeholder={placeholder}
      style={{
        flex: 1, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
        borderRadius: 8, padding: "7px 12px", color: "#fff", fontSize: 12,
        outline: "none", fontFamily: "inherit",
      }}
    />
  );
}

function PositionSliders({ pos, onChange, label, accent }: {
  pos: OverlayPosition;
  onChange: (p: OverlayPosition) => void;
  label?: string;
  accent?: string;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.07em" }}>
        {label || "Position"}
      </div>
      {(["x", "y"] as const).map((axis) => (
        <div key={axis} style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", width: 14, fontWeight: 700 }}>
            {axis.toUpperCase()}
          </span>
          <input
            type="range"
            min={0} max={100} step={1}
            value={pos[axis]}
            onChange={(e) => onChange({ ...pos, [axis]: Number(e.target.value) })}
            style={{ flex: 1, accentColor: accent || "#667eea", cursor: "pointer" }}
          />
          <span style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", width: 30, textAlign: "right" }}>
            {pos[axis]}%
          </span>
        </div>
      ))}
    </div>
  );
}

function ToggleButton({ active, onActivate, onDeactivate, accent }: {
  active: boolean;
  onActivate: () => void;
  onDeactivate: () => void;
  accent: string;
}) {
  return (
    <button
      onClick={() => active ? onDeactivate() : onActivate()}
      style={{
        display: "flex", alignItems: "center", gap: 6,
        padding: "5px 14px", borderRadius: 8, fontSize: 11, fontWeight: 700, cursor: "pointer",
        border: `1px solid ${active ? "#e53e3e" : accent}`,
        background: active ? "rgba(229,62,62,0.15)" : `${accent}18`,
        color: active ? "#fc8181" : "#fff",
        transition: "all 0.2s ease", flexShrink: 0,
      }}
    >
      {active ? <><Square size={10} /> Stop</> : <><Play size={10} /> Go Live</>}
    </button>
  );
}

function LiveBadge({ label, active, accent }: { label: string; active: boolean; accent: string }) {
  if (!active) return null;
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 6,
      padding: "5px 12px", borderRadius: 8,
      background: `${accent}15`, border: `1px solid ${accent}40`,
      animation: "cr-fade-in 0.3s ease",
    }}>
      <div style={{ width: 6, height: 6, borderRadius: "50%", background: accent, animation: "cr-pulse 1.2s infinite" }} />
      <span style={{ color: accent, fontSize: 11, fontWeight: 700 }}>{label} is LIVE on stage</span>
    </div>
  );
}

function SectionDivider({ label }: { label: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "4px 0" }}>
      <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.07)" }} />
      <span style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", whiteSpace: "nowrap" }}>
        {label}
      </span>
      <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.07)" }} />
    </div>
  );
}

export function ControlRoom({ streams, streamStats, streamChat }: ControlRoomProps) {
  const [activeTab, setActiveTab] = useState<Tab>("stats");
  const [collapsed, setCollapsed] = useState(false);
  const [bs, setBs] = useState<BroadcastState>({
    newsActive: false, newsText: "Welcome to the live stream! Stay tuned for more updates.", newsStyle: "Ticker",
    newsPosition: { x: 0, y: 95 },
    adActive: false, adText: "Big Sale — 50% Off Today Only!", adSub: "Use code LIVE at checkout.", adStyle: "Banner",
    adPosition: { x: 0, y: 0 },
    breakActive: false, breakText: "Be right back — taking a short break!", breakStyle: "Countdown",
    chatStyle: "TV",
    statsActive: true, statsPosition: { x: 2, y: 2 },
    subsOverlayActive: false, subsStyle: "HUD", subsPosition: { x: 88, y: 2 }, subsGoal: 1000000,
    chatBurnActive: false, chatBurnStyle: "Bubble", chatBurnPosition: { x: 2, y: 62 },
  });
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    fetch("/api/broadcast", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setBs((prev) => ({ ...prev, ...d })))
      .catch(() => {});
  }, []);

  const update = useCallback((patch: Partial<BroadcastState>) => {
    setBs((prev) => ({ ...prev, ...patch }));
    pushBroadcast(patch);
  }, []);

  // Debounced update for sliders — updates local state instantly, sends network call after 150 ms idle
  const updateSlider = useCallback((patch: Partial<BroadcastState>) => {
    setBs((prev) => ({ ...prev, ...patch }));
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => pushBroadcast(patch), 150);
  }, []);

  const activeStreams = streams.filter((s) => s.status === "streaming");
  const activeStreamCount = activeStreams.length;

  if (activeStreamCount === 0) return null;

  const currentTab = TABS.find((t) => t.id === activeTab)!;
  const allChatMessages = activeStreams.flatMap((s) => streamChat[s.id] || [])
    .sort((a, b) => new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime());

  const stageUrl = `${window.location.origin}/broadcast`;

  const hasSubs = activeStreams.some((s) => streamStats[s.id]?.subs);

  return (
    <div style={{
      borderRadius: 16,
      background: "linear-gradient(180deg, rgba(10,10,22,0.98) 0%, rgba(15,15,30,0.98) 100%)",
      border: "1px solid rgba(255,255,255,0.08)",
      overflow: "hidden",
      boxShadow: "0 16px 64px rgba(0,0,0,0.5)",
      marginBottom: 8,
    }}>
      {/* Header */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "10px 16px",
        borderBottom: collapsed ? "none" : "1px solid rgba(255,255,255,0.06)",
        background: "rgba(255,255,255,0.02)",
        gap: 10, flexWrap: "wrap",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 30, height: 30, borderRadius: 9, flexShrink: 0,
            background: "rgba(229,62,62,0.2)", border: "1px solid rgba(229,62,62,0.3)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Radio size={14} style={{ color: "#fc8181" }} />
          </div>
          <div>
            <div style={{ color: "#fff", fontWeight: 800, fontSize: 12 }}>Control Room</div>
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 1 }}>
              <div style={{ width: 5, height: 5, borderRadius: "50%", background: "#e53e3e", animation: "cr-pulse 1.2s infinite" }} />
              <span style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", fontWeight: 600 }}>
                {activeStreamCount} stream{activeStreamCount !== 1 ? "s" : ""} live
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => { setActiveTab(tab.id); setCollapsed(false); }}
                style={{
                  display: "flex", alignItems: "center", gap: 4,
                  padding: "4px 9px", borderRadius: 7, fontSize: 11, fontWeight: 600, cursor: "pointer",
                  border: `1px solid ${activeTab === tab.id ? tab.accent : "rgba(255,255,255,0.07)"}`,
                  background: activeTab === tab.id ? `${tab.accent}20` : "transparent",
                  color: activeTab === tab.id ? "#fff" : "rgba(255,255,255,0.4)",
                  transition: "all 0.18s ease",
                  whiteSpace: "nowrap",
                }}
              >
                <span style={{ color: activeTab === tab.id ? tab.accent : "inherit", display: "flex" }}>{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </div>

          <a
            href={stageUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "flex", alignItems: "center", gap: 5,
              padding: "4px 10px", borderRadius: 7, fontSize: 11, fontWeight: 700,
              background: "rgba(229,62,62,0.15)", border: "1px solid rgba(229,62,62,0.35)",
              color: "#fc8181", textDecoration: "none", transition: "all 0.2s ease",
              whiteSpace: "nowrap",
            }}
          >
            <ExternalLink size={11} />
            Open Stage
          </a>

          <button
            onClick={() => setCollapsed((v) => !v)}
            style={{
              display: "flex", alignItems: "center", justifyContent: "center",
              width: 26, height: 26, borderRadius: 7,
              border: "1px solid rgba(255,255,255,0.07)",
              background: "rgba(255,255,255,0.03)",
              color: "rgba(255,255,255,0.4)", cursor: "pointer",
            }}
          >
            {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
          </button>
        </div>
      </div>

      {/* Panel body */}
      {!collapsed && (
        <div style={{ padding: "16px 18px", animation: "cr-slide-down 0.25s ease forwards" }}>

          {/* ── STATS ── */}
          {activeTab === "stats" && (
            <StatsPanel streams={activeStreams} streamStats={streamStats} />
          )}

          {/* ── SUBS OVERLAY ── */}
          {activeTab === "subs" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {!hasSubs && (
                <div style={{ padding: "10px 14px", borderRadius: 8, background: "rgba(129,140,248,0.07)", border: "1px solid rgba(129,140,248,0.2)", fontSize: 11, color: "rgba(255,255,255,0.5)", lineHeight: 1.5 }}>
                  No subscriber count yet. Enable YouTube channel stats in your stream settings to see live subs.
                </div>
              )}
              <div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.07em" }}>Style</div>
                <StylePills styles={SUB_STYLES} current={bs.subsStyle} accent="#818cf8" onSelect={(s) => update({ subsStyle: s })} />
              </div>

              {bs.subsStyle === "Goal" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Subscriber Goal</div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <NumberInput
                      value={bs.subsGoal}
                      onChange={(v) => setBs((p) => ({ ...p, subsGoal: v }))}
                      placeholder="e.g. 1000000"
                    />
                    <button
                      onClick={() => pushBroadcast({ subsGoal: bs.subsGoal })}
                      style={{ padding: "7px 14px", borderRadius: 8, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", color: "#fff", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                    >
                      Set
                    </button>
                  </div>
                  <div style={{ fontSize: 10, color: "rgba(255,255,255,0.3)" }}>
                    Shown as a progress bar toward this goal number.
                  </div>
                </div>
              )}

              <PositionSliders
                pos={bs.subsPosition}
                label="Position on screen"
                accent="#818cf8"
                onChange={(p) => updateSlider({ subsPosition: p })}
              />

              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <ToggleButton
                  active={bs.subsOverlayActive}
                  accent="#818cf8"
                  onActivate={() => update({ subsOverlayActive: true })}
                  onDeactivate={() => update({ subsOverlayActive: false })}
                />
                <LiveBadge label={`${bs.subsStyle} sub counter`} active={bs.subsOverlayActive} accent="#818cf8" />
              </div>

              <div style={{ padding: "9px 14px", borderRadius: 8, background: "rgba(129,140,248,0.06)", border: "1px solid rgba(129,140,248,0.15)", fontSize: 11, color: "rgba(255,255,255,0.4)", lineHeight: 1.5 }}>
                Subscriber count styles: <strong style={{ color: "#818cf8" }}>HUD</strong> — compact badge · <strong style={{ color: "#818cf8" }}>Minimal</strong> — clean big number · <strong style={{ color: "#818cf8" }}>Animated</strong> — pulsing glow · <strong style={{ color: "#818cf8" }}>Card</strong> — StreamYard badge · <strong style={{ color: "#818cf8" }}>Goal</strong> — progress bar
              </div>
            </div>
          )}

          {/* ── CHAT ── */}
          {activeTab === "chat" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* Stage chat style */}
              <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 12, lineHeight: 1.5 }}>
                Choose how live chat appears on the <strong style={{ color: "#fff" }}>Stage</strong> page (browser source for OBS).
              </div>
              <div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.07em" }}>Stage Chat Style</div>
                <StylePills
                  styles={CHAT_STYLES}
                  current={bs.chatStyle}
                  accent="#34d399"
                  onSelect={(s) => update({ chatStyle: s })}
                />
              </div>
              <div style={{ padding: "12px 16px", borderRadius: 10, background: "rgba(52,211,153,0.07)", border: "1px solid rgba(52,211,153,0.2)" }}>
                <div style={{ fontSize: 11, color: "#34d399", fontWeight: 700, marginBottom: 4 }}>
                  {bs.chatStyle} — Stage Active
                </div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", lineHeight: 1.5 }}>
                  {bs.chatStyle === "TV" && "Messages slide in from the right with a professional TV lower-third look."}
                  {bs.chatStyle === "Bubble" && "iMessage-style bubbles with spring animations."}
                  {bs.chatStyle === "Neon" && "Glowing neon-colored names on a dark background."}
                  {bs.chatStyle === "Glass" && "Glassmorphism frosted cards fading in from below."}
                  {bs.chatStyle === "Compact" && "Dense news-feed list, new messages flash on entry."}
                  {bs.chatStyle === "Toast" && "Notification toasts stacking from the right, newest on top."}
                </div>
              </div>

              <SectionDivider label="Burn chat into stream" />

              {/* Chat burn-in */}
              <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 12, lineHeight: 1.5 }}>
                Burn chat messages directly into the video so viewers on <strong style={{ color: "#fff" }}>YouTube &amp; Facebook</strong> see them.
              </div>
              <div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.07em" }}>Chat Burn Style</div>
                <StylePills styles={CHAT_BURN_STYLES} current={bs.chatBurnStyle} accent="#34d399" onSelect={(s) => update({ chatBurnStyle: s })} />
              </div>

              <div style={{ padding: "10px 14px", borderRadius: 8, background: "rgba(52,211,153,0.06)", border: "1px solid rgba(52,211,153,0.14)", fontSize: 11, color: "rgba(255,255,255,0.4)", lineHeight: 1.5 }}>
                {bs.chatBurnStyle === "Bubble" && "Messenger-style bubbles · avatar + name + message · last 4 messages shown"}
                {bs.chatBurnStyle === "Float" && "TikTok-style · messages float upward and fade out over 5 s"}
                {bs.chatBurnStyle === "Sidebar" && "Vertical panel · YouTube-style feed · last 8 messages listed"}
                {bs.chatBurnStyle === "Highlight" && "Large centered popup · shows the latest single message prominently"}
                {bs.chatBurnStyle === "Ticker" && "Horizontal scrolling bar · all recent messages as a news-ticker feed"}
              </div>

              <PositionSliders
                pos={bs.chatBurnPosition}
                label="Position on screen"
                accent="#34d399"
                onChange={(p) => updateSlider({ chatBurnPosition: p })}
              />

              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <ToggleButton
                  active={bs.chatBurnActive}
                  accent="#34d399"
                  onActivate={() => update({ chatBurnActive: true })}
                  onDeactivate={() => update({ chatBurnActive: false })}
                />
                <LiveBadge label={`${bs.chatBurnStyle} chat burn`} active={bs.chatBurnActive} accent="#34d399" />
              </div>
            </div>
          )}

          {/* ── NEWS ── */}
          {activeTab === "news" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", gap: 8 }}>
                <TextInput value={bs.newsText} onChange={(v) => setBs((p) => ({ ...p, newsText: v }))} placeholder="News headline text..." />
                <button
                  onClick={() => pushBroadcast({ newsText: bs.newsText })}
                  style={{ padding: "7px 14px", borderRadius: 8, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", color: "#fff", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                >
                  Update
                </button>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.07em" }}>Style</div>
                <StylePills styles={NEWS_STYLES} current={bs.newsStyle} accent="#667eea" onSelect={(s) => update({ newsStyle: s })} />
              </div>
              <PositionSliders
                pos={bs.newsPosition}
                label="Position on screen"
                accent="#667eea"
                onChange={(p) => updateSlider({ newsPosition: p })}
              />
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <ToggleButton
                  active={bs.newsActive}
                  accent="#667eea"
                  onActivate={() => update({ newsActive: true })}
                  onDeactivate={() => update({ newsActive: false })}
                />
                <LiveBadge label={`${bs.newsStyle} news`} active={bs.newsActive} accent="#667eea" />
              </div>
            </div>
          )}

          {/* ── ADS ── */}
          {activeTab === "ads" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <TextInput value={bs.adText} onChange={(v) => setBs((p) => ({ ...p, adText: v }))} placeholder="Ad headline..." />
                <TextInput value={bs.adSub} onChange={(v) => setBs((p) => ({ ...p, adSub: v }))} placeholder="Ad sub-text..." />
                <button
                  onClick={() => pushBroadcast({ adText: bs.adText, adSub: bs.adSub })}
                  style={{ padding: "7px 14px", borderRadius: 8, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", color: "#fff", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                >
                  Update
                </button>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.07em" }}>Style</div>
                <StylePills styles={AD_STYLES} current={bs.adStyle} accent="#f093fb" onSelect={(s) => update({ adStyle: s })} />
              </div>
              <PositionSliders
                pos={bs.adPosition}
                label="Position on screen"
                accent="#f093fb"
                onChange={(p) => updateSlider({ adPosition: p })}
              />
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <ToggleButton
                  active={bs.adActive}
                  accent="#f093fb"
                  onActivate={() => update({ adActive: true })}
                  onDeactivate={() => update({ adActive: false })}
                />
                <LiveBadge label={`${bs.adStyle} ad`} active={bs.adActive} accent="#f093fb" />
              </div>
            </div>
          )}

          {/* ── BREAK ── */}
          {activeTab === "break" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", gap: 8 }}>
                <TextInput value={bs.breakText} onChange={(v) => setBs((p) => ({ ...p, breakText: v }))} placeholder="Break message..." />
                <button
                  onClick={() => pushBroadcast({ breakText: bs.breakText })}
                  style={{ padding: "7px 14px", borderRadius: 8, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", color: "#fff", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                >
                  Update
                </button>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.07em" }}>Style</div>
                <StylePills styles={BREAK_STYLES} current={bs.breakStyle} accent="#f59e0b" onSelect={(s) => update({ breakStyle: s })} />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <ToggleButton
                  active={bs.breakActive}
                  accent="#f59e0b"
                  onActivate={() => update({ breakActive: true })}
                  onDeactivate={() => update({ breakActive: false })}
                />
                <LiveBadge label={`${bs.breakStyle} break screen`} active={bs.breakActive} accent="#f59e0b" />
              </div>
            </div>
          )}

          {/* Burn-in hint */}
          <div style={{
            marginTop: 14, padding: "9px 14px", borderRadius: 8,
            background: "rgba(102,126,234,0.07)", border: "1px solid rgba(102,126,234,0.18)",
            display: "flex", alignItems: "center", gap: 10,
          }}>
            <Radio size={12} style={{ color: "#667eea", flexShrink: 0 }} />
            <span style={{ fontSize: 11, color: "rgba(255,255,255,0.45)", lineHeight: 1.5 }}>
              All overlays <strong style={{ color: "#667eea" }}>burn directly into your stream</strong> via FFmpeg — no OBS needed.
              Viewers on YouTube &amp; Facebook see them automatically.
            </span>
          </div>
        </div>
      )}

      <style>{`
        @keyframes cr-pulse { 0%,100%{opacity:1;} 50%{opacity:0.3;} }
        @keyframes cr-slide-down { from{opacity:0;transform:translateY(-5px);} to{opacity:1;transform:translateY(0);} }
        @keyframes cr-fade-in { from{opacity:0;} to{opacity:1;} }
      `}</style>
    </div>
  );
}
