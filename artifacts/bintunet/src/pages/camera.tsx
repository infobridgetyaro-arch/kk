import { useState, useEffect, useRef, useCallback } from "react";
import { MessageSquare, Wifi, WifiOff, Users, Radio } from "lucide-react";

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

interface CameraInfo {
  streamId: string;
  youtubeChannelId: string;
  status: string;
  sourceType: string;
}

export default function CameraPage() {
  const token = window.location.pathname.split("/camera/")[1]?.split("/")[0] ?? "";
  const [info, setInfo] = useState<CameraInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasChat, setHasChat] = useState(false);
  const [isLive, setIsLive] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const seenIds = useRef<Set<string>>(new Set());
  const pollRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!token) { setError("Invalid camera link."); return; }
    fetch(`/api/camera/${token}`)
      .then((r) => {
        if (!r.ok) throw new Error("Invalid or expired camera link.");
        return r.json();
      })
      .then((data: CameraInfo) => {
        setInfo(data);
        setIsLive(data.status === "streaming");
      })
      .catch((e) => setError(e.message));
  }, [token]);

  const fetchChat = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`/api/camera/${token}/chat`);
      if (!res.ok) return;
      const data = await res.json();
      setHasChat(data.hasChat);
      if (data.messages?.length) {
        const newMsgs = (data.messages as ChatMessage[]).filter((m) => !seenIds.current.has(m.id));
        if (newMsgs.length) {
          newMsgs.forEach((m) => seenIds.current.add(m.id));
          setMessages((prev) => [...prev, ...newMsgs].slice(-200));
        }
      }
    } catch {}
  }, [token]);

  useEffect(() => {
    if (!info) return;
    fetchChat();
    pollRef.current = setInterval(fetchChat, 7000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [info, fetchChat]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (error) {
    return (
      <div style={{ minHeight: "100vh", background: "#0a0a12", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ textAlign: "center", color: "rgba(255,255,255,0.5)" }}>
          <WifiOff size={40} style={{ margin: "0 auto 12px" }} />
          <p style={{ fontSize: 16 }}>{error}</p>
        </div>
      </div>
    );
  }

  if (!info) {
    return (
      <div style={{ minHeight: "100vh", background: "#0a0a12", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 32, height: 32, borderRadius: "50%", border: "3px solid #6366f1", borderTopColor: "transparent", animation: "spin 0.8s linear infinite" }} />
      </div>
    );
  }

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(160deg, #0a0a12 0%, #0f0f1e 50%, #0a0a12 100%)",
      display: "flex",
      flexDirection: "column",
      fontFamily: "system-ui, -apple-system, sans-serif",
    }}>
      {/* Header */}
      <header style={{
        padding: "14px 20px",
        borderBottom: "1px solid rgba(255,255,255,0.07)",
        background: "rgba(255,255,255,0.02)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        backdropFilter: "blur(12px)",
        position: "sticky",
        top: 0,
        zIndex: 10,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}>
            <Radio size={18} color="#fff" />
          </div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: "#fff", letterSpacing: "-0.01em" }}>BintuNet</div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)" }}>Camera View</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "4px 10px",
            borderRadius: 999,
            background: isLive ? "rgba(16,185,129,0.15)" : "rgba(255,255,255,0.06)",
            border: `1px solid ${isLive ? "rgba(16,185,129,0.3)" : "rgba(255,255,255,0.1)"}`,
          }}>
            {isLive ? (
              <>
                <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#10b981", display: "inline-block", boxShadow: "0 0 8px #10b981" }} />
                <span style={{ fontSize: 11, fontWeight: 700, color: "#10b981" }}>LIVE</span>
              </>
            ) : (
              <>
                <span style={{ width: 7, height: 7, borderRadius: "50%", background: "rgba(255,255,255,0.3)", display: "inline-block" }} />
                <span style={{ fontSize: 11, fontWeight: 600, color: "rgba(255,255,255,0.4)" }}>OFFLINE</span>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Chat area */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", maxWidth: 520, width: "100%", margin: "0 auto", padding: "0 0 80px" }}>
        {!hasChat ? (
          <div style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: 40,
            textAlign: "center",
            gap: 12,
          }}>
            <div style={{
              width: 60,
              height: 60,
              borderRadius: 16,
              background: "rgba(99,102,241,0.12)",
              border: "1px solid rgba(99,102,241,0.2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}>
              <MessageSquare size={28} color="#6366f1" />
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: "rgba(255,255,255,0.8)", marginBottom: 6 }}>
                No live chat yet
              </div>
              <div style={{ fontSize: 13, color: "rgba(255,255,255,0.35)", lineHeight: 1.6 }}>
                {info.youtubeChannelId
                  ? "Waiting for the stream to go live on YouTube…"
                  : "No YouTube channel configured for this stream."}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div style={{ padding: "12px 16px 4px", fontSize: 12, color: "rgba(255,255,255,0.35)", fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase" }}>
              Live Chat
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "4px 0" }}>
              {messages.length === 0 ? (
                <div style={{ padding: "20px 16px", fontSize: 13, color: "rgba(255,255,255,0.3)", textAlign: "center" }}>
                  Waiting for messages…
                </div>
              ) : (
                messages.map((msg) => <CameraChatRow key={msg.id} msg={msg} />)
              )}
              <div ref={chatEndRef} />
            </div>
          </>
        )}
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 4px; }
      `}</style>
    </div>
  );
}

function CameraChatRow({ msg }: { msg: ChatMessage }) {
  const badgeColor = msg.isOwner ? "#f59e0b" : msg.isModerator ? "#6366f1" : msg.isMember ? "#10b981" : null;
  const nameColor = badgeColor ?? "#a78bfa";

  return (
    <div style={{
      display: "flex",
      gap: 10,
      padding: "8px 16px",
      animation: "fadeIn 0.2s ease-out",
      borderBottom: "1px solid rgba(255,255,255,0.03)",
    }}>
      {msg.authorPhoto ? (
        <img
          src={msg.authorPhoto}
          alt=""
          style={{ width: 28, height: 28, borderRadius: "50%", flexShrink: 0, marginTop: 2, border: badgeColor ? `2px solid ${badgeColor}` : "none" }}
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
        />
      ) : (
        <div style={{ width: 28, height: 28, borderRadius: "50%", background: "#1f2937", flexShrink: 0, marginTop: 2 }} />
      )}
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 3 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: nameColor, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 160 }}>
            {msg.authorName}
          </span>
          {badgeColor && (
            <span style={{ fontSize: 9, background: badgeColor, color: "#fff", padding: "1px 5px", borderRadius: 3, fontWeight: 700, flexShrink: 0, letterSpacing: "0.03em" }}>
              {msg.isOwner ? "OWNER" : msg.isModerator ? "MOD" : "MEMBER"}
            </span>
          )}
          <span style={{ fontSize: 10, color: "rgba(255,255,255,0.2)", marginLeft: "auto", flexShrink: 0 }}>
            {new Date(msg.publishedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>
        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.8)", lineHeight: 1.5, wordBreak: "break-word" }}>
          {msg.text}
        </div>
      </div>
    </div>
  );
}
