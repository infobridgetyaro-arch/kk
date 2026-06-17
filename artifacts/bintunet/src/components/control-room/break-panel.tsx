import { useState, useEffect, useRef } from "react";
import { Play, Square, Coffee } from "lucide-react";

const STYLE_NAMES = ["Countdown", "Wave", "Glass", "Neon", "Minimal"] as const;
type BreakStyle = typeof STYLE_NAMES[number];

function useCountdown(active: boolean, initialSeconds: number) {
  const [secs, setSecs] = useState(initialSeconds);
  const ref = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (active) {
      setSecs(initialSeconds);
      ref.current = setInterval(() => setSecs((v) => (v > 0 ? v - 1 : 0)), 1000);
    } else {
      if (ref.current) clearInterval(ref.current);
      setSecs(initialSeconds);
    }
    return () => { if (ref.current) clearInterval(ref.current); };
  }, [active, initialSeconds]);

  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return { secs, display: `${m}:${s.toString().padStart(2, "0")}`, done: secs === 0 };
}

function CountdownBreak({ text, active, duration }: { text: string; active: boolean; duration: number }) {
  const { display, done } = useCountdown(active, duration);

  return (
    <div style={{
      borderRadius: 16, padding: "28px 20px", textAlign: "center",
      background: "linear-gradient(135deg, #1a1a2e 0%, #0f3460 100%)",
      border: `2px solid ${active ? "rgba(102,126,234,0.5)" : "rgba(255,255,255,0.08)"}`,
      position: "relative", overflow: "hidden",
      transition: "border-color 0.3s ease",
    }}>
      {active && (
        <div style={{
          position: "absolute", inset: 0,
          background: "radial-gradient(ellipse at 50% 100%, rgba(102,126,234,0.2) 0%, transparent 70%)",
        }} />
      )}
      <div style={{ position: "relative" }}>
        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", letterSpacing: "0.15em", textTransform: "uppercase", marginBottom: 8 }}>
          ☕ Taking a Break
        </div>
        <div style={{
          fontSize: 52, fontWeight: 900, fontVariantNumeric: "tabular-nums",
          color: done ? "#fc8181" : "#fff",
          animation: active && !done ? "countdown-tick 1s ease-in-out infinite alternate" : "none",
          marginBottom: 8,
          textShadow: active ? "0 0 40px rgba(102,126,234,0.6)" : "none",
        }}>
          {active ? display : "5:00"}
        </div>
        <div style={{ color: "rgba(255,255,255,0.6)", fontSize: 13, fontWeight: 600 }}>
          {done ? "We're back! 🎉" : (active ? text : "Back soon…")}
        </div>
        {active && !done && (
          <div style={{ marginTop: 12, background: "rgba(255,255,255,0.08)", borderRadius: 100, height: 4, overflow: "hidden" }}>
            <div style={{
              height: "100%", borderRadius: 100,
              background: "linear-gradient(90deg, #667eea, #a78bfa)",
              width: `${((duration - (active ? 0 : duration)) / duration) * 100}%`,
              transition: "width 1s linear",
            }} />
          </div>
        )}
      </div>
      <style>{`@keyframes countdown-tick { from{transform:scale(1);} to{transform:scale(1.03);} }`}</style>
    </div>
  );
}

function WaveBreak({ text, active }: { text: string; active: boolean }) {
  return (
    <div style={{
      borderRadius: 16, overflow: "hidden",
      background: "linear-gradient(180deg, #0f2027, #203a43, #2c5364)",
      border: "1px solid rgba(255,255,255,0.08)",
      position: "relative", minHeight: 120,
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      padding: 24,
    }}>
      {active && (
        <>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{
              position: "absolute", bottom: -20, left: "-10%", right: "-10%",
              height: 60, borderRadius: "50%",
              background: `rgba(44,83,100,${0.6 - i * 0.15})`,
              animation: `wave ${2 + i * 0.5}s ease-in-out infinite`,
              animationDelay: `${i * 0.3}s`,
            }} />
          ))}
        </>
      )}
      <div style={{ position: "relative", textAlign: "center" }}>
        <div style={{ fontSize: 28, marginBottom: 6 }}>🌊</div>
        <div style={{ color: "#fff", fontSize: 16, fontWeight: 800, opacity: active ? 1 : 0.3, transition: "opacity 0.4s" }}>
          {active ? text : "Be right back…"}
        </div>
        <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 11, marginTop: 4 }}>
          {active ? "Streaming resumes shortly" : "Preview"}
        </div>
      </div>
      <style>{`
        @keyframes wave {
          0%,100% { transform: translateY(0) scaleX(1); }
          50% { transform: translateY(-12px) scaleX(1.05); }
        }
      `}</style>
    </div>
  );
}

function GlassBreak({ text, active }: { text: string; active: boolean }) {
  return (
    <div style={{
      borderRadius: 16,
      background: "linear-gradient(135deg, #4158d0 0%, #c850c0 46%, #ffcc70 100%)",
      padding: 3,
      opacity: active ? 1 : 0.35,
      transition: "opacity 0.4s ease",
    }}>
      <div style={{
        borderRadius: 14,
        background: "rgba(10,10,20,0.7)",
        backdropFilter: "blur(24px)",
        padding: "24px 28px",
        textAlign: "center",
        position: "relative", overflow: "hidden",
      }}>
        <div style={{
          position: "absolute", top: -30, right: -30,
          width: 120, height: 120, borderRadius: "50%",
          background: "rgba(192,80,192,0.2)",
          animation: active ? "glass-orb 4s ease-in-out infinite" : "none",
        }} />
        <div style={{ position: "relative" }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>☕</div>
          <div style={{ color: "#fff", fontSize: 16, fontWeight: 800, marginBottom: 4 }}>
            {active ? text : "Taking a short break"}
          </div>
          <div style={{
            display: "inline-block", padding: "3px 12px", borderRadius: 100,
            background: "rgba(255,255,255,0.15)", backdropFilter: "blur(8px)",
            color: "rgba(255,255,255,0.7)", fontSize: 11,
          }}>
            Back in a moment
          </div>
        </div>
      </div>
      <style>{`@keyframes glass-orb { 0%,100%{transform:translate(0,0);} 50%{transform:translate(-10px,10px);} }`}</style>
    </div>
  );
}

function NeonBreak({ text, active }: { text: string; active: boolean }) {
  return (
    <div style={{
      borderRadius: 16,
      background: "#050510",
      border: `2px solid ${active ? "#00fff0" : "rgba(255,255,255,0.06)"}`,
      padding: "24px 20px", textAlign: "center",
      boxShadow: active ? "0 0 30px rgba(0,255,240,0.2), inset 0 0 30px rgba(0,255,240,0.05)" : "none",
      transition: "all 0.5s ease",
      position: "relative", overflow: "hidden",
    }}>
      {active && (
        <div style={{
          position: "absolute", inset: 0,
          background: "radial-gradient(ellipse at 50% 50%, rgba(0,255,240,0.07) 0%, transparent 70%)",
          animation: "neon-pulse 2s ease-in-out infinite",
        }} />
      )}
      <div style={{ position: "relative" }}>
        <div style={{
          fontSize: 20, fontWeight: 900, letterSpacing: "0.12em", textTransform: "uppercase",
          color: active ? "#00fff0" : "rgba(0,255,240,0.3)",
          textShadow: active ? "0 0 10px #00fff0, 0 0 30px #00fff0, 0 0 60px rgba(0,255,240,0.5)" : "none",
          animation: active ? "neon-flicker 3s linear infinite" : "none",
          marginBottom: 8,
          transition: "all 0.5s ease",
        }}>
          {active ? text : "BRB — BACK SOON"}
        </div>
        <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 10 }}>
          {[0,1,2,3,4].map((i) => (
            <div key={i} style={{
              width: 6, height: 6, borderRadius: "50%",
              background: "#00fff0",
              boxShadow: active ? "0 0 8px #00fff0" : "none",
              opacity: active ? 1 : 0.2,
              animation: active ? `dot-bounce 1.2s ease-in-out ${i * 0.12}s infinite` : "none",
            }} />
          ))}
        </div>
      </div>
      <style>{`
        @keyframes neon-flicker { 0%,19%,21%,23%,25%,54%,56%,100% { opacity:1; } 20%,24%,55% { opacity:0.6; } }
        @keyframes neon-pulse { 0%,100%{opacity:0.5;} 50%{opacity:1;} }
        @keyframes dot-bounce { 0%,80%,100%{transform:scale(0.8);opacity:0.4;} 40%{transform:scale(1.2);opacity:1;} }
      `}</style>
    </div>
  );
}

function MinimalBreak({ text, active }: { text: string; active: boolean }) {
  return (
    <div style={{
      borderRadius: 12,
      background: "linear-gradient(135deg, #1a1a2e, #16213e)",
      border: "1px solid rgba(255,255,255,0.07)",
      padding: "20px 24px",
      display: "flex", alignItems: "center", gap: 16,
      opacity: active ? 1 : 0.35,
      transform: active ? "scale(1)" : "scale(0.98)",
      transition: "all 0.4s ease",
    }}>
      <div style={{
        width: 44, height: 44, borderRadius: 12, flexShrink: 0,
        background: "rgba(255,255,255,0.07)",
        display: "flex", alignItems: "center", justifyContent: "center",
        animation: active ? "minimal-spin 6s linear infinite" : "none",
        border: "1px solid rgba(255,255,255,0.1)",
      }}>
        <Coffee size={20} style={{ color: "rgba(255,255,255,0.7)" }} />
      </div>
      <div>
        <div style={{ color: "#fff", fontSize: 14, fontWeight: 700, marginBottom: 2 }}>
          {active ? text : "Taking a short break"}
        </div>
        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
          {[0,1,2].map((i) => (
            <div key={i} style={{
              width: 5, height: 5, borderRadius: "50%",
              background: "rgba(255,255,255,0.4)",
              animation: active ? `dot-bounce 1.2s ease-in-out ${i * 0.2}s infinite` : "none",
            }} />
          ))}
          <span style={{ color: "rgba(255,255,255,0.4)", fontSize: 11, marginLeft: 4 }}>
            {active ? "Back soon" : "Preview"}
          </span>
        </div>
      </div>
      <style>{`
        @keyframes minimal-spin { from{transform:rotate(0deg);} to{transform:rotate(360deg);} }
        @keyframes dot-bounce { 0%,80%,100%{transform:translateY(0);opacity:0.4;} 40%{transform:translateY(-4px);opacity:1;} }
      `}</style>
    </div>
  );
}

export function BreakPanel({ activeStreamCount }: { activeStreamCount: number }) {
  const [styleIdx, setStyleIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [breakText, setBreakText] = useState("Be right back — taking a short break!");
  const [duration, setDuration] = useState(300);

  const currentStyle = STYLE_NAMES[styleIdx];

  const renderPreview = () => {
    switch (currentStyle) {
      case "Countdown": return <CountdownBreak text={breakText} active={playing} duration={duration} />;
      case "Wave": return <WaveBreak text={breakText} active={playing} />;
      case "Glass": return <GlassBreak text={breakText} active={playing} />;
      case "Neon": return <NeonBreak text={breakText} active={playing} />;
      case "Minimal": return <MinimalBreak text={breakText} active={playing} />;
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {STYLE_NAMES.map((name, i) => (
            <button
              key={name}
              onClick={() => { setStyleIdx(i); setPlaying(false); }}
              style={{
                padding: "4px 12px", borderRadius: 20,
                border: `1px solid ${styleIdx === i ? "#f59e0b" : "rgba(255,255,255,0.12)"}`,
                background: styleIdx === i ? "rgba(245,158,11,0.15)" : "transparent",
                color: styleIdx === i ? "#fcd34d" : "rgba(255,255,255,0.5)",
                fontSize: 11, fontWeight: 600, cursor: "pointer", transition: "all 0.2s ease",
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          onClick={() => setPlaying((v) => !v)}
          style={{
            display: "flex", alignItems: "center", gap: 6,
            padding: "5px 14px", borderRadius: 8,
            border: `1px solid ${playing ? "#e53e3e" : "#f59e0b"}`,
            background: playing ? "rgba(229,62,62,0.15)" : "rgba(245,158,11,0.15)",
            color: playing ? "#fc8181" : "#fcd34d",
            fontSize: 11, fontWeight: 700, cursor: "pointer", transition: "all 0.2s ease",
          }}
        >
          {playing ? <><Square size={11} /> End Break</> : <><Play size={11} /> Start Break</>}
        </button>
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        <input
          value={breakText}
          onChange={(e) => setBreakText(e.target.value)}
          placeholder="Break message..."
          style={{
            flex: 1, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)",
            borderRadius: 8, padding: "7px 12px", color: "#fff", fontSize: 12, outline: "none",
          }}
        />
        {currentStyle === "Countdown" && (
          <select
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            style={{
              background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: 8, padding: "7px 12px", color: "#fff", fontSize: 12, outline: "none",
              cursor: "pointer",
            }}
          >
            <option value={60} style={{ background: "#1a1a2e" }}>1 min</option>
            <option value={120} style={{ background: "#1a1a2e" }}>2 min</option>
            <option value={300} style={{ background: "#1a1a2e" }}>5 min</option>
            <option value={600} style={{ background: "#1a1a2e" }}>10 min</option>
            <option value={900} style={{ background: "#1a1a2e" }}>15 min</option>
          </select>
        )}
      </div>

      <div>{renderPreview()}</div>

      {playing && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", borderRadius: 8, background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.25)" }}>
          <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#fcd34d", animation: "pulse 1.2s infinite" }} />
          <span style={{ color: "#fcd34d", fontSize: 11, fontWeight: 600 }}>
            Break screen is ACTIVE on {activeStreamCount} stream{activeStreamCount !== 1 ? "s" : ""}
          </span>
          <style>{`@keyframes pulse { 0%,100%{opacity:1;} 50%{opacity:0.3;} }`}</style>
        </div>
      )}
    </div>
  );
}
