---
name: Browser mic and camera pipes
description: How browser mic audio and browser camera video reach FFmpeg through WebSocket → pipe architecture
---

## Mic (Control Room → FFmpeg pipe:5)

- **WebSocket path**: `/ws-mic` — accepts binary messages (PCM16 mono 44100 Hz chunks from ScriptProcessorNode)
- **Server handler**: `feedMicAudio(pcm: Buffer)` broadcasts to all active `MicAudioPipe` instances
- **MicAudioPipe**: ring-buffer class (4s capacity); writes 50ms chunks every 50ms to FFmpeg `pipe:5`; sends silence when buffer is empty
- **FFmpeg input 5**: `-f s16le -ar 44100 -ac 1 -i pipe:5`
- **Control Room mic tab**: uses `getUserMedia({audio})` → `AudioContext(44100Hz)` → `ScriptProcessorNode` → `Int16Array` conversion → `ws.send(pcm.buffer)`
- **Mic volume**: local `GainNode` only — no server restart needed
- **Stream volume**: `globalStreamVolume` in broadcastState; POSTing it calls `updateStreamVolume()` → `hardKillAndRestart` all active streams (200ms gap)

## Camera (Camera page → FFmpeg stdin)

- **WebSocket path**: `/ws-cam` — JSON handshake then binary WebM chunks from `MediaRecorder`
- **Auth flow**: send `{type:"cam_auth", token}` → receive `cam_auth_ok` → send `cam_start` → binary frames → `cam_stop`
- **Server**: `writeToBrowserCamera(streamId, data)` pipes data to `ffmpegProc.stdin`
- **FFmpeg input 0 for browser camera**: `-f webm -i pipe:0` (stdin)
- **Detection**: `browserCameraStreams.has(streamId)` in `resolveInputUrl` returns `{url: "__browser__"}`
- **Cleanup**: on `ws.on("close")`, `browserCameraStreams.delete` + `stopStream`

## TypeScript gotcha

FFmpeg `stdio` is typed as a 5-tuple. Accessing `stdio[5]` needs a cast:
```typescript
const stdioArr = ffmpegProc.stdio as (NodeJS.WritableStream | null | undefined)[];
const micPipe5 = stdioArr[5] as NodeJS.WritableStream;
```

**Why:** `spawn()` with 6-element `stdio` array works at runtime, but TypeScript's type only has indices 0–4.
