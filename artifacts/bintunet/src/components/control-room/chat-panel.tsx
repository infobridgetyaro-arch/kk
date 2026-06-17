import { useState, useEffect, useRef, useCallback } from "react";
import { MessageSquare } from "lucide-react";

const STYLE_NAMES = ["Bubble", "Neon", "Glass", "Compact", "Toast"] as const;
type ChatStyle = typeof STYLE_NAMES[number];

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

function getInitials(name: string) {
  return name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

function getBadgeColor(msg: ChatMessage): string {
  if (msg.isOwner) return "#f59e0b";
  if (msg.isModerator) return "#6366f1";
  if (msg.isMember) return "#10b981";
  return "#4b5563";
}

function Avatar({ msg, size = 32 }: { msg: ChatMessage; size?: number }) {
  const color = getBadgeColor(msg);
  return msg.authorPhoto ? (
    <img src={msg.authorPhoto} alt="" style={{ width: size, height: size, borderRadius: "50%", flexShrink: 0 }}
      onError={(e) => { (e.target as HTMLImageElement).src = ""; }}
    />
  ) : (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: color, display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: size * 0.35, fontWeight: 800, color: "#fff",
    }}>
      {getInitials(msg.authorName)}
    </div>
  );
}

// Style 1: Bubble — iMessage/WhatsApp style
function BubbleChat({ messages }: { messages: ChatMessage[] }) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  return (
    <div style={{
      height: 280, overflowY: "auto", padding: "12px 12px",
      display: "flex", flexDirection: "column", gap: 10,
    }}>
      {messages.length === 0 && (
        <div style={{ color: "rgba(255,255,255,0.3)", fontSize: 12, textAlign: "center", marginTop: 80 }}>
          No messages yet…
        </div>
      )}
      {messages.map((msg, i) => {
        const isRight = i % 2 === 0;
        return (
          <div
            key={msg.id}
            style={{
              display: "flex",
              flexDirection: isRight ? "row-reverse" : "row",
              gap: 8, alignItems: "flex-end",
              animation: "bubble-in 0.35s cubic-bezier(0.34,1.56,0.64,1) forwards",
            }}
          >
            <Avatar msg={msg} size={28} />
            <div style={{ maxWidth: "70%", display: "flex", flexDirection: "column", alignItems: isRight ? "flex-end" : "flex-start", gap: 2 }}>
              <span style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", marginBottom: 2 }}>{msg.authorName}</span>
              <div style={{
                background: isRight ? "linear-gradient(135deg, #667eea, #764ba2)" : "rgba(255,255,255,0.1)",
                borderRadius: isRight ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                padding: "8px 12px",
                color: "#fff", fontSize: 12, lineHeight: 1.45,
                boxShadow: isRight ? "0 4px 14px rgba(102,126,234,0.35)" : "0 2px 8px rgba(0,0,0,0.3)",
              }}>
                {msg.text}
              </div>
            </div>
          </div>
        );
      })}
      <div ref={endRef} />
      <style>{`
        @keyframes bubble-in {
          from { opacity: 0; transform: scale(0.7) translateY(10px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  );
}

// Style 2: Neon — dark with glowing colored names
function NeonChat({ messages }: { messages: ChatMessage[] }) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  const neonColors = ["#00fff0", "#f0f", "#0ff", "#ffe500", "#ff6b6b", "#b8ff3c"];
  return (
    <div style={{
      height: 280, overflowY: "auto", padding: "10px 14px",
      display: "flex", flexDirection: "column", gap: 6,
      background: "#050510",
    }}>
      {messages.length === 0 && (
        <div style={{ color: "rgba(0,255,240,0.25)", fontSize: 12, textAlign: "center", marginTop: 80 }}>
          Waiting for messages…
        </div>
      )}
      {messages.map((msg, i) => {
        const nc = neonColors[i % neonColors.length];
        return (
          <div key={msg.id} style={{ display: "flex", gap: 8, alignItems: "baseline", animation: "neon-in 0.3s ease forwards" }}>
            <span style={{
              fontSize: 11, fontWeight: 800, flexShrink: 0, color: nc,
              textShadow: `0 0 8px ${nc}, 0 0 20px ${nc}66`,
            }}>
              {msg.authorName}:
            </span>
            <span style={{ fontSize: 12, color: "rgba(255,255,255,0.8)", lineHeight: 1.4, wordBreak: "break-word" }}>
              {msg.text}
            </span>
          </div>
        );
      })}
      <div ref={endRef} />
      <style>{`
        @keyframes neon-in { from{opacity:0;transform:translateX(-8px);} to{opacity:1;transform:translateX(0);} }
      `}</style>
    </div>
  );
}

// Style 3: Glass — glassmorphism cards
function GlassChat({ messages }: { messages: ChatMessage[] }) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  return (
    <div style={{
      height: 280, overflowY: "auto", padding: "10px",
      display: "flex", flexDirection: "column", gap: 8,
    }}>
      {messages.length === 0 && (
        <div style={{ color: "rgba(255,255,255,0.25)", fontSize: 12, textAlign: "center", marginTop: 80 }}>
          No messages yet…
        </div>
      )}
      {messages.map((msg) => (
        <div key={msg.id} style={{
          background: "rgba(255,255,255,0.07)", backdropFilter: "blur(20px)",
          border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12,
          padding: "10px 12px", display: "flex", gap: 10, alignItems: "flex-start",
          animation: "glass-in 0.4s cubic-bezier(0.34,1.56,0.64,1) forwards",
        }}>
          <Avatar msg={msg} size={30} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "#fff" }}>{msg.authorName}</span>
              {(msg.isOwner || msg.isModerator || msg.isMember) && (
                <span style={{
                  fontSize: 9, background: getBadgeColor(msg), color: "#fff",
                  padding: "1px 5px", borderRadius: 3, fontWeight: 700,
                }}>
                  {msg.isOwner ? "OWNER" : msg.isModerator ? "MOD" : "MEMBER"}
                </span>
              )}
            </div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.75)", lineHeight: 1.45, wordBreak: "break-word" }}>
              {msg.text}
            </div>
          </div>
        </div>
      ))}
      <div ref={endRef} />
      <style>{`@keyframes glass-in { from{opacity:0;transform:translateY(12px) scale(0.95);} to{opacity:1;transform:translateY(0) scale(1);} }`}</style>
    </div>
  );
}

// Style 4: Compact — dense news-feed list
function CompactChat({ messages }: { messages: ChatMessage[] }) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  return (
    <div style={{ height: 280, overflowY: "auto" }}>
      {messages.length === 0 && (
        <div style={{ color: "rgba(255,255,255,0.25)", fontSize: 12, textAlign: "center", paddingTop: 80 }}>No messages…</div>
      )}
      {messages.map((msg, i) => (
        <div key={msg.id} style={{
          display: "flex", gap: 8, alignItems: "flex-start",
          padding: "6px 12px",
          borderBottom: "1px solid rgba(255,255,255,0.05)",
          background: i % 2 === 0 ? "rgba(255,255,255,0.02)" : "transparent",
          animation: "compact-in 0.25s ease forwards",
        }}>
          <Avatar msg={msg} size={22} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: getBadgeColor(msg), marginRight: 6 }}>
              {msg.authorName}
            </span>
            <span style={{ fontSize: 11, color: "rgba(255,255,255,0.65)", wordBreak: "break-word" }}>
              {msg.text}
            </span>
          </div>
        </div>
      ))}
      <div ref={endRef} />
      <style>{`@keyframes compact-in { from{opacity:0;background:rgba(102,126,234,0.15);} to{opacity:1;} }`}</style>
    </div>
  );
}

// Style 5: Toast — notification toasts stacking from bottom
function ToastChat({ messages }: { messages: ChatMessage[] }) {
  const visible = messages.slice(-5);
  return (
    <div style={{
      height: 280, position: "relative", overflow: "hidden",
      display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 6, padding: 10,
    }}>
      {messages.length === 0 && (
        <div style={{ color: "rgba(255,255,255,0.25)", fontSize: 12, textAlign: "center", position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)" }}>
          No messages yet…
        </div>
      )}
      {visible.map((msg, i) => {
        const age = visible.length - 1 - i;
        return (
          <div key={msg.id} style={{
            background: `rgba(17,17,34,${1 - age * 0.12})`,
            border: "1px solid rgba(255,255,255,0.12)",
            borderLeft: `3px solid ${getBadgeColor(msg)}`,
            borderRadius: 10,
            padding: "9px 12px",
            display: "flex", gap: 10, alignItems: "center",
            transform: `translateX(${age * 8}px) scale(${1 - age * 0.03})`,
            opacity: 1 - age * 0.15,
            transition: "all 0.4s ease",
            animation: i === visible.length - 1 ? "toast-in 0.4s cubic-bezier(0.34,1.56,0.64,1) forwards" : "none",
            boxShadow: i === visible.length - 1 ? "0 8px 24px rgba(0,0,0,0.4)" : "none",
          }}>
            <Avatar msg={msg} size={26} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: getBadgeColor(msg), marginBottom: 1 }}>{msg.authorName}</div>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.8)", wordBreak: "break-word", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {msg.text}
              </div>
            </div>
          </div>
        );
      })}
      <style>{`@keyframes toast-in { from{opacity:0;transform:translateX(40px) scale(0.9);} to{opacity:1;transform:translateX(0) scale(1);} }`}</style>
    </div>
  );
}

interface ChatPanelProps {
  chatMessages: ChatMessage[];
  activeStreamId: string | null;
  activeStreamCount: number;
}

export function ChatPanel({ chatMessages, activeStreamId, activeStreamCount }: ChatPanelProps) {
  const [styleIdx, setStyleIdx] = useState(0);
  const currentStyle = STYLE_NAMES[styleIdx];
  const accentColors = ["#667eea", "#00fff0", "rgba(255,255,255,0.15)", "#6366f1", "#f59e0b"];
  const accent = accentColors[styleIdx];

  const renderChat = () => {
    switch (currentStyle) {
      case "Bubble": return <BubbleChat messages={chatMessages} />;
      case "Neon": return <NeonChat messages={chatMessages} />;
      case "Glass": return <GlassChat messages={chatMessages} />;
      case "Compact": return <CompactChat messages={chatMessages} />;
      case "Toast": return <ToastChat messages={chatMessages} />;
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {STYLE_NAMES.map((name, i) => (
            <button
              key={name}
              onClick={() => setStyleIdx(i)}
              style={{
                padding: "4px 12px", borderRadius: 20,
                border: `1px solid ${styleIdx === i ? accentColors[i] : "rgba(255,255,255,0.12)"}`,
                background: styleIdx === i ? `${accentColors[i]}22` : "transparent",
                color: styleIdx === i ? "#fff" : "rgba(255,255,255,0.5)",
                fontSize: 11, fontWeight: 600, cursor: "pointer", transition: "all 0.2s ease",
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {chatMessages.length > 0 && (
            <div style={{
              background: "rgba(102,126,234,0.15)", border: "1px solid rgba(102,126,234,0.3)",
              borderRadius: 100, padding: "2px 10px",
              color: "#a5b4fc", fontSize: 11, fontWeight: 700,
              display: "flex", alignItems: "center", gap: 5,
            }}>
              <div style={{ width: 5, height: 5, borderRadius: "50%", background: "#a5b4fc", animation: "pulse 1.4s infinite" }} />
              {chatMessages.length} messages
            </div>
          )}
        </div>
      </div>

      {activeStreamCount === 0 ? (
        <div style={{
          height: 120, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8,
          background: "rgba(255,255,255,0.02)", borderRadius: 12, border: "1px solid rgba(255,255,255,0.06)",
        }}>
          <MessageSquare size={20} style={{ color: "rgba(255,255,255,0.2)" }} />
          <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 12 }}>Chat appears when a stream is live</span>
        </div>
      ) : (
        <div style={{
          borderRadius: 12,
          border: `1px solid ${styleIdx === 1 ? "rgba(0,255,240,0.2)" : "rgba(255,255,255,0.08)"}`,
          background: styleIdx === 1 ? "#050510" : "rgba(255,255,255,0.02)",
          overflow: "hidden",
        }}>
          {renderChat()}
        </div>
      )}

      <style>{`@keyframes pulse { 0%,100%{opacity:1;} 50%{opacity:0.3;} }`}</style>
    </div>
  );
}
