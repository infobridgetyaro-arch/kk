import { useState } from "react";
import { Newspaper, Megaphone, Coffee, MessageSquare, BarChart2, ChevronDown, ChevronUp, Radio } from "lucide-react";
import { NewsPanel } from "./news-panel";
import { AdsPanel } from "./ads-panel";
import { BreakPanel } from "./break-panel";
import { ChatPanel } from "./chat-panel";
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

interface ControlRoomProps {
  streams: Stream[];
  streamStats: Record<string, StreamStats>;
  streamChat: Record<string, ChatMessage[]>;
}

type Tab = "news" | "ads" | "break" | "chat" | "stats";

const TABS: { id: Tab; label: string; icon: React.ReactNode; accent: string }[] = [
  { id: "news", label: "News", icon: <Newspaper size={14} />, accent: "#667eea" },
  { id: "ads", label: "Ads", icon: <Megaphone size={14} />, accent: "#f093fb" },
  { id: "break", label: "Break", icon: <Coffee size={14} />, accent: "#f59e0b" },
  { id: "chat", label: "Live Chat", icon: <MessageSquare size={14} />, accent: "#34d399" },
  { id: "stats", label: "Stats", icon: <BarChart2 size={14} />, accent: "#a78bfa" },
];

export function ControlRoom({ streams, streamStats, streamChat }: ControlRoomProps) {
  const [activeTab, setActiveTab] = useState<Tab>("stats");
  const [collapsed, setCollapsed] = useState(false);

  const activeStreams = streams.filter((s) => s.status === "streaming");
  const activeStreamCount = activeStreams.length;

  if (activeStreamCount === 0) return null;

  const currentTab = TABS.find((t) => t.id === activeTab)!;

  const allChatMessages = activeStreams.flatMap((s) => streamChat[s.id] || []).sort((a, b) =>
    new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime()
  );
  const primaryActiveStreamId = activeStreams[0]?.id ?? null;

  return (
    <div style={{
      borderRadius: 18,
      background: "linear-gradient(180deg, rgba(12,12,26,0.98) 0%, rgba(17,17,34,0.98) 100%)",
      border: "1px solid rgba(255,255,255,0.09)",
      overflow: "hidden",
      boxShadow: "0 16px 64px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04) inset",
      backdropFilter: "blur(24px)",
      marginBottom: 8,
    }}>
      {/* Header bar */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "12px 18px",
        borderBottom: collapsed ? "none" : "1px solid rgba(255,255,255,0.07)",
        background: "rgba(255,255,255,0.02)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: 10, flexShrink: 0,
            background: "linear-gradient(135deg, rgba(229,62,62,0.3), rgba(229,62,62,0.1))",
            border: "1px solid rgba(229,62,62,0.3)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Radio size={15} style={{ color: "#fc8181" }} />
          </div>
          <div>
            <div style={{ color: "#fff", fontWeight: 800, fontSize: 13, letterSpacing: "0.01em" }}>
              Control Room
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 1 }}>
              <div style={{
                width: 6, height: 6, borderRadius: "50%", background: "#e53e3e",
                boxShadow: "0 0 6px #e53e3e",
                animation: "cr-pulse 1.2s infinite",
              }} />
              <span style={{ fontSize: 10, color: "rgba(255,255,255,0.45)", fontWeight: 600 }}>
                {activeStreamCount} stream{activeStreamCount !== 1 ? "s" : ""} live
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {/* Tab pills in header */}
          <div style={{ display: "flex", gap: 4 }}>
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => { setActiveTab(tab.id); setCollapsed(false); }}
                title={tab.label}
                style={{
                  display: "flex", alignItems: "center", gap: 5,
                  padding: "5px 10px", borderRadius: 8,
                  border: `1px solid ${activeTab === tab.id ? tab.accent : "rgba(255,255,255,0.08)"}`,
                  background: activeTab === tab.id ? `${tab.accent}22` : "transparent",
                  color: activeTab === tab.id ? "#fff" : "rgba(255,255,255,0.4)",
                  fontSize: 11, fontWeight: 600, cursor: "pointer",
                  transition: "all 0.18s ease",
                  whiteSpace: "nowrap",
                }}
              >
                <span style={{ color: activeTab === tab.id ? tab.accent : "inherit", display: "flex" }}>{tab.icon}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>

          <button
            onClick={() => setCollapsed((v) => !v)}
            style={{
              display: "flex", alignItems: "center", justifyContent: "center",
              width: 28, height: 28, borderRadius: 8,
              border: "1px solid rgba(255,255,255,0.08)",
              background: "rgba(255,255,255,0.04)",
              color: "rgba(255,255,255,0.5)", cursor: "pointer",
              transition: "all 0.2s ease",
              flexShrink: 0,
            }}
          >
            {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
        </div>
      </div>

      {/* Panel body */}
      {!collapsed && (
        <div style={{
          padding: "18px 20px",
          animation: "cr-slide-down 0.3s cubic-bezier(0.34,1.56,0.64,1) forwards",
        }}>
          {/* Tab label */}
          <div style={{
            display: "flex", alignItems: "center", gap: 8, marginBottom: 16,
          }}>
            <div style={{
              width: 3, height: 18, borderRadius: 2,
              background: currentTab.accent,
              boxShadow: `0 0 8px ${currentTab.accent}`,
              transition: "background 0.3s ease, box-shadow 0.3s ease",
            }} />
            <div style={{ display: "flex", alignItems: "center", gap: 6, color: currentTab.accent }}>
              {currentTab.icon}
            </div>
            <span style={{ fontSize: 13, fontWeight: 700, color: "#fff" }}>{currentTab.label}</span>
          </div>

          {activeTab === "news" && <NewsPanel activeStreamCount={activeStreamCount} />}
          {activeTab === "ads" && <AdsPanel activeStreamCount={activeStreamCount} />}
          {activeTab === "break" && <BreakPanel activeStreamCount={activeStreamCount} />}
          {activeTab === "chat" && (
            <ChatPanel
              chatMessages={allChatMessages}
              activeStreamId={primaryActiveStreamId}
              activeStreamCount={activeStreamCount}
            />
          )}
          {activeTab === "stats" && (
            <StatsPanel streams={activeStreams} streamStats={streamStats} />
          )}
        </div>
      )}

      <style>{`
        @keyframes cr-pulse { 0%,100%{opacity:1;} 50%{opacity:0.3;} }
        @keyframes cr-slide-down {
          from { opacity: 0; transform: translateY(-6px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
