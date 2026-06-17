import { useState, useRef, useEffect, useCallback } from "react";
import { Users, Eye, MessageSquare, GripHorizontal, X, ChevronDown, ChevronUp } from "lucide-react";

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

interface StatsWidgetProps {
  streamId: string;
  subs: string | null;
  viewers: string | null;
  hasChat: boolean;
  chatMessages: ChatMessage[];
  apiKeyMissing: boolean;
  channelId: string;
}

export function StatsWidget({
  streamId,
  subs,
  viewers,
  hasChat,
  chatMessages,
  apiKeyMissing,
  channelId,
}: StatsWidgetProps) {
  const [pos, setPos] = useState({ x: 16, y: 80 });
  const [dragging, setDragging] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const dragStart = useRef({ mx: 0, my: 0, wx: 0, wy: 0 });
  const chatEndRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatOpen && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, chatOpen]);

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setDragging(true);
    dragStart.current = { mx: e.clientX, my: e.clientY, wx: pos.x, wy: pos.y };
  }, [pos]);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: MouseEvent) => {
      const dx = e.clientX - dragStart.current.mx;
      const dy = e.clientY - dragStart.current.my;
      const newX = Math.max(0, Math.min(window.innerWidth - 260, dragStart.current.wx + dx));
      const newY = Math.max(0, Math.min(window.innerHeight - 120, dragStart.current.wy + dy));
      setPos({ x: newX, y: newY });
    };
    const onUp = () => setDragging(false);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
  }, [dragging]);

  if (!channelId) return null;

  const hasStats = subs !== null || viewers !== null;

  return (
    <div
      ref={widgetRef}
      style={{
        position: "fixed",
        left: pos.x,
        top: pos.y,
        zIndex: 9999,
        width: 252,
        userSelect: "none",
        filter: "drop-shadow(0 8px 32px rgba(0,0,0,0.45))",
      }}
    >
      <div
        style={{
          background: "linear-gradient(135deg, rgba(17,17,27,0.97) 0%, rgba(22,22,38,0.97) 100%)",
          border: "1px solid rgba(255,255,255,0.10)",
          borderRadius: 14,
          overflow: "hidden",
          backdropFilter: "blur(16px)",
        }}
      >
        {/* Drag handle / header */}
        <div
          onMouseDown={onMouseDown}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 10px 8px 12px",
            cursor: dragging ? "grabbing" : "grab",
            borderBottom: minimized ? "none" : "1px solid rgba(255,255,255,0.07)",
            background: "rgba(255,255,255,0.03)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <GripHorizontal size={13} style={{ color: "rgba(255,255,255,0.3)", flexShrink: 0 }} />
            <span style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.7)", letterSpacing: "0.04em", textTransform: "uppercase" }}>
              YouTube Stats
            </span>
          </div>
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => setMinimized((v) => !v)}
            style={{ background: "none", border: "none", cursor: "pointer", color: "rgba(255,255,255,0.4)", display: "flex", padding: 2 }}
          >
            {minimized ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
        </div>

        {!minimized && (
          <>
            {apiKeyMissing ? (
              <div style={{ padding: "12px 14px", fontSize: 11, color: "rgba(255,255,255,0.4)", lineHeight: 1.5 }}>
                No API key configured. Add a GOOGLE_API_KEY secret to enable stats.
              </div>
            ) : !hasStats ? (
              <div style={{ padding: "12px 14px", display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#6366f1", animation: "pulse 2s infinite" }} />
                <span style={{ fontSize: 11, color: "rgba(255,255,255,0.4)" }}>Fetching stats…</span>
              </div>
            ) : (
              <div style={{ padding: "10px 14px", display: "flex", gap: 16 }}>
                <StatPill icon={<Users size={13} />} label="Subs" value={subs} color="#a78bfa" />
                <StatPill icon={<Eye size={13} />} label="Viewers" value={viewers} color="#34d399" />
              </div>
            )}

            {hasChat && (
              <>
                <div style={{ borderTop: "1px solid rgba(255,255,255,0.07)" }}>
                  <button
                    onClick={() => setChatOpen((v) => !v)}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "7px 14px",
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: "rgba(255,255,255,0.6)",
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <MessageSquare size={12} />
                      Live Chat
                      {chatMessages.length > 0 && (
                        <span style={{
                          background: "#6366f1",
                          color: "#fff",
                          fontSize: 9,
                          fontWeight: 700,
                          padding: "1px 5px",
                          borderRadius: 999,
                        }}>{chatMessages.length}</span>
                      )}
                    </span>
                    {chatOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  </button>
                </div>

                {chatOpen && (
                  <div style={{
                    borderTop: "1px solid rgba(255,255,255,0.07)",
                    maxHeight: 280,
                    overflowY: "auto",
                    padding: "8px 0",
                  }}>
                    {chatMessages.length === 0 ? (
                      <div style={{ padding: "8px 14px", fontSize: 11, color: "rgba(255,255,255,0.3)" }}>
                        No messages yet…
                      </div>
                    ) : (
                      chatMessages.map((msg) => (
                        <ChatRow key={msg.id} msg={msg} />
                      ))
                    )}
                    <div ref={chatEndRef} />
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function StatPill({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string | null; color: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 4, color: "rgba(255,255,255,0.4)", fontSize: 10 }}>
        <span style={{ color }}>{icon}</span>
        {label}
      </div>
      <div style={{ fontSize: 18, fontWeight: 800, color: value ? "#fff" : "rgba(255,255,255,0.2)", fontVariantNumeric: "tabular-nums" }}>
        {value ?? "—"}
      </div>
    </div>
  );
}

function ChatRow({ msg }: { msg: ChatMessage }) {
  const badgeColor = msg.isOwner
    ? "#f59e0b"
    : msg.isModerator
    ? "#6366f1"
    : msg.isMember
    ? "#10b981"
    : null;

  return (
    <div style={{ padding: "5px 14px", display: "flex", gap: 8, alignItems: "flex-start" }}>
      {msg.authorPhoto ? (
        <img
          src={msg.authorPhoto}
          alt=""
          style={{ width: 22, height: 22, borderRadius: "50%", flexShrink: 0, marginTop: 1 }}
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
        />
      ) : (
        <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#374151", flexShrink: 0, marginTop: 1 }} />
      )}
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 2 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: badgeColor ?? "rgba(255,255,255,0.75)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 120 }}>
            {msg.authorName}
          </span>
          {badgeColor && (
            <span style={{ fontSize: 9, background: badgeColor, color: "#fff", padding: "1px 4px", borderRadius: 3, fontWeight: 700, flexShrink: 0 }}>
              {msg.isOwner ? "OWNER" : msg.isModerator ? "MOD" : "MEMBER"}
            </span>
          )}
        </div>
        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.65)", lineHeight: 1.4, wordBreak: "break-word" }}>
          {msg.text}
        </div>
      </div>
    </div>
  );
}
