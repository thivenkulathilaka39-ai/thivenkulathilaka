import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import type { OAuthProvider } from './server/oauthHelpers.ts';
import {
  SPOTIFY_SESSION_COOKIE,
  STATE_COOKIE_NAME,
  YOUTUBE_SESSION_COOKIE,
  consumeOAuthState,
  createOAuthState,
  deleteSessionToken,
  getRedirectUri,
  getSessionEntry,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSessionToken,
} from './server/oauthHelpers.ts';

const SPOTIFY_AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
const SPOTIFY_SCOPE =
  'user-library-read playlist-read-private playlist-read-collaborative user-read-recently-played';

const YOUTUBE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const YOUTUBE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const YOUTUBE_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';

const app = express();
// Trust Nginx reverse proxy so Secure cookies work behind TLS termination
app.set('trust proxy', 1);
app.use(express.json());
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

function parseIsoDurationSec(iso?: string): number {
  if (!iso) return 200;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!match) return 200;
  const hours = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  const secs = Number(match[3] || 0);
  return Math.max(30, hours * 3600 + mins * 60 + secs);
}

// --- OAuth Status ---
app.get('/api/integrations/status', (req, res) => {
  const spotifySid = req.cookies?.[SPOTIFY_SESSION_COOKIE] as string | undefined;
  const youtubeSid = req.cookies?.[YOUTUBE_SESSION_COOKIE] as string | undefined;

  res.json({
    spotify: {
      configured: Boolean(process.env['SPOTIFY_CLIENT_ID'] && process.env['SPOTIFY_CLIENT_SECRET']),
      connected: Boolean(getSessionEntry(spotifySid, 'spotify')),
    },
    youtube: {
      configured: Boolean(process.env['YOUTUBE_CLIENT_ID'] && process.env['YOUTUBE_CLIENT_SECRET']),
      connected: Boolean(getSessionEntry(youtubeSid, 'youtube')),
    },
  });
});

// --- Spotify Auth URL ---
app.get('/api/oauth/spotify/url', (_req, res) => {
  const clientId = process.env['SPOTIFY_CLIENT_ID'];
  if (!clientId) {
    res.status(400).json({
      error: 'SPOTIFY_CLIENT_ID is not configured in Settings > Secrets.',
    });
    return;
  }

  const { state, nonce, codeChallenge } = createOAuthState('spotify');
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('spotify'),
    response_type: 'code',
    scope: SPOTIFY_SCOPE,
    state,
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
  });

  res.json({ url: `${SPOTIFY_AUTHORIZE_URL}?${params.toString()}` });
});

// --- YouTube Auth URL ---
app.get('/api/oauth/youtube/url', (_req, res) => {
  const clientId = process.env['YOUTUBE_CLIENT_ID'];
  if (!clientId) {
    res.status(400).json({
      error: 'YOUTUBE_CLIENT_ID is not configured in Settings > Secrets.',
    });
    return;
  }

  const { state, nonce, codeChallenge } = createOAuthState('youtube');
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('youtube'),
    response_type: 'code',
    scope: YOUTUBE_SCOPE,
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt: 'consent',
    state,
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
  });

  res.json({ url: `${YOUTUBE_AUTHORIZE_URL}?${params.toString()}` });
});

// --- Spotify Callback (with and without trailing slash) ---
app.get(['/auth/callback/spotify', '/auth/callback/spotify/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  const check = consumeOAuthState('spotify', state, stateNonce);
  if (error || !code || !check.valid || !check.codeVerifier) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml('spotify', false, error || 'Invalid Spotify OAuth state'));
    return;
  }

  try {
    const clientId = process.env['SPOTIFY_CLIENT_ID'] || '';
    const clientSecret = process.env['SPOTIFY_CLIENT_SECRET'] || '';
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const tokenResp = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: getRedirectUri('spotify'),
        code_verifier: check.codeVerifier,
      }),
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      refresh_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Spotify token exchange failed');
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSessionToken(sessionId, 'spotify', tokenData.access_token, tokenData.refresh_token);
    res.cookie(SPOTIFY_SESSION_COOKIE, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml('spotify', true));
  } catch (err) {
    console.error('Spotify OAuth callback error:', err);
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml('spotify', false, 'Spotify token exchange failed'));
  }
});

// --- YouTube Callback (with and without trailing slash) ---
app.get(['/auth/callback/youtube', '/auth/callback/youtube/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  const check = consumeOAuthState('youtube', state, stateNonce);
  if (error || !code || !check.valid || !check.codeVerifier) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml('youtube', false, error || 'Invalid YouTube OAuth state'));
    return;
  }

  try {
    const tokenResp = await fetch(YOUTUBE_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: process.env['YOUTUBE_CLIENT_ID'] || '',
        client_secret: process.env['YOUTUBE_CLIENT_SECRET'] || '',
        code,
        redirect_uri: getRedirectUri('youtube'),
        code_verifier: check.codeVerifier,
      }),
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      refresh_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'YouTube token exchange failed');
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSessionToken(sessionId, 'youtube', tokenData.access_token, tokenData.refresh_token);
    res.cookie(YOUTUBE_SESSION_COOKIE, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml('youtube', true));
  } catch (err) {
    console.error('YouTube OAuth callback error:', err);
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml('youtube', false, 'YouTube token exchange failed'));
  }
});

// --- Disconnect Provider (CSRF Origin Check) ---
app.post('/api/integrations/:provider/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const provider = req.params['provider'] as OAuthProvider;
  if (provider !== 'spotify' && provider !== 'youtube') {
    res.status(400).json({ error: 'Unknown provider' });
    return;
  }
  const cookieName = provider === 'spotify' ? SPOTIFY_SESSION_COOKIE : YOUTUBE_SESSION_COOKIE;
  const sid = req.cookies?.[cookieName] as string | undefined;
  deleteSessionToken(sid);
  res.clearCookie(cookieName, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

// --- Spotify Library Proxy ---
app.get('/api/integrations/spotify/library', async (req, res) => {
  const sid = req.cookies?.[SPOTIFY_SESSION_COOKIE] as string | undefined;
  const session = getSessionEntry(sid, 'spotify');
  if (!session) {
    res.status(401).json({ error: 'Spotify is not connected' });
    return;
  }

  try {
    const headers = { Authorization: `Bearer ${session.accessToken}` };
    const [savedResp, recentResp, playlistsResp] = await Promise.all([
      fetch('https://api.spotify.com/v1/me/tracks?limit=50', { headers }),
      fetch('https://api.spotify.com/v1/me/player/recently-played?limit=25', { headers }),
      fetch('https://api.spotify.com/v1/me/playlists?limit=20', { headers }),
    ]);

    if (savedResp.status === 401) {
      deleteSessionToken(sid);
      res.clearCookie(SPOTIFY_SESSION_COOKIE, BASE_COOKIE_OPTIONS);
      res.status(401).json({ error: 'Spotify session expired. Please reconnect.' });
      return;
    }

    const savedData = savedResp.ok
      ? ((await savedResp.json()) as {
          items?: {
            track?: {
              id: string;
              name: string;
              duration_ms: number;
              preview_url?: string | null;
              external_urls?: { spotify?: string };
              album?: { name?: string; images?: { url: string }[] };
              artists?: { id: string; name: string }[];
            };
          }[];
        })
      : { items: [] };

    const recentData = recentResp.ok
      ? ((await recentResp.json()) as {
          items?: {
            track?: {
              id: string;
              name: string;
              duration_ms: number;
              preview_url?: string | null;
              external_urls?: { spotify?: string };
              album?: { name?: string; images?: { url: string }[] };
              artists?: { id: string; name: string }[];
            };
          }[];
        })
      : { items: [] };

    const playlistsData = playlistsResp.ok
      ? ((await playlistsResp.json()) as {
          items?: {
            id: string;
            name: string;
            tracks?: { total?: number };
            external_urls?: { spotify?: string };
          }[];
        })
      : { items: [] };

    const trackMap = new Map<string, Record<string, unknown>>();
    const collect = (items?: typeof savedData.items) => {
      for (const item of items || []) {
        const t = item.track;
        if (!t || !t.id || trackMap.has(`sp_${t.id}`)) continue;
        const artistName = (t.artists || []).map((a) => a.name).join(', ') || 'Spotify Artist';
        trackMap.set(`sp_${t.id}`, {
          id: `sp_${t.id}`,
          ownerId: 'spotify_import',
          artistId: `sp_art_${t.artists?.[0]?.id || t.id}`,
          artistName,
          title: t.name,
          album: t.album?.name || 'Spotify Library',
          genre: 'Spotify',
          durationSec: Math.max(30, Math.round((t.duration_ms || 180000) / 1000)),
          bpm: 100,
          mood: 'groove',
          coverPreset: 'emerald',
          coverImageUrl: t.album?.images?.[0]?.url || undefined,
          previewUrl: t.preview_url || undefined,
          externalId: t.id,
          externalUrl: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`,
          source: 'spotify',
          playCount: 0,
          visibility: 'public',
        });
      }
    };

    collect(savedData.items);
    collect(recentData.items);

    const playlists = (playlistsData.items || []).map((p) => ({
      id: p.id,
      name: p.name,
      trackCount: p.tracks?.total || 0,
      externalUrl: p.external_urls?.spotify,
    }));

    res.json({ tracks: Array.from(trackMap.values()), playlists });
  } catch (err) {
    console.error('Spotify library fetch error:', err);
    res.status(500).json({ error: 'Failed to load Spotify library' });
  }
});

// --- YouTube Music / YouTube Data API v3 Proxy ---
app.get('/api/integrations/youtube/library', async (req, res) => {
  const sid = req.cookies?.[YOUTUBE_SESSION_COOKIE] as string | undefined;
  const session = getSessionEntry(sid, 'youtube');
  if (!session) {
    res.status(401).json({ error: 'YouTube Music is not connected' });
    return;
  }

  try {
    const headers = { Authorization: `Bearer ${session.accessToken}` };
    const [likedResp, playlistsResp] = await Promise.all([
      fetch(
        'https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&myRating=like&maxResults=40',
        { headers }
      ),
      fetch(
        'https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=15',
        { headers }
      ),
    ]);

    if (likedResp.status === 401) {
      deleteSessionToken(sid);
      res.clearCookie(YOUTUBE_SESSION_COOKIE, BASE_COOKIE_OPTIONS);
      res.status(401).json({ error: 'YouTube session expired. Please reconnect.' });
      return;
    }

    const likedData = likedResp.ok
      ? ((await likedResp.json()) as {
          items?: {
            id: string;
            snippet?: {
              title?: string;
              channelTitle?: string;
              channelId?: string;
              categoryId?: string;
              thumbnails?: { high?: { url: string }; medium?: { url: string } };
            };
            contentDetails?: { duration?: string };
          }[];
        })
      : { items: [] };

    const playlistsData = playlistsResp.ok
      ? ((await playlistsResp.json()) as {
          items?: {
            id: string;
            snippet?: { title?: string };
            contentDetails?: { itemCount?: number };
          }[];
        })
      : { items: [] };

    const trackMap = new Map<string, Record<string, unknown>>();
    for (const v of likedData.items || []) {
      if (!v.id) continue;
      const thumb = v.snippet?.thumbnails?.high?.url || v.snippet?.thumbnails?.medium?.url;
      trackMap.set(`yt_${v.id}`, {
        id: `yt_${v.id}`,
        ownerId: 'youtube_import',
        artistId: `yt_ch_${v.snippet?.channelId || v.id}`,
        artistName: (v.snippet?.channelTitle || 'YouTube Artist').replace(/\s*-\s*Topic$/, ''),
        title: v.snippet?.title || 'YouTube Track',
        album: 'YouTube Music Likes',
        genre: 'YouTube Music',
        durationSec: parseIsoDurationSec(v.contentDetails?.duration),
        bpm: 104,
        mood: 'warm',
        coverPreset: 'crimson',
        coverImageUrl: thumb || undefined,
        externalId: v.id,
        externalUrl: `https://music.youtube.com/watch?v=${v.id}`,
        source: 'youtube',
        playCount: 0,
        visibility: 'public',
      });
    }

    // Also pull items from up to 3 user playlists
    const userPlaylists = playlistsData.items || [];
    for (const pl of userPlaylists.slice(0, 3)) {
      const plItemsResp = await fetch(
        `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${encodeURIComponent(
          pl.id
        )}&maxResults=20`,
        { headers }
      );
      if (!plItemsResp.ok) continue;
      const plItemsData = (await plItemsResp.json()) as {
        items?: {
          snippet?: {
            title?: string;
            videoOwnerChannelTitle?: string;
            channelTitle?: string;
            resourceId?: { videoId?: string };
            thumbnails?: { high?: { url: string }; medium?: { url: string } };
          };
        }[];
      };
      for (const item of plItemsData.items || []) {
        const vid = item.snippet?.resourceId?.videoId;
        if (!vid || trackMap.has(`yt_${vid}`)) continue;
        const thumb = item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url;
        trackMap.set(`yt_${vid}`, {
          id: `yt_${vid}`,
          ownerId: 'youtube_import',
          artistId: `yt_pl_${pl.id}`,
          artistName: (
            item.snippet?.videoOwnerChannelTitle ||
            item.snippet?.channelTitle ||
            'YouTube Artist'
          ).replace(/\s*-\s*Topic$/, ''),
          title: item.snippet?.title || 'YouTube Track',
          album: pl.snippet?.title || 'YouTube Playlist',
          genre: 'YouTube Music',
          durationSec: 210,
          bpm: 104,
          mood: 'warm',
          coverPreset: 'crimson',
          coverImageUrl: thumb || undefined,
          externalId: vid,
          externalUrl: `https://music.youtube.com/watch?v=${vid}`,
          source: 'youtube',
          playCount: 0,
          visibility: 'public',
        });
      }
    }

    const playlists = userPlaylists.map((p) => ({
      id: p.id,
      name: p.snippet?.title || 'YouTube Playlist',
      trackCount: p.contentDetails?.itemCount || 0,
      externalUrl: `https://music.youtube.com/playlist?list=${p.id}`,
    }));

    res.json({ tracks: Array.from(trackMap.values()), playlists });
  } catch (err) {
    console.error('YouTube library fetch error:', err);
    res.status(500).json({ error: 'Failed to load YouTube Music library' });
  }
});

// --- Vite Middleware / Static Production Build ---
async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`THIVIFY server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
