import React, { useState } from 'react';
import { ExternalLink, Heart, ListMusic, Play, Plus, Trash2, Coins } from 'lucide-react';
import { ExternalPlaylist, Playlist, TipRecord, Track } from '../types/thivify';
import { TrackRow } from './TrackRow';

interface LibraryViewProps {
  tracks: Track[];
  likedTrackIds: Set<string>;
  playlists: Playlist[];
  externalPlaylists?: ExternalPlaylist[];
  tips: TipRecord[];
  currentUserUid: string | null;
  currentTrack: Track | null;
  isPlaying: boolean;
  onSignIn: () => void;
  onPlayTrack: (track: Track, queueList?: Track[]) => void;
  onToggleLike: (trackId: string) => void;
  onTipArtist: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenArtist: (artistId: string) => void;
  onCreatePlaylist: (name: string) => Promise<void>;
  onDeletePlaylist: (playlistId: string) => Promise<void>;
  onOpenConnect?: () => void;
}

type LibSection = 'liked' | 'playlists' | 'tips';

export const LibraryView: React.FC<LibraryViewProps> = ({
  tracks,
  likedTrackIds,
  playlists,
  externalPlaylists = [],
  tips,
  currentUserUid,
  currentTrack,
  isPlaying,
  onSignIn,
  onPlayTrack,
  onToggleLike,
  onTipArtist,
  onAddToPlaylist,
  onOpenArtist,
  onCreatePlaylist,
  onDeletePlaylist,
  onOpenConnect,
}) => {
  const [section, setSection] = useState<LibSection>('liked');
  const [newPlName, setNewPlName] = useState('');
  const [creatingPl, setCreatingPl] = useState(false);

  const likedTracks = tracks.filter((t) => likedTrackIds.has(t.id));
  const myTips = currentUserUid ? tips.filter((t) => t.senderId === currentUserUid) : [];
  const totalGivenCents = myTips.reduce((acc, t) => acc + t.amountCents, 0);

  async function handleCreatePlaylist(e: React.FormEvent) {
    e.preventDefault();
    if (!newPlName.trim()) return;
    setCreatingPl(true);
    try {
      await onCreatePlaylist(newPlName.trim());
      setNewPlName('');
    } finally {
      setCreatingPl(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F5EFE8] tracking-tight">
            Your Library
          </h1>
          <p className="text-sm text-[#A89C92] mt-1">
            Saved tracks, personal playlists, and your direct artist support ledger.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#1A1816] border border-white/[0.08] rounded-xl self-start">
          {(
            [
              { id: 'liked', label: `Liked (${likedTracks.length})` },
              { id: 'playlists', label: `Playlists (${playlists.length + externalPlaylists.length})` },
              { id: 'tips', label: `Tips Sent (${myTips.length})` },
            ] as { id: LibSection; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === tab.id
                  ? 'bg-[#FF8A36] text-[#17110D]'
                  : 'text-[#A89C92] hover:text-[#F5EFE8]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {!currentUserUid && (
        <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#F5EFE8]">
              Sync your library across devices
            </p>
            <p className="text-xs text-[#A89C92]">
              Sign in with Google to persist liked songs, custom playlists, and tip receipts.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="px-4 py-2 rounded-xl bg-[#FF8A36] text-[#17110D] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sign in with Google
          </button>
        </div>
      )}

      {section === 'liked' && (
        <section className="space-y-3">
          {likedTracks.length === 0 ? (
            <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-8 text-center space-y-2">
              <Heart className="w-7 h-7 text-[#A89C92] mx-auto" />
              <p className="text-sm font-medium text-[#F5EFE8]">No liked tracks yet</p>
              <p className="text-xs text-[#A89C92]">
                Tap the heart icon on any track to save it here.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {likedTracks.map((track, idx) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  isCurrent={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isLiked={true}
                  onPlay={(t) => onPlayTrack(t, likedTracks)}
                  onToggleLike={onToggleLike}
                  onTipArtist={onTipArtist}
                  onAddToPlaylist={onAddToPlaylist}
                  onOpenArtist={onOpenArtist}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {section === 'playlists' && (
        <section className="space-y-5">
          {currentUserUid && (
            <form onSubmit={handleCreatePlaylist} className="flex gap-2.5 max-w-md">
              <input
                type="text"
                maxLength={80}
                value={newPlName}
                onChange={(e) => setNewPlName(e.target.value)}
                placeholder="New playlist name..."
                className="flex-1 bg-[#1A1816] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-[#F5EFE8] placeholder:text-[#786D65] focus:outline-none focus:border-[#FF8A36]"
              />
              <button
                type="submit"
                disabled={creatingPl || !newPlName.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#FF8A36] text-[#17110D] text-sm font-semibold disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create</span>
              </button>
            </form>
          )}

          {playlists.length === 0 ? (
            <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-8 text-center space-y-2">
              <ListMusic className="w-7 h-7 text-[#A89C92] mx-auto" />
              <p className="text-sm font-medium text-[#F5EFE8]">No playlists created yet</p>
              <p className="text-xs text-[#A89C92]">
                Create a playlist above or click the + icon on any track.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {playlists.map((pl) => {
                const plTracks = pl.trackIds
                  .map((id) => tracks.find((t) => t.id === id))
                  .filter((t): t is Track => Boolean(t));
                return (
                  <div
                    key={pl.id}
                    className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#F5EFE8] truncate">{pl.name}</h3>
                        <p className="text-xs text-[#A89C92] font-mono tabular-nums">
                          {plTracks.length} {plTracks.length === 1 ? 'track' : 'tracks'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {plTracks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onPlayTrack(plTracks[0], plTracks)}
                            aria-label={`Play ${pl.name}`}
                            className="min-w-[38px] min-h-[38px] rounded-full bg-[#FF8A36] text-[#17110D] flex items-center justify-center cursor-pointer"
                          >
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeletePlaylist(pl.id)}
                          aria-label={`Delete ${pl.name}`}
                          className="min-w-[38px] min-h-[38px] rounded-lg text-[#A89C92] hover:text-[#FF6B7A] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {plTracks.length > 0 && (
                      <div className="divide-y divide-white/[0.06] text-xs">
                        {plTracks.slice(0, 4).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => onPlayTrack(t, plTracks)}
                            className="w-full py-2 flex items-center justify-between text-left hover:text-[#FFC06B] cursor-pointer"
                          >
                            <span className="truncate font-medium text-[#F5EFE8]">{t.title}</span>
                            <span className="text-[#A89C92] truncate ml-2">{t.artistName}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {externalPlaylists.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#F5EFE8]">
                  Synced Spotify & YouTube Music Playlists
                </h2>
                {onOpenConnect && (
                  <button
                    type="button"
                    onClick={onOpenConnect}
                    className="text-xs text-[#FFC06B] hover:underline cursor-pointer"
                  >
                    Manage sync
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {externalPlaylists.map((ep) => (
                  <div
                    key={`${ep.source}_${ep.id}`}
                    className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#F5EFE8] truncate">{ep.name}</div>
                      <div className="text-xs text-[#A89C92] mt-0.5">
                        {ep.source === 'spotify' ? 'Spotify' : 'YouTube Music'} · {ep.trackCount} tracks
                      </div>
                    </div>
                    {ep.externalUrl && (
                      <a
                        href={ep.externalUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${ep.name}`}
                        className="min-w-[36px] min-h-[36px] rounded-lg bg-[#231F1D] text-[#A89C92] hover:text-[#FFC06B] flex items-center justify-center shrink-0"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {section === 'tips' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between bg-[#1A1816] border border-white/[0.08] rounded-2xl p-5">
            <div>
              <div className="text-xs text-[#A89C92]">Total free support coins sent</div>
              <div className="text-2xl font-extrabold text-[#FFC06B] font-mono tabular-nums mt-1">
                {totalGivenCents.toLocaleString()} coins
              </div>
            </div>
            <Coins className="w-7 h-7 text-[#FF8A36]" />
          </div>

          {myTips.length === 0 ? (
            <p className="text-sm text-[#A89C92] py-4">
              You haven’t sent any free tips yet. Tap Free Tip on any artist or track to support them at $0 cost.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06] bg-[#1A1816] border border-white/[0.08] rounded-2xl px-5">
              {myTips.map((tip) => (
                <div key={tip.id} className="py-4 flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <button
                      type="button"
                      onClick={() => onOpenArtist(tip.artistId)}
                      className="text-sm font-bold text-[#F5EFE8] hover:text-[#FFC06B] hover:underline cursor-pointer"
                    >
                      {tip.artistName}
                    </button>
                    {tip.trackTitle && (
                      <div className="text-xs text-[#A89C92]">Track: {tip.trackTitle}</div>
                    )}
                    {tip.message && (
                      <p className="text-sm text-[#D8CFC6]">{tip.message}</p>
                    )}
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#FFC06B] tabular-nums shrink-0">
                    {tip.amountCents.toLocaleString()} coins
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
