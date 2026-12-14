import React from 'react';
import { ArrowLeft, Coins, Play, MapPin } from 'lucide-react';
import { Artist, TipRecord, Track } from '../types/thivify';
import { CoverArt } from './CoverArt';
import { TrackRow } from './TrackRow';

interface ArtistProfileViewProps {
  artist: Artist;
  tracks: Track[];
  tips: TipRecord[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedTrackIds: Set<string>;
  onBack: () => void;
  onPlayTrack: (track: Track, queueList?: Track[]) => void;
  onToggleLike: (trackId: string) => void;
  onTipArtist: (artist: Artist, track?: Track) => void;
  onAddToPlaylist: (track: Track) => void;
}

export const ArtistProfileView: React.FC<ArtistProfileViewProps> = ({
  artist,
  tracks,
  tips,
  currentTrack,
  isPlaying,
  likedTrackIds,
  onBack,
  onPlayTrack,
  onToggleLike,
  onTipArtist,
  onAddToPlaylist,
}) => {
  const artistTracks = tracks.filter((t) => t.artistId === artist.id);
  const artistTips = tips.filter((t) => t.artistId === artist.id);
  const totalTipsCents = artistTips.reduce((acc, t) => acc + t.amountCents, 0);
  const totalPlays = artistTracks.reduce((acc, t) => acc + t.playCount, 0);

  return (
    <div className="space-y-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-[#A89C92] hover:text-[#F5EFE8] min-h-[40px] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>

      {/* Artist Hero Header */}
      <section className="flex flex-col sm:flex-row gap-6 items-start sm:items-end pb-6 border-b border-white/[0.08]">
        <CoverArt preset={artist.coverPreset} label={artist.name} size="lg" />
        <div className="flex-1 min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#A89C92]">
            <span>Independent Artist</span>
            <span aria-hidden="true">·</span>
            <span>{artist.genre}</span>
            {artist.location && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {artist.location}
                </span>
              </>
            )}
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#F5EFE8] tracking-tight text-balance">
            {artist.name}
          </h1>

          <p className="text-sm text-[#A89C92] max-w-2xl leading-relaxed">{artist.bio}</p>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            {artistTracks.length > 0 && (
              <button
                type="button"
                onClick={() => onPlayTrack(artistTracks[0], artistTracks)}
                className="px-5 py-2.5 rounded-xl bg-[#FF8A36] text-[#17110D] font-semibold text-sm hover:bg-[#ff9c54] transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play Discography</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onTipArtist(artist)}
              className="px-5 py-2.5 rounded-xl bg-[#231F1D] border border-[#FF8A36]/35 text-[#FFC06B] font-semibold text-sm hover:bg-[#2E2723] transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Coins className="w-4 h-4" />
              <span>Free Tip {artist.name}</span>
            </button>
            <div className="text-xs text-[#A89C92] font-mono tabular-nums">
              <span>{totalPlays.toLocaleString()} plays</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span className="text-[#FFC06B]">
                {totalTipsCents.toLocaleString()} free coins ({artistTips.length})
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Tracks */}
        <section className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#F5EFE8]">Releases</h2>
            <span className="text-xs text-[#A89C92] font-mono tabular-nums">
              {artistTracks.length} {artistTracks.length === 1 ? 'track' : 'tracks'}
            </span>
          </div>

          {artistTracks.length === 0 ? (
            <p className="text-sm text-[#A89C92] py-6">No tracks published yet.</p>
          ) : (
            <div className="space-y-1">
              {artistTracks.map((track, idx) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  isCurrent={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedTrackIds.has(track.id)}
                  onPlay={(t) => onPlayTrack(t, artistTracks)}
                  onToggleLike={onToggleLike}
                  onTipArtist={(t) => onTipArtist(artist, t)}
                  onAddToPlaylist={onAddToPlaylist}
                  onOpenArtist={() => {}}
                />
              ))}
            </div>
          )}
        </section>

        {/* Supporter Wall */}
        <section className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#F5EFE8]">Supporter Wall</h2>
            <span className="text-xs text-[#A89C92]">100% free coins</span>
          </div>

          {artistTips.length === 0 ? (
            <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-5 space-y-3">
              <p className="text-sm text-[#A89C92]">
                Be the first listener to send free support coins and leave a note for {artist.name}.
              </p>
              <button
                type="button"
                onClick={() => onTipArtist(artist)}
                className="px-4 py-2 rounded-lg bg-[#FF8A36] text-[#17110D] text-xs font-semibold cursor-pointer"
              >
                Send First Free Tip
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06] bg-[#1A1816] border border-white/[0.08] rounded-2xl px-4">
              {artistTips.map((tip) => (
                <div key={tip.id} className="py-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#F5EFE8] truncate">
                      {tip.senderName}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#FFC06B] tabular-nums shrink-0">
                      {tip.amountCents.toLocaleString()} coins
                    </span>
                  </div>
                  {tip.trackTitle && (
                    <div className="text-xs text-[#A89C92]">On {tip.trackTitle}</div>
                  )}
                  {tip.message && (
                    <p className="text-sm text-[#D8CFC6] leading-relaxed">{tip.message}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
