import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ExternalLink, RefreshCw, Unlink, X } from 'lucide-react';
import { isTrustedOAuthOrigin } from '../lib/oauthOrigin';
import { IntegrationStatus } from '../types/thivify';

interface ConnectServicesModalProps {
  status: IntegrationStatus;
  spotifyCount: number;
  youtubeCount: number;
  onClose: () => void;
  onRefreshProvider: (provider: 'spotify' | 'youtube') => Promise<void>;
  onDisconnectProvider: (provider: 'spotify' | 'youtube') => Promise<void>;
}

export const ConnectServicesModal: React.FC<ConnectServicesModalProps> = ({
  status,
  spotifyCount,
  youtubeCount,
  onClose,
  onRefreshProvider,
  onDisconnectProvider,
}) => {
  const [connecting, setConnecting] = useState<'spotify' | 'youtube' | null>(null);
  const [syncing, setSyncing] = useState<'spotify' | 'youtube' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const activeProviderRef = useRef<'spotify' | 'youtube' | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      const provider = (event.data?.provider || activeProviderRef.current) as
        | 'spotify'
        | 'youtube'
        | null;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(null);
        setError(null);
        if (provider) {
          setSyncing(provider);
          void onRefreshProvider(provider).finally(() => setSyncing(null));
        }
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(null);
        setError(event.data.error || 'Authentication failed');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onRefreshProvider]);

  const handleConnect = async (provider: 'spotify' | 'youtube') => {
    setError(null);
    setConnecting(provider);
    activeProviderRef.current = provider;
    try {
      const resp = await fetch(`/api/oauth/${provider}/url`, { credentials: 'include' });
      const data = (await resp.json()) as { url?: string; error?: string };
      if (!resp.ok || !data.url) {
        throw new Error(
          data.error ||
            `Add ${provider.toUpperCase()}_CLIENT_ID and ${provider.toUpperCase()}_CLIENT_SECRET in Settings > Secrets.`
        );
      }

      const popup = window.open(data.url, `${provider}_oauth_popup`, 'width=600,height=720');
      if (!popup) {
        setConnecting(null);
        setError('Popups are blocked. Please allow popups for this site and try again.');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(null);
        try {
          const statusRes = await fetch('/api/integrations/status', { credentials: 'include' });
          if (statusRes.ok) {
            const st = (await statusRes.json()) as IntegrationStatus;
            if (st[provider]?.connected) {
              setSyncing(provider);
              await onRefreshProvider(provider);
              setSyncing(null);
            }
          }
        } catch {
          // Ignore transient polling check error
        }
      }, 500);
    } catch (err) {
      setConnecting(null);
      setError(err instanceof Error ? err.message : 'Unable to start connection');
    }
  };

  const handleSync = async (provider: 'spotify' | 'youtube') => {
    setError(null);
    setSyncing(provider);
    try {
      await onRefreshProvider(provider);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sync tracks');
    } finally {
      setSyncing(null);
    }
  };

  const handleDisconnect = async (provider: 'spotify' | 'youtube') => {
    setError(null);
    await onDisconnectProvider(provider);
  };

  const spotifyCallback =
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback/spotify` : '';
  const youtubeCallback =
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback/youtube` : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-services-title"
    >
      <div className="w-full max-w-xl bg-[#1A1816] border border-white/10 rounded-2xl p-6 space-y-5 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="connect-services-title" className="text-lg font-bold text-[#F5EFE8]">
              Connect Spotify & YouTube Music
            </h2>
            <p className="text-xs text-[#A89C92] mt-0.5">
              Pull your saved songs, liked music, and playlists from both services into one unified THIVIFY library.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close integrations modal"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#A89C92] hover:text-[#F5EFE8] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div
            className="bg-[#2B181A] border border-[#FF6B7A]/30 rounded-xl px-4 py-3 text-xs text-[#FFB3BB] leading-relaxed"
            role="alert"
          >
            {error}
          </div>
        )}

        <div className="space-y-4">
          {/* Spotify Card */}
          <div className="bg-[#11100F] border border-white/[0.08] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-[#F5EFE8]">Spotify</h3>
                  {status.spotify.connected && (
                    <span className="inline-flex items-center gap-1 text-xs text-[#49C69B] font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Connected ({spotifyCount} songs)
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#A89C92] mt-0.5">
                  Imports your Saved Tracks, Recently Played, and Playlists.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {status.spotify.connected ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSync('spotify')}
                      disabled={syncing === 'spotify'}
                      className="px-3 py-2 rounded-lg bg-[#231F1D] text-xs font-semibold text-[#F5EFE8] hover:bg-[#2E2723] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncing === 'spotify' ? 'animate-spin' : ''}`} />
                      <span>{syncing === 'spotify' ? 'Syncing' : 'Sync'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDisconnect('spotify')}
                      aria-label="Disconnect Spotify"
                      className="min-w-[36px] min-h-[36px] rounded-lg text-[#A89C92] hover:text-[#FF6B7A] flex items-center justify-center cursor-pointer"
                    >
                      <Unlink className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleConnect('spotify')}
                    disabled={connecting === 'spotify'}
                    className="px-4 py-2 rounded-lg bg-[#FF8A36] text-[#17110D] text-xs font-semibold hover:bg-[#ff9c54] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    {connecting === 'spotify' ? 'Connecting...' : 'Connect Spotify'}
                  </button>
                )}
              </div>
            </div>

            {!status.spotify.configured && (
              <div className="text-[11px] text-[#A89C92] pt-2 border-t border-white/[0.06] space-y-1">
                <div>
                  Set <code className="font-mono text-[#FFC06B]">SPOTIFY_CLIENT_ID</code> &{' '}
                  <code className="font-mono text-[#FFC06B]">SPOTIFY_CLIENT_SECRET</code> in Settings &gt; Secrets, and add callback URL:
                </div>
                <div className="font-mono text-[11px] text-[#F5EFE8] break-all select-all">
                  {spotifyCallback}
                </div>
              </div>
            )}
          </div>

          {/* YouTube Music Card */}
          <div className="bg-[#11100F] border border-white/[0.08] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-[#F5EFE8]">YouTube Music</h3>
                  {status.youtube.connected && (
                    <span className="inline-flex items-center gap-1 text-xs text-[#49C69B] font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Connected ({youtubeCount} songs)
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#A89C92] mt-0.5">
                  Imports your Liked Songs and YouTube Music playlists via YouTube Data API v3.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {status.youtube.connected ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSync('youtube')}
                      disabled={syncing === 'youtube'}
                      className="px-3 py-2 rounded-lg bg-[#231F1D] text-xs font-semibold text-[#F5EFE8] hover:bg-[#2E2723] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncing === 'youtube' ? 'animate-spin' : ''}`} />
                      <span>{syncing === 'youtube' ? 'Syncing' : 'Sync'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDisconnect('youtube')}
                      aria-label="Disconnect YouTube Music"
                      className="min-w-[36px] min-h-[36px] rounded-lg text-[#A89C92] hover:text-[#FF6B7A] flex items-center justify-center cursor-pointer"
                    >
                      <Unlink className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleConnect('youtube')}
                    disabled={connecting === 'youtube'}
                    className="px-4 py-2 rounded-lg bg-[#FF8A36] text-[#17110D] text-xs font-semibold hover:bg-[#ff9c54] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    {connecting === 'youtube' ? 'Connecting...' : 'Connect YouTube'}
                  </button>
                )}
              </div>
            </div>

            {!status.youtube.configured && (
              <div className="text-[11px] text-[#A89C92] pt-2 border-t border-white/[0.06] space-y-1">
                <div>
                  Set <code className="font-mono text-[#FFC06B]">YOUTUBE_CLIENT_ID</code> &{' '}
                  <code className="font-mono text-[#FFC06B]">YOUTUBE_CLIENT_SECRET</code> in Settings &gt; Secrets, enable YouTube Data API v3, and add callback URL:
                </div>
                <div className="font-mono text-[11px] text-[#F5EFE8] break-all select-all">
                  {youtubeCallback}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[#A89C92] pt-1">
          <div className="flex items-center gap-3">
            <a
              href="https://developer.spotify.com/dashboard"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#FFC06B]"
            >
              <span>Spotify Dashboard</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://console.cloud.google.com/apis/credentials"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#FFC06B]"
            >
              <span>Google Cloud Console</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#231F1D] text-[#F5EFE8] font-medium cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
