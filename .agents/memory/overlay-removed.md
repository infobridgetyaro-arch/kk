---
name: Overlay system removed
description: All broadcast overlay code was stripped from BintuNet; StreamConfig is now lean with no overlay fields.
---

The overlay system was fully removed. Key facts for future sessions:

**What was removed:**
- `overlay-admin.tsx` — entire component deleted
- `overlay-manager.ts`, `layout-engine.ts` — deleted
- All overlay fields from `StreamConfig` (overlayEnabled, overlayLogoPath, overlayChannelName, overlayTickerText, chatEnabled, subBoxEnabled, lowerThirdStyle, etc.)
- `buildBintuNetOverlay`, `buildOverlayFilter`, `applyOverlayChanges`, QR generation, logo upload from `stream-manager.ts`
- Logo upload route and overlay scenes routes from `bintunet-routes.ts`
- `pendingOverlay` state, `debounceTimers`, `overlayTextFields` from `dashboard.tsx`
- Entire "Broadcast Overlay" Collapsible from `stream-card.tsx`
- `SubscriberWidget` props simplified to no-op (returns null)

**Why:** User wanted a clean stream restreamer without any broadcast overlay UI or FFmpeg filter complexity.

**How to apply:** If adding overlay back, all of: schema fields, storage defaults, FFmpeg filter builder, routes, and UI must be added in sync. See old attached_assets for reference.

**StreamConfig now has exactly:** id, sourceType, tiktokUsername, youtubeSourceUrl, cameraDevice, youtubeStreamKey, facebookRtmpUrl, ratio, quality, fps, muted, autoRestart, status.

**Express 5 note:** `req.params.id` is typed `string | string[]` — use `String(req.params.id)` to satisfy TypeScript.
