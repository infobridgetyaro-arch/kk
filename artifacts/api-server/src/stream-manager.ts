import { ChildProcess, spawn } from "child_process";
import { storage } from "./storage";
import { logger } from "./lib/logger";
import { getTikTokStreamUrl } from "./tiktok-extractor";
import { getYouTubeStreamUrl } from "./youtube-source";
import type { WebSocket } from "ws";
import type { StreamConfig } from "./schema";

interface StreamProcess {
  ffmpegProcess?: ChildProcess;
  muted: boolean;
  autoRestart: boolean;
  watchdog?: NodeJS.Timeout;
  inputUrl?: string;
  sourceType?: string;
}

const activeStreams = new Map<string, StreamProcess>();
const wsClients = new Set<WebSocket>();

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

function buildAnimatedGradient(W: number, H: number, fps: number): string {
  // Helper: Gaussian weight for a blob centered at (cx,cy) with soft radius s
  const gauss = (cx: string, cy: string, s: string) =>
    `exp(-((X-(${cx}))^2+(Y-(${cy}))^2)/(2*(${s})^2))`;

  // Blob 1 — violet/purple, drifts slowly around top-left
  const g1 = gauss(
    `W*(0.12+0.10*sin(T*0.30))`,
    `H*(0.13+0.09*sin(T*0.25+0.5))`,
    `W*0.28`,
  );
  // Blob 2 — cyan, drifts around bottom-right (opposite phase)
  const g2 = gauss(
    `W*(0.80+0.09*cos(T*0.22))`,
    `H*(0.82+0.08*sin(T*0.28+1.2))`,
    `W*0.31`,
  );
  // Blob 3 — magenta, gentle orbit around centre
  const g3 = gauss(
    `W*(0.50+0.07*sin(T*0.35+1.0))`,
    `H*(0.44+0.07*cos(T*0.32))`,
    `W*0.23`,
  );
  // Blob 4 — deep indigo accent, top-right counter-drift
  const g4 = gauss(
    `W*(0.82+0.06*sin(T*0.18+2.0))`,
    `H*(0.14+0.06*cos(T*0.20+0.8))`,
    `W*0.22`,
  );

  // Additive RGB mix — purple(109,40,217) + cyan(8,145,178) + magenta(200,20,160) + indigo(60,0,200)
  const r = `min(255,4  + 109*${g1} + 8*${g2}   + 200*${g3} + 60*${g4})`;
  const g = `min(255,0  + 40*${g1}  + 145*${g2}  + 20*${g3}  + 0*${g4})`;
  const b = `min(255,16 + 217*${g1} + 178*${g2}  + 160*${g3} + 200*${g4})`;

  return [
    `nullsrc=size=${W}x${H}:r=${fps}`,
    `geq=r='${r}':g='${g}':b='${b}'`,
    `format=yuv420p`,
  ].join(",");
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

  const isHls = inputUrl.includes(".m3u8");
  const args: string[] = ["-loglevel", "info"];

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
    if (!isHls) {
      args.push("-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "10");
    }
    args.push("-i", inputUrl);
  } else {
    if (!isHls) {
      args.push("-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "10");
    }
    args.push(
      "-user_agent",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "-referer",
      "https://www.tiktok.com/",
      "-i",
      inputUrl,
    );
  }

  args.push("-threads", "2");

  // Mobile: anchor width → video always touches left/right edges, gradient fills top/bottom only
  // Desktop: anchor height → video always touches top/bottom edges, gradient fills left/right only
  const scaleExpr = isVertical
    ? `scale=${scaleW}:trunc(${scaleW}*ih/iw/2)*2,setsar=1`
    : `scale=trunc(${scaleH}*iw/ih/2)*2:${scaleH},setsar=1`;

  const gradientFilter = [
    `${buildAnimatedGradient(scaleW, scaleH, fps)}[_bg]`,
    `[0:v]${scaleExpr}[_fg]`,
    `[_bg][_fg]overlay=(W-w)/2:(H-h)/2[_vout]`,
  ].join(";");

  args.push("-filter_complex", gradientFilter);
  args.push("-map", "[_vout]");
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
    sendLog(streamId, `Launching FFmpeg...`);

    const ffmpegProc = spawn("ffmpeg", ffmpegArgs, {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env },
    });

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
        sendLog(streamId, `[ffmpeg] ${trimmed}`);
      });
    });

    ffmpegProc.stdin?.on("error", () => {});
    ffmpegProc.stdout?.on("data", () => {});

    ffmpegProc.on("error", (err) => {
      if (err.message.includes("ENOENT")) {
        sendLog(streamId, `ERROR: ffmpeg not found. Install ffmpeg on your system.`);
      } else {
        sendLog(streamId, `FFmpeg error: ${err.message}`);
      }
      sendStatus(streamId, "error");
      activeStreams.delete(streamId);
    });

    ffmpegProc.on("exit", (code, signal) => {
      sendLog(streamId, `FFmpeg exited (code: ${code}, signal: ${signal})`);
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
  activeStreams.delete(streamId);
  try {
    proc.ffmpegProcess?.kill("SIGKILL");
  } catch {}

  if (proc.autoRestart && storage.getStream(streamId)) {
    sendLog(streamId, "Auto-restart enabled. Retrying in 10 seconds...");
    sendStatus(streamId, "reconnecting");
    setTimeout(() => {
      if (storage.getStream(streamId)) {
        startStream(streamId).catch((e: any) => {
          sendLog(streamId, `Auto-restart failed: ${e.message}`);
          sendStatus(streamId, "error");
        });
      }
    }, 10000);
  } else {
    sendStatus(streamId, code === 0 ? "idle" : "error");
  }
}

export function stopStream(streamId: string) {
  const proc = activeStreams.get(streamId);
  if (!proc) return;

  sendLog(streamId, "Stopping stream...");
  proc.autoRestart = false;
  if (proc.watchdog) clearTimeout(proc.watchdog);

  try {
    if (proc.ffmpegProcess?.stdin?.writable) {
      proc.ffmpegProcess.stdin.write("q");
      proc.ffmpegProcess.stdin.end();
    }
  } catch {}

  setTimeout(() => {
    try {
      proc.ffmpegProcess?.kill("SIGTERM");
    } catch {}
  }, 1000);
  setTimeout(() => {
    try {
      proc.ffmpegProcess?.kill("SIGKILL");
    } catch {}
  }, 5000);

  activeStreams.delete(streamId);
  sendStatus(streamId, "idle");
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
