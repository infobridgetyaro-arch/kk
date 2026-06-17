import { createCanvas } from "@napi-rs/canvas";
import { Readable } from "stream";

export interface OverlayPosition {
  x: number; // 0–100 % from left
  y: number; // 0–100 % from top
}

export interface OverlayState {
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
  statsActive: boolean;
  statsPosition: OverlayPosition;
  subs: string | null;
  viewers: string | null;
}

export function defaultOverlayState(): OverlayState {
  return {
    newsActive: false,
    newsText: "Welcome to the live stream! Stay tuned for more updates.",
    newsStyle: "Ticker",
    newsPosition: { x: 0, y: 95 },
    adActive: false,
    adText: "Big Sale — 50% Off Today Only!",
    adSub: "Use code LIVE at checkout.",
    adStyle: "Banner",
    adPosition: { x: 0, y: 0 },
    breakActive: false,
    breakText: "Be right back — taking a short break!",
    breakStyle: "Countdown",
    statsActive: true,
    statsPosition: { x: 2, y: 2 },
    subs: null,
    viewers: null,
  };
}

export class OverlayRenderer {
  private canvas: ReturnType<typeof createCanvas>;
  private ctx: ReturnType<ReturnType<typeof createCanvas>["getContext"]>;
  private W: number;
  private H: number;
  private state: OverlayState;
  private readable: Readable;
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private t0 = 0;

  constructor(w: number, h: number, state: OverlayState) {
    this.W = w;
    this.H = h;
    this.state = { ...state };
    this.canvas = createCanvas(w, h);
    this.ctx = this.canvas.getContext("2d");
    this.readable = new Readable({ read() {} });
  }

  updateState(patch: Partial<OverlayState>) {
    Object.assign(this.state, patch);
  }

  getStream(): Readable {
    return this.readable;
  }

  start(fps = 10) {
    this.running = true;
    this.t0 = Date.now();
    const ms = 1000 / fps;

    const tick = () => {
      if (!this.running) return;
      try {
        const buf = this.renderFrame();
        if (!this.readable.push(buf)) {
          this.readable.once("resume", () => {
            if (this.running) this.timer = setTimeout(tick, ms);
          });
          return;
        }
      } catch {
        // swallow render errors — keep the stream alive
      }
      this.timer = setTimeout(tick, ms);
    };
    tick();
  }

  stop() {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    try { this.readable.destroy(); } catch {}
  }

  private elapsed(): number {
    return (Date.now() - this.t0) / 1000;
  }

  private px(pct: number, dim: number): number {
    return Math.round((pct / 100) * dim);
  }

  private renderFrame(): Buffer {
    const { ctx, W, H, state } = this;
    ctx.clearRect(0, 0, W, H);
    const t = this.elapsed();

    if (state.breakActive) {
      this.drawBreak(t);
    } else {
      if (state.adActive) this.drawAd();
      if (state.newsActive) this.drawNews(t);
      this.drawStats();
    }

    return this.canvas.toBuffer("image/png");
  }

  // ─── STATS BAR ────────────────────────────────────────────────────────────

  private drawStats() {
    const { ctx, W, H, state } = this;
    if (!state.subs && !state.viewers) return;

    const x = this.px(state.statsPosition.x, W) || 14;
    const y = this.px(state.statsPosition.y, H) || 14;
    const bh = Math.max(22, Math.round(H * 0.038));
    let cx = x;

    // LIVE badge
    const liveW = Math.round(W * 0.085);
    ctx.fillStyle = "rgba(0,0,0,0.82)";
    ctx.fillRect(cx, y, liveW, bh);
    ctx.fillStyle = "#e53e3e";
    ctx.beginPath();
    ctx.arc(cx + bh * 0.42, y + bh / 2, bh * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.round(bh * 0.5)}px sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("LIVE", cx + bh * 0.82, y + bh / 2);
    cx += liveW + 4;

    const statBadge = (val: string, label: string, color: string) => {
      const bw = Math.round(W * 0.115);
      ctx.fillStyle = "rgba(0,0,0,0.82)";
      ctx.fillRect(cx, y, bw, bh);
      ctx.fillStyle = color;
      ctx.font = `bold ${Math.round(bh * 0.52)}px sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(val, cx + 6, y + bh / 2);
      const tw = ctx.measureText(val).width + 10;
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.font = `${Math.round(bh * 0.38)}px sans-serif`;
      ctx.fillText(label, cx + 6 + tw, y + bh / 2);
      cx += bw + 4;
    };

    if (state.subs) statBadge(state.subs, "subs", "#a78bfa");
    if (state.viewers) statBadge(state.viewers, "viewers", "#34d399");
  }

  // ─── NEWS ─────────────────────────────────────────────────────────────────

  private drawNews(t: number) {
    const { state } = this;
    const xBase = this.px(state.newsPosition.x, this.W);
    const yBase = this.px(state.newsPosition.y, this.H);
    switch (state.newsStyle) {
      case "Breaking":    return this.drawBreaking(yBase);
      case "Lower Third": return this.drawLowerThird(xBase, yBase);
      case "Spotlight":   return this.drawSpotlight();
      case "Crawl":
      case "Ticker":
      default:            return this.drawTicker(t, yBase);
    }
  }

  private drawTicker(t: number, yBase: number) {
    const { ctx, W, H, state } = this;
    const bh = Math.max(32, Math.round(H * 0.056));
    const badgeW = Math.round(W * 0.115);
    const y = yBase > 0 ? Math.min(H - bh, yBase) : H - bh;

    ctx.fillStyle = "rgba(0,0,0,0.93)";
    ctx.fillRect(0, y, W, bh);
    ctx.fillStyle = "#cc0001";
    ctx.fillRect(0, y, badgeW, bh);

    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.round(bh * 0.32)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("● LIVE", badgeW / 2, y + bh / 2);

    const area = W - badgeW - 8;
    ctx.font = `${Math.round(bh * 0.3)}px sans-serif`;
    const full = state.newsText + "     •     " + state.newsText;
    const tw = ctx.measureText(full).width;
    const speed = W * 0.09;
    const offset = (t * speed) % (tw + area);

    ctx.save();
    ctx.beginPath();
    ctx.rect(badgeW + 8, y, area, bh);
    ctx.clip();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 3; i++) {
      ctx.fillText(full, badgeW + 8 - offset + i * (tw + 20), y + bh / 2);
    }
    ctx.restore();
  }

  private drawBreaking(yBase: number) {
    const { ctx, W, H, state } = this;
    const bh = Math.max(44, Math.round(H * 0.068));
    const y = yBase > 0 ? Math.min(H - bh, yBase) : H - bh;
    const badgeW = Math.round(W * 0.12);

    ctx.fillStyle = "#cc0001";
    ctx.fillRect(0, y, W, bh);

    ctx.fillStyle = "#fff";
    ctx.fillRect(10, y + bh * 0.2, badgeW, bh * 0.6);
    ctx.fillStyle = "#cc0001";
    ctx.font = `bold ${Math.round(bh * 0.3)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("BREAKING", 10 + badgeW / 2, y + bh / 2);

    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.round(bh * 0.34)}px sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText(state.newsText, badgeW + 24, y + bh / 2);
  }

  private drawLowerThird(xBase: number, yBase: number) {
    const { ctx, W, H, state } = this;
    const bh = Math.round(H * 0.09);
    const bw = Math.round(W * 0.58);
    const y = yBase > 0 ? Math.min(H - bh, yBase) : H - bh - Math.round(H * 0.07);

    ctx.fillStyle = "#cc0001";
    ctx.fillRect(xBase, y, 5, bh);
    ctx.fillStyle = "rgba(0,0,0,0.9)";
    ctx.fillRect(xBase + 5, y, bw, bh);

    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.round(bh * 0.36)}px sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(state.newsText, xBase + 18, y + bh * 0.12);

    ctx.fillStyle = "#cc0001";
    ctx.font = `bold ${Math.round(bh * 0.24)}px sans-serif`;
    ctx.fillText("BintuNet Live", xBase + 18, y + bh * 0.56);
  }

  private drawSpotlight() {
    const { ctx, W, H, state } = this;
    const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.65);
    g.addColorStop(0, "rgba(0,0,0,0.35)");
    g.addColorStop(1, "rgba(0,0,0,0.82)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const fs = Math.round(Math.min(W, H) * 0.052);
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${fs}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const words = state.newsText.split(" ");
    const maxW = W * 0.72;
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (cur && ctx.measureText(test).width > maxW) { lines.push(cur); cur = w; }
      else cur = test;
    }
    if (cur) lines.push(cur);
    const lh = fs * 1.35;
    lines.forEach((l, i) => ctx.fillText(l, W / 2, H / 2 - (lines.length - 1) * lh / 2 + i * lh));
    ctx.fillStyle = "#cc0001";
    ctx.fillRect(W / 2 - 30, H / 2 + lines.length * lh / 2 + 8, 60, 3);
  }

  // ─── ADS ──────────────────────────────────────────────────────────────────

  private drawAd() {
    const { state } = this;
    const y = this.px(state.adPosition.y, this.H);
    const bh = Math.max(44, Math.round(this.H * 0.068));
    switch (state.adStyle) {
      case "Corner Pop": return this.drawCornerAd();
      case "Fullscreen":
      case "Card":       return this.drawFullscreenAd();
      case "Strip":      return this.drawStripAd(y, bh);
      default:           return this.drawBannerAd(y, bh);
    }
  }

  private drawBannerAd(y: number, bh: number) {
    const { ctx, W, state } = this;
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, "#667eea");
    g.addColorStop(0.5, "#764ba2");
    g.addColorStop(1, "#c850c0");
    ctx.fillStyle = g;
    ctx.fillRect(0, y, W, bh);

    const bw = Math.round(W * 0.09);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(10, y + bh * 0.2, bw, bh * 0.6);
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.round(bh * 0.27)}px sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("SPONSORED", 14, y + bh / 2);

    ctx.font = `bold ${Math.round(bh * 0.33)}px sans-serif`;
    ctx.fillText(state.adText, bw + 24, y + bh * 0.36);
    ctx.font = `${Math.round(bh * 0.24)}px sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillText(state.adSub, bw + 24, y + bh * 0.66);
  }

  private drawStripAd(y: number, bh: number) {
    const { ctx, W, state } = this;
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, "#38ef7d");
    g.addColorStop(1, "#11998e");
    ctx.fillStyle = g;
    ctx.fillRect(0, y, W, bh);
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.round(bh * 0.35)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.adText, W / 2, y + bh / 2);
  }

  private drawCornerAd() {
    const { ctx, W, H, state } = this;
    const bw = Math.round(W * 0.24);
    const bh = Math.round(bw * 0.55);
    const x = this.px(state.adPosition.x, W) || (W - bw - 16);
    const y = this.px(state.adPosition.y, H) || 70;
    ctx.fillStyle = "rgba(246,211,101,0.93)";
    ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.round(bh * 0.3)}px sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(state.adText, x + 10, y + 8);
    ctx.font = `${Math.round(bh * 0.22)}px sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillText("Limited time only", x + 10, y + bh * 0.5);
  }

  private drawFullscreenAd() {
    const { ctx, W, H, state } = this;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#0f0c29");
    g.addColorStop(0.5, "#302b63");
    g.addColorStop(1, "#24243e");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const fs = Math.round(Math.min(W, H) * 0.052);
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${fs}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.adText, W / 2, H * 0.44);
    ctx.font = `${Math.round(fs * 0.65)}px sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillText(state.adSub, W / 2, H * 0.57);
  }

  // ─── BREAK ────────────────────────────────────────────────────────────────

  private drawBreak(t: number) {
    const { state } = this;
    switch (state.breakStyle) {
      case "Neon":    return this.drawNeonBreak(t);
      case "Glass":   return this.drawGlassBreak(t);
      case "Wave":    return this.drawWaveBreak(t);
      case "Minimal": return this.drawMinimalBreak(t);
      default:        return this.drawCountdownBreak(t);
    }
  }

  private countdown(t: number): string {
    const s = Math.max(0, 300 - Math.floor(t));
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
  }

  private drawCountdownBreak(t: number) {
    const { ctx, W, H, state } = this;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#0f0c29"); g.addColorStop(1, "#302b63");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const fs = Math.round(Math.min(W, H) * 0.1);
    ctx.fillStyle = "#fff"; ctx.font = `bold ${fs}px sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(this.countdown(t), W / 2, H * 0.45);
    ctx.font = `${Math.round(fs * 0.24)}px sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText(state.breakText, W / 2, H * 0.59);
    const bw = W * 0.5, bx = (W - bw) / 2, by = H * 0.7;
    ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(bx, by, bw, 4);
    const g2 = ctx.createLinearGradient(bx, by, bx + bw, by);
    g2.addColorStop(0, "#667eea"); g2.addColorStop(1, "#a78bfa");
    ctx.fillStyle = g2;
    ctx.fillRect(bx, by, bw * Math.max(0, 300 - Math.floor(t)) / 300, 4);
  }

  private drawNeonBreak(t: number) {
    const { ctx, W, H, state } = this;
    ctx.fillStyle = "#04040c"; ctx.fillRect(0, 0, W, H);
    const fs = Math.round(Math.min(W, H) * 0.1);
    ctx.fillStyle = "#00fff0"; ctx.font = `bold ${fs}px sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.shadowColor = "#00fff0"; ctx.shadowBlur = 20;
    ctx.fillText(this.countdown(t), W / 2, H * 0.45);
    ctx.shadowBlur = 0;
    ctx.font = `${Math.round(fs * 0.22)}px sans-serif`;
    ctx.fillStyle = "rgba(0,255,240,0.65)";
    ctx.fillText(state.breakText, W / 2, H * 0.59);
  }

  private drawGlassBreak(t: number) {
    const { ctx, W, H, state } = this;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#4158d0"); g.addColorStop(0.46, "#c850c0"); g.addColorStop(1, "#ffcc70");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const bw = W * 0.55, bh = H * 0.38, bx = (W - bw) / 2, by = (H - bh) / 2;
    ctx.fillStyle = "rgba(0,0,0,0.52)"; ctx.fillRect(bx, by, bw, bh);
    const fs = Math.round(Math.min(W, H) * 0.09);
    ctx.fillStyle = "#fff"; ctx.font = `bold ${fs}px sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(this.countdown(t), W / 2, H * 0.45);
    ctx.font = `${Math.round(fs * 0.27)}px sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText(state.breakText, W / 2, H * 0.59);
  }

  private drawWaveBreak(t: number) {
    const { ctx, W, H, state } = this;
    ctx.fillStyle = "#0f2027"; ctx.fillRect(0, 0, W, H);
    const fs = Math.round(Math.min(W, H) * 0.1);
    ctx.fillStyle = "#fff"; ctx.font = `bold ${fs}px sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(this.countdown(t), W / 2, H * 0.45);
    ctx.font = `${Math.round(fs * 0.23)}px sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fillText(state.breakText, W / 2, H * 0.59);
  }

  private drawMinimalBreak(t: number) {
    const { ctx, W, H, state } = this;
    ctx.fillStyle = "#0a0a12"; ctx.fillRect(0, 0, W, H);
    const fs = Math.round(Math.min(W, H) * 0.1);
    ctx.fillStyle = "#fff"; ctx.font = `bold ${fs}px sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(this.countdown(t), W / 2, H / 2);
    ctx.font = `${Math.round(fs * 0.23)}px sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.fillText(state.breakText, W / 2, H / 2 + fs * 0.85);
  }
}
