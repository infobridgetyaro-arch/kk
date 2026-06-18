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
  bgRenderer?: OverlayRenderer;
  uiRenderer?: OverlayRenderer;
  muted: boolean;
  autoRestart: boolean;
  watchdog?: NodeJS.Timeout;
  stallWatchdog?: NodeJS.Timeout;
  inputUrl?: string;
  sourceType?: string;
  urlExpired?: boolean;
}

// ── URL cache: reuse recently resolved URLs to skip 20-35s re-resolution on restart ──
interface CachedUrl {
  url: string;
  sourceType: "tiktok" | "youtube" | "camera";
  resolvedAt: number;
}
const URL_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const urlCache = new Map<string, CachedUrl>();

function getCachedUrl(streamId: string): CachedUrl | null {
  const entry = urlCache.get(streamId);
  if (!entry) return null;
  if (Date.now() - entry.resolvedAt > URL_CACHE_TTL_MS) {
    urlCache.delete(streamId);
    return null;
  }
  return entry;
}

const activeStreams = new Map<string, StreamProcess>();
const wsClients = new Set<WebSocket>();

let currentOverlayState: OverlayState = defaultOverlayState();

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

export function updateStreamOverlays(patch: Partial<OverlayState>) {
  currentOverlayState = { ...currentOverlayState, ...patch };
  activeStreams.forEach((proc) => {
    proc.bgRenderer?.updateState(currentOverlayState);
    proc.uiRenderer?.updateState(currentOverlayState);
  });
}

// ── RTMP output URL with embedded timeout and live options ────────────────────
// The ?timeout=5000000 (5s in µs) makes FFmpeg fail fast when YouTube's ingest
// buffers fill during a Control Room scene change, instead of hanging 30-60 s.
function rtmpOutputUrl(url: string): string {
  return `${url} timeout=5000000`;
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

  // ── Bitrate ladder ────────────────────────────────────────────────────────
  // bufsize = 1× bitrate (was 2×). Halving the buffer means YouTube drains it
  // 2× faster after a Control Room reset → shorter freeze on reconnect.
  let bitrate = "1200k";
  let maxrate = "1500k";
  let bufsize = "1200k"; // was 2000k — match bitrate for fast drain

  if (stream.quality === "best") {
    bitrate = "1500k";
    maxrate = "1800k";
    bufsize = "1500k"; // was 2500k
  } else if (stream.quality === "720p") {
    bitrate = "1200k";
    maxrate = "1500k";
    bufsize = "1200k"; // was 2000k
  } else {
    bitrate = "800k";
    maxrate = "1000k";
    bufsize = "800k";  // was 1500k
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
      // Full reconnect suite for network cameras
      args.push(
        "-reconnect", "1",
        "-reconnect_streamed", "1",
        "-reconnect_on_network_error", "1",
        "-reconnect_delay_max", "5",
        "-rw_timeout", "10000000",   // 10s read timeout on camera input
      );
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
    // HLS from yt-dlp: reconnect on segment fetch errors (common during YT Control Room changes)
    args.push(
      "-reconnect", "1",
      "-reconnect_streamed", "1",
      "-reconnect_on_network_error", "1",
      "-reconnect_delay_max", "5",
      "-rw_timeout", "10000000",
    );
    args.push("-i", inputUrl);
  } else {
    // TikTok HLS
    args.push(
      "-reconnect", "1",
      "-reconnect_streamed", "1",
      "-reconnect_on_network_error", "1",
      "-reconnect_delay_max", "5",
      "-rw_timeout", "10000000",
      "-user_agent",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "-referer",
      "https://www.tiktok.com/",
    );
    args.push("-i", inputUrl);
  }

  // ── Input 1: background gradient raw-RGBA pipe (fd 3) ───────────────────
  // Raw RGBA = no compression — getImageData() in the renderer takes ~0.3ms
  // vs 30-80ms for PNG Deflate. The pipe never runs dry, eliminating the
  // filter_complex block that was causing PTS drift / sub-cuts.
  // -thread_queue_size 512: FFmpeg pre-buffers 512 frames from this pipe so
  // irregular Node.js timer delivery never causes an encode stall.
  args.push(
    "-f", "rawvideo",
    "-pix_fmt", "rgba",
    "-video_size", `${scaleW}x${scaleH}`,
    "-framerate", "10",
    "-thread_queue_size", "512",
    "-i", "pipe:3",
  );

  // ── Input 2: UI overlay raw-RGBA pipe (fd 4) ─────────────────────────────
  args.push(
    "-f", "rawvideo",
    "-pix_fmt", "rgba",
    "-video_size", `${scaleW}x${scaleH}`,
    "-framerate", "10",
    "-thread_queue_size", "512",
    "-i", "pipe:4",
  );

  args.push(
    "-threads", "2",
    "-max_muxing_queue_size", "1024",   // prevent packet queue overflow on stalls
    // NOTE: -avoid_negative_ts make_zero intentionally removed — it injects
    // a timestamp offset on reconnect that YouTube sees as a discontinuity,
    // causing a brief freeze. Let FFmpeg pass timestamps through unchanged.
  );

  // ── Filter graph ──────────────────────────────────────────────────────────
  const filterGraph = [
    `[0:v]scale=${scaleW}:${scaleH}:force_original_aspect_ratio=decrease,format=yuva420p,pad=${scaleW}:${scaleH}:(ow-iw)/2:(oh-ih)/2:color=black@0.0,setsar=1[_vid]`,
    `[1:v]scale=${scaleW}:${scaleH}[_bg]`,
    `[_bg][_vid]overlay=0:0:format=auto[_composed]`,
    `[2:v]scale=${scaleW}:${scaleH}[_ui]`,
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
    // ── Keyframe interval: 1 s (was 2 s) ──────────────────────────────────
    // YouTube needs a keyframe to resync after a Control Room reset.
    // 1 s GOP cuts the worst-case resync wait in half.
    "-g", String(fps),         // e.g. 30  (was fps*2 = 60)
    "-keyint_min", String(fps), // enforce minimum — no accidental long GOPs
    "-sc_threshold", "0",       // disable scene-change forced keyframes (unpredictable)
    "-r", String(fps),
    "-flags", "+global_header",
  );

  args.push(
    "-c:a", "aac",
    "-b:a", "96k",
    "-ar", "44100",
    "-ac", "2",
    "-af",
    // aresample=async=1000: compensates up to 1000 samples/sec of A/V drift
    // without hard-resetting the audio clock to 0 (which first_pts=0 did).
    // first_pts=0 was resetting audio timestamps on any discontinuity, causing
    // A/V desync that YouTube showed as a freeze while it re-buffered.
    stream.muted
      ? "volume=0,aresample=async=1000"
      : "aresample=async=1000",
  );

  // ── RTMP output(s) — always tee for resilience ───────────────────────────
  // We always use the tee muxer, even for a single output.
  //
  // WHY TEE ALWAYS:
  //   With a plain `-f flv rtmp://...` output, any RTMP write error (YouTube
  //   Control Room change, brief ingest drop, etc.) immediately kills FFmpeg.
  //   The tee muxer with onfail=ignore lets FFmpeg survive an output failure:
  //   it drops the dead output, keeps encoding, and we detect the failure in
  //   stderr to trigger a fast restart (1 s) with the cached source URL.
  //
  // rtmp_live=1:        tell YouTube ingest this is a live stream (not VOD)
  // rw_timeout=5000000: 5 s write timeout — catches blocked TCP writes
  // onfail=ignore:      output failure drops that destination, not all of FFmpeg
  //
  // Always tee — even for a single output destination.
  // onfail=ignore keeps FFmpeg alive when one RTMP endpoint drops; we detect
  // the failure in stderr and trigger a fast restart (see stderr parser below).
  const teeOutputs = outputs
    .map((o) => `[f=flv:flvflags=no_duration_filesize:rtmp_live=1:rw_timeout=5000000:onfail=ignore]${o}`)
    .join("|");
  args.push("-f", "tee", teeOutputs);

  return args;
}

async function resolveInputUrl(
  stream: StreamConfig,
  forceRefresh = false,
): Promise<{ url: string; sourceType: "tiktok" | "youtube" | "camera" }> {
  const sourceType = stream.sourceType || "tiktok";

  if (sourceType === "camera") {
    const device = stream.cameraDevice || "/dev/video0";
    return { url: device, sourceType: "camera" };
  }

  // Reuse a recently cached URL to skip 20-35s re-resolution on fast restarts
  if (!forceRefresh) {
    const cached = getCachedUrl(stream.id);
    if (cached && cached.sourceType === sourceType) {
      logger.info({ streamId: stream.id, sourceType }, "Reusing cached input URL");
      return { url: cached.url, sourceType: cached.sourceType };
    }
  }

  if (sourceType === "youtube") {
    const input = stream.youtubeSourceUrl || "";
    if (!input) throw new Error("YouTube username/URL is required");
    const url = await getYouTubeStreamUrl(input);
    urlCache.set(stream.id, { url, sourceType, resolvedAt: Date.now() });
    return { url, sourceType: "youtube" };
  }

  if (!stream.tiktokUsername) throw new Error("TikTok username is required");
  const url = await getTikTokStreamUrl(stream.tiktokUsername, stream.quality || "best");
  urlCache.set(stream.id, { url, sourceType, resolvedAt: Date.now() });
  return { url, sourceType: "tiktok" };
}

// ── Frame-stall watchdog ──────────────────────────────────────────────────────
// Detects when FFmpeg is running but has stopped encoding frames mid-stream.
// This catches the case where YouTube Control Room hangs FFmpeg silently —
// a stall with no exit event and no new frames for STALL_TIMEOUT_MS.
// 5 s: when an RTMP write blocks the muxer thread, FFmpeg stops emitting
// progress lines. 5 s catches that faster than the old 15 s did, reducing
// the visible freeze on YouTube from ~20 s down to ~7 s.
const STALL_TIMEOUT_MS = 5_000;

function makeStallWatchdog(
  streamId: string,
  getLastFrame: () => number,
  trigger: () => void,
): NodeJS.Timeout {
  let lastSeenFrame = getLastFrame();
  return setInterval(() => {
    const currentFrame = getLastFrame();
    if (currentFrame === lastSeenFrame) {
      logger.warn({ streamId, frame: currentFrame }, "Frame stall detected — triggering restart");
      sendLog(streamId, `Frame stall detected (no new frames for ${STALL_TIMEOUT_MS / 1000}s) — restarting...`);
      trigger();
    } else {
      lastSeenFrame = currentFrame;
    }
  }, STALL_TIMEOUT_MS);
}

export async function startStream(streamId: string, reuseUrl = false) {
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
  sendLog(streamId, `Quality: ${stream.quality} | FPS: ${stream.fps} | Layout: ${stream.ratio}`);
  sendLog(streamId, `Audio: ${stream.muted ? "Muted" : "On"} | Auto-restart: ${stream.autoRestart ? "On" : "Off"}`);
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

    // reuseUrl=true on fast restarts: skip 20-35s resolution when the URL is fresh
    const { url: inputUrl, sourceType: resolvedType } = await resolveInputUrl(stream, !reuseUrl);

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
    sendLog(streamId, `Launching FFmpeg (1s GOP, 5s RTMP timeout, stall watchdog active)...`);

    const ffmpegProc = spawn("ffmpeg", ffmpegArgs, {
      stdio: ["pipe", "pipe", "pipe", "pipe", "pipe"],
      env: { ...process.env },
    });

    const isVertical = stream.ratio === "mobile";
    const overlayW = isVertical ? 480 : 854;
    const overlayH = isVertical ? 854 : 480;

    const bgRenderer = new OverlayRenderer(overlayW, overlayH, currentOverlayState, isVertical, "bg");
    const uiRenderer = new OverlayRenderer(overlayW, overlayH, currentOverlayState, isVertical, "ui");
    const bgPipe = ffmpegProc.stdio[3] as NodeJS.WritableStream;
    const uiPipe = ffmpegProc.stdio[4] as NodeJS.WritableStream;

    // Suppress write errors (FFmpeg exits abruptly on stop and closes the fd)
    bgPipe.on("error", () => {});
    uiPipe.on("error", () => {});

    // Write raw RGBA frames directly to the FFmpeg pipe fds.
    // This avoids the Readable → pipe() → Writable chain that accumulated
    // stale once("resume") listeners and caused MaxListenersExceededWarning.
    bgRenderer.startWritingTo(bgPipe, 10);
    uiRenderer.startWritingTo(uiPipe, 10);

    let gotFrames = false;
    let lastProgressLog = 0;
    let lastFrameCount = 0;    // tracked for stall detection
    let stallWatchdog: NodeJS.Timeout | null = null;

    ffmpegProc.stderr?.on("data", (errData: Buffer) => {
      const lines = errData.toString().split("\n").filter(Boolean);
      lines.forEach((line) => {
        const trimmed = line.trim();

        if (trimmed.startsWith("frame=") || trimmed.startsWith("size=")) {
          // Parse current frame count for stall watchdog
          const frameMatch = trimmed.match(/frame=\s*(\d+)/);
          if (frameMatch) lastFrameCount = parseInt(frameMatch[1]);

          if (!gotFrames) {
            gotFrames = true;
            sendLog(streamId, `Streaming! Encoding and forwarding frames...`);
            sendStatus(streamId, "streaming");

            const camUrl = cameraLinks.get(streamId);
            if (camUrl) broadcastStream(streamId, "camera_link", { url: camUrl });

            // Start stall watchdog once we have confirmed frames flowing
            stallWatchdog = makeStallWatchdog(
              streamId,
              () => lastFrameCount,
              () => {
                // Invalidate cache — stalls are often caused by expired HLS segments
                urlCache.delete(streamId);
                const proc = activeStreams.get(streamId);
                if (proc?.ffmpegProcess === ffmpegProc) {
                  hardKillAndRestart(streamId, 1000);
                }
              },
            );
            const currentProc = activeStreams.get(streamId);
            if (currentProc) currentProc.stallWatchdog = stallWatchdog;
          }

          const now = Date.now();
          if (now - lastProgressLog > 30000) {
            lastProgressLog = now;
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
          // Evict from cache so next restart fetches a fresh URL
          urlCache.delete(streamId);
          sendLog(streamId, `Stream URL expired or unavailable — fetching fresh URL on restart...`);
          return;
        }

        // ── Tee output failure ───────────────────────────────────────────────
        // When a tee output fails with onfail=ignore, FFmpeg logs one of these
        // and keeps running — but YouTube is now getting nothing. Detect it and
        // trigger a hard restart (1 s) so we reconnect with the cached URL.
        // "Ignoring failure" = tee dropped an output (onfail=ignore kicked in)
        // "Too many failure" = tee gave up after repeated errors on an output
        // "RTMP_SendPacket" = librtmp write error (YouTube ingest rejected data)
        // "Connection timed out" / "Operation timed out" = blocked write hit rw_timeout
        if (
          trimmed.includes("Ignoring failure for output") ||
          trimmed.includes("Too many failure for output") ||
          trimmed.includes("RTMP_SendPacket") ||
          trimmed.includes("Connection timed out") ||
          trimmed.includes("Operation timed out") ||
          trimmed.includes("Error writing trailer") ||
          trimmed.includes("Broken pipe")
        ) {
          sendLog(streamId, `[ffmpeg] RTMP output failed — reconnecting in 1 s (Control Room change?)`);
          const proc = activeStreams.get(streamId);
          if (proc?.ffmpegProcess === ffmpegProc) {
            // Do NOT delete the URL cache — the source is still live, only the
            // RTMP destination dropped. Reuse cached URL for an instant restart.
            hardKillAndRestart(streamId, 1000);
          }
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
      if (stallWatchdog) clearInterval(stallWatchdog);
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
      if (stallWatchdog) clearInterval(stallWatchdog);
      bgRenderer.stop();
      uiRenderer.stop();
      sendLog(streamId, `FFmpeg exited (code: ${code}, signal: ${signal})`);
      const currentProc = activeStreams.get(streamId);
      if (currentProc?.ffmpegProcess !== ffmpegProc) return;
      handleProcessExit(streamId, code);
    });

    // Startup watchdog: no frames within 60s → abort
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

// ── Immediate hard-kill + fast restart (for stall watchdog and quick reconnect) ──
// Unlike stopStream() which waits 1s+5s for graceful shutdown, this kills
// immediately and schedules a restart after delayMs.
function hardKillAndRestart(streamId: string, delayMs: number) {
  const proc = activeStreams.get(streamId);
  if (!proc) return;

  proc.autoRestart = false; // prevent double-restart from handleProcessExit
  if (proc.watchdog) clearTimeout(proc.watchdog);
  if (proc.stallWatchdog) clearInterval(proc.stallWatchdog);
  proc.bgRenderer?.stop();
  proc.uiRenderer?.stop();

  try { proc.ffmpegProcess?.kill("SIGKILL"); } catch {}
  activeStreams.delete(streamId);
  sendStatus(streamId, "reconnecting");

  setTimeout(() => {
    if (storage.getStream(streamId)) {
      startStream(streamId, true /* reuseUrl */).catch((e: any) => {
        sendLog(streamId, `Fast-restart failed: ${e.message}`);
        sendStatus(streamId, "error");
      });
    }
  }, delayMs);
}

function handleProcessExit(streamId: string, code: number | null) {
  const proc = activeStreams.get(streamId);
  if (!proc) return;

  if (proc.watchdog) clearTimeout(proc.watchdog);
  if (proc.stallWatchdog) clearInterval(proc.stallWatchdog);
  proc.bgRenderer?.stop();
  proc.uiRenderer?.stop();
  activeStreams.delete(streamId);
  try {
    proc.ffmpegProcess?.kill("SIGKILL");
  } catch {}

  if (proc.autoRestart && storage.getStream(streamId)) {
    // urlExpired: force fresh URL in 0.5 s; RTMP/other exit: 1 s (URL cached)
    const delay = proc.urlExpired ? 500 : 1000;
    sendLog(streamId, `Auto-restart enabled. Retrying in ${delay / 1000}s...`);
    sendStatus(streamId, "reconnecting");
    setTimeout(() => {
      if (storage.getStream(streamId)) {
        // If URL expired, force fresh resolution; otherwise try cached
        startStream(streamId, !proc.urlExpired).catch((e: any) => {
          sendLog(streamId, `Auto-restart failed: ${e.message}`);
          sendStatus(streamId, "error");
        });
      }
    }, delay);
  } else {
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
  if (proc.stallWatchdog) clearInterval(proc.stallWatchdog);
  proc.bgRenderer?.stop();
  proc.uiRenderer?.stop();

  // Send 'q' for graceful quit first, then escalate quickly.
  // We drop the original 1s+5s ladder to 300ms+2s — no need to wait
  // for a graceful RTMP teardown when we're restarting anyway.
  try {
    if (proc.ffmpegProcess?.stdin?.writable) {
      proc.ffmpegProcess.stdin.write("q");
      proc.ffmpegProcess.stdin.end();
    }
  } catch {}

  setTimeout(() => {
    try { proc.ffmpegProcess?.kill("SIGTERM"); } catch {}
  }, 300);
  setTimeout(() => {
    try { proc.ffmpegProcess?.kill("SIGKILL"); } catch {}
  }, 2000);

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
  // Reduce from 3s to 1s — stopStream now kills within 2s, so 1s delay is safe
  setTimeout(() => {
    startStream(streamId, true /* reuseUrl — skip 20-35s re-resolution */).catch((e: any) => {
      sendLog(streamId, `Restart failed: ${e.message}`);
      sendStatus(streamId, "error");
    });
  }, 1000);
}

export function toggleMute(streamId: string, muted: boolean) {
  storage.updateStream(streamId, { muted });
  const proc = activeStreams.get(streamId);
  if (proc) {
    proc.muted = muted;
    sendLog(streamId, muted ? "Audio muted - restarting stream..." : "Audio unmuted - restarting stream...");
    restartStream(streamId);
  }
}

export function isStreamActive(streamId: string): boolean {
  return activeStreams.has(streamId);
}
