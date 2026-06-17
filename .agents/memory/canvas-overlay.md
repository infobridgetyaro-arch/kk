---
name: Canvas overlay burn-in
description: How overlays are burned into the FFmpeg stream via node-canvas PNG pipe on fd 3
---

## Approach
- `@napi-rs/canvas` (NOT `canvas` / node-canvas) — prebuilt NAPI binary ships for Linux x64, no node-gyp needed.
- `overlay-renderer.ts`: OverlayRenderer class creates a canvas at stream resolution, renders overlay frames as PNG at 10fps, pushes to a Node.js Readable stream.
- `stream-manager.ts`: FFmpeg spawned with `stdio: ['pipe','pipe','pipe','pipe']`; overlay Readable piped to `proc.stdio[3]`.
- FFmpeg args: `-f image2pipe -framerate 10 -vcodec png -i pipe:3` as input [1], filtergraph extended with `[_vout][1:v]overlay=0:0:format=auto[_final]`.
- `updateStreamOverlays(patch)` in stream-manager updates all active OverlayRenderer instances live — no FFmpeg restart for content/style changes.

## Build config
- `build.mjs` external list must include `"@napi-rs/canvas"` and `"@napi-rs/canvas-linux-x64-gnu"` or esbuild will try to inline the .node binary and fail.
- `canvas` (old node-canvas) was NOT used — it has no prebuilt binaries on Replit NixOS and node-gyp is unavailable.

**Why:** node-canvas requires node-gyp to compile from source, which is not available on Replit NixOS. @napi-rs/canvas ships prebuilt NAPI binaries that work out of the box.
