import type { StreamConfig } from "./schema";

type OverlayState = Partial<StreamConfig>;

const previewMap = new Map<string, OverlayState>();
const programMap = new Map<string, OverlayState>();

export const TEXT_ONLY_OVERLAY_FIELDS = new Set([
  "overlayChannelName", "overlayHeadline", "overlayTickerText", "youtubeChannelId",
  "lowerThirdName", "lowerThirdTitle", "messageText", "adText", "adSubText", "adCtaLabel",
]);

export const overlayManager = {
  syncFromStream(streamId: string, stream: StreamConfig) {
    if (!programMap.has(streamId)) programMap.set(streamId, { ...stream });
    if (!previewMap.has(streamId)) previewMap.set(streamId, { ...stream });
  },

  getPreview(streamId: string): OverlayState {
    return previewMap.get(streamId) ?? {};
  },

  getProgram(streamId: string): OverlayState {
    return programMap.get(streamId) ?? {};
  },

  updatePreview(streamId: string, changes: OverlayState) {
    const current = previewMap.get(streamId) ?? {};
    previewMap.set(streamId, { ...current, ...changes });
  },

  take(streamId: string): { diff: OverlayState; hasStructural: boolean; hasTextOnly: boolean } {
    const preview = previewMap.get(streamId) ?? {};
    const program = programMap.get(streamId) ?? {};
    const diff: OverlayState = {};

    for (const key of Object.keys(preview) as (keyof StreamConfig)[]) {
      if ((preview as any)[key] !== (program as any)[key]) {
        (diff as any)[key] = (preview as any)[key];
      }
    }

    const changedKeys = Object.keys(diff);
    const hasTextOnly = changedKeys.some((k) => TEXT_ONLY_OVERLAY_FIELDS.has(k));
    const hasStructural = changedKeys.some((k) => !TEXT_ONLY_OVERLAY_FIELDS.has(k));

    programMap.set(streamId, { ...program, ...diff });
    return { diff, hasStructural, hasTextOnly };
  },

  applyToProgram(streamId: string, state: OverlayState) {
    const current = programMap.get(streamId) ?? {};
    programMap.set(streamId, { ...current, ...state });
  },

  clearStream(streamId: string) {
    previewMap.delete(streamId);
    programMap.delete(streamId);
  },
};
