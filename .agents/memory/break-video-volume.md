---
name: Break video and global stream volume
description: How break video replaces FFmpeg input 0 and how globalStreamVolume triggers fast restarts
---

## Break video

- Uploaded via `POST /api/upload/break-video` → stored in `uploads/` dir → URL `/api/uploads/FILENAME`
- When `POST /api/broadcast` sets `breakActive:true` + `breakVideoUrl`, `updateStreamOverlays()` detects the transition
- `updateStreamOverlays` resolves the filename from the URL, checks `fs.existsSync`, then:
  - Sets `breakVideoFiles.set(streamId, absolutePath)` for each active stream
  - Calls `hardKillAndRestart(streamId, 300)` — reuse cached live URL (reuseUrl=true)
- When `breakActive` goes false, clears `breakVideoFiles.delete(streamId)` + `hardKillAndRestart(streamId, 300, forceNewUrl=true)` — forces fresh live URL resolution
- `buildFFmpegArgs` checks `breakVideoFile` first; if set, input 0 = `-stream_loop -1 -re -i <file>` regardless of sourceType

## Global stream volume

- Stored in `broadcastState.globalStreamVolume` (0–100, default 100)
- When `POST /api/broadcast` includes `globalStreamVolume`, server calls `updateStreamVolume(vol)` immediately
- `updateStreamVolume` calls `hardKillAndRestart(streamId, 200)` for every active stream (~200ms gap)
- `buildFFmpegArgs` receives `streamVolume` param; `srcVol = muted ? "0" : (vol/100).toFixed(4)` applied via `volume=X` filter
- For local camera (no source audio): only `[2:a]volume=X[_srcFin]` + mic mix
- For live sources: `[2:a][0:a]amix...volume=X` + mic mix

**Why `forceNewUrl=true` on break end:** TikTok/YouTube HLS URLs expire; the URL cached during the break may be stale. Force fresh resolution on resume.
