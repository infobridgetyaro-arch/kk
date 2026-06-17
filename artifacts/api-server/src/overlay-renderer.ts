import { createCanvas } from "@napi-rs/canvas";
import { Readable } from "stream";

export interface OverlayPosition {
  x: number; // 0–100 % from left
  y: number; // 0–100 % from top
}

export interface ChatBurnMessage {
  name: string;
  text: string;
  color?: string;
  ts: number;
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
  subsOverlayActive: boolean;
  subsStyle: string;
  subsPosition: OverlayPosition;
  subsGoal: number;
  chatBurnActive: boolean;
  chatBurnStyle: string;
  chatBurnPosition: OverlayPosition;
  chatBurnMessages: ChatBurnMessage[];

  // ── Background gradient (rendered by the background pipe, BEHIND the video) ──
  bgGradientActive: boolean;
  bgGradient1: string;
  bgGradient2: string;
  bgGradientOpacity: number; // 0–1

  // ── Mobile (portrait) position overrides ─────────────────────────────────
  mobileStatsPosition: OverlayPosition;
  mobileSubsPosition: OverlayPosition;
  mobileChatBurnPosition: OverlayPosition;
  mobileNewsPosition: OverlayPosition;
  mobileAdPosition: OverlayPosition;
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
    subsOverlayActive: false,
    subsStyle: "HUD",
    subsPosition: { x: 72, y: 2 },
    subsGoal: 1000000,
    chatBurnActive: false,
    chatBurnStyle: "Bubble",
    chatBurnPosition: { x: 2, y: 62 },
    chatBurnMessages: [],
    bgGradientActive: false,
    bgGradient1: "#0f0c29",
    bgGradient2: "#302b63",
    bgGradientOpacity: 1.0,
    mobileStatsPosition: { x: 2, y: 2 },
    mobileSubsPosition: { x: 60, y: 2 },
    mobileChatBurnPosition: { x: 2, y: 55 },
    mobileNewsPosition: { x: 0, y: 92 },
    mobileAdPosition: { x: 0, y: 0 },
  };
}

/**
 * renderMode:
 *   'bg'  — background pipe: only renders the gradient fill (behind the video).
 *            Outputs a transparent PNG when gradient is off.
 *   'ui'  — UI pipe: renders all overlays (chat, news, stats, subs, break screen)
 *            on a transparent background. Break screen fully covers the video.
 */
export type RendererMode = "bg" | "ui";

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
  private readonly isVertical: boolean;
  private readonly renderMode: RendererMode;

  private readonly FADE_SPEED = 0.18;

  // Alphas used by the UI renderer
  private alphas = {
    news:     0,
    ad:       0,
    break:    0,
    stats:    0,
    subs:     0,
    chatBurn: 0,
    // bg renderer uses this separately
    bgGrad:   0,
  };

  private _panelAlpha = 1;

  constructor(w: number, h: number, state: OverlayState, isVertical = false, renderMode: RendererMode = "ui") {
    this.W = w;
    this.H = h;
    this.state = { ...state };
    this.canvas = createCanvas(w, h);
    this.ctx = this.canvas.getContext("2d");
    this.readable = new Readable({ read() {} });
    this.isVertical = isVertical;
    this.renderMode = renderMode;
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
        // keep streaming even on render errors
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

  /** Pick the correct position for this renderer's orientation. */
  private pos(desktopPos: OverlayPosition, mobilePos: OverlayPosition): OverlayPosition {
    return this.isVertical ? mobilePos : desktopPos;
  }

  private stepAlpha(cur: number, target: number): number {
    if (cur < target) return Math.min(target, cur + this.FADE_SPEED);
    if (cur > target) return Math.max(0, cur - this.FADE_SPEED);
    return cur;
  }

  private withPanelAlpha(alpha: number, fn: () => void): void {
    if (alpha < 0.01) return;
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = alpha;
    this._panelAlpha = alpha;
    fn();
    ctx.restore();
    this._panelAlpha = 1;
  }

  private renderFrame(): Buffer {
    const { ctx, W, H } = this;
    ctx.clearRect(0, 0, W, H);

    // ── BACKGROUND PIPE ────────────────────────────────────────────────────
    if (this.renderMode === "bg") {
      const target = this.state.bgGradientActive ? (this.state.bgGradientOpacity ?? 1) : 0;
      this.alphas.bgGrad = this.stepAlpha(this.alphas.bgGrad, target);
      this.withPanelAlpha(this.alphas.bgGrad, () => this.drawBackground());
      return this.canvas.toBuffer("image/png");
    }

    // ── UI PIPE ────────────────────────────────────────────────────────────
    const t = this.elapsed();
    const wantBreak = this.state.breakActive ? 1 : 0;
    const nonBreak = 1 - this.alphas.break;

    this.alphas.news     = this.stepAlpha(this.alphas.news,     this.state.newsActive      && !this.state.breakActive ? 1 : 0);
    this.alphas.ad       = this.stepAlpha(this.alphas.ad,       this.state.adActive        && !this.state.breakActive ? 1 : 0);
    this.alphas.subs     = this.stepAlpha(this.alphas.subs,     this.state.subsOverlayActive && !!this.state.subs && !this.state.breakActive ? 1 : 0);
    this.alphas.chatBurn = this.stepAlpha(this.alphas.chatBurn, this.state.chatBurnActive   && this.state.chatBurnMessages.length > 0 && !this.state.breakActive ? 1 : 0);
    this.alphas.stats    = this.stepAlpha(this.alphas.stats,    !!(this.state.subs || this.state.viewers) && !this.state.breakActive ? 1 : 0);
    this.alphas.break    = this.stepAlpha(this.alphas.break,    wantBreak);

    this.withPanelAlpha(this.alphas.ad       * nonBreak, () => this.drawAd());
    this.withPanelAlpha(this.alphas.news     * nonBreak, () => this.drawNews(t));
    this.withPanelAlpha(this.alphas.subs     * nonBreak, () => this.drawSubsOverlay(t));
    this.withPanelAlpha(this.alphas.chatBurn * nonBreak, () => this.drawChatBurn(t));
    this.withPanelAlpha(this.alphas.stats    * nonBreak, () => this.drawStats());
    this.withPanelAlpha(this.alphas.break,               () => this.drawBreak(t));

    return this.canvas.toBuffer("image/png");
  }

  // ── BACKGROUND GRADIENT ────────────────────────────────────────────────────

  private drawBackground() {
    const { ctx, W, H, state } = this;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, state.bgGradient1 || "#0f0c29");
    g.addColorStop(1, state.bgGradient2 || "#302b63");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // ── STATS BAR ──────────────────────────────────────────────────────────────

  private drawStats() {
    const { ctx, W, H, state } = this;
    if (!state.subs && !state.viewers) return;

    const effPos = this.pos(state.statsPosition, state.mobileStatsPosition);
    const x = this.px(effPos.x, W) || 14;
    const y = this.px(effPos.y, H) || 14;
    const bh = Math.max(22, Math.round(H * 0.038));
    // Use wider badge on mobile so "LIVE" text fits
    const liveWFrac = this.isVertical ? 0.13 : 0.085;
    const statWFrac = this.isVertical ? 0.16 : 0.115;
    let cx = x;

    const liveW = Math.round(W * liveWFrac);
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
      const bw = Math.round(W * statWFrac);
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

  // ── SUBSCRIBER COUNT OVERLAY ───────────────────────────────────────────────

  private drawSubsOverlay(t: number) {
    switch (this.state.subsStyle) {
      case "Minimal":   return this.drawMinimalCounter();
      case "Animated":  return this.drawAnimatedCounter(t);
      case "Card":      return this.drawCardBadge();
      case "Goal":      return this.drawGoalBar();
      case "HUD":
      default:          return this.drawHUDCounter();
    }
  }

  private drawMinimalCounter() {
    const { ctx, W, H, state } = this;
    const effPos = this.pos(state.subsPosition, state.mobileSubsPosition);
    const x = this.px(effPos.x, W);
    const y = this.px(effPos.y, H);
    const fs = Math.round(Math.min(W, H) * 0.062);
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${fs}px sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.shadowColor = "rgba(0,0,0,0.8)";
    ctx.shadowBlur = 8;
    ctx.fillText(state.subs!, x, y);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = `${Math.round(fs * 0.38)}px sans-serif`;
    ctx.fillText("SUBSCRIBERS", x, y + fs + 4);
  }

  private drawAnimatedCounter(t: number) {
    const { ctx, W, H, state } = this;
    const effPos = this.pos(state.subsPosition, state.mobileSubsPosition);
    const x = this.px(effPos.x, W);
    const y = this.px(effPos.y, H);
    const bw = Math.round(W * 0.22);
    const bh = Math.round(H * 0.1);
    const glow = 0.5 + 0.5 * Math.sin(t * 2.5);
    ctx.fillStyle = "rgba(0,0,0,0.78)";
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = `rgba(167,139,250,${0.4 + glow * 0.5})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, bw, bh);
    ctx.shadowColor = `rgba(167,139,250,${glow * 0.6})`;
    ctx.shadowBlur = 12;
    const fs = Math.round(bh * 0.44);
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${fs}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.subs!, x + bw / 2, y + bh * 0.43);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(167,139,250,0.85)";
    ctx.font = `bold ${Math.round(bh * 0.22)}px sans-serif`;
    ctx.fillText("SUBSCRIBERS", x + bw / 2, y + bh * 0.77);
  }

  private drawCardBadge() {
    const { ctx, W, H, state } = this;
    const effPos = this.pos(state.subsPosition, state.mobileSubsPosition);
    const x = this.px(effPos.x, W);
    const y = this.px(effPos.y, H);
    const bw = Math.round(W * 0.26);
    const bh = Math.round(H * 0.11);
    const iconSz = Math.round(bh * 0.56);
    const g = ctx.createLinearGradient(x, y, x + bw, y + bh);
    g.addColorStop(0, "rgba(20,20,40,0.88)");
    g.addColorStop(1, "rgba(40,20,80,0.85)");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = "rgba(167,139,250,0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, bw, bh);
    const cx2 = x + bh / 2;
    const cy2 = y + bh / 2;
    ctx.fillStyle = "#a78bfa";
    ctx.beginPath();
    ctx.arc(cx2, cy2, iconSz / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.round(iconSz * 0.5)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("▶", cx2, cy2);
    const tx = x + bh + 8;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = `${Math.round(bh * 0.2)}px sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("SUBSCRIBERS", tx, y + bh * 0.14);
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.round(bh * 0.42)}px sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillText(state.subs!, tx, y + bh * 0.6);
  }

  private drawHUDCounter() {
    const { ctx, W, H, state } = this;
    const effPos = this.pos(state.subsPosition, state.mobileSubsPosition);
    const x = this.px(effPos.x, W);
    const y = this.px(effPos.y, H);
    const bh = Math.max(20, Math.round(H * 0.038));
    const bw = Math.round(W * 0.14);
    ctx.fillStyle = "rgba(0,0,0,0.82)";
    ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = "#a78bfa";
    ctx.fillRect(x, y, 3, bh);
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.round(bh * 0.5)}px sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`SUBS: ${state.subs}`, x + 8, y + bh / 2);
  }

  private drawGoalBar() {
    const { ctx, W, H, state } = this;
    const effPos = this.pos(state.subsPosition, state.mobileSubsPosition);
    const x = this.px(effPos.x, W);
    const y = this.px(effPos.y, H);
    const bw = Math.round(W * 0.3);
    const bh = Math.round(H * 0.075);
    const rawSubs = state.subs || "0";
    let currentNum = parseFloat(rawSubs);
    if (rawSubs.endsWith("M")) currentNum *= 1_000_000;
    else if (rawSubs.endsWith("K")) currentNum *= 1_000;
    const progress = Math.min(1, currentNum / Math.max(1, state.subsGoal));
    ctx.fillStyle = "rgba(0,0,0,0.82)";
    ctx.fillRect(x, y, bw, bh);
    const barY = y + bh * 0.58;
    const barH = Math.round(bh * 0.2);
    const barX = x + 8;
    const barW = bw - 16;
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(barX, barY, barW, barH);
    const fg = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    fg.addColorStop(0, "#667eea"); fg.addColorStop(1, "#a78bfa");
    ctx.fillStyle = fg;
    ctx.fillRect(barX, barY, Math.round(barW * progress), barH);
    const fs = Math.round(bh * 0.3);
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${fs}px sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(rawSubs, x + 8, y + bh * 0.08);
    const goalFmt = this.formatGoal(state.subsGoal);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.font = `${Math.round(fs * 0.8)}px sans-serif`;
    ctx.fillText(` / ${goalFmt} goal`, x + 8 + ctx.measureText(rawSubs).width, y + bh * 0.12);
    ctx.fillStyle = "rgba(167,139,250,0.9)";
    ctx.font = `bold ${Math.round(fs * 0.7)}px sans-serif`;
    ctx.textAlign = "right";
    ctx.fillText(`${Math.round(progress * 100)}%`, x + bw - 8, y + bh * 0.1);
  }

  private formatGoal(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(n % 1_000 === 0 ? 0 : 1)}K`;
    return String(n);
  }

  // ── CHAT BURN-IN ───────────────────────────────────────────────────────────

  private drawChatBurn(t: number) {
    const style = this.state.chatBurnStyle;
    if (this.isVertical) {
      // Mobile-native layouts
      switch (style) {
        case "Float":     return this.drawFloatChat();
        case "Sidebar":   return this.drawSidebarChatMobile();
        case "Highlight": return this.drawHighlightChat();
        case "Ticker":    return this.drawTickerChat(t);
        case "Bubble":
        default:          return this.drawBubbleChatMobile();
      }
    }
    switch (style) {
      case "Float":     return this.drawFloatChat();
      case "Sidebar":   return this.drawSidebarChat();
      case "Highlight": return this.drawHighlightChat();
      case "Ticker":    return this.drawTickerChat(t);
      case "Bubble":
      default:          return this.drawBubbleChat();
    }
  }

  // Desktop bubble chat
  private drawBubbleChat() {
    const { ctx, W, H, state } = this;
    const msgs = state.chatBurnMessages.slice(-4);
    if (!msgs.length) return;
    const effPos = this.pos(state.chatBurnPosition, state.mobileChatBurnPosition);
    const bx = this.px(effPos.x, W);
    const by = this.px(effPos.y, H);
    const maxBubbleW = Math.round(W * 0.45);
    const lineH = Math.round(H * 0.05);
    const fontSize = Math.round(lineH * 0.36);
    const avatarR = Math.round(lineH * 0.32);
    msgs.forEach((msg, i) => {
      const my = by + i * (lineH + 5);
      if (my > H - lineH) return;
      ctx.fillStyle = "rgba(0,0,0,0.76)";
      ctx.fillRect(bx, my, maxBubbleW, lineH);
      ctx.fillStyle = msg.color || "#667eea";
      ctx.beginPath();
      ctx.arc(bx + avatarR + 6, my + lineH / 2, avatarR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = `bold ${Math.round(avatarR * 0.95)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((msg.name[0] || "?").toUpperCase(), bx + avatarR + 6, my + lineH / 2);
      const nameX = bx + avatarR * 2 + 14;
      ctx.font = `bold ${fontSize}px sans-serif`;
      ctx.textAlign = "left";
      ctx.fillStyle = msg.color || "#a78bfa";
      ctx.fillText(msg.name, nameX, my + lineH / 2);
      const nameW = ctx.measureText(msg.name).width;
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ctx.font = `${Math.round(fontSize * 0.9)}px sans-serif`;
      const msgX = nameX + nameW + 6;
      const available = maxBubbleW - (msgX - bx) - 8;
      let txt = msg.text;
      while (txt.length > 3 && ctx.measureText(txt).width > available) txt = txt.slice(0, -4) + "…";
      ctx.fillText(txt, msgX, my + lineH / 2);
    });
  }

  // Mobile bubble chat — wider bubbles, full-width stack, no avatar for narrow canvas
  private drawBubbleChatMobile() {
    const { ctx, W, H, state } = this;
    const msgs = state.chatBurnMessages.slice(-5);
    if (!msgs.length) return;
    const effPos = this.pos(state.chatBurnPosition, state.mobileChatBurnPosition);
    const bx = this.px(effPos.x, W);
    const by = this.px(effPos.y, H);
    const maxBubbleW = Math.round(W * 0.9);
    const lineH = Math.round(H * 0.038);  // slightly smaller for portrait
    const fontSize = Math.round(lineH * 0.38);
    msgs.forEach((msg, i) => {
      const my = by + i * (lineH + 4);
      if (my > H - lineH) return;
      ctx.fillStyle = "rgba(0,0,0,0.78)";
      ctx.fillRect(bx, my, maxBubbleW, lineH);
      // Colour left-edge accent
      ctx.fillStyle = msg.color || "#667eea";
      ctx.fillRect(bx, my, 3, lineH);
      // Name
      const nameStr = msg.name + ": ";
      ctx.font = `bold ${fontSize}px sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = msg.color || "#a78bfa";
      ctx.fillText(nameStr, bx + 8, my + lineH / 2);
      const nameW = ctx.measureText(nameStr).width;
      // Message text
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ctx.font = `${Math.round(fontSize * 0.92)}px sans-serif`;
      const available = maxBubbleW - nameW - 16;
      let txt = msg.text;
      while (txt.length > 3 && ctx.measureText(txt).width > available) txt = txt.slice(0, -4) + "…";
      ctx.fillText(txt, bx + 8 + nameW, my + lineH / 2);
    });
  }

  private drawFloatChat() {
    const { ctx, W, H, state } = this;
    const now = Date.now();
    const effPos = this.pos(state.chatBurnPosition, state.mobileChatBurnPosition);
    const baseX = this.px(effPos.x, W);
    const baseY = this.px(effPos.y, H);
    const lifetimeSec = 5;
    const fontSize = Math.round(H * 0.038);
    for (const msg of state.chatBurnMessages) {
      const ageSec = (now - msg.ts) / 1000;
      if (ageSec > lifetimeSec) continue;
      const hash = [...msg.name].reduce((acc, c) => acc + c.charCodeAt(0), 0);
      const spread = (hash % 11) / 10;
      const mx = baseX + Math.round(spread * Math.min(W * 0.4, W - baseX - fontSize * 8));
      const my = baseY - Math.round((ageSec / lifetimeSec) * H * 0.25);
      const alpha = ageSec > lifetimeSec * 0.7 ? 1 - (ageSec - lifetimeSec * 0.7) / (lifetimeSec * 0.3) : 1;
      if (alpha <= 0) continue;
      ctx.globalAlpha = this._panelAlpha * alpha;
      ctx.font = `bold ${fontSize}px sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const label = `${msg.name}: ${msg.text}`;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillRect(mx - 4, my - fontSize * 0.7, tw + 8, fontSize * 1.4);
      ctx.fillStyle = msg.color || "#a78bfa";
      ctx.fillText(`${msg.name}:`, mx, my);
      const nw = ctx.measureText(`${msg.name}:`).width;
      ctx.fillStyle = "#fff";
      ctx.fillText(` ${msg.text}`, mx + nw, my);
      ctx.globalAlpha = 1;
    }
  }

  private drawSidebarChat() {
    const { ctx, W, H, state } = this;
    const msgs = state.chatBurnMessages.slice(-8);
    if (!msgs.length) return;
    const effPos = this.pos(state.chatBurnPosition, state.mobileChatBurnPosition);
    const panelW = Math.round(W * 0.3);
    const px2 = this.px(effPos.x, W);
    const py2 = this.px(effPos.y, H);
    const panelH = Math.min(H - py2 - 8, msgs.length * Math.round(H * 0.06) + 16);
    const lineH = Math.round((panelH - 16) / msgs.length);
    const fontSize = Math.round(lineH * 0.38);
    ctx.fillStyle = "rgba(0,0,0,0.72)";
    ctx.fillRect(px2, py2, panelW, panelH);
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 1;
    ctx.strokeRect(px2, py2, panelW, panelH);
    msgs.forEach((msg, i) => {
      const my = py2 + 8 + i * lineH;
      ctx.font = `bold ${fontSize}px sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = msg.color || "#a78bfa";
      const nameStr = msg.name + ": ";
      ctx.fillText(nameStr, px2 + 8, my);
      const nameW = ctx.measureText(nameStr).width;
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.font = `${Math.round(fontSize * 0.92)}px sans-serif`;
      const available = panelW - 16 - nameW;
      let txt = msg.text;
      while (txt.length > 3 && ctx.measureText(txt).width > available) txt = txt.slice(0, -4) + "…";
      ctx.fillText(txt, px2 + 8 + nameW, my);
    });
  }

  // Mobile sidebar — wider panel suited for portrait canvas
  private drawSidebarChatMobile() {
    const { ctx, W, H, state } = this;
    const msgs = state.chatBurnMessages.slice(-6);
    if (!msgs.length) return;
    const effPos = this.pos(state.chatBurnPosition, state.mobileChatBurnPosition);
    const panelW = Math.round(W * 0.88);
    const px2 = this.px(effPos.x, W);
    const py2 = this.px(effPos.y, H);
    const lineH = Math.round(H * 0.038);
    const panelH = msgs.length * (lineH + 4) + 12;
    const fontSize = Math.round(lineH * 0.38);
    ctx.fillStyle = "rgba(0,0,0,0.72)";
    ctx.fillRect(px2, py2, panelW, panelH);
    msgs.forEach((msg, i) => {
      const my = py2 + 6 + i * (lineH + 4);
      ctx.font = `bold ${fontSize}px sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = msg.color || "#a78bfa";
      const nameStr = msg.name + ": ";
      ctx.fillText(nameStr, px2 + 8, my);
      const nameW = ctx.measureText(nameStr).width;
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.font = `${Math.round(fontSize * 0.92)}px sans-serif`;
      const available = panelW - 16 - nameW;
      let txt = msg.text;
      while (txt.length > 3 && ctx.measureText(txt).width > available) txt = txt.slice(0, -4) + "…";
      ctx.fillText(txt, px2 + 8 + nameW, my);
    });
  }

  private drawHighlightChat() {
    const { ctx, W, H, state } = this;
    const msgs = state.chatBurnMessages;
    if (!msgs.length) return;
    const msg = msgs[msgs.length - 1];
    const effPos = this.pos(state.chatBurnPosition, state.mobileChatBurnPosition);
    const bw = this.isVertical ? Math.round(W * 0.88) : Math.round(W * 0.55);
    const bh = Math.round(H * 0.14);
    const bx = this.px(effPos.x, W);
    const by = this.px(effPos.y, H);
    const g = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    g.addColorStop(0, "rgba(10,10,30,0.92)");
    g.addColorStop(1, "rgba(25,10,60,0.92)");
    ctx.fillStyle = g;
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = msg.color || "#a78bfa";
    ctx.fillRect(bx, by, 4, bh);
    const fs1 = Math.round(bh * 0.26);
    ctx.font = `bold ${fs1}px sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = msg.color || "#a78bfa";
    ctx.fillText(msg.name, bx + 14, by + bh * 0.12);
    const fs2 = Math.round(bh * 0.33);
    ctx.font = `${fs2}px sans-serif`;
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "top";
    let txt = msg.text;
    while (txt.length > 3 && ctx.measureText(txt).width > bw - 24) txt = txt.slice(0, -4) + "…";
    ctx.fillText(txt, bx + 14, by + bh * 0.46);
  }

  private drawTickerChat(t: number) {
    const { ctx, W, H, state } = this;
    const msgs = state.chatBurnMessages.slice(-12);
    if (!msgs.length) return;
    const effPos = this.pos(state.chatBurnPosition, state.mobileChatBurnPosition);
    const bh = Math.max(28, Math.round(H * 0.05));
    const by2 = this.px(effPos.y, H);
    const y = by2 > 0 ? Math.min(H - bh, by2) : H - bh;
    ctx.fillStyle = "rgba(0,0,0,0.88)";
    ctx.fillRect(0, y, W, bh);
    const badge = Math.round(W * 0.09);
    ctx.fillStyle = "#34d399";
    ctx.fillRect(0, y, badge, bh);
    ctx.fillStyle = "#000";
    ctx.font = `bold ${Math.round(bh * 0.34)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CHAT", badge / 2, y + bh / 2);
    const full = msgs.map((m) => `${m.name}: ${m.text}`).join("   •   ") + "   •   ";
    ctx.font = `${Math.round(bh * 0.32)}px sans-serif`;
    const tw = ctx.measureText(full).width;
    const area = W - badge - 8;
    const speed = W * 0.07;
    const offset = (t * speed) % (tw || 1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(badge + 8, y, area, bh);
    ctx.clip();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 3; i++) ctx.fillText(full, badge + 8 - offset + i * (tw + 20), y + bh / 2);
    ctx.restore();
  }

  // ── NEWS ───────────────────────────────────────────────────────────────────

  private drawNews(t: number) {
    const { state } = this;
    const effPos = this.pos(state.newsPosition, state.mobileNewsPosition);
    const xBase = this.px(effPos.x, this.W);
    const yBase = this.px(effPos.y, this.H);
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
    const badgeW = Math.round(W * (this.isVertical ? 0.18 : 0.115));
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
    for (let i = 0; i < 3; i++) ctx.fillText(full, badgeW + 8 - offset + i * (tw + 20), y + bh / 2);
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
    const bw = Math.round(W * (this.isVertical ? 0.85 : 0.58));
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

  // ── ADS ────────────────────────────────────────────────────────────────────

  private drawAd() {
    const { state } = this;
    const effPos = this.pos(state.adPosition, state.mobileAdPosition);
    const y = this.px(effPos.y, this.H);
    const bh = Math.max(44, Math.round(this.H * 0.068));
    switch (state.adStyle) {
      case "Corner Pop":  return this.drawCornerAd();
      case "Fullscreen":
      case "Card":        return this.drawFullscreenAd();
      case "Strip":       return this.drawStripAd(y, bh);
      default:            return this.drawBannerAd(y, bh);
    }
  }

  private drawBannerAd(y: number, bh: number) {
    const { ctx, W, state } = this;
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, "#667eea"); g.addColorStop(0.5, "#764ba2"); g.addColorStop(1, "#c850c0");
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
    g.addColorStop(0, "#38ef7d"); g.addColorStop(1, "#11998e");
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
    const effPos = this.pos(state.adPosition, state.mobileAdPosition);
    const bw = Math.round(W * 0.24);
    const bh = Math.round(bw * 0.55);
    const x = this.px(effPos.x, W) || (W - bw - 16);
    const y = this.px(effPos.y, H) || 70;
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
    g.addColorStop(0, "#0f0c29"); g.addColorStop(0.5, "#302b63"); g.addColorStop(1, "#24243e");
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

  // ── BREAK SCREEN (UI pipe — covers everything with opaque fill) ────────────

  private drawBreak(t: number) {
    switch (this.state.breakStyle) {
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
