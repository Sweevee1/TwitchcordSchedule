import type { ApiClient } from '@twurple/api';

const imageCache = new Map<string, string | null>();

let _clientId = '';
let _clientSecret = '';
let _cachedToken: string | null = null;

export function initImageCredentials(clientId: string, clientSecret: string): void {
  _clientId = clientId;
  _clientSecret = clientSecret;
}

async function urlToBase64DataUri(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buffer = await res.arrayBuffer();
    const base64 = Buffer.from(buffer).toString('base64');
    const ct = res.headers.get('content-type') ?? 'image/jpeg';
    return `data:${ct};base64,${base64}`;
  } catch {
    return null;
  }
}

async function getToken(): Promise<string> {
  if (!_cachedToken) {
    const res = await fetch('https://id.twitch.tv/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: _clientId,
        client_secret: _clientSecret,
        grant_type: 'client_credentials',
      }),
    });
    if (!res.ok) throw new Error('Token fetch failed');
    const { access_token } = await res.json() as { access_token: string };
    _cachedToken = access_token;
  }
  return _cachedToken;
}

interface IgdbGame {
  artworks?: Array<{ url: string; width: number; height: number }>;
  screenshots?: Array<{ url: string }>;
}

// IGDB external_games source id for Twitch. uid values from other stores (Steam, GOG, ...)
// can collide with Twitch category IDs, so the source MUST be part of the filter.
const IGDB_SOURCE_TWITCH = 14;

async function queryIgdbExternalGame(twitchCategoryId: string, sourceField: string): Promise<IgdbGame | null | undefined> {
  const token = await getToken();
  const res = await fetch('https://api.igdb.com/v4/external_games', {
    method: 'POST',
    headers: {
      'Client-ID': _clientId,
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'text/plain',
    },
    body: `fields game.artworks.url,game.artworks.width,game.artworks.height,game.screenshots.url; ` +
      `where uid = "${twitchCategoryId}" & ${sourceField} = ${IGDB_SOURCE_TWITCH}; limit 1;`,
  });
  if (!res.ok) {
    if (res.status === 401) _cachedToken = null;
    return undefined; // query failed (e.g. unknown field) — caller may retry another field
  }
  const rows = await res.json() as Array<{ game?: IgdbGame }>;
  return rows[0]?.game ?? null;
}

async function fetchIgdbArtwork(twitchCategoryId: string): Promise<string | null> {
  if (!_clientId || !_clientSecret) return null;
  try {
    // Newer IGDB field first, then the legacy `category` field.
    let game = await queryIgdbExternalGame(twitchCategoryId, 'external_game_source');
    if (game === undefined) game = await queryIgdbExternalGame(twitchCategoryId, 'category');
    if (!game) return null;

    // Pick the landscape artwork closest to 16:9
    const landscape = (game.artworks ?? []).filter(a => a.width > a.height);
    if (landscape.length) {
      const TARGET = 16 / 9;
      const best = landscape.sort((a, b) =>
        Math.abs(a.width / a.height - TARGET) - Math.abs(b.width / b.height - TARGET)
      )[0];
      return urlToBase64DataUri('https:' + best.url.replace('/t_thumb/', '/t_1080p/'));
    }

    // Screenshots are always 16:9 — use as fallback
    const shot = game.screenshots?.[0];
    if (shot) {
      return urlToBase64DataUri('https:' + shot.url.replace('/t_thumb/', '/t_screenshot_huge/'));
    }

    return null;
  } catch (err) {
    console.warn(`[images] IGDB lookup failed for category ${twitchCategoryId}: ${String(err)}`);
    return null;
  }
}

async function fetchTwitchBoxArt(apiClient: ApiClient, categoryId: string): Promise<string | null> {
  try {
    const game = await apiClient.games.getGameById(categoryId);
    return game ? urlToBase64DataUri(game.getBoxArtUrl(285, 380)) : null;
  } catch (err) {
    console.warn(`[images] Twitch box art lookup failed for category ${categoryId}: ${String(err)}`);
    return null;
  }
}

export function clearImageCache(): void {
  imageCache.clear();
}

export async function getBroadcasterImage(
  apiClient: ApiClient,
  broadcasterId: string
): Promise<string | null> {
  const cacheKey = `profile:${broadcasterId}`;
  if (imageCache.has(cacheKey)) return imageCache.get(cacheKey)!;
  try {
    const user = await apiClient.users.getUserById(broadcasterId);
    const dataUri = user ? await urlToBase64DataUri(user.profilePictureUrl) : null;
    imageCache.set(cacheKey, dataUri);
    return dataUri;
  } catch {
    imageCache.set(cacheKey, null);
    return null;
  }
}

export async function getGameImage(
  apiClient: ApiClient,
  categoryId: string
): Promise<string | null> {
  const cacheKey = `game:${categoryId}`;
  if (imageCache.has(cacheKey)) return imageCache.get(cacheKey)!;
  try {
    // IGDB landscape art fits Discord's 16:9 cover; Twitch's own (portrait) box art is the
    // always-correct fallback when IGDB has nothing or fails.
    const dataUri = (await fetchIgdbArtwork(categoryId)) ?? (await fetchTwitchBoxArt(apiClient, categoryId));
    imageCache.set(cacheKey, dataUri);
    return dataUri;
  } catch {
    imageCache.set(cacheKey, null);
    return null;
  }
}
