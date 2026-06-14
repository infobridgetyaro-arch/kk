const liveCountCache = new Map<string, { subs: string; viewers: string; lastFetch: number }>();
let pollingInterval: NodeJS.Timeout | null = null;

function formatCount(num: number): string {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return String(num);
}

async function fetchYouTubeStats(channelId: string): Promise<{ subs: string | null; viewers: string | null }> {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) return { subs: null, viewers: null };

  try {
    const chanRes = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=statistics&id=${encodeURIComponent(channelId)}&key=${apiKey}`
    );
    let subs: string | null = null;
    if (chanRes.ok) {
      const data = await chanRes.json() as any;
      const subCount = data.items?.[0]?.statistics?.subscriberCount;
      if (subCount !== undefined) subs = formatCount(parseInt(subCount, 10));
    }

    let viewers: string | null = null;
    const searchRes = await fetch(
      `https://www.googleapis.com/youtube/v3/search?part=id&channelId=${encodeURIComponent(channelId)}&eventType=live&type=video&key=${apiKey}`
    );
    if (searchRes.ok) {
      const searchData = await searchRes.json() as any;
      const videoId = searchData.items?.[0]?.id?.videoId ?? null;
      if (videoId) {
        const vidRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=liveStreamingDetails&id=${encodeURIComponent(videoId)}&key=${apiKey}`
        );
        if (vidRes.ok) {
          const vidData = await vidRes.json() as any;
          const concurrent = vidData.items?.[0]?.liveStreamingDetails?.concurrentViewers;
          if (concurrent !== undefined) viewers = formatCount(parseInt(concurrent, 10));
        }
      }
    }

    return { subs, viewers };
  } catch {
    return { subs: null, viewers: null };
  }
}

export function getLiveCount(streamId: string): string | null {
  return liveCountCache.get(streamId)?.subs || null;
}

export function getLiveViewerCount(streamId: string): string | null {
  return liveCountCache.get(streamId)?.viewers || null;
}

export function startLiveCountPolling() {
  if (pollingInterval) return;
  pollingInterval = setInterval(() => {}, 9000);
}

export function stopLiveCountPolling() {
  if (pollingInterval) {
    clearInterval(pollingInterval);
    pollingInterval = null;
  }
}
