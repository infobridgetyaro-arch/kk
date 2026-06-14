import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { QRCodeSVG } from "qrcode.react";
import {
  ChevronDown, ChevronUp, Radio, Signal, Youtube,
  QrCode, Users, Check, AtSign, MessageSquare, Layers,
  TrendingUp, Megaphone, MonitorPlay, Eye, EyeOff,
  Plus, Trash2, Settings2, Activity, BarChart2,
  Scissors, Clock, RefreshCw, Image, Upload,
  AlertCircle, Film, Star, Save,
  LayoutGrid, Tv, ChevronRight, X,
} from "lucide-react";
import { SiTiktok } from "react-icons/si";
import type { StreamConfig } from "@/types/schema";
import { useWebSocket } from "@/hooks/use-websocket";

// ═══════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════

type OverlayDraft = {
  overlayEnabled: boolean;
  overlayLogoPath: string;
  overlayLogoPosition: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  overlayLogoScale: number;
  overlayLogoAnimation: "none" | "pulse" | "breathe" | "fade-in" | "flash";
  overlayChannelName: string;
  overlayHeadline: string;
  overlayTickerText: string;
  overlayBannerColor: string;
  overlayTickerColor: string;
  overlayTickerSpeed: number;
  overlayLiveCount: boolean;
  youtubeChannelId: string;
  overlayQrEnabled: boolean;
  overlayQrUrl: string;
  overlayQrLabel: string;
  overlayQrPosition: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  overlayQrSize: "small" | "medium" | "large";
  overlaySocialEnabled: boolean;
  overlaySocialHandle: string;
  lowerThirdStyle: "none" | "l-cut" | "breaking-news" | "ticker-name" | "side-strip";
  lowerThirdName: string;
  lowerThirdTitle: string;
  lowerThirdAccentColor: string;
  lowerThirdAnimation: "none" | "slide-wipe" | "scale-up" | "fade" | "drop-in";
  tickerStyle: "crawl" | "flipper" | "flash-alert";
  messageEnabled: boolean;
  messageText: string;
  messageStyle: "news-classic" | "breaking-alert" | "minimal-clean" | "cinema" | "social-card" | "broadcast-official" | "pill" | "watermark";
  messagePosition: "top-left" | "top-right" | "center" | "bottom-left" | "bottom-right" | "bottom-center";
  subBoxEnabled: boolean;
  subBoxStyle: "minimal" | "card" | "broadcast" | "flip-counter" | "whatsapp" | "recent-activity" | "neon-glow" | "glass-card" | "scoreboard" | "pill-badge";
  subBoxPosition: "top-left" | "top-right" | "center-left" | "center-right" | "bottom-left" | "bottom-right";
  subBoxShowViewers: boolean;
  subBoxAnimStyle: "none" | "count-up" | "pulse-glow" | "slide-in" | "celebrate";
  chatEnabled: boolean;
  chatPosition: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  chatStyle: "bubble" | "list";
  chatMaxMessages: number;
  viewerLayout: "standard" | "pip-br" | "pip-bl" | "pip-tr" | "split-v" | "split-h" | "cinema" | "fullscreen" | "l-shape";
  viewerScreenScale: number;
  viewerScreenX: number;
  viewerScreenY: number;
  adEnabled: boolean;
  adStyle: "sponsor-banner" | "lower-ad" | "corner-bug" | "countdown-card" | "product-card" | "ribbon";
  adText: string;
  adSubText: string;
  adBgColor: string;
  adAccentColor: string;
  adPosition: "top-left" | "top-right" | "center" | "bottom-left" | "bottom-right" | "bottom-center";
  adCtaLabel: string;
  adCountdown: number;
  overlayLayout: "classic" | "bintunet-live";
};

type Scene = {
  id: string;
  name: string;
  overlayConfig: Partial<OverlayDraft>;
  createdAt: number;
};

// ═══════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════

const STRUCTURAL_FIELDS = new Set([
  "overlayEnabled", "overlayLogoPath", "overlayLogoPosition", "overlayLogoScale",
  "overlayLogoAnimation", "overlayBannerColor", "overlayTickerColor", "overlayTickerSpeed",
  "overlayLiveCount", "overlayQrEnabled", "overlayQrUrl", "overlayQrLabel",
  "overlaySocialEnabled", "overlaySocialHandle", "overlayQrPosition", "overlayQrSize",
  "lowerThirdStyle", "lowerThirdAccentColor", "lowerThirdAnimation", "tickerStyle",
  "messageEnabled", "messageStyle", "messagePosition",
  "subBoxEnabled", "subBoxStyle", "subBoxPosition", "subBoxShowViewers", "subBoxAnimStyle",
  "chatEnabled", "chatPosition", "chatStyle", "chatMaxMessages",
  "viewerLayout", "viewerScreenScale", "viewerScreenX", "viewerScreenY",
  "adEnabled", "adStyle", "adBgColor", "adAccentColor", "adPosition", "adCountdown",
  "overlayLayout",
]);

const WIDGET_LAYERS = [
  { id: "lower-third", label: "Lower Third",    icon: Film,          color: "#a78bfa", enabledKey: null as null | keyof OverlayDraft },
  { id: "ticker",      label: "News Ticker",    icon: TrendingUp,    color: "#60a5fa", enabledKey: null as null | keyof OverlayDraft },
  { id: "message",     label: "Message Box",    icon: MessageSquare, color: "#34d399", enabledKey: "messageEnabled" as keyof OverlayDraft },
  { id: "sub-box",     label: "Subscriber Box", icon: Users,         color: "#34d399", enabledKey: "subBoxEnabled" as keyof OverlayDraft },
  { id: "chat",        label: "Live Chat",      icon: MessageSquare, color: "#60a5fa", enabledKey: "chatEnabled" as keyof OverlayDraft },
  { id: "ads",         label: "Sponsor Ad",     icon: Megaphone,     color: "#f97316", enabledKey: "adEnabled" as keyof OverlayDraft },
  { id: "qr-code",     label: "QR Code",        icon: QrCode,        color: "#f472b6", enabledKey: "overlayQrEnabled" as keyof OverlayDraft },
  { id: "social",      label: "Social Handle",  icon: AtSign,        color: "#f472b6", enabledKey: "overlaySocialEnabled" as keyof OverlayDraft },
  { id: "logo",        label: "Channel Logo",   icon: Image,         color: "#fbbf24", enabledKey: null as null | keyof OverlayDraft },
];

const CTRL_TABS = [
  { id: "preset",  label: "🔴 Preset" },
  { id: "overlay", label: "Overlay"  },
  { id: "brand",   label: "Brand"    },
  { id: "subs",    label: "Subs"     },
  { id: "ads",     label: "Ads"      },
] as const;

type TabId = typeof CTRL_TABS[number]["id"];

// ═══════════════════════════════════════════════════════════════════
// UTILS
// ═══════════════════════════════════════════════════════════════════

function buildDraft(s: StreamConfig): OverlayDraft {
  return {
    overlayEnabled:        s.overlayEnabled        ?? true,
    overlayLogoPath:       s.overlayLogoPath        ?? "",
    overlayLogoPosition:   s.overlayLogoPosition    ?? "top-right",
    overlayLogoScale:      s.overlayLogoScale       ?? 1,
    overlayLogoAnimation:  s.overlayLogoAnimation   ?? "none",
    overlayChannelName:    s.overlayChannelName     ?? "",
    overlayHeadline:       s.overlayHeadline        ?? "",
    overlayTickerText:     s.overlayTickerText      ?? "",
    overlayBannerColor:    s.overlayBannerColor     ?? "#0f172a",
    overlayTickerColor:    s.overlayTickerColor     ?? "#38bdf8",
    overlayTickerSpeed:    s.overlayTickerSpeed     ?? 80,
    overlayLiveCount:      s.overlayLiveCount       ?? false,
    youtubeChannelId:      s.youtubeChannelId       ?? "",
    overlayQrEnabled:      s.overlayQrEnabled       ?? false,
    overlayQrUrl:          s.overlayQrUrl           ?? "",
    overlayQrLabel:        s.overlayQrLabel         ?? "Scan to watch",
    overlayQrPosition:     s.overlayQrPosition      ?? "bottom-right",
    overlayQrSize:         s.overlayQrSize          ?? "medium",
    overlaySocialEnabled:  s.overlaySocialEnabled   ?? false,
    overlaySocialHandle:   s.overlaySocialHandle    ?? "",
    lowerThirdStyle:       s.lowerThirdStyle        ?? "none",
    lowerThirdName:        s.lowerThirdName         ?? "",
    lowerThirdTitle:       s.lowerThirdTitle        ?? "",
    lowerThirdAccentColor: s.lowerThirdAccentColor  ?? "#38bdf8",
    lowerThirdAnimation:   s.lowerThirdAnimation    ?? "none",
    tickerStyle:           s.tickerStyle            ?? "crawl",
    messageEnabled:        s.messageEnabled         ?? false,
    messageText:           s.messageText            ?? "",
    messageStyle:          s.messageStyle           ?? "news-classic",
    messagePosition:       s.messagePosition        ?? "bottom-center",
    subBoxEnabled:         s.subBoxEnabled          ?? false,
    subBoxStyle:           s.subBoxStyle            ?? "card",
    subBoxPosition:        s.subBoxPosition         ?? "top-right",
    subBoxShowViewers:     s.subBoxShowViewers      ?? false,
    subBoxAnimStyle:       s.subBoxAnimStyle        ?? "none",
    chatEnabled:           s.chatEnabled            ?? false,
    chatPosition:          s.chatPosition           ?? "bottom-left",
    chatStyle:             s.chatStyle              ?? "bubble",
    chatMaxMessages:       s.chatMaxMessages        ?? 5,
    viewerLayout:          s.viewerLayout           ?? "standard",
    viewerScreenScale:     s.viewerScreenScale      ?? 1,
    viewerScreenX:         s.viewerScreenX          ?? 0,
    viewerScreenY:         s.viewerScreenY          ?? 0,
    adEnabled:             s.adEnabled              ?? false,
    adStyle:               s.adStyle                ?? "sponsor-banner",
    adText:                s.adText                 ?? "",
    adSubText:             s.adSubText              ?? "",
    adBgColor:             s.adBgColor              ?? "#0f172a",
    adAccentColor:         s.adAccentColor          ?? "#38bdf8",
    adPosition:            s.adPosition             ?? "bottom-center",
    adCtaLabel:            s.adCtaLabel             ?? "",
    adCountdown:           s.adCountdown            ?? 0,
    overlayLayout:         (s as any).overlayLayout  ?? "classic",
  };
}

function hasDraftChanges(draft: OverlayDraft, stream: StreamConfig): boolean {
  return Object.keys(draft).some((k) => (draft as any)[k] !== (stream as any)[k]);
}

function hasStructuralChanges(draft: OverlayDraft, stream: StreamConfig): boolean {
  return Object.keys(draft).some(
    (k) => STRUCTURAL_FIELDS.has(k) && (draft as any)[k] !== (stream as any)[k]
  );
}

// ═══════════════════════════════════════════════════════════════════
// UI ATOMS
// ═══════════════════════════════════════════════════════════════════

function OnAirDot() {
  return (
    <span className="relative flex items-center gap-1.5">
      <span className="relative flex size-2.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
        <span className="relative inline-flex size-2.5 rounded-full bg-red-500" />
      </span>
      <span className="text-xs font-bold tracking-widest text-red-400 uppercase">On Air</span>
    </span>
  );
}

function EqBars({ active }: { active: boolean }) {
  return (
    <span className="flex items-end gap-0.5 h-4">
      {[3, 5, 2, 6, 4].map((h, i) => (
        <span
          key={i}
          style={{ height: active ? `${h * 2}px` : "4px", transitionDelay: `${i * 60}ms` }}
          className="w-1 rounded-sm bg-sky-400 transition-all duration-300"
        />
      ))}
    </span>
  );
}

function HealthBar({ level }: { level: number }) {
  return (
    <span className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={`w-1 rounded-sm ${
            i <= level
              ? level >= 4 ? "bg-green-400" : level >= 2 ? "bg-amber-400" : "bg-red-400"
              : "bg-slate-700"
          }`}
          style={{ height: `${4 + i * 2}px` }}
        />
      ))}
    </span>
  );
}

// ═══════════════════════════════════════════════════════════════════
// OVERLAY MONITOR — 16:9 canvas rendering draft or program state
// ═══════════════════════════════════════════════════════════════════

function OverlayMonitor({
  config, label, mode, streamStatus,
}: {
  config: OverlayDraft;
  label: string;
  mode: "preview" | "program";
  streamStatus?: string;
}) {
  const isLive   = streamStatus === "streaming";
  const accent   = config.lowerThirdAccentColor || "#38bdf8";
  const banner   = config.overlayBannerColor    || "#0f172a";
  const ticker   = config.overlayTickerColor    || "#38bdf8";
  const hasLT    = config.lowerThirdStyle && config.lowerThirdStyle !== "none";
  const hasTicker = !!config.overlayTickerText;

  const pos = (p: string, classes: Record<string, string>) => classes[p] ?? "top-2 left-2";

  return (
    <div className="flex flex-col gap-1">
      {/* Label bar */}
      <div className={`flex items-center justify-between px-2 py-1 rounded-t text-xs font-bold tracking-widest uppercase ${
        mode === "program"
          ? "bg-red-950/60 text-red-300 border border-red-800/40"
          : "bg-slate-900 text-slate-400 border border-slate-700"
      }`}>
        <span>{label}</span>
        {mode === "program" && isLive && <OnAirDot />}
        {mode === "preview" && <span className="text-sky-500 text-[10px]">DRAFT</span>}
      </div>

      {/* Canvas */}
      <div
        className={`relative w-full overflow-hidden rounded-b border ${
          mode === "program" ? "border-red-800/50" : "border-slate-700"
        }`}
        style={{ aspectRatio: "16/9" }}
      >
        {/* Video background simulation */}
        {mode === "program" && isLive ? (
          /* Program live: darker cinematic gradient with subtle noise */
          <div className="absolute inset-0" style={{
            background: "linear-gradient(160deg,#05090f 0%,#0a1520 40%,#060b10 70%,#030608 100%)",
          }}>
            {/* Scanline effect */}
            <div className="absolute inset-0 pointer-events-none" style={{
              backgroundImage: "repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(0,0,0,0.08) 2px,rgba(0,0,0,0.08) 4px)",
            }} />
            {/* Center vignette */}
            <div className="absolute inset-0 pointer-events-none" style={{
              background: "radial-gradient(ellipse at 50% 50%,transparent 40%,rgba(0,0,0,0.55) 100%)",
            }} />
            {/* Camera on indicator */}
            <div className="absolute top-2 left-2 flex items-center gap-1 bg-black/50 px-1.5 py-0.5 rounded text-[7px] font-bold uppercase tracking-wider text-red-400">
              <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
              REC
            </div>
          </div>
        ) : mode === "preview" ? (
          /* Preview: blue-tinted draft canvas */
          <div className="absolute inset-0" style={{
            background: "linear-gradient(145deg,#050d1c 0%,#0a1830 55%,#060c18 100%)",
          }}>
            <div className="absolute inset-0 pointer-events-none" style={{
              backgroundImage: "repeating-linear-gradient(0deg,transparent,transparent 3px,rgba(56,189,248,0.015) 3px,rgba(56,189,248,0.015) 6px)",
            }} />
          </div>
        ) : (
          /* Offline */
          <div className="absolute inset-0" style={{ background: "#030609" }}>
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-slate-800">
              <Tv className="w-6 h-6" />
              <span className="text-[9px] uppercase tracking-[0.2em] font-semibold">No Signal</span>
            </div>
          </div>
        )}

        {/* Safe-zone guides (preview only) */}
        {mode === "preview" && (
          <>
            <div className="absolute inset-[5%] border border-dashed border-sky-800/25 rounded pointer-events-none" />
            <div className="absolute inset-[10%] border border-dashed border-sky-900/15 rounded pointer-events-none" />
            <div className="absolute top-1.5 right-1.5 text-[6px] text-sky-900/60 uppercase tracking-widest font-bold">Action Safe</div>
          </>
        )}

        {/* "Live Feed" watermark for program when live */}
        {mode === "program" && isLive && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="text-center opacity-10">
              <MonitorPlay className="w-8 h-8 mx-auto mb-1 text-white" />
              <span className="text-[8px] uppercase tracking-[0.3em] text-white font-bold">Live Feed</span>
            </div>
          </div>
        )}

        {/* Preview draft watermark */}
        {mode === "preview" && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="text-center opacity-8">
              <MonitorPlay className="w-8 h-8 mx-auto mb-1 text-sky-700" />
              <span className="text-[8px] uppercase tracking-[0.3em] text-sky-800 font-bold">Preview</span>
            </div>
          </div>
        )}

        {/* ── BintuNet Live layout overlay ── */}
        {config.overlayLayout === "bintunet-live" ? (
          <>
            {/* Top-left: LIVE + viewers */}
            <div className="absolute flex items-center gap-[1%] z-10" style={{ top: "4%", left: "2%" }}>
              <div className="flex items-center gap-[2px] bg-red-600 rounded-[1px] px-[4px] py-[1px]">
                <div className="w-[3px] h-[3px] rounded-full bg-white" />
                <span className="text-white font-black" style={{ fontSize: "4.5px" }}>LIVE</span>
              </div>
              <div className="flex items-center gap-[2px] bg-black/50 rounded-[1px] px-[4px] py-[1px]">
                <svg viewBox="0 0 16 11" style={{ width: 8, height: 6 }} className="fill-white/80"><ellipse cx="8" cy="5.5" rx="7" ry="5"/><ellipse cx="8" cy="5.5" rx="2.5" ry="2.5" className="fill-gray-900"/></svg>
                <span className="text-white font-bold" style={{ fontSize: "4.5px" }}>4.8K</span>
              </div>
            </div>
            {/* Top-right: Blue B + channel name */}
            <div className="absolute flex items-center gap-[3px] z-10" style={{ top: "4%", right: "2%" }}>
              <div className="bg-blue-600 rounded-[1px] flex items-center justify-center" style={{ width: 13, height: 13 }}>
                <span className="text-white font-black" style={{ fontSize: 8 }}>B</span>
              </div>
              <span className="text-white font-black drop-shadow" style={{ fontSize: "4.5px", letterSpacing: "0.08em" }}>{config.overlayChannelName || "BINTUNET"}</span>
            </div>
            {/* Left column: 5 chat cards */}
            <div className="absolute flex flex-col z-10" style={{ top: "13%", left: "2%", width: "32%", gap: "1.5%" }}>
              {[
                { n: "Shally Johnson", m: "Your stream is fantastic! 🔥", p: "yt",  av: "#4A90D9" },
                { n: "David Lee",      m: "Keep up the good work! 👏",   p: "fb",  av: "#17A589" },
                { n: "Martha Higareda",m: "Am crazy about your designs", p: "tt",  av: "#8E44AD" },
                { n: "James Carter",   m: "This is so helpful 👍",       p: "yt",  av: "#E67E22" },
                { n: "Emily Watson",   m: "Love your content ❤️",        p: "fb",  av: "#E91E8C" },
              ].map((c, i) => (
                <div key={i} className="bg-white/95 rounded-[1px] flex items-center shadow-sm overflow-hidden" style={{ padding: "1.5px 2px", gap: 2 }}>
                  <div className="rounded-full shrink-0" style={{ width: 9, height: 9, background: c.av }} />
                  <div className="rounded-full shrink-0" style={{ width: 4, height: 4, background: c.p === "yt" ? "#FF0000" : c.p === "fb" ? "#1877F2" : "#010101" }} />
                  <div className="flex flex-col overflow-hidden flex-1" style={{ gap: 1 }}>
                    <span className="font-bold text-gray-800 truncate" style={{ fontSize: "3.2px" }}>{c.n}</span>
                    <span className="text-gray-600 truncate" style={{ fontSize: "2.8px" }}>{c.m}</span>
                  </div>
                </div>
              ))}
            </div>
            {/* Right top: TOTAL SUBSCRIBERS */}
            <div className="absolute bg-white/96 rounded-[1px] flex flex-col items-center shadow-md z-10" style={{ top: "13%", right: "2%", width: "25%", padding: "3px" }}>
              <span className="text-gray-500 font-semibold uppercase text-center" style={{ fontSize: "2.8px", letterSpacing: "0.06em" }}>TOTAL SUBSCRIBERS</span>
              <span className="font-black text-gray-900" style={{ fontSize: "7px", marginTop: 1 }}>125,847</span>
              <span className="text-green-600 font-bold" style={{ fontSize: "2.8px" }}>▲ +132 Today</span>
              <div className="flex items-end w-full" style={{ gap: 1, height: 8, marginTop: 2 }}>
                {[3,4,3,5,4,6,5,7,6,8,7,9].map((v,i)=>(
                  <div key={i} className="flex-1 rounded-t-[0.5px]" style={{ height: `${(v/9)*8}px`, background: i<10?"#93c5fd":"#3b82f6" }} />
                ))}
              </div>
            </div>
            {/* Right bottom: SUPPORT US */}
            <div className="absolute bg-white/96 rounded-[1px] flex flex-col items-center shadow-md z-10" style={{ top: "47%", right: "2%", width: "25%", padding: "3px", gap: 2 }}>
              <span className="font-black text-gray-800 uppercase" style={{ fontSize: "3px" }}>SUPPORT US</span>
              <div className="bg-gray-900 flex flex-wrap rounded-[0.5px]" style={{ width: 20, height: 20, padding: 1, gap: 0.5 }}>
                {[1,1,1,1,0,1,1,1,1,1,0,0,0,0,0,1,0,1,0,0,1,1,1,1,1].map((v,i)=>(
                  <div key={i} style={{ width:"18%", height:"18%", background: v ? "#fff" : "#111" }} />
                ))}
              </div>
              <span className="text-green-600 font-bold text-center" style={{ fontSize: "2.5px" }}>Scan to WhatsApp Us</span>
              <span className="text-gray-600 text-center" style={{ fontSize: "2.2px" }}>+251 912 345 678</span>
              <div className="bg-blue-600 text-white font-bold text-center w-full rounded-[0.5px]" style={{ fontSize: "2.2px", padding: "1px 0" }}>We're Here to Help!</div>
            </div>
            {/* Bottom ticker */}
            <div className="absolute left-0 right-0 bottom-0 flex items-center z-10" style={{ height: "9%", background: "#0f0f1e", gap: 3, padding: "0 4px" }}>
              <div className="bg-red-600 text-white font-black rounded-[0.5px] shrink-0" style={{ fontSize: "3.5px", padding: "1px 3px" }}>LATEST NEWS</div>
              <span className="text-white flex-1 truncate" style={{ fontSize: "3.5px" }}>{config.overlayTickerText || "New features coming soon  •  Subscribe and hit the bell icon  •  Follow @bintunet"}</span>
              <div className="flex items-center shrink-0" style={{ gap: 2 }}>
                <span className="text-gray-400" style={{ fontSize: "2.5px" }}>— STAY CONNECTED</span>
                {["#FF0000","#1877F2","#C13584","#010101"].map((c,i)=>(
                  <div key={i} className="rounded-[0.5px]" style={{ width: 6, height: 6, background: c }} />
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
        {/* Logo indicator */}
        {config.overlayLogoPath && (
          <div className={`absolute flex items-center justify-center w-8 h-5 rounded border border-yellow-500/50 bg-yellow-500/10 text-yellow-400 text-[7px] font-bold uppercase ${
            pos(config.overlayLogoPosition, {
              "top-right": "top-2 right-2", "top-left": "top-2 left-2",
              "bottom-right": "bottom-8 right-2", "bottom-left": "bottom-8 left-2",
            })
          }`}>LOGO</div>
        )}

        {/* QR code */}
        {config.overlayQrEnabled && config.overlayQrUrl && (
          <div className={`absolute ${pos(config.overlayQrPosition, {
            "top-right": "top-2 right-2", "top-left": "top-2 left-2",
            "bottom-right": "bottom-8 right-2", "bottom-left": "bottom-8 left-2",
          })}`}>
            <QRCodeSVG
              value={config.overlayQrUrl}
              size={config.overlayQrSize === "large" ? 32 : config.overlayQrSize === "medium" ? 24 : 16}
              bgColor="transparent" fgColor="#ffffff"
            />
          </div>
        )}

        {/* Subscriber box */}
        {config.subBoxEnabled && (
          <div className={`absolute px-1.5 py-0.5 rounded text-[8px] font-bold border border-sky-500/50 bg-sky-900/60 text-sky-300 ${
            pos(config.subBoxPosition, {
              "top-right": "top-2 right-2", "top-left": "top-2 left-2",
              "bottom-right": "bottom-8 right-2", "bottom-left": "bottom-8 left-2",
              "center-right": "top-1/2 right-2", "center-left": "top-1/2 left-2",
            })
          }`}>👥 SUBS</div>
        )}

        {/* Social handle */}
        {config.overlaySocialEnabled && config.overlaySocialHandle && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-slate-900/80 text-pink-400 text-[8px] font-bold border border-pink-500/30">
            @{config.overlaySocialHandle}
          </div>
        )}

        {/* Message box */}
        {config.messageEnabled && config.messageText && (
          <div className={`absolute px-2 py-1 rounded text-[8px] font-bold text-white bg-slate-900/90 border-l-2 max-w-[55%] truncate ${
            pos(config.messagePosition, {
              "top-left": "top-2 left-2", "top-right": "top-2 right-2",
              "center": "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
              "bottom-left": "bottom-8 left-2", "bottom-right": "bottom-8 right-2",
              "bottom-center": "bottom-8 left-1/2 -translate-x-1/2",
            })
          }`} style={{ borderColor: accent }}>
            {config.messageText.slice(0, 28)}
          </div>
        )}

        {/* Ad banner */}
        {config.adEnabled && config.adText && (
          <div className={`absolute px-2 py-0.5 rounded text-[8px] font-bold text-white border ${
            pos(config.adPosition, {
              "bottom-center": "bottom-8 left-1/2 -translate-x-1/2",
              "top-left": "top-10 left-2", "top-right": "top-10 right-2",
              "bottom-left": "bottom-8 left-2", "bottom-right": "bottom-8 right-2",
              "center": "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
            })
          }`} style={{ background: config.adBgColor, borderColor: config.adAccentColor }}>
            {config.adText.slice(0, 18)}
          </div>
        )}

        {/* Lower third */}
        {hasLT && (
          <div className="absolute bottom-[14px] left-0 right-0 px-2 py-1" style={{ background: `${banner}cc` }}>
            <div className="h-0.5 w-8 rounded mb-0.5" style={{ background: accent }} />
            {config.lowerThirdName  && <div className="text-white text-[8px] font-bold leading-tight">{config.lowerThirdName}</div>}
            {config.lowerThirdTitle && <div className="text-[8px] leading-tight" style={{ color: accent }}>{config.lowerThirdTitle}</div>}
          </div>
        )}

        {/* Channel name bar (top) */}
        {config.overlayChannelName && !hasLT && (
          <div className="absolute top-0 left-0 right-0 px-2 py-0.5 flex items-center gap-1" style={{ background: `${banner}cc` }}>
            <span className="text-white text-[8px] font-bold">{config.overlayChannelName}</span>
            {config.overlayHeadline && (
              <span className="text-[8px]" style={{ color: ticker }}>— {config.overlayHeadline.slice(0, 22)}</span>
            )}
          </div>
        )}

        {/* Ticker bar */}
        {hasTicker && (
          <div className="absolute bottom-0 left-0 right-0 px-2 flex items-center gap-2" style={{ background: ticker, height: "14px" }}>
            <span className="text-black text-[7px] font-black uppercase shrink-0">LIVE</span>
            <span className="text-black text-[7px] truncate">{config.overlayTickerText}</span>
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// SCENES PANEL
// ═══════════════════════════════════════════════════════════════════

function ScenesPanel({ draft, onLoadScene }: { draft: OverlayDraft; onLoadScene: (c: Partial<OverlayDraft>) => void }) {
  const [scenes, setScenes]     = useState<Scene[]>([]);
  const [saveName, setSaveName] = useState("");
  const [saving, setSaving]     = useState(false);
  const [showInput, setShowInput] = useState(false);

  const fetchScenes = useCallback(async () => {
    try {
      const r = await fetch("/api/overlay/scenes", { credentials: "include" });
      if (r.ok) setScenes(await r.json());
    } catch {}
  }, []);

  useEffect(() => { fetchScenes(); }, [fetchScenes]);

  const saveScene = async () => {
    if (!saveName.trim()) return;
    setSaving(true);
    try {
      await fetch("/api/overlay/scenes", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: saveName.trim(), config: draft }),
      });
      setSaveName(""); setShowInput(false); fetchScenes();
    } catch {}
    setSaving(false);
  };

  const deleteScene = async (id: string) => {
    try {
      await fetch(`/api/overlay/scenes/${id}`, { method: "DELETE", credentials: "include" });
      fetchScenes();
    } catch {}
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Scenes</span>
        <button onClick={() => setShowInput((v) => !v)} className="p-0.5 rounded hover:bg-slate-700 text-slate-400 hover:text-sky-400 transition-colors">
          {showInput ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
        </button>
      </div>
      {showInput && (
        <div className="flex gap-1">
          <Input value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="Scene name…"
            className="h-6 text-xs bg-slate-900 border-slate-700 text-white px-2"
            onKeyDown={(e) => e.key === "Enter" && saveScene()} />
          <Button onClick={saveScene} disabled={saving || !saveName.trim()} className="h-6 px-2 bg-sky-700 hover:bg-sky-600">
            <Save className="w-3 h-3" />
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-1 overflow-y-auto" style={{ maxHeight: "160px" }}>
        {scenes.length === 0 ? (
          <div className="text-[10px] text-slate-600 text-center py-3 italic">No saved scenes</div>
        ) : (
          scenes.map((scene) => (
            <div key={scene.id}
              className="group flex items-center gap-1 px-2 py-1.5 rounded border border-slate-800 bg-slate-900/50 hover:border-sky-700/50 hover:bg-slate-900 cursor-pointer transition-all"
              onClick={() => onLoadScene(scene.overlayConfig)}>
              <Star className="w-2.5 h-2.5 text-amber-500 shrink-0" />
              <span className="text-xs text-slate-300 truncate flex-1">{scene.name}</span>
              <button onClick={(e) => { e.stopPropagation(); deleteScene(scene.id); }}
                className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-red-900/50 text-slate-500 hover:text-red-400 transition-all">
                <Trash2 className="w-2.5 h-2.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// LAYERS PANEL
// ═══════════════════════════════════════════════════════════════════

function LayersPanel({ draft, set, selectedWidget, onSelect }: {
  draft: OverlayDraft;
  set: (c: Partial<OverlayDraft>) => void;
  selectedWidget: string | null;
  onSelect: (id: string | null) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Layers</span>
      {WIDGET_LAYERS.map((layer) => {
        const Icon      = layer.icon;
        const isEnabled = layer.enabledKey ? !!(draft as any)[layer.enabledKey] : true;
        const isSelected = selectedWidget === layer.id;
        return (
          <div key={layer.id}
            className={`group flex items-center gap-1.5 px-2 py-1.5 rounded cursor-pointer transition-all border ${
              isSelected ? "border-sky-600/60 bg-sky-900/20" : "border-transparent hover:border-slate-700 hover:bg-slate-800/50"
            }`}
            onClick={() => onSelect(isSelected ? null : layer.id)}>
            <Icon className="w-3 h-3 shrink-0" style={{ color: isEnabled ? layer.color : "#475569" }} />
            <span className={`text-xs flex-1 truncate ${isEnabled ? "text-slate-300" : "text-slate-600"}`}>{layer.label}</span>
            {layer.enabledKey && (
              <button onClick={(e) => { e.stopPropagation(); set({ [layer.enabledKey!]: !isEnabled } as any); }}
                className="opacity-0 group-hover:opacity-100 transition-opacity">
                {isEnabled ? <Eye className="w-3 h-3 text-slate-400" /> : <EyeOff className="w-3 h-3 text-slate-600" />}
              </button>
            )}
            {isSelected && <ChevronRight className="w-3 h-3 text-sky-400 shrink-0" />}
          </div>
        );
      })}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// WIDGET CONFIG HELPERS
// ═══════════════════════════════════════════════════════════════════

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <Label className="text-[10px] text-slate-500 uppercase tracking-wide">{label}</Label>
      {children}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 border-b border-slate-800 pb-1 mb-1">
      {children}
    </div>
  );
}

function PositionGrid({ value, onChange, options = ["top-left","top-right","bottom-left","bottom-right"] }: {
  value: string; onChange: (v: string) => void; options?: string[];
}) {
  const sym: Record<string, string> = {
    "top-left":"↖","top-right":"↗","top-center":"↑",
    "bottom-left":"↙","bottom-right":"↘","bottom-center":"↓",
    "center":"⊕","center-left":"←","center-right":"→",
  };
  return (
    <div className="flex flex-wrap gap-1">
      {options.map((p) => (
        <button key={p} onClick={() => onChange(p)}
          className={`px-2 py-1 text-xs rounded border transition-all ${
            value === p ? "bg-sky-700/50 border-sky-600 text-sky-300" : "bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-600"
          }`}>
          {sym[p] ?? p}
        </button>
      ))}
    </div>
  );
}

function ColorPick({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Label className="text-[10px] text-slate-500 uppercase tracking-wide flex-1">{label}</Label>
      <div className="flex items-center gap-1.5">
        <div className="w-5 h-5 rounded border border-slate-700 cursor-pointer overflow-hidden" style={{ background: value }}>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="opacity-0 w-full h-full cursor-pointer" />
        </div>
        <Input value={value} onChange={(e) => onChange(e.target.value)}
          className="h-6 w-20 text-xs bg-slate-900 border-slate-700 text-slate-300 px-1.5 font-mono" />
      </div>
    </div>
  );
}

function Sel({ label, value, onChange, opts }: { label: string; value: string; onChange: (v: string) => void; opts: string[] }) {
  return (
    <FieldRow label={label}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-7 text-xs bg-slate-900 border-slate-700 text-white"><SelectValue /></SelectTrigger>
        <SelectContent className="bg-slate-900 border-slate-700 text-white">
          {opts.map((o) => <SelectItem key={o} value={o} className="text-xs">{o}</SelectItem>)}
        </SelectContent>
      </Select>
    </FieldRow>
  );
}

// ═══════════════════════════════════════════════════════════════════
// WIDGET CONFIG PANELS
// ═══════════════════════════════════════════════════════════════════

function LowerThirdConfig({ draft, set }: { draft: OverlayDraft; set: (c: Partial<OverlayDraft>) => void }) {
  return (
    <div className="flex flex-col gap-2.5">
      <SectionTitle>Lower Third</SectionTitle>
      <Sel label="Style" value={draft.lowerThirdStyle} onChange={(v) => set({ lowerThirdStyle: v as any })}
        opts={["none","l-cut","breaking-news","ticker-name","side-strip"]} />
      <FieldRow label="Name">
        <Input value={draft.lowerThirdName} onChange={(e) => set({ lowerThirdName: e.target.value })}
          className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
      </FieldRow>
      <FieldRow label="Title / Role">
        <Input value={draft.lowerThirdTitle} onChange={(e) => set({ lowerThirdTitle: e.target.value })}
          className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
      </FieldRow>
      <ColorPick label="Accent" value={draft.lowerThirdAccentColor} onChange={(v) => set({ lowerThirdAccentColor: v })} />
      <Sel label="Animation" value={draft.lowerThirdAnimation} onChange={(v) => set({ lowerThirdAnimation: v as any })}
        opts={["none","slide-wipe","scale-up","fade","drop-in"]} />
    </div>
  );
}

function TickerConfig({ draft, set }: { draft: OverlayDraft; set: (c: Partial<OverlayDraft>) => void }) {
  return (
    <div className="flex flex-col gap-2.5">
      <SectionTitle>News Ticker</SectionTitle>
      <FieldRow label="Ticker Text">
        <Input value={draft.overlayTickerText} onChange={(e) => set({ overlayTickerText: e.target.value })}
          placeholder="Breaking: Your headline here…"
          className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
      </FieldRow>
      <Sel label="Style" value={draft.tickerStyle} onChange={(v) => set({ tickerStyle: v as any })}
        opts={["crawl","flipper","flash-alert"]} />
      <ColorPick label="Colour" value={draft.overlayTickerColor} onChange={(v) => set({ overlayTickerColor: v })} />
      <FieldRow label={`Speed: ${draft.overlayTickerSpeed}px/s`}>
        <Slider min={20} max={200} step={5} value={[draft.overlayTickerSpeed]}
          onValueChange={([v]) => set({ overlayTickerSpeed: v })} className="py-1" />
      </FieldRow>
    </div>
  );
}

function MessageConfig({ draft, set }: { draft: OverlayDraft; set: (c: Partial<OverlayDraft>) => void }) {
  return (
    <div className="flex flex-col gap-2.5">
      <SectionTitle>Message Box</SectionTitle>
      <div className="flex items-center gap-2">
        <Label className="text-[10px] text-slate-500 uppercase tracking-wide">Enabled</Label>
        <Switch checked={draft.messageEnabled} onCheckedChange={(v) => set({ messageEnabled: v })} />
      </div>
      {draft.messageEnabled && (
        <>
          <FieldRow label="Message">
            <Input value={draft.messageText} onChange={(e) => set({ messageText: e.target.value })}
              placeholder="Your message here…"
              className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
          </FieldRow>
          <Sel label="Style" value={draft.messageStyle} onChange={(v) => set({ messageStyle: v as any })}
            opts={["news-classic","breaking-alert","minimal-clean","cinema","social-card","broadcast-official","pill","watermark"]} />
          <FieldRow label="Position">
            <PositionGrid value={draft.messagePosition} onChange={(v) => set({ messagePosition: v as any })}
              options={["top-left","top-right","center","bottom-left","bottom-right","bottom-center"]} />
          </FieldRow>
        </>
      )}
    </div>
  );
}

function BrandingConfig({ draft, set }: { draft: OverlayDraft; set: (c: Partial<OverlayDraft>) => void }) {
  return (
    <div className="flex flex-col gap-2.5">
      <SectionTitle>Channel Identity</SectionTitle>
      <FieldRow label="Channel Name">
        <Input value={draft.overlayChannelName} onChange={(e) => set({ overlayChannelName: e.target.value })}
          placeholder="Your Channel" className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
      </FieldRow>
      <FieldRow label="Headline">
        <Input value={draft.overlayHeadline} onChange={(e) => set({ overlayHeadline: e.target.value })}
          placeholder="Breaking: Latest news here" className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
      </FieldRow>
      <ColorPick label="Banner Colour" value={draft.overlayBannerColor} onChange={(v) => set({ overlayBannerColor: v })} />

      <SectionTitle>Social Handle</SectionTitle>
      <div className="flex items-center gap-2">
        <Label className="text-[10px] text-slate-500 uppercase tracking-wide">Enabled</Label>
        <Switch checked={draft.overlaySocialEnabled} onCheckedChange={(v) => set({ overlaySocialEnabled: v })} />
      </div>
      {draft.overlaySocialEnabled && (
        <FieldRow label="Handle">
          <Input value={draft.overlaySocialHandle} onChange={(e) => set({ overlaySocialHandle: e.target.value })}
            placeholder="@YourHandle" className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
        </FieldRow>
      )}

      <SectionTitle>QR Code</SectionTitle>
      <div className="flex items-center gap-2">
        <Label className="text-[10px] text-slate-500 uppercase tracking-wide">Enabled</Label>
        <Switch checked={draft.overlayQrEnabled} onCheckedChange={(v) => set({ overlayQrEnabled: v })} />
      </div>
      {draft.overlayQrEnabled && (
        <>
          <FieldRow label="URL">
            <Input value={draft.overlayQrUrl} onChange={(e) => set({ overlayQrUrl: e.target.value })}
              placeholder="https://…" className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
          </FieldRow>
          <FieldRow label="Label">
            <Input value={draft.overlayQrLabel} onChange={(e) => set({ overlayQrLabel: e.target.value })}
              placeholder="Scan to watch" className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
          </FieldRow>
          <FieldRow label="Position">
            <PositionGrid value={draft.overlayQrPosition} onChange={(v) => set({ overlayQrPosition: v as any })} />
          </FieldRow>
          <FieldRow label="Size">
            <div className="flex gap-1">
              {["small","medium","large"].map((s) => (
                <button key={s} onClick={() => set({ overlayQrSize: s as any })}
                  className={`px-2 py-1 text-xs rounded border transition-all ${
                    draft.overlayQrSize === s ? "bg-sky-700/50 border-sky-600 text-sky-300" : "bg-slate-900 border-slate-700 text-slate-400"
                  }`}>{s}</button>
              ))}
            </div>
          </FieldRow>
        </>
      )}
    </div>
  );
}

function LogoConfig({ draft, set }: { draft: OverlayDraft; set: (c: Partial<OverlayDraft>) => void }) {
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("logo", file);
    try {
      const r = await fetch("/api/upload/logo", { method: "POST", credentials: "include", body: fd });
      if (r.ok) { const { path: fp } = await r.json(); set({ overlayLogoPath: fp }); }
    } catch {}
    setUploading(false);
  };

  return (
    <div className="flex flex-col gap-2.5">
      <SectionTitle>Channel Logo</SectionTitle>
      <div className="flex items-center gap-2">
        {draft.overlayLogoPath ? (
          <>
            <img src={`/uploads/${draft.overlayLogoPath.split("/").pop()}`}
              className="h-8 w-auto rounded border border-slate-700 object-contain bg-slate-900"
              onError={(e) => { (e.target as any).style.display = "none"; }} />
            <Button variant="ghost" size="sm" onClick={() => set({ overlayLogoPath: "" })}
              className="h-6 text-xs text-red-400 hover:text-red-300 hover:bg-red-900/20 px-2">
              <X className="w-3 h-3 mr-1" /> Remove
            </Button>
          </>
        ) : (
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}
            className="h-7 text-xs border-slate-700 text-slate-300 hover:bg-slate-800 bg-transparent">
            <Upload className="w-3 h-3 mr-1.5" />{uploading ? "Uploading…" : "Upload Logo"}
          </Button>
        )}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleUpload} />
      </div>
      <FieldRow label="Position">
        <PositionGrid value={draft.overlayLogoPosition} onChange={(v) => set({ overlayLogoPosition: v as any })} />
      </FieldRow>
      <FieldRow label={`Scale: ${draft.overlayLogoScale.toFixed(1)}×`}>
        <Slider min={0.3} max={3} step={0.1} value={[draft.overlayLogoScale]}
          onValueChange={([v]) => set({ overlayLogoScale: v })} className="py-1" />
      </FieldRow>
      <Sel label="Animation" value={draft.overlayLogoAnimation} onChange={(v) => set({ overlayLogoAnimation: v as any })}
        opts={["none","pulse","breathe","fade-in","flash"]} />
    </div>
  );
}

function SubsConfig({ draft, set }: { draft: OverlayDraft; set: (c: Partial<OverlayDraft>) => void }) {
  return (
    <div className="flex flex-col gap-2.5">
      <SectionTitle>Subscriber Box</SectionTitle>
      <div className="flex items-center gap-2">
        <Label className="text-[10px] text-slate-500 uppercase tracking-wide">Enabled</Label>
        <Switch checked={draft.subBoxEnabled} onCheckedChange={(v) => set({ subBoxEnabled: v })} />
      </div>
      {draft.subBoxEnabled && (
        <>
          <Sel label="Style" value={draft.subBoxStyle} onChange={(v) => set({ subBoxStyle: v as any })}
            opts={["minimal","card","broadcast","flip-counter","whatsapp","recent-activity","neon-glow","glass-card","scoreboard","pill-badge"]} />
          <FieldRow label="Position">
            <PositionGrid value={draft.subBoxPosition} onChange={(v) => set({ subBoxPosition: v as any })}
              options={["top-left","top-right","center-left","center-right","bottom-left","bottom-right"]} />
          </FieldRow>
          <div className="flex items-center gap-2">
            <Label className="text-[10px] text-slate-500 uppercase tracking-wide">Show Viewers</Label>
            <Switch checked={draft.subBoxShowViewers} onCheckedChange={(v) => set({ subBoxShowViewers: v })} />
          </div>
          <Sel label="Animation" value={draft.subBoxAnimStyle} onChange={(v) => set({ subBoxAnimStyle: v as any })}
            opts={["none","count-up","pulse-glow","slide-in","celebrate"]} />
        </>
      )}

      <SectionTitle>YouTube Live Count</SectionTitle>
      <div className="flex items-center gap-2">
        <Label className="text-[10px] text-slate-500 uppercase tracking-wide">Enable</Label>
        <Switch checked={draft.overlayLiveCount} onCheckedChange={(v) => set({ overlayLiveCount: v })} />
      </div>
      {draft.overlayLiveCount && (
        <FieldRow label="Channel ID">
          <Input value={draft.youtubeChannelId} onChange={(e) => set({ youtubeChannelId: e.target.value })}
            placeholder="UCxxxxxxxxxxxxxxxxxxxxxxxx"
            className="h-7 text-xs bg-slate-900 border-slate-700 text-white font-mono" />
        </FieldRow>
      )}

      <SectionTitle>Chat Overlay</SectionTitle>
      <div className="flex items-center gap-2">
        <Label className="text-[10px] text-slate-500 uppercase tracking-wide">Show Chat</Label>
        <Switch checked={draft.chatEnabled} onCheckedChange={(v) => set({ chatEnabled: v })} />
      </div>
      {draft.chatEnabled && (
        <>
          <FieldRow label="Position">
            <PositionGrid value={draft.chatPosition} onChange={(v) => set({ chatPosition: v as any })} />
          </FieldRow>
          <FieldRow label="Style">
            <div className="flex gap-1">
              {["bubble","list"].map((s) => (
                <button key={s} onClick={() => set({ chatStyle: s as any })}
                  className={`px-3 py-1 text-xs rounded border transition-all ${
                    draft.chatStyle === s ? "bg-sky-700/50 border-sky-600 text-sky-300" : "bg-slate-900 border-slate-700 text-slate-400"
                  }`}>{s}</button>
              ))}
            </div>
          </FieldRow>
          <FieldRow label={`Max Messages: ${draft.chatMaxMessages}`}>
            <Slider min={1} max={20} step={1} value={[draft.chatMaxMessages]}
              onValueChange={([v]) => set({ chatMaxMessages: v })} className="py-1" />
          </FieldRow>
        </>
      )}

      <SectionTitle>Viewer Layout</SectionTitle>
      <Sel label="Layout" value={draft.viewerLayout} onChange={(v) => set({ viewerLayout: v as any })}
        opts={["standard","pip-br","pip-bl","pip-tr","split-v","split-h","cinema","fullscreen","l-shape"]} />
    </div>
  );
}

function AdsConfig({ draft, set }: { draft: OverlayDraft; set: (c: Partial<OverlayDraft>) => void }) {
  return (
    <div className="flex flex-col gap-2.5">
      <SectionTitle>Sponsor / Ad Banner</SectionTitle>
      <div className="flex items-center gap-2">
        <Label className="text-[10px] text-slate-500 uppercase tracking-wide">Enabled</Label>
        <Switch checked={draft.adEnabled} onCheckedChange={(v) => set({ adEnabled: v })} />
      </div>
      {draft.adEnabled && (
        <>
          <Sel label="Style" value={draft.adStyle} onChange={(v) => set({ adStyle: v as any })}
            opts={["sponsor-banner","lower-ad","corner-bug","countdown-card","product-card","ribbon"]} />
          <FieldRow label="Ad Text">
            <Input value={draft.adText} onChange={(e) => set({ adText: e.target.value })}
              placeholder="Sponsored by…" className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
          </FieldRow>
          <FieldRow label="Sub Text">
            <Input value={draft.adSubText} onChange={(e) => set({ adSubText: e.target.value })}
              placeholder="Tagline here" className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
          </FieldRow>
          <FieldRow label="CTA Label">
            <Input value={draft.adCtaLabel} onChange={(e) => set({ adCtaLabel: e.target.value })}
              placeholder="Learn More" className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
          </FieldRow>
          <ColorPick label="Background" value={draft.adBgColor} onChange={(v) => set({ adBgColor: v })} />
          <ColorPick label="Accent" value={draft.adAccentColor} onChange={(v) => set({ adAccentColor: v })} />
          <FieldRow label="Position">
            <PositionGrid value={draft.adPosition} onChange={(v) => set({ adPosition: v as any })}
              options={["top-left","top-right","center","bottom-left","bottom-right","bottom-center"]} />
          </FieldRow>
          <FieldRow label={`Countdown: ${draft.adCountdown}s`}>
            <Slider min={0} max={120} step={5} value={[draft.adCountdown]}
              onValueChange={([v]) => set({ adCountdown: v })} className="py-1" />
          </FieldRow>
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// PRESET CONFIG — BintuNet Live layout selector
// ═══════════════════════════════════════════════════════════════════

function PresetConfig({ draft, set }: { draft: OverlayDraft; set: (c: Partial<OverlayDraft>) => void }) {
  const isBintuNet = draft.overlayLayout === "bintunet-live";
  return (
    <div className="flex flex-col gap-3">
      <SectionTitle>Broadcast Layout</SectionTitle>

      {/* BintuNet Live Preset */}
      <button
        onClick={() => set({ overlayLayout: isBintuNet ? "classic" : "bintunet-live", overlayEnabled: true })}
        className={`w-full flex items-center gap-3 p-3 rounded-lg border-2 transition-all text-left ${
          isBintuNet
            ? "border-blue-500 bg-blue-900/20 shadow-[0_0_12px_rgba(59,130,246,0.25)]"
            : "border-slate-700 bg-slate-900/50 hover:border-blue-700/50 hover:bg-blue-900/10"
        }`}
      >
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center font-black text-xl shrink-0 ${
          isBintuNet ? "bg-blue-600 text-white" : "bg-slate-800 text-slate-500"
        }`}>B</div>
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className={`text-xs font-black uppercase tracking-widest ${isBintuNet ? "text-blue-300" : "text-slate-300"}`}>BINTUNET LIVE</span>
            {isBintuNet && (
              <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-green-900/50 border border-green-700/50 text-green-400 text-[9px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse inline-block" />ACTIVE
              </span>
            )}
          </div>
          <span className="text-[9px] text-slate-500 leading-tight">Chat cards · Subscriber counter · Support QR · News ticker · Platform icons</span>
        </div>
        <div className={`shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
          isBintuNet ? "border-blue-500 bg-blue-500" : "border-slate-600"
        }`}>
          {isBintuNet && <Check className="w-3 h-3 text-white" />}
        </div>
      </button>

      {/* Classic Preset */}
      <button
        onClick={() => set({ overlayLayout: "classic" })}
        className={`w-full flex items-center gap-3 p-3 rounded-lg border-2 transition-all text-left ${
          !isBintuNet
            ? "border-slate-500 bg-slate-800/40"
            : "border-slate-800 bg-slate-900/30 hover:border-slate-600"
        }`}
      >
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
          !isBintuNet ? "bg-slate-700 text-slate-300" : "bg-slate-900 text-slate-600"
        }`}>
          <Layers className="w-5 h-5" />
        </div>
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className={`text-xs font-bold uppercase tracking-widest ${!isBintuNet ? "text-slate-300" : "text-slate-600"}`}>CLASSIC</span>
            {!isBintuNet && (
              <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-400 text-[9px] font-bold">ACTIVE</span>
            )}
          </div>
          <span className="text-[9px] text-slate-600 leading-tight">Lower thirds · Ticker · Message box · Logo · QR code</span>
        </div>
        <div className={`shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
          !isBintuNet ? "border-slate-400 bg-slate-400" : "border-slate-700"
        }`}>
          {!isBintuNet && <Check className="w-3 h-3 text-slate-900" />}
        </div>
      </button>

      {isBintuNet && (
        <>
          <div className="w-full h-px bg-slate-800" />
          <SectionTitle>BintuNet Branding</SectionTitle>
          <FieldRow label="Channel Name">
            <Input value={draft.overlayChannelName} onChange={(e) => set({ overlayChannelName: e.target.value })}
              placeholder="BINTUNET" className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
          </FieldRow>
          <FieldRow label="Ticker Text">
            <Input value={draft.overlayTickerText} onChange={(e) => set({ overlayTickerText: e.target.value })}
              placeholder="Breaking news here…"
              className="h-7 text-xs bg-slate-900 border-slate-700 text-white" />
          </FieldRow>
          <FieldRow label="YouTube Channel ID">
            <Input value={draft.youtubeChannelId} onChange={(e) => set({ youtubeChannelId: e.target.value })}
              placeholder="UCxxxxxxxxxxxxxxxx"
              className="h-7 text-xs bg-slate-900 border-slate-700 text-white font-mono" />
          </FieldRow>
          <div className="p-2 rounded border border-amber-800/40 bg-amber-900/10 text-[9px] text-amber-400 leading-relaxed">
            ⚠ After applying TAKE, restart the stream for FFmpeg to render the new overlay.
          </div>
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// MULTIVIEW
// ═══════════════════════════════════════════════════════════════════

function MultiviewSection() {
  const slots = ["Program","Preview","Host","Guest 1","Guest 2","Guest 3","Screen Share","Media"];
  return (
    <div className="border border-slate-800 rounded-lg bg-[#060b14] p-3">
      <div className="flex items-center gap-2 mb-2">
        <LayoutGrid className="w-3.5 h-3.5 text-slate-500" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">MultiView</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {slots.map((slot, i) => (
          <div key={slot} className={`aspect-video rounded border flex items-center justify-center text-[8px] font-bold uppercase tracking-wider ${
            i === 0 ? "border-red-700/60 bg-red-900/10 text-red-400" :
            i === 1 ? "border-sky-700/60 bg-sky-900/10 text-sky-400" :
            "border-slate-800 bg-slate-900/30 text-slate-600"
          }`}>{slot}</div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// AUDIO MIXER
// ═══════════════════════════════════════════════════════════════════

function AudioMixerSection() {
  const channels = [
    { label: "Main",   color: "#38bdf8" },
    { label: "Mic",    color: "#a78bfa" },
    { label: "Music",  color: "#34d399" },
    { label: "SFX",    color: "#f97316" },
    { label: "Master", color: "#fbbf24" },
  ];
  const [levels, setLevels] = useState([80, 70, 40, 60, 90]);
  const [muted,  setMuted]  = useState([false, false, false, false, false]);
  return (
    <div className="border border-slate-800 rounded-lg bg-[#060b14] p-3">
      <div className="flex items-center gap-2 mb-2">
        <Activity className="w-3.5 h-3.5 text-slate-500" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Audio Mixer</span>
      </div>
      <div className="flex gap-3 items-end">
        {channels.map((ch, i) => (
          <div key={ch.label} className="flex flex-col items-center gap-1.5 flex-1">
            <div className="relative w-full h-14 bg-slate-900 rounded border border-slate-800 overflow-hidden flex flex-col-reverse">
              <div className="transition-all duration-300 rounded-sm mx-0.5 mb-0.5"
                style={{ height: `${muted[i] ? 0 : levels[i]}%`, background: `linear-gradient(to top,${ch.color},${ch.color}88)`, opacity: muted[i] ? 0.2 : 1 }} />
              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none py-1">
                {[0,1,2,3,4].map((m) => <div key={m} className="w-full h-px bg-slate-800" />)}
              </div>
            </div>
            <Slider orientation="vertical" min={0} max={100} step={1} value={[levels[i]]}
              onValueChange={([v]) => setLevels((p) => { const n=[...p]; n[i]=v; return n; })}
              className="h-10" disabled={muted[i]} />
            <button onClick={() => setMuted((p) => { const n=[...p]; n[i]=!n[i]; return n; })}
              className={`p-0.5 rounded border text-[8px] font-bold uppercase w-full transition-all ${
                muted[i] ? "border-red-700/60 bg-red-900/20 text-red-400" : "border-slate-700 bg-slate-900 text-slate-500 hover:border-slate-600"
              }`}>{muted[i] ? "MUTED" : "M"}</button>
            <span className="text-[8px] text-slate-500 uppercase tracking-wide">{ch.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// BOTTOM TABS
// ═══════════════════════════════════════════════════════════════════

function ChatTab({ stream: _stream }: { stream: StreamConfig }) {
  const ytData  = [12, 18, 14, 22, 19, 27, 24, 31, 28, 35, 32, 38];
  const fbData  = [ 8, 10,  9, 13, 11, 16, 14, 18, 15, 22, 19, 24];
  const ttData  = [ 5,  8,  6, 10,  9, 12, 11, 15, 13, 18, 16, 20];
  const maxTotal = Math.max(...ytData.map((v, i) => v + fbData[i] + ttData[i]));
  const labels   = ["12m","11m","10m","9m","8m","7m","6m","5m","4m","3m","2m","now"];
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-3 mb-0.5">
        <span className="text-[9px] text-red-400 flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-[2px] bg-red-500"/>YouTube</span>
        <span className="text-[9px] text-blue-400 flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-[2px] bg-blue-500"/>Facebook</span>
        <span className="text-[9px] text-pink-400 flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-[2px] bg-pink-500"/>TikTok</span>
        <span className="ml-auto text-[9px] text-slate-500 font-semibold">Live Engagement</span>
      </div>
      <div className="flex items-end gap-px" style={{ height: 52 }}>
        {ytData.map((yt, i) => {
          const fb = fbData[i];
          const tt = ttData[i];
          const total = yt + fb + tt;
          const totalH = Math.round((total / maxTotal) * 48);
          const ytH = Math.round((yt / total) * totalH);
          const fbH = Math.round((fb / total) * totalH);
          const ttH = totalH - ytH - fbH;
          return (
            <div key={i} className="flex-1 flex flex-col items-stretch" style={{ height: 52 }}>
              <div style={{ flex: 1 }} />
              <div className="rounded-t-[1px]" style={{ height: ttH, background: "rgba(236,72,153,0.8)" }} />
              <div style={{ height: fbH, background: "rgba(59,130,246,0.8)" }} />
              <div style={{ height: ytH, background: "rgba(239,68,68,0.85)" }} />
              <div className="text-[5px] text-slate-600 text-center mt-px leading-none">{labels[i]}</div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-[8px] text-slate-600 border-t border-slate-800 pt-1">
        <span>Total: <span className="text-slate-300 font-bold">+82</span> messages this session</span>
        <span className="text-green-400 font-semibold">↑ 14% vs last stream</span>
      </div>
    </div>
  );
}

function GuestsTab() {
  const guests = [
    { name: "Guest 1", state: "Backstage", stateColor: "text-amber-400 border-amber-800" },
    { name: "Guest 2", state: "Ready",     stateColor: "text-green-400 border-green-800" },
    { name: "Guest 3", state: "Offline",   stateColor: "text-slate-600 border-slate-800" },
  ];
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] text-slate-500 uppercase tracking-wide">Guest Workflow</span>
        <Button variant="outline" size="sm" className="h-6 text-xs border-slate-700 text-slate-300 bg-transparent hover:bg-slate-800">
          <Plus className="w-3 h-3 mr-1" /> Invite
        </Button>
      </div>
      {guests.map((g, i) => (
        <div key={i} className={`flex items-center gap-2 px-2 py-1.5 rounded border ${g.stateColor} bg-slate-900/40`}>
          <div className="w-5 h-5 rounded-full bg-slate-700 flex items-center justify-center text-[9px] font-bold text-slate-300">{g.name[0]}</div>
          <span className="text-xs text-slate-300 flex-1">{g.name}</span>
          <span className={`text-[9px] font-bold uppercase ${g.stateColor.split(" ")[0]}`}>{g.state}</span>
          <button className="px-1.5 py-0.5 text-[9px] rounded border border-green-800 text-green-400 hover:bg-green-900/20">Promote</button>
          <button className="px-1.5 py-0.5 text-[9px] rounded border border-slate-700 text-slate-400 hover:bg-slate-800">Mute</button>
        </div>
      ))}
    </div>
  );
}

function AnalyticsTab({ stream, liveCount }: { stream: StreamConfig; liveCount: number | null }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {[
        { label: "Viewers", value: liveCount != null ? liveCount.toLocaleString() : "—", color: "text-sky-400" },
        { label: "Peak",    value: liveCount != null ? Math.round(liveCount*1.15).toLocaleString() : "—", color: "text-green-400" },
        { label: "Likes",   value: "—", color: "text-amber-400" },
        { label: "Health",  value: stream.status === "streaming" ? "Good" : "—", color: "text-green-400" },
      ].map(({ label, value, color }) => (
        <div key={label} className="bg-slate-900/60 border border-slate-800 rounded p-2">
          <div className={`text-sm font-bold ${color}`}>{value}</div>
          <div className="text-[9px] text-slate-500 uppercase tracking-wide">{label}</div>
        </div>
      ))}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// PER-STREAM CONTROL ROOM
// ═══════════════════════════════════════════════════════════════════

function AdminStreamOverlay({ stream, onUpdate, onRestart }: {
  stream: StreamConfig;
  index: number;
  onUpdate: (id: string, data: Partial<StreamConfig>) => Promise<void>;
  onRestart: (id: string) => Promise<void>;
}) {
  const { subscribe } = useWebSocket();
  const [liveCount, setLiveCount]   = useState<number | null>(null);
  const [draft, setDraft]           = useState<OverlayDraft>(() => buildDraft(stream));
  const [applying, setApplying]     = useState(false);
  const [takeMode, setTakeMode]     = useState<"take"|"cut"|"auto"|null>(null);
  const [autoCount, setAutoCount]   = useState(0);
  const [tookAt, setTookAt]         = useState<number|null>(null);
  const [activeTab, setActiveTab]   = useState<TabId>("preset");
  const [selWidget, setSelWidget]   = useState<string|null>(null);
  const [showBottom, setShowBottom] = useState(false);
  const [bottomTab, setBottomTab]   = useState<"chat"|"guests"|"analytics"|"media">("analytics");
  const autoRef = useRef<NodeJS.Timeout|null>(null);

  // Subscribe to live count updates for this stream
  useEffect(() => {
    return subscribe("live_count", (msg) => {
      if (msg.streamId === stream.id && msg.data?.count != null) {
        setLiveCount(msg.data.count);
      }
    });
  }, [subscribe, stream.id]);

  const set = useCallback((ch: Partial<OverlayDraft>) => setDraft((p) => ({ ...p, ...ch })), []);

  const hasPending    = hasDraftChanges(draft, stream);
  const hasStructural = hasStructuralChanges(draft, stream);
  const isLive        = stream.status === "streaming";

  // Sync when stream ID changes (external stream reload)
  useEffect(() => { setDraft(buildDraft(stream)); }, [stream.id]);

  const applyDraft = useCallback(async () => {
    if (applying) return;
    setApplying(true);
    try {
      const diff: Partial<StreamConfig> = {};
      for (const k of Object.keys(draft) as (keyof OverlayDraft)[]) {
        if ((draft as any)[k] !== (stream as any)[k]) (diff as any)[k] = (draft as any)[k];
      }
      if (Object.keys(diff).length > 0) {
        await onUpdate(stream.id, diff);
        if (hasStructural && isLive) await onRestart(stream.id);
      }
      setTookAt(Date.now());
    } catch {}
    setApplying(false);
    setTakeMode(null);
  }, [draft, stream, applying, hasStructural, isLive, onUpdate, onRestart]);

  const handleTake = () => { setTakeMode("take"); applyDraft(); };
  const handleCut  = () => { setTakeMode("cut");  applyDraft(); };

  const handleAuto = () => {
    if (autoCount > 0) { if (autoRef.current) clearTimeout(autoRef.current); setAutoCount(0); setTakeMode(null); return; }
    setTakeMode("auto"); setAutoCount(3);
    const tick = () => setAutoCount((c) => {
      if (c <= 1) { applyDraft(); return 0; }
      autoRef.current = setTimeout(tick, 1000); return c - 1;
    });
    autoRef.current = setTimeout(tick, 1000);
  };

  const handleLoadScene = useCallback((cfg: Partial<OverlayDraft>) => setDraft((p) => ({ ...p, ...cfg })), []);

  const sourceIcon =
    stream.sourceType === "tiktok"   ? <SiTiktok className="w-3 h-3 text-pink-400" /> :
    stream.sourceType === "youtube"  ? <Youtube   className="w-3 h-3 text-red-400"  /> :
                                       <Signal    className="w-3 h-3 text-green-400"/>;
  const sourceName =
    stream.sourceType === "tiktok"  ? (stream.tiktokUsername    || "TikTok")  :
    stream.sourceType === "youtube" ? (stream.youtubeSourceUrl  ? "YouTube" : "YouTube") :
                                      (stream.cameraDevice      || "Camera");

  const isBintuNetLive = draft.overlayLayout === "bintunet-live";

  return (
    <div className="flex flex-col rounded-xl border border-slate-800 bg-[#060b14] overflow-hidden">

      {/* ── BRAND BAR ─────────────────────────────────────────── */}
      <div className={`flex items-center gap-2 px-4 py-1.5 border-b transition-colors ${
        isBintuNetLive ? "border-blue-900/60 bg-gradient-to-r from-blue-950/60 via-[#0a1628] to-[#0a1628]" : "border-slate-800 bg-[#0a1628]"
      }`}>
        {isBintuNetLive ? (
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 bg-blue-600 rounded flex items-center justify-center font-black text-white text-xs">B</div>
            <span className="text-[10px] font-black tracking-widest text-blue-300 uppercase">BINTUNET LIVE</span>
            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-900/50 border border-blue-700/40 text-blue-400 text-[8px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse inline-block" />OVERLAY ACTIVE
            </span>
          </div>
        ) : (
          <span className="text-[10px] font-bold tracking-widest text-slate-500 uppercase">Overlay Control Room</span>
        )}
        <div className="flex-1" />
        <span className="text-[9px] text-slate-600 uppercase tracking-wide font-semibold">BROADCAST SUITE</span>
      </div>

      {/* ── TOP BAR ──────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-4 py-2.5 border-b border-slate-800 bg-[#080f1e] flex-wrap gap-y-1.5">
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-800/60 border border-slate-700">
            {sourceIcon}
            <span className="text-xs font-bold text-slate-200 max-w-[90px] truncate">{sourceName}</span>
          </div>
          {isLive ? <OnAirDot /> : <span className="text-[10px] uppercase tracking-widest text-slate-600 font-bold">Offline</span>}
        </div>

        <div className="flex-1 min-w-0" />

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] text-slate-500 uppercase tracking-wide">Overlay</span>
          <Switch checked={draft.overlayEnabled} onCheckedChange={(v) => set({ overlayEnabled: v })} />
        </div>

        <div className="w-px h-5 bg-slate-800 shrink-0" />
        <EqBars active={isLive} />
        <div className="w-px h-5 bg-slate-800 shrink-0" />
        <HealthBar level={isLive ? 4 : 0} />
        <div className="w-px h-5 bg-slate-800 shrink-0" />

        {/* TAKE / CUT / AUTO cluster */}
        <div className="flex items-center gap-1.5 shrink-0">
          {hasPending && hasStructural && isLive && (
            <div className="flex items-center gap-1 text-amber-400" title="Structural changes restart encoder briefly">
              <AlertCircle className="w-3 h-3" />
              <span className="text-[9px]">Encoder restart</span>
            </div>
          )}

          {autoCount > 0 && (
            <button onClick={handleAuto}
              className="flex items-center gap-1 px-2 py-1 rounded border border-amber-600 bg-amber-900/20 text-amber-300 text-xs font-bold">
              <X className="w-3 h-3" /> {autoCount}s
            </button>
          )}

          <Button onClick={handleTake} disabled={applying || !hasPending || autoCount > 0}
            className={`h-8 px-3 text-xs font-bold tracking-widest uppercase transition-all ${
              hasPending && !applying
                ? "bg-green-600 hover:bg-green-500 text-white border border-green-500 shadow-[0_0_8px_rgba(34,197,94,0.3)]"
                : "bg-slate-800 text-slate-600 border border-slate-700"
            }`}>
            {applying && takeMode === "take"
              ? <RefreshCw className="w-3 h-3 mr-1 animate-spin" />
              : <Check className="w-3 h-3 mr-1" />}
            TAKE
          </Button>

          <Button onClick={handleCut} disabled={applying || !hasPending || autoCount > 0}
            className={`h-8 px-3 text-xs font-bold tracking-widest uppercase transition-all ${
              hasPending && !applying
                ? "bg-red-700 hover:bg-red-600 text-white border border-red-600"
                : "bg-slate-800 text-slate-600 border border-slate-700"
            }`}>
            <Scissors className="w-3 h-3 mr-1" />CUT
          </Button>

          <Button onClick={handleAuto} disabled={applying || !hasPending}
            className={`h-8 px-3 text-xs font-bold tracking-widest uppercase transition-all ${
              hasPending && !applying
                ? autoCount > 0
                  ? "bg-amber-600 hover:bg-amber-500 text-white border border-amber-500"
                  : "bg-amber-700/60 hover:bg-amber-700 text-amber-300 border border-amber-700"
                : "bg-slate-800 text-slate-600 border border-slate-700"
            }`}>
            <Clock className="w-3 h-3 mr-1" />AUTO
          </Button>

          {tookAt && (
            <span key={tookAt} className="text-[9px] text-green-500 flex items-center gap-0.5 animate-pulse">
              <Check className="w-2.5 h-2.5" />Sent
            </span>
          )}
        </div>
      </div>

      {/* ── MAIN 3-COL AREA ──────────────────────────────────── */}
      <div className="grid grid-cols-[175px_1fr_1fr] gap-3 px-3 pt-3 pb-2">

        {/* Left: Scenes + Layers */}
        <div className="flex flex-col gap-4 overflow-y-auto pr-1" style={{ maxHeight: "480px" }}>
          <ScenesPanel draft={draft} onLoadScene={handleLoadScene} />
          <div className="w-full h-px bg-slate-800" />
          <LayersPanel draft={draft} set={set} selectedWidget={selWidget} onSelect={setSelWidget} />
        </div>

        {/* Center: Preview + controls */}
        <div className="flex flex-col gap-2 min-w-0">
          <OverlayMonitor config={draft} label="Preview" mode="preview" streamStatus={stream.status} />

          {/* Widget config */}
          <div className="border border-slate-800 rounded-lg bg-[#080e1c] overflow-hidden">
            <div className="flex border-b border-slate-800">
              {CTRL_TABS.map((tab) => (
                <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 py-1.5 text-[10px] font-bold uppercase tracking-widest transition-all ${
                    activeTab === tab.id ? "text-sky-400 border-b-2 border-sky-500 bg-sky-900/10" : "text-slate-600 hover:text-slate-400"
                  }`}>{tab.label}</button>
              ))}
            </div>
            <div className="p-3 overflow-y-auto" style={{ maxHeight: "210px" }}>
              {activeTab === "preset"  && <PresetConfig draft={draft} set={set} />}
              {activeTab === "overlay" && (
                <div className="flex flex-col gap-5">
                  <LowerThirdConfig draft={draft} set={set} />
                  <TickerConfig     draft={draft} set={set} />
                  <MessageConfig    draft={draft} set={set} />
                </div>
              )}
              {activeTab === "brand" && (
                <div className="flex flex-col gap-5">
                  <BrandingConfig draft={draft} set={set} />
                  <LogoConfig     draft={draft} set={set} />
                </div>
              )}
              {activeTab === "subs" && <SubsConfig draft={draft} set={set} />}
              {activeTab === "ads"  && <AdsConfig  draft={draft} set={set} />}
            </div>
          </div>
        </div>

        {/* Right: Program + stats */}
        <div className="flex flex-col gap-2 min-w-0">
          <OverlayMonitor config={buildDraft(stream)} label="Program" mode="program" streamStatus={stream.status} />

          <div className="grid grid-cols-2 gap-1.5">
            <div className="bg-slate-900/60 border border-slate-800 rounded p-2">
              <div className="text-[9px] text-slate-500 uppercase tracking-wide">Viewers</div>
              <div className="text-sm font-bold text-sky-400">{liveCount != null ? liveCount.toLocaleString() : "—"}</div>
            </div>
            <div className="bg-slate-900/60 border border-slate-800 rounded p-2">
              <div className="text-[9px] text-slate-500 uppercase tracking-wide">Status</div>
              <div className={`text-sm font-bold ${
                stream.status === "streaming"    ? "text-green-400" :
                stream.status === "error"        ? "text-red-400"   :
                stream.status === "reconnecting" ? "text-amber-400" : "text-slate-600"
              }`}>
                {stream.status === "streaming" ? "Live" : stream.status === "reconnecting" ? "Reconnect" : stream.status === "error" ? "Error" : "Idle"}
              </div>
            </div>
            <div className="col-span-2 bg-slate-900/60 border border-slate-800 rounded p-2">
              <div className="text-[9px] text-slate-500 uppercase tracking-wide mb-1">Destinations</div>
              {stream.youtubeStreamKey && (
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mb-0.5">
                  <Youtube className="w-3 h-3 text-red-400" />
                  <span className="flex-1">YouTube</span>
                  <span className={`text-[9px] font-bold ${isLive ? "text-green-400" : "text-slate-600"}`}>{isLive ? "●LIVE" : "○OFF"}</span>
                </div>
              )}
              {stream.facebookRtmpUrl && (
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                  <Activity className="w-3 h-3 text-blue-400" />
                  <span className="flex-1">Facebook</span>
                  <span className={`text-[9px] font-bold ${isLive ? "text-green-400" : "text-slate-600"}`}>{isLive ? "●LIVE" : "○OFF"}</span>
                </div>
              )}
              {!stream.youtubeStreamKey && !stream.facebookRtmpUrl && (
                <div className="text-[9px] text-slate-600 italic">No destinations configured</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── MULTIVIEW + AUDIO ────────────────────────────────── */}
      <div className="px-3 pb-2 flex flex-col gap-2">
        <MultiviewSection />
        <AudioMixerSection />
      </div>

      {/* ── BOTTOM TABS ──────────────────────────────────────── */}
      <div className="border-t border-slate-800">
        <div className="flex items-center">
          {(["chat","guests","analytics","media"] as const).map((tab) => {
            const icons = { chat: MessageSquare, guests: Users, analytics: BarChart2, media: Film };
            const Icon  = icons[tab];
            return (
              <button key={tab}
                onClick={() => { setBottomTab(tab); setShowBottom((v) => bottomTab === tab ? !v : true); }}
                className={`flex items-center gap-1.5 px-4 py-2 text-[10px] font-bold uppercase tracking-widest transition-all border-r border-slate-800 ${
                  showBottom && bottomTab === tab ? "text-sky-400 bg-sky-900/10" : "text-slate-600 hover:text-slate-400 hover:bg-slate-800/30"
                }`}>
                <Icon className="w-3 h-3" />{tab}
              </button>
            );
          })}
          <button onClick={() => setShowBottom((v) => !v)} className="ml-auto px-3 py-2 text-slate-600 hover:text-slate-400">
            {showBottom ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
        {showBottom && (
          <div className="p-3 max-h-40 overflow-y-auto border-t border-slate-800">
            {bottomTab === "chat"      && <ChatTab      stream={stream} />}
            {bottomTab === "guests"    && <GuestsTab />}
            {bottomTab === "analytics" && <AnalyticsTab stream={stream} liveCount={liveCount} />}
            {bottomTab === "media"     && (
              <div className="flex items-center justify-center h-20 text-slate-600 text-xs italic">
                Media Library — coming soon
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// OVERLAY ADMIN — main export
// ═══════════════════════════════════════════════════════════════════

interface OverlayAdminProps {
  streams: StreamConfig[];
  onUpdate: (id: string, data: Partial<StreamConfig>) => Promise<void>;
  onRestart: (id: string) => Promise<void>;
}

export function OverlayAdmin({ streams, onUpdate, onRestart }: OverlayAdminProps) {
  const [expanded, setExpanded] = useState(false);
  const prevActiveRef = useRef(0);

  const activeStreams = streams.filter((s) => s.status === "streaming" || s.status === "reconnecting");

  useEffect(() => {
    if (activeStreams.length > 0 && prevActiveRef.current === 0) setExpanded(true);
    prevActiveRef.current = activeStreams.length;
  }, [activeStreams.length]);

  const anyLive = activeStreams.length > 0;

  return (
    <div className="rounded-xl border border-slate-800 overflow-hidden"
      style={{ background: "linear-gradient(135deg,#06101f 0%,#091527 60%,#060d1a 100%)" }}>

      {/* Collapsible trigger */}
      <button
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/[0.02] transition-colors text-left"
        onClick={() => setExpanded((v) => !v)}>
        <div className={`flex items-center gap-2 text-sm font-bold tracking-wide ${anyLive ? "text-sky-300" : "text-slate-400"}`}>
          <MonitorPlay className="w-4 h-4" />
          Control Room
        </div>
        {anyLive ? (
          <div className="flex items-center gap-2">
            <OnAirDot />
            <span className="text-xs text-slate-500">
              {activeStreams.length} stream{activeStreams.length !== 1 ? "s" : ""} live
            </span>
          </div>
        ) : (
          <span className="text-xs text-slate-600">No active streams</span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {anyLive && <EqBars active />}
          {expanded ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-slate-800">
          {streams.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-600">
              <Tv className="w-8 h-8" />
              <span className="text-sm">No streams configured yet.</span>
              <span className="text-xs">Add a stream above to open the Control Room.</span>
            </div>
          ) : (
            <div className="flex flex-col gap-4 p-4">
              {streams.map((stream, i) => (
                <AdminStreamOverlay key={stream.id} stream={stream} index={i} onUpdate={onUpdate} onRestart={onRestart} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
