import { useState, useEffect, useRef } from "react";
import { Users, Eye, MessageSquare, TrendingUp, Activity } from "lucide-react";

interface StreamStats {
  subs: string | null;
  viewers: string | null;
  hasChat: boolean;
}

interface StatsPanelProps {
  streams: Array<{ id: string; status: string; tiktokUsername?: string; youtubeChannelId?: string }>;
  streamStats: Record<string, StreamStats>;
}

function parseNum(val: string | null): number {
  if (!val) return 0;
  const clean = val.replace(/,/g, "");
  if (clean.endsWith("K")) return parseFloat(clean) * 1000;
  if (clean.endsWith("M")) return parseFloat(clean) * 1000000;
  return parseInt(clean, 10) || 0;
}

function formatNum(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return n.toString();
}

function AnimatedNumber({ value, color }: { value: number; color: string }) {
  const [displayed, setDisplayed] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    if (start === end) return;
    prevRef.current = end;

    const dur = 800;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / dur, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayed(Math.round(start + (end - start) * eased));
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [value]);

  return (
    <span style={{
      fontVariantNumeric: "tabular-nums",
      color,
      fontSize: 28, fontWeight: 900,
      textShadow: `0 0 20px ${color}66`,
      transition: "color 0.3s ease",
    }}>
      {formatNum(displayed)}
    </span>
  );
}

function StatCard({
  icon, label, value, color, gradient, delta,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | null;
  color: string;
  gradient: string;
  delta?: number;
}) {
  const numVal = parseNum(value);
  const [prev, setPrev] = useState(numVal);
  const [trend, setTrend] = useState<"up" | "down" | "same">("same");

  useEffect(() => {
    if (numVal > prev) setTrend("up");
    else if (numVal < prev) setTrend("down");
    else setTrend("same");
    setPrev(numVal);
  }, [numVal]);

  return (
    <div style={{
      borderRadius: 14,
      background: `linear-gradient(135deg, ${gradient})`,
      border: "1px solid rgba(255,255,255,0.08)",
      padding: "16px 18px",
      position: "relative", overflow: "hidden",
      flex: 1, minWidth: 110,
    }}>
      <div style={{
        position: "absolute", top: -20, right: -20,
        width: 80, height: 80, borderRadius: "50%",
        background: `${color}15`,
      }} />
      <div style={{ position: "relative" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ color, display: "flex" }}>{icon}</div>
            <span style={{ fontSize: 10, color: "rgba(255,255,255,0.5)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>{label}</span>
          </div>
          {trend !== "same" && (
            <div style={{
              fontSize: 9, fontWeight: 800,
              color: trend === "up" ? "#68d391" : "#fc8181",
              background: trend === "up" ? "rgba(104,211,145,0.15)" : "rgba(252,129,129,0.15)",
              padding: "2px 6px", borderRadius: 100,
              display: "flex", alignItems: "center", gap: 2,
            }}>
              {trend === "up" ? "▲" : "▼"}
            </div>
          )}
        </div>
        {value !== null ? (
          <AnimatedNumber value={numVal} color={color} />
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: color, opacity: 0.5, animation: "pulse 1.5s infinite" }} />
            <span style={{ fontSize: 12, color: "rgba(255,255,255,0.3)" }}>Fetching…</span>
          </div>
        )}
      </div>
    </div>
  );
}

function LiveBar({ activeCount, totalSubs, totalViewers }: { activeCount: number; totalSubs: number; totalViewers: number }) {
  const [dots, setDots] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setDots((d) => (d + 1) % 4), 500);
    return () => clearInterval(t);
  }, []);

  return (
    <div style={{
      borderRadius: 12,
      background: "linear-gradient(90deg, rgba(229,62,62,0.12) 0%, rgba(102,126,234,0.08) 100%)",
      border: "1px solid rgba(229,62,62,0.25)",
      padding: "10px 16px",
      display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
        <div style={{
          width: 9, height: 9, borderRadius: "50%", background: "#e53e3e",
          boxShadow: "0 0 8px #e53e3e",
          animation: "pulse 1.2s infinite",
        }} />
        <span style={{ color: "#fff", fontWeight: 800, fontSize: 12 }}>
          {activeCount} STREAM{activeCount !== 1 ? "S" : ""} LIVE
        </span>
      </div>
      <div style={{ flex: 1, borderLeft: "1px solid rgba(255,255,255,0.1)", paddingLeft: 12, display: "flex", gap: 16 }}>
        <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 11 }}>
          <span style={{ color: "#a78bfa", fontWeight: 700 }}>{formatNum(totalSubs)}</span> subs
        </span>
        <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 11 }}>
          <span style={{ color: "#34d399", fontWeight: 700 }}>{formatNum(totalViewers)}</span> viewers
        </span>
      </div>
      <div style={{ display: "flex", gap: 2, alignItems: "center" }}>
        {[0,1,2].map((i) => (
          <div key={i} style={{
            width: 3, background: i < dots ? "#34d399" : "rgba(255,255,255,0.15)",
            borderRadius: 2, height: i === 1 ? 12 : 8,
            transition: "background 0.2s ease",
          }} />
        ))}
      </div>
    </div>
  );
}

function SubChart({ history }: { history: number[] }) {
  if (history.length < 2) return null;
  const max = Math.max(...history);
  const min = Math.min(...history);
  const range = max - min || 1;
  const w = 200;
  const h = 40;
  const pts = history.map((v, i) => {
    const x = (i / (history.length - 1)) * w;
    const y = h - ((v - min) / range) * (h - 8) - 4;
    return `${x},${y}`;
  }).join(" ");

  return (
    <div style={{ borderRadius: 10, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", padding: "10px 14px" }}>
      <div style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
        <TrendingUp size={10} style={{ color: "#a78bfa" }} />
        Subscriber Trend
      </div>
      <svg width="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ overflow: "visible" }}>
        <defs>
          <linearGradient id="chart-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#a78bfa" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polyline
          points={pts}
          fill="none"
          stroke="#a78bfa"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function StatsPanel({ streams, streamStats }: StatsPanelProps) {
  const [subHistory, setSubHistory] = useState<number[]>([]);
  const activeStreams = streams.filter((s) => s.status === "streaming");

  const totalSubs = activeStreams.reduce((acc, s) => acc + parseNum(streamStats[s.id]?.subs ?? null), 0);
  const totalViewers = activeStreams.reduce((acc, s) => acc + parseNum(streamStats[s.id]?.viewers ?? null), 0);
  const totalChatStreams = activeStreams.filter((s) => streamStats[s.id]?.hasChat).length;

  useEffect(() => {
    if (totalSubs > 0) {
      setSubHistory((h) => [...h.slice(-19), totalSubs]);
    }
  }, [totalSubs]);

  if (activeStreams.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: "40px 0" }}>
        <Activity size={32} style={{ color: "rgba(255,255,255,0.15)", margin: "0 auto 12px" }} />
        <div style={{ color: "rgba(255,255,255,0.3)", fontSize: 13 }}>Stats appear when a stream is live</div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <LiveBar activeCount={activeStreams.length} totalSubs={totalSubs} totalViewers={totalViewers} />

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <StatCard
          icon={<Users size={14} />}
          label="Subscribers"
          value={totalSubs > 0 ? totalSubs.toString() : null}
          color="#a78bfa"
          gradient="rgba(167,139,250,0.08), rgba(167,139,250,0.03)"
        />
        <StatCard
          icon={<Eye size={14} />}
          label="Viewers"
          value={totalViewers > 0 ? totalViewers.toString() : null}
          color="#34d399"
          gradient="rgba(52,211,153,0.08), rgba(52,211,153,0.03)"
        />
        <StatCard
          icon={<MessageSquare size={14} />}
          label="Chat Active"
          value={totalChatStreams > 0 ? totalChatStreams.toString() : null}
          color="#60a5fa"
          gradient="rgba(96,165,250,0.08), rgba(96,165,250,0.03)"
        />
      </div>

      {subHistory.length >= 2 && <SubChart history={subHistory} />}

      {activeStreams.length > 1 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 2 }}>Per Stream</div>
          {activeStreams.map((s) => {
            const st = streamStats[s.id];
            return (
              <div key={s.id} style={{
                display: "flex", alignItems: "center", gap: 12,
                padding: "8px 12px", borderRadius: 8,
                background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)",
              }}>
                <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#e53e3e", animation: "pulse 1.2s infinite", flexShrink: 0 }} />
                <div style={{ flex: 1, fontSize: 11, color: "rgba(255,255,255,0.7)", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {s.tiktokUsername ? `@${s.tiktokUsername}` : s.youtubeChannelId ? "YouTube" : "Camera"}
                </div>
                <div style={{ display: "flex", gap: 12 }}>
                  <span style={{ fontSize: 11, color: "#a78bfa", fontVariantNumeric: "tabular-nums" }}>
                    {st?.subs ?? "—"} subs
                  </span>
                  <span style={{ fontSize: 11, color: "#34d399", fontVariantNumeric: "tabular-nums" }}>
                    {st?.viewers ?? "—"} viewers
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <style>{`@keyframes pulse { 0%,100%{opacity:1;} 50%{opacity:0.3;} }`}</style>
    </div>
  );
}
