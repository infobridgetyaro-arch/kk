import { ChildProcess, spawn } from "child_process";
import { storage } from "./storage";
import { logger } from "./lib/logger";
import { getTikTokStreamUrl } from "./tiktok-extractor";
import { getYouTubeStreamUrl } from "./youtube-source";
import type { WebSocket } from "ws";
import type { StreamConfig } from "./schema";
import { OverlayRenderer, defaultOverlayState, type OverlayState } from "./overlay-renderer";

interface StreamProcess {
  ffmpegProcess?: ChildProcess;
  bgRenderer?: OverlayRenderer;   // fd 3 — gradient background pipe
  uiRenderer?: OverlayRenderer;   // fd 4 — chat/news/stats/break pipe
  muted: boolean;
  autoRestart: boolean;
  watchdog?: NodeJS.Timeout;
  inputUrl?: string;
  sourceType?: string;
  urlExpired?: boolean;
}

const activeStreams = new Map<string, StreamProcess>();
const wsClients = new Set<WebSocket>();

// Current overlay state shared across all renderers
let currentOverlayState: OverlayState = defaultOverlayState();

// Camera page links: streamId → public URL (set by routes when a token is generated)
const cameraLinks = new Map<string, string>();
export function setCameraLink(streamId: string, url: string) { cameraLinks.set(streamId, url); }
export function clearCameraLink(streamId: string) { cameraLinks.delete(streamId); }

export function addWSClient(ws: WebSocket) {
  wsClients.add(ws);
  ws.on("close", () => wsClients.delete(ws));
}

export function broadcastGlobal(type: string, data: any) {
  const json = JSON.stringify({ type, streamId: null, data });
  wsClients.forEach((ws) => {
    if (ws.readyState === ws.OPEN) ws.send(json);
  });
}

export function broadcastStream(streamId: string, type: string, data: any) {
  broadcast({ type, streamId, data });
}

function broadcast(msg: { type: string; streamId: string; data: any }) {
  const json = JSON.stringify(msg);
  wsClients.forEach((ws) => {
    if (ws.readyState === ws.OPEN) ws.send(json);
  });
}

function sendLog(streamId: string, line: string) {
  const timestamp = new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  broadcast({ type: "log", streamId, data: `[${timestamp}] ${line}` });
}

function sendStatus(streamId: string, status: string) {
  storage.updateStream(streamId, { status: status as any });
  broadcast({ type: "status", streamId, data: status });
}

/** Push new overlay state to all running stream renderers — no FFmpeg restart needed */
export function updateStreamOverlays(patch: Partial<OverlayState>) {
  currentOverlayState = { ...currentOverlayState, ...patch };
  activeStreams.forEach((proc) => {
    proc.bgRenderer?.updateState(currentOverlayState);
    proc.uiRenderer?.updateState(currentOverlayState);
  });
}


function buildFFmpegArgs(
  stream: StreamConfig,
  inputUrl: string,
  outputs: string[],
  sourceType: string,
): string[] {
  const fps = parseInt(stream.fps);
  const isVertical = stream.ratio === "mobile";

  const scaleW = isVertical ? 480 : 854;
  const scaleH = isVertical ? 854 : 480;

  let bitrate = "1200k";
  let maxrate = "1500k";
  let bufsize = "2000k";

  if (stream.quality === "best") {
    bitrate = "1500k";
    maxrate = "1800k";
    bufsize = "2500k";
  } else if (stream.quality === "720p") {
    bitrate = "1200k";
    maxrate = "1500k";
    bufsize = "2000k";
  } else {
    bitrate = "800k";
    maxrate = "1000k";
    bufsize = "1500k";
  }

  const args: string[] = ["-loglevel", "info"];

  // ── Input 0: source stream ────────────────────────────────────────────────
  if (sourceType === "camera") {
    const isNetworkUrl =
      inputUrl.startsWith("rtsp://") ||
      inputUrl.startsWith("rtsps://") ||
      inputUrl.startsWith("http://") ||
      inputUrl.startsWith("https://");

    if (isNetworkUrl) {
      args.push("-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "10");
      args.push("-i", inputUrl);
    } else {
      const isWin = process.platform === "win32";
      const isMac = process.platform === "darwin";
      if (isWin) {
        args.push("-f", "dshow", "-i", `video=${inputUrl}`);
      } else if (isMac) {
        args.push("-f", "avfoundation", "-framerate", String(fps), "-i", inputUrl);
      } else {
        args.push("-f", "v4l2", "-framerate", String(fps), "-i", inputUrl);
      }
    }
  } else if (sourceType === "youtube") {
    args.push("-i", inputUrl);
  } else {
    args.push(
      "-user_agent",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "-referer",
      "https://www.tiktok.com/",
      "-i",
      inputUrl,
    );
  }

  // ── Input 1: background gradient PNG pipe (fd 3) ─────────────────────────
  // Gradient fill rendered by the bg renderer — sits BEHIND the video
  args.push(
    "-f", "image2pipe",
    "-framerate", "10",
    "-vcodec", "png",
    "-i", "pipe:3",
  );

  // ── Input 2: UI overlay PNG pipe (fd 4) ───────────────────────────────────
  // Chat / news / stats / break rendered by the ui renderer — sits on TOP
  args.push(
    "-f", "image2pipe",
    "-framerate", "10",
    "-vcodec", "png",
    "-i", "pipe:4",
  );

  args.push("-threads", "2");

  // ── Filter graph ──────────────────────────────────────────────────────────
  // 1. Letterbox the source video (fit-scale + transparent padding) so the
  //    gradient background shows through the bars.
  // 2. Composite: gradient_bg → letterboxed_video → UI overlay
  const filterGraph = [
    // Letterbox: scale to fit, then pad to full frame with transparent pixels
    `[0:v]scale=${scaleW}:${scaleH}:force_original_aspect_ratio=decrease,format=yuva420p,pad=${scaleW}:${scaleH}:(ow-iw)/2:(oh-ih)/2:color=black@0.0,setsar=1[_vid]`,
    // Scale background PNG
    `[1:v]scale=${scaleW}:${scaleH}[_bg]`,
    // Composite: bg underneath letterboxed video (bg shows in transparent bars)
    `[_bg][_vid]overlay=0:0:format=auto[_composed]`,
    // Scale UI overlay PNG
    `[2:v]scale=${scaleW}:${scaleH}[_ui]`,
    // UI elements on top of everything
    `[_composed][_ui]overlay=0:0:format=auto,format=yuv420p[_final]`,
  ].join(";");

  args.push("-filter_complex", filterGraph);
  args.push("-map", "[_final]");
  args.push("-map", "0:a?");

  args.push(
    "-c:v", "libx264",
    "-preset", "ultrafast",
    "-tune", "zerolatency",
    "-b:v", bitrate,
    "-maxrate", maxrate,
    "-bufsize", bufsize,
    "-profile:v", "baseline",
    "-level", "3.0",
    "-pix_fmt", "yuv420p",
    "-g", String(fps * 2),
    "-r", String(fps),
    "-flags", "+global_header",
  );

  args.push(
    "-c:a", "aac",
    "-b:a", "96k",
    "-ar", "44100",
    "-ac", "2",
    "-af",
    stream.muted
      ? "volume=0,aresample=async=1:first_pts=0"
      : "aresample=async=1:first_pts=0",
  );

  if (outputs.length === 1) {
    args.push("-f", "flv", "-flvflags", "no_duration_filesize", outputs[0]);
  } else {
    const teeOutputs = outputs
      .map((o) => `[f=flv:flvflags=no_duration_filesize:onfail=ignore]${o}`)
      .join("|");
    args.push("-f", "tee", teeOutputs);
  }

  return args;
}

async function resolveInputUrl(
  stream: StreamConfig,
): Promise<{ url: string; sourceType: "tiktok" | "youtube" | "camera" }> {
  const sourceType = stream.sourceType || "tiktok";

  if (sourceType === "camera") {
    const device = stream.cameraDevice || "/dev/video0";
    return { url: device, sourceType: "camera" };
  }

  if (sourceType === "youtube") {
    const input = stream.youtubeSourceUrl || "";
    if (!input) throw new Error("YouTube username/URL is required");
    const url = await getYouTubeStreamUrl(input);
    return { url, sourceType: "youtube" };
  }

  if (!stream.tiktokUsername) throw new Error("TikTok username is required");
  const url = await getTikTokStreamUrl(stream.tiktokUsername, stream.quality || "best");
  return { url, sourceType: "tiktok" };
}

export async function startStream(streamId: string) {
  const stream = storage.getStream(streamId);
  if (!stream) throw new Error("Stream not found");

  const sourceType = stream.sourceType || "tiktok";

  if (sourceType === "tiktok" && !stream.tiktokUsername)
    throw new Error("TikTok username is required");
  if (sourceType === "youtube" && !stream.youtubeSourceUrl)
    throw new Error("YouTube username or URL is required");
  if (sourceType === "camera" && !stream.cameraDevice)
    throw new Error("Camera device path is required");
  if (!stream.youtubeStreamKey && !stream.facebookRtmpUrl)
    throw new Error("At least one output (YouTube or Facebook) is required");

  stopStream(streamId);

  const sourceLabel =
    sourceType === "tiktok"
      ? `TikTok @${stream.tiktokUsername}`
      : sourceType === "youtube"
        ? `YouTube: ${stream.youtubeSourceUrl}`
        : `Camera: ${stream.cameraDevice}`;

  sendLog(streamId, `--- Starting stream ---`);
  sendLog(streamId, `Source: ${sourceLabel}`);
  sendLog(
    streamId,
    `Quality: ${stream.quality} | FPS: ${stream.fps} | Layout: ${stream.ratio}`,
  );
  sendLog(
    streamId,
    `Audio: ${stream.muted ? "Muted" : "On"} | Auto-restart: ${stream.autoRestart ? "On" : "Off"}`,
  );
  sendLog(streamId, `Overlay: burn-in enabled (canvas → FFmpeg pipe)`);
  sendStatus(streamId, "reconnecting");

  try {
    if (sourceType === "tiktok") {
      sendLog(streamId, `Fetching TikTok live stream for @${stream.tiktokUsername}...`);
    } else if (sourceType === "youtube") {
      sendLog(streamId, `Fetching YouTube stream URL for: ${stream.youtubeSourceUrl}...`);
    } else {
      sendLog(streamId, `Using camera device: ${stream.cameraDevice}`);
    }

    const { url: inputUrl, sourceType: resolvedType } = await resolveInputUrl(stream);

    if (sourceType === "tiktok") {
      const inputType = inputUrl.includes(".m3u8") ? "HLS" : "FLV";
      sendLog(streamId, `Using ${inputType} stream input`);
    } else if (sourceType === "youtube") {
      sendLog(streamId, `YouTube stream URL resolved`);
    }

    const outputs: string[] = [];
    if (stream.youtubeStreamKey) {
      outputs.push(`rtmp://a.rtmp.youtube.com/live2/${stream.youtubeStreamKey}`);
      sendLog(streamId, `Output: YouTube`);
    }
    if (stream.facebookRtmpUrl) {
      outputs.push(`rtmps://live-api-s.facebook.com:443/rtmp/${stream.facebookRtmpUrl}`);
      sendLog(streamId, `Output: Facebook`);
    }

    const ffmpegArgs = buildFFmpegArgs(stream, inputUrl, outputs, resolvedType);
    sendLog(streamId, `Launching FFmpeg with overlay burn-in...`);

    // Spawn with fd 3 (bg pipe) and fd 4 (ui pipe) as writable overlay pipes
    const ffmpegProc = spawn("ffmpeg", ffmpegArgs, {
      stdio: ["pipe", "pipe", "pipe", "pipe", "pipe"],
      env: { ...process.env },
    });

    const isVertical = stream.ratio === "mobile";
    const overlayW = isVertical ? 480 : 854;
    const overlayH = isVertical ? 854 : 480;

    // bg renderer: gradient background pipe → fd 3
    const bgRenderer = new OverlayRenderer(overlayW, overlayH, currentOverlayState, isVertical, "bg");
    // ui renderer: chat / news / stats / break pipe → fd 4
    const uiRenderer = new OverlayRenderer(overlayW, overlayH, currentOverlayState, isVertical, "ui");
    bgRenderer.start(10);
    uiRenderer.start(10);

    const bgPipe = ffmpegProc.stdio[3] as NodeJS.WritableStream;
    const uiPipe = ffmpegProc.stdio[4] as NodeJS.WritableStream;

    // Suppress errors when FFmpeg exits abruptly
    bgPipe.on("error", () => {});
    uiPipe.on("error", () => {});
    bgRenderer.getStream().on("error", () => {});
    uiRenderer.getStream().on("error", () => {});

    bgRenderer.getStream().pipe(bgPipe, { end: false });
    uiRenderer.getStream().pipe(uiPipe, { end: false });

    let gotFrames = false;
    let lastProgressLog = 0;

    ffmpegProc.stderr?.on("data", (errData: Buffer) => {
      const lines = errData.toString().split("\n").filter(Boolean);
      lines.forEach((line) => {
        const trimmed = line.trim();
        if (trimmed.startsWith("frame=") || trimmed.startsWith("size=")) {
          if (!gotFrames) {
            gotFrames = true;
            sendLog(streamId, `Streaming! Encoding and forwarding frames...`);
            sendStatus(streamId, "streaming");
            // Notify frontend of camera page link if one was registered for this stream
            const camUrl = cameraLinks.get(streamId);
            if (camUrl) {
              broadcastStream(streamId, "camera_link", { url: camUrl });
            }
          }
          const now = Date.now();
          if (now - lastProgressLog > 30000) {
            lastProgressLog = now;
            const frameMatch = trimmed.match(/frame=\s*(\d+)/);
            const sizeMatch = trimmed.match(/size=\s*(\S+)/);
            const timeMatch = trimmed.match(/time=\s*(\S+)/);
            if (frameMatch) {
              sendLog(
                streamId,
                `Progress: ${frameMatch[1]} frames | ${sizeMatch ? sizeMatch[1] : ""} | ${timeMatch ? timeMatch[1] : ""}`,
              );
            }
          }
          return;
        }

        if (
          trimmed.includes("HTTP error 404") ||
          trimmed.includes("HTTP error 403") ||
          trimmed.includes("404 Not Found") ||
          trimmed.includes("403 Forbidden")
        ) {
          const proc = activeStreams.get(streamId);
          if (proc) proc.urlExpired = true;
          sendLog(streamId, `Stream URL expired or unavailable — fetching fresh URL on restart...`);
          return;
        }

        if (
          trimmed.includes("Last message repeated") ||
          trimmed.includes("moov atom not found") ||
          trimmed === ""
        ) return;

        sendLog(streamId, `[ffmpeg] ${trimmed}`);
      });
    });

    ffmpegProc.stdin?.on("error", () => {});
    ffmpegProc.stdout?.on("data", () => {});

    ffmpegProc.on("error", (err) => {
      bgRenderer.stop();
      uiRenderer.stop();
      if (err.message.includes("ENOENT")) {
        sendLog(streamId, `ERROR: ffmpeg not found. Install ffmpeg on your system.`);
      } else {
        sendLog(streamId, `FFmpeg error: ${err.message}`);
      }
      sendStatus(streamId, "error");
      activeStreams.delete(streamId);
    });

    ffmpegProc.on("exit", (code, signal) => {
      // Always stop the renderers that belong to THIS process instance.
      bgRenderer.stop();
      uiRenderer.stop();
      sendLog(streamId, `FFmpeg exited (code: ${code}, signal: ${signal})`);
      // Guard: if a restart already started a NEW process for this stream,
      // the old exit must NOT trigger stream deletion — just bail out.
      const currentProc = activeStreams.get(streamId);
      if (currentProc?.ffmpegProcess !== ffmpegProc) return;
      handleProcessExit(streamId, code);
    });

    const watchdog = setTimeout(() => {
      if (!gotFrames) {
        sendLog(streamId, `Timeout: No frames encoded after 60 seconds.`);
        stopStream(streamId);
      }
    }, 60000);

    activeStreams.set(streamId, {
      ffmpegProcess: ffmpegProc,
      bgRenderer,
      uiRenderer,
      muted: stream.muted,
      autoRestart: stream.autoRestart,
      watchdog,
      inputUrl,
      sourceType,
    });

    logger.info({ streamId }, `Stream started`);
  } catch (err: any) {
    sendLog(streamId, `Failed: ${err.message}`);
    sendStatus(streamId, "error");

    if (stream.autoRestart) {
      sendLog(streamId, "Auto-restart enabled. Retrying in 15 seconds...");
      sendStatus(streamId, "reconnecting");
      setTimeout(() => {
        if (storage.getStream(streamId)) {
          startStream(streamId).catch((e: any) => {
            sendLog(streamId, `Auto-restart failed: ${e.message}`);
            sendStatus(streamId, "error");
          });
        }
      }, 15000);
    }
  }
}

function handleProcessExit(streamId: string, code: number | null) {
  const proc = activeStreams.get(streamId);
  if (!proc) return;

  if (proc.watchdog) clearTimeout(proc.watchdog);
  proc.bgRenderer?.stop();
  proc.uiRenderer?.stop();
  activeStreams.delete(streamId);
  try {
    proc.ffmpegProcess?.kill("SIGKILL");
  } catch {}

  if (proc.autoRestart && storage.getStream(streamId)) {
    const delay = proc.urlExpired ? 3000 : 10000;
    sendLog(streamId, `Auto-restart enabled. Retrying in ${delay / 1000}s...`);
    sendStatus(streamId, "reconnecting");
    setTimeout(() => {
      if (storage.getStream(streamId)) {
        startStream(streamId).catch((e: any) => {
          sendLog(streamId, `Auto-restart failed: ${e.message}`);
          sendStatus(streamId, "error");
        });
      }
    }, delay);
  } else {
    // Stream ended without auto-restart — clear all data and remove from dashboard
    clearCameraLink(streamId);
    broadcastStream(streamId, "chat_clear", {});
    storage.deleteStream(streamId);
    broadcast({ type: "deleted", streamId, data: {} });
  }
}

export function stopStream(streamId: string) {
  const proc = activeStreams.get(streamId);
  if (!proc) return;

  sendLog(streamId, "Stopping stream...");
  proc.autoRestart = false;
  clearCameraLink(streamId);
  if (proc.watchdog) clearTimeout(proc.watchdog);
  proc.bgRenderer?.stop();
  proc.uiRenderer?.stop();

  try {
    if (proc.ffmpegProcess?.stdin?.writable) {
      proc.ffmpegProcess.stdin.write("q");
      proc.ffmpegProcess.stdin.end();
    }
  } catch {}

  setTimeout(() => {
    try { proc.ffmpegProcess?.kill("SIGTERM"); } catch {}
  }, 1000);
  setTimeout(() => {
    try { proc.ffmpegProcess?.kill("SIGKILL"); } catch {}
  }, 5000);

  activeStreams.delete(streamId);
  sendStatus(streamId, "idle");
  broadcastStream(streamId, "chat_clear", {});
  sendLog(streamId, "Stream stopped");
  logger.info({ streamId }, `Stream stopped`);
}

export function restartStream(streamId: string) {
  sendLog(streamId, "Restarting stream...");
  sendStatus(streamId, "reconnecting");
  stopStream(streamId);
  setTimeout(() => {
    startStream(streamId).catch((e: any) => {
      sendLog(streamId, `Restart failed: ${e.message}`);
      sendStatus(streamId, "error");
    });
  }, 3000);
}

export function toggleMute(streamId: string, muted: boolean) {
  storage.updateStream(streamId, { muted });
  const proc = activeStreams.get(streamId);
  if (proc) {
    proc.muted = muted;
    sendLog(
      streamId,
      muted ? "Audio muted - restarting stream..." : "Audio unmuted - restarting stream...",
    );
    restartStream(streamId);
  }
}

export function isStreamActive(streamId: string): boolean {
  return activeStreams.has(streamId);
}
