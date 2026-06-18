import { useState, useEffect, useRef, useCallback } from "react";
import { MessageSquare, WifiOff, Radio, Mic, MicOff, Video, VideoOff, Wifi } from "lucide-react";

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

type StreamStatus = "idle" | "connecting" | "streaming" | "stopping" | "error";

function ErrorScreen({ message }: { message: string }) {
  return (
    <div style={{ minHeight: "100vh", background: "#0a0a12", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ textAlign: "center", color: "rgba(255,255,255,0.5)", padding: 24 }}>
        <WifiOff size={40} style={{ margin: "0 auto 12px", opacity: 0.5 }} />
        <p style={{ fontSize: 15, color: "rgba(255,255,255,0.6)" }}>{message}</p>
      </div>
    </div>
  );
}

export default function CameraPage() {
  const token = window.location.pathname.split("/camera/")[1]?.split("/")[0] ?? "";

  const [streamStatus, setStreamStatus] = useState<StreamStatus>("idle");
  const [authDone, setAuthDone] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [statusMessage, setStatusMessage] = useState("Tap the camera button below to enable your camera");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasChat, setHasChat] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const seenIds = useRef<Set<string>>(new Set());
  const pollRef = useRef<NodeJS.Timeout | null>(null);
  const isStreamingRef = useRef(false);

  // ── WebSocket ─────────────────────────────────────────────────────────────
  const connectWs = useCallback(() => {
    if (!token) return;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws-cam`);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      ws.send(JSON.stringify({ type: "cam_auth", token }));
    };

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data as string);
        if (msg.type === "cam_auth_ok") {
          setAuthDone(true);
          setStatusMessage("Camera ready. Press Start Streaming to go live.");
        }
        if (msg.type === "cam_auth_fail") {
          setAuthError(msg.message || "Invalid or expired camera link.");
        }
        if (msg.type === "cam_error") {
          setStreamStatus("error");
          setStatusMessage(`Error: ${msg.message}`);
        }
        if (msg.type === "cam_stopped") {
          setStreamStatus("idle");
          isStreamingRef.current = false;
          setStatusMessage("Stream stopped.");
        }
      } catch {}
    };

    ws.onclose = () => {
      setWsConnected(false);
      if (isStreamingRef.current) {
        setStreamStatus("idle");
        isStreamingRef.current = false;
        setStatusMessage("Connection lost. Tap Start Streaming to reconnect.");
      }
    };

    ws.onerror = () => {};
  }, [token]);

  // ── Camera permission ─────────────────────────────────────────────────────
  const startCamera = useCallback(async () => {
    try {
      setStatusMessage("Requesting camera & mic permission…");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraReady(true);
      setStatusMessage("Camera ready. Press Start Streaming to go live.");
    } catch (e: any) {
      setStatusMessage(`Camera denied: ${e.message}. Check browser permissions.`);
    }
  }, []);

  // ── Start streaming ───────────────────────────────────────────────────────
  const startStreaming = useCallback(async () => {
    const ws = wsRef.current;
    const stream = mediaStreamRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setStatusMessage("Not connected to server. Reconnecting…");
      connectWs();
      return;
    }
    if (!stream) {
      await startCamera();
      return;
    }

    setStreamStatus("connecting");
    setStatusMessage("Starting stream…");

    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
      ? "video/webm;codecs=vp8,opus"
      : MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : "video/webm";

    try {
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 1_500_000,
        audioBitsPerSecond: 96_000,
      });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0 && ws.readyState === WebSocket.OPEN) {
          ws.send(e.data);
        }
      };

      recorder.onstart = () => {
        ws.send(JSON.stringify({ type: "cam_start" }));
        setStreamStatus("streaming");
        isStreamingRef.current = true;
        setStatusMessage("🔴 Streaming live to server");
      };

      recorder.onerror = (e: any) => {
        setStreamStatus("error");
        setStatusMessage(`Recorder error: ${e.error?.message || "Unknown"}`);
      };

      recorder.onstop = () => {
        if (isStreamingRef.current) {
          isStreamingRef.current = false;
          setStreamStatus("idle");
          setStatusMessage("Stream stopped.");
        }
      };

      recorder.start(500);
    } catch (e: any) {
      setStreamStatus("error");
      setStatusMessage(`Failed to start recording: ${e.message}`);
    }
  }, [connectWs, startCamera]);

  // ── Stop streaming ────────────────────────────────────────────────────────
  const stopStreaming = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    const ws = wsRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "cam_stop" }));
    }
    mediaRecorderRef.current = null;
    isStreamingRef.current = false;
    setStreamStatus("idle");
    setStatusMessage("Stream stopped.");
  }, []);

  // ── Toggle mic ────────────────────────────────────────────────────────────
  const toggleMic = useCallback(() => {
    const stream = mediaStreamRef.current;
    if (!stream) return;
    const audioTracks = stream.getAudioTracks();
    const newState = !micEnabled;
    audioTracks.forEach((t) => { t.enabled = newState; });
    setMicEnabled(newState);
  }, [micEnabled]);

  // ── Toggle video ──────────────────────────────────────────────────────────
  const toggleVideo = useCallback(() => {
    const stream = mediaStreamRef.current;
    if (!stream) return;
    const videoTracks = stream.getVideoTracks();
    const newState = !videoEnabled;
    videoTracks.forEach((t) => { t.enabled = newState; });
    setVideoEnabled(newState);
  }, [videoEnabled]);

  // ── Init ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!token) { setAuthError("Invalid camera link."); return; }
    connectWs();
    return () => {
      stopStreaming();
      wsRef.current?.close();
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // ── Chat polling ──────────────────────────────────────────────────────────
  const fetchChat = useCallback(async () => {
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
    if (!authDone) return;
    fetchChat();
    pollRef.current = setInterval(fetchChat, 7000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [authDone, fetchChat]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (authError) return <ErrorScreen message={authError} />;

  const isStreaming = streamStatus === "streaming";
  const isConnecting = streamStatus === "connecting";

  return (
    <div style={{
      minHeight: "100dvh",
      background: "#0a0a12",
      display: "flex",
      flexDirection: "column",
      fontFamily: "system-ui, -apple-system, sans-serif",
      color: "#fff",
    }}>
      {/* Header */}
      <header style={{
        padding: "12px 16px",
        borderBottom: "1px solid rgba(255,255,255,0.07)",
        background: "rgba(255,255,255,0.02)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        backdropFilter: "blur(12px)",
        position: "sticky",
        top: 0,
        zIndex: 20,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: 9,
            background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Radio size={16} color="#fff" />
          </div>
          <span style={{ fontSize: 14, fontWeight: 800 }}>BintuNet Camera</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "3px 8px", borderRadius: 999, background: wsConnected ? "rgba(16,185,129,0.15)" : "rgba(255,255,255,0.06)", border: `1px solid ${wsConnected ? "rgba(16,185,129,0.3)" : "rgba(255,255,255,0.1)"}` }}>
            {wsConnected ? <Wifi size={11} color="#10b981" /> : <WifiOff size={11} color="rgba(255,255,255,0.3)" />}
            <span style={{ fontSize: 10, fontWeight: 700, color: wsConnected ? "#10b981" : "rgba(255,255,255,0.35)" }}>
              {wsConnected ? "Connected" : "Offline"}
            </span>
          </div>
          {isStreaming && (
            <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "3px 8px", borderRadius: 999, background: "rgba(229,62,62,0.15)", border: "1px solid rgba(229,62,62,0.3)" }}>
              <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#e53e3e", animation: "cam-pulse 1s infinite" }} />
              <span style={{ fontSize: 10, fontWeight: 700, color: "#fc8181" }}>LIVE</span>
            </div>
          )}
        </div>
      </header>

      {/* Camera preview */}
      <div style={{ position: "relative", width: "100%", maxWidth: 520, margin: "0 auto", aspectRatio: "9/16", background: "#111", overflow: "hidden" }}>
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: cameraReady ? "block" : "none",
            transform: "scaleX(-1)",
          }}
        />
        {!cameraReady && (
          <div style={{
            position: "absolute", inset: 0, display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center", gap: 16,
            background: "linear-gradient(135deg, #0f0f1e, #1a1a2e)",
          }}>
            <div style={{
              width: 72, height: 72, borderRadius: 20,
              background: "rgba(99,102,241,0.12)", border: "1px solid rgba(99,102,241,0.25)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <Video size={34} color="#6366f1" />
            </div>
            <button
              onClick={startCamera}
              style={{
                padding: "12px 28px", borderRadius: 12, fontSize: 14, fontWeight: 700, cursor: "pointer",
                background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
                border: "none", color: "#fff", boxShadow: "0 4px 20px rgba(99,102,241,0.4)",
              }}
            >
              Enable Camera
            </button>
          </div>
        )}
        {/* Video disabled overlay */}
        {cameraReady && !videoEnabled && (
          <div style={{
            position: "absolute", inset: 0, background: "#111",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <VideoOff size={36} color="rgba(255,255,255,0.3)" />
          </div>
        )}
        {/* Streaming badge */}
        {isStreaming && (
          <div style={{
            position: "absolute", top: 12, left: 12,
            display: "flex", alignItems: "center", gap: 5, padding: "4px 10px",
            borderRadius: 999, background: "rgba(229,62,62,0.85)", backdropFilter: "blur(6px)",
          }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#fff", animation: "cam-pulse 0.8s infinite" }} />
            <span style={{ fontSize: 11, fontWeight: 800, color: "#fff" }}>STREAMING</span>
          </div>
        )}
      </div>

      {/* Status */}
      <div style={{ maxWidth: 520, width: "100%", margin: "0 auto", padding: "10px 16px 0" }}>
        <div style={{
          padding: "8px 12px", borderRadius: 8, fontSize: 12,
          background: isStreaming ? "rgba(16,185,129,0.07)" : isConnecting ? "rgba(251,191,36,0.07)" : "rgba(255,255,255,0.04)",
          border: `1px solid ${isStreaming ? "rgba(16,185,129,0.2)" : isConnecting ? "rgba(251,191,36,0.2)" : "rgba(255,255,255,0.08)"}`,
          color: isStreaming ? "#6ee7b7" : isConnecting ? "#fcd34d" : "rgba(255,255,255,0.5)",
        }}>
          {statusMessage}
        </div>
      </div>

      {/* Controls */}
      <div style={{ maxWidth: 520, width: "100%", margin: "0 auto", padding: "14px 16px", display: "flex", gap: 10, alignItems: "center" }}>
        {/* Mic toggle */}
        <button
          onClick={toggleMic}
          disabled={!cameraReady}
          style={{
            width: 46, height: 46, borderRadius: 12, flexShrink: 0,
            border: `1px solid ${micEnabled ? "rgba(99,102,241,0.4)" : "rgba(255,255,255,0.1)"}`,
            background: micEnabled ? "rgba(99,102,241,0.15)" : "rgba(255,255,255,0.05)",
            color: micEnabled ? "#a5b4fc" : "rgba(255,255,255,0.3)",
            cursor: cameraReady ? "pointer" : "not-allowed",
            display: "flex", alignItems: "center", justifyContent: "center",
            transition: "all 0.18s ease",
          }}
        >
          {micEnabled ? <Mic size={18} /> : <MicOff size={18} />}
        </button>

        {/* Video toggle */}
        <button
          onClick={toggleVideo}
          disabled={!cameraReady}
          style={{
            width: 46, height: 46, borderRadius: 12, flexShrink: 0,
            border: `1px solid ${videoEnabled ? "rgba(99,102,241,0.4)" : "rgba(255,255,255,0.1)"}`,
            background: videoEnabled ? "rgba(99,102,241,0.15)" : "rgba(255,255,255,0.05)",
            color: videoEnabled ? "#a5b4fc" : "rgba(255,255,255,0.3)",
            cursor: cameraReady ? "pointer" : "not-allowed",
            display: "flex", alignItems: "center", justifyContent: "center",
            transition: "all 0.18s ease",
          }}
        >
          {videoEnabled ? <Video size={18} /> : <VideoOff size={18} />}
        </button>

        {/* Start / Stop */}
        {!isStreaming ? (
          <button
            onClick={startStreaming}
            disabled={!cameraReady || !wsConnected || !authDone || isConnecting}
            style={{
              flex: 1, height: 46, borderRadius: 12, fontSize: 14, fontWeight: 700, cursor: "pointer",
              background: cameraReady && wsConnected && authDone && !isConnecting
                ? "linear-gradient(135deg, #e53e3e, #c53030)"
                : "rgba(255,255,255,0.08)",
              border: "none",
              color: cameraReady && wsConnected && authDone && !isConnecting ? "#fff" : "rgba(255,255,255,0.3)",
              boxShadow: cameraReady && wsConnected && authDone && !isConnecting ? "0 4px 16px rgba(229,62,62,0.35)" : "none",
              transition: "all 0.2s ease",
            }}
          >
            {isConnecting ? "Connecting…" : "▶ Start Streaming"}
          </button>
        ) : (
          <button
            onClick={stopStreaming}
            style={{
              flex: 1, height: 46, borderRadius: 12, fontSize: 14, fontWeight: 700, cursor: "pointer",
              background: "rgba(229,62,62,0.15)",
              border: "1px solid rgba(229,62,62,0.35)",
              color: "#fc8181",
              transition: "all 0.2s ease",
            }}
          >
            ■ Stop Streaming
          </button>
        )}
      </div>

      {/* Instructions */}
      {!isStreaming && (
        <div style={{ maxWidth: 520, width: "100%", margin: "0 auto", padding: "0 16px 16px" }}>
          <div style={{
            padding: "10px 14px", borderRadius: 10, fontSize: 11, lineHeight: 1.6,
            background: "rgba(99,102,241,0.06)", border: "1px solid rgba(99,102,241,0.15)",
            color: "rgba(255,255,255,0.4)",
          }}>
            Your browser camera and mic will be streamed directly to the live broadcast.
            The operator controls the stream destination (YouTube / Facebook) from the dashboard.
          </div>
        </div>
      )}

      {/* Chat */}
      {hasChat && (
        <div style={{ maxWidth: 520, width: "100%", margin: "0 auto", flex: 1, display: "flex", flexDirection: "column", paddingBottom: 24 }}>
          <div style={{ padding: "10px 16px 4px", fontSize: 11, color: "rgba(255,255,255,0.35)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", display: "flex", alignItems: "center", gap: 6 }}>
            <MessageSquare size={12} />
            Live Chat
          </div>
          <div style={{ flex: 1, overflowY: "auto", maxHeight: 320 }}>
            {messages.length === 0 ? (
              <div style={{ padding: "20px 16px", fontSize: 13, color: "rgba(255,255,255,0.3)", textAlign: "center" }}>
                Waiting for messages…
              </div>
            ) : (
              messages.map((msg) => <CameraChatRow key={msg.id} msg={msg} />)
            )}
            <div ref={chatEndRef} />
          </div>
        </div>
      )}

      <style>{`
        @keyframes cam-pulse { 0%,100%{opacity:1;} 50%{opacity:0.35;} }
        ::-webkit-scrollbar { width: 3px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 3px; }
      `}</style>
    </div>
  );
}

function CameraChatRow({ msg }: { msg: ChatMessage }) {
  const badgeColor = msg.isOwner ? "#f59e0b" : msg.isModerator ? "#6366f1" : msg.isMember ? "#10b981" : null;
  const nameColor = badgeColor ?? "#a78bfa";
  return (
    <div style={{ display: "flex", gap: 10, padding: "7px 16px", borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
      {msg.authorPhoto ? (
        <img src={msg.authorPhoto} alt="" style={{ width: 26, height: 26, borderRadius: "50%", flexShrink: 0, marginTop: 2, border: badgeColor ? `2px solid ${badgeColor}` : "none" }}
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
      ) : (
        <div style={{ width: 26, height: 26, borderRadius: "50%", background: "#1f2937", flexShrink: 0, marginTop: 2 }} />
      )}
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 2 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: nameColor, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 140 }}>{msg.authorName}</span>
          {badgeColor && <span style={{ fontSize: 9, background: badgeColor, color: "#fff", padding: "1px 4px", borderRadius: 3, fontWeight: 700 }}>{msg.isOwner ? "OWNER" : msg.isModerator ? "MOD" : "MBR"}</span>}
        </div>
        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.75)", lineHeight: 1.45, wordBreak: "break-word" }}>{msg.text}</div>
      </div>
    </div>
  );
}
