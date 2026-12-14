import React, { useMemo, useState } from 'react';
import { Disc3, Smile, TrendingUp } from 'lucide-react';
import { Artist, TipRecord, Track, TrackSource } from '../types/thivify';
import { CoverArt } from './CoverArt';
import { TrackRow } from './TrackRow';

interface ExploreViewProps {
  tracks: Track[];
  artists: Artist[];
  tips: TipRecord[];
  searchQuery: string;
  currentTrack: Track | null;
  isPlaying: boolean;
  likedTrackIds: Set<string>;
  onPlayTrack: (track: Track, queueList?: Track[]) => void;
  onToggleLike: (trackId: string) => void;
  onTipArtist: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenArtist: (artistId: string) => void;
  onStartRadio: (track: Track) => void;
  onOpenConnect: () => void;
}

type SortMode = 'trending' | 'tipped' | 'newest';
type SourceFilter = 'all' | TrackSource;
type ExploreSection = 'catalog' | 'charts' | 'moods';

const MOOD_CARDS: { label: string; genreMatch?: string; moodMatch?: Track['mood']; accent: string }[] = [
  { label: 'Indie Folk', genreMatch: 'Indie Folk', accent: 'border-[#FF8A36]/35' },
  { label: 'Neo-Soul', genreMatch: 'Neo-Soul', accent: 'border-[#5FA8FF]/35' },
  { label: 'Synthwave', genreMatch: 'Synthwave', accent: 'border-[#FF6B7A]/35' },
  { label: 'Lo-Fi Beats', genreMatch: 'Lo-Fi Beats', accent: 'border-[#49C69B]/35' },
  { label: 'Bedroom Pop', genreMatch: 'Bedroom Pop', accent: 'border-[#B985FF]/35' },
  { label: 'Electronic', genreMatch: 'Electronic', accent: 'border-[#FFC06B]/35' },
  { label: 'Chill & Calm', moodMatch: 'calm', accent: 'border-white/15' },
  { label: 'High Energy', moodMatch: 'energetic', accent: 'border-white/15' },
];

export const ExploreView: React.FC<ExploreViewProps> = ({
  tracks,
  artists,
  tips,
  searchQuery,
  currentTrack,
  isPlaying,
  likedTrackIds,
  onPlayTrack,
  onToggleLike,
  onTipArtist,
  onAddToPlaylist,
  onOpenArtist,
  onStartRadio,
  onOpenConnect,
}) => {
  const [section, setSection] = useState<ExploreSection>('catalog');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('trending');

  const genres = useMemo(() => {
    const set = new Set<string>(['All']);
    tracks.forEach((t) => set.add(t.genre));
    return Array.from(set);
  }, [tracks]);

  const tipTotalsByArtist = useMemo(() => {
    const map = new Map<string, number>();
    tips.forEach((tip) => {
      map.set(tip.artistId, (map.get(tip.artistId) || 0) + tip.amountCents);
    });
    return map;
  }, [tips]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = tracks.filter((t) => {
      const src: TrackSource = t.source || 'thivify';
      const matchesSource = sourceFilter === 'all' || src === sourceFilter;
      const matchesGenre = selectedGenre === 'All' || t.genre === selectedGenre;
      const matchesSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.artistName.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        (t.album || '').toLowerCase().includes(q) ||
        (t.lyrics || []).some((line) => line.toLowerCase().includes(q));
      return matchesSource && matchesGenre && matchesSearch;
    });

    const sorted = [...list];
    if (sortMode === 'trending') {
      sorted.sort((a, b) => b.playCount - a.playCount);
    } else if (sortMode === 'tipped') {
      sorted.sort(
        (a, b) =>
          (tipTotalsByArtist.get(b.artistId) || 0) - (tipTotalsByArtist.get(a.artistId) || 0)
      );
    } else {
      sorted.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    }
    return sorted;
  }, [tracks, sourceFilter, selectedGenre, searchQuery, sortMode, tipTotalsByArtist]);

  const topChartTracks = useMemo(
    () => [...tracks].sort((a, b) => b.playCount - a.playCount).slice(0, 10),
    [tracks]
  );

  const filteredArtists = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return artists.filter((a) => {
      const matchesGenre = selectedGenre === 'All' || a.genre === selectedGenre;
      const matchesSearch =
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.genre.toLowerCase().includes(q) ||
        (a.location || '').toLowerCase().includes(q);
      return matchesGenre && matchesSearch;
    });
  }, [artists, selectedGenre, searchQuery]);

  const spotifyCount = tracks.filter((t) => t.source === 'spotify').length;
  const youtubeCount = tracks.filter((t) => t.source === 'youtube').length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F5EFE8] tracking-tight">
            Explore
          </h1>
          <p className="text-sm text-[#A89C92] mt-1">
            New releases, Charts, Moods & Genres, plus your synced Spotify and YouTube Music libraries.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#1A1816] border border-white/[0.08] rounded-xl self-start">
          {(
            [
              { id: 'trending', label: 'Trending' },
              { id: 'tipped', label: 'Most Tipped' },
              { id: 'newest', label: 'Newest' },
            ] as { id: SortMode; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSortMode(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sortMode === tab.id
                  ? 'bg-[#FF8A36] text-[#17110D]'
                  : 'text-[#A89C92] hover:text-[#F5EFE8]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* YouTube Music 3 Big Explore Shortcuts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => {
            setSection('catalog');
            setSortMode('newest');
          }}
          className={`flex items-center gap-3 p-4 rounded-2xl border text-left transition-colors cursor-pointer ${
            section === 'catalog'
              ? 'bg-[#251E1A] border-[#FF8A36]/40 text-[#FFC06B]'
              : 'bg-[#1A1816] border-white/[0.08] hover:border-white/20 text-[#F5EFE8]'
          }`}
        >
          <Disc3 className="w-5 h-5 text-[#FF8A36] shrink-0" />
          <span className="text-sm font-bold">New releases</span>
        </button>

        <button
          type="button"
          onClick={() => setSection('charts')}
          className={`flex items-center gap-3 p-4 rounded-2xl border text-left transition-colors cursor-pointer ${
            section === 'charts'
              ? 'bg-[#251E1A] border-[#FF8A36]/40 text-[#FFC06B]'
              : 'bg-[#1A1816] border-white/[0.08] hover:border-white/20 text-[#F5EFE8]'
          }`}
        >
          <TrendingUp className="w-5 h-5 text-[#FF8A36] shrink-0" />
          <span className="text-sm font-bold">Charts</span>
        </button>

        <button
          type="button"
          onClick={() => setSection('moods')}
          className={`flex items-center gap-3 p-4 rounded-2xl border text-left transition-colors cursor-pointer ${
            section === 'moods'
              ? 'bg-[#251E1A] border-[#FF8A36]/40 text-[#FFC06B]'
              : 'bg-[#1A1816] border-white/[0.08] hover:border-white/20 text-[#F5EFE8]'
          }`}
        >
          <Smile className="w-5 h-5 text-[#FF8A36] shrink-0" />
          <span className="text-sm font-bold">Moods & genres</span>
        </button>
      </div>

      {/* Moods & Genres Directory */}
      {section === 'moods' && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[#F5EFE8]">Moods & genres</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {MOOD_CARDS.map((card) => (
              <button
                key={card.label}
                type="button"
                onClick={() => {
                  if (card.genreMatch) {
                    setSelectedGenre(card.genreMatch);
                  } else if (card.moodMatch) {
                    const matched = tracks.filter((t) => t.mood === card.moodMatch);
                    if (matched.length > 0) onPlayTrack(matched[0], matched);
                  }
                  setSection('catalog');
                }}
                className={`bg-[#1A1816] border ${card.accent} hover:bg-[#221E1B] rounded-xl p-4 text-left font-bold text-sm text-[#F5EFE8] transition-colors cursor-pointer`}
              >
                {card.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Charts View */}
      {section === 'charts' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#F5EFE8]">Top songs on THIVIFY</h2>
            <button
              type="button"
              onClick={() => topChartTracks[0] && onPlayTrack(topChartTracks[0], topChartTracks)}
              className="text-xs font-semibold text-[#FFC06B] hover:underline cursor-pointer"
            >
              Play Top 10
            </button>
          </div>
          <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-2 space-y-0.5">
            {topChartTracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={likedTrackIds.has(track.id)}
                onPlay={(t) => onPlayTrack(t, topChartTracks)}
                onToggleLike={onToggleLike}
                onTipArtist={onTipArtist}
                onAddToPlaylist={onAddToPlaylist}
                onOpenArtist={onOpenArtist}
                onStartRadio={onStartRadio}
              />
            ))}
          </div>
        </section>
      )}

      {/* Unified Source Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter by music source">
          {(
            [
              { id: 'all', label: `All Sources (${tracks.length})` },
              { id: 'thivify', label: 'THIVIFY Indie' },
              { id: 'spotify', label: `Spotify (${spotifyCount})` },
              { id: 'youtube', label: `YouTube Music (${youtubeCount})` },
            ] as { id: SourceFilter; label: string }[]
          ).map((src) => (
            <button
              key={src.id}
              type="button"
              onClick={() => setSourceFilter(src.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                sourceFilter === src.id
                  ? 'bg-[#FF8A36] text-[#17110D] border-[#FF8A36]'
                  : 'bg-[#1A1816] text-[#A89C92] border-white/[0.08] hover:text-[#F5EFE8]'
              }`}
            >
              {src.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenConnect}
          className="px-3.5 py-2 rounded-lg bg-[#231F1D] border border-[#FF8A36]/30 text-xs font-semibold text-[#FFC06B] hover:bg-[#2E2723] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {spotifyCount > 0 || youtubeCount > 0
            ? 'Manage Spotify & YouTube Sync'
            : 'Connect Spotify & YouTube Music'}
        </button>
      </div>

      {/* Genre Filter Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter by genre">
        {genres.map((genre) => {
          const active = selectedGenre === genre;
          return (
            <button
              key={genre}
              type="button"
              onClick={() => setSelectedGenre(genre)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                active
                  ? 'bg-[#28211D] text-[#FFC06B] border-[#FF8A36]/40'
                  : 'bg-[#1A1816] text-[#A89C92] border-white/[0.07] hover:text-[#F5EFE8]'
              }`}
            >
              {genre}
            </button>
          );
        })}
      </div>

      {/* Artists Directory */}
      {sourceFilter !== 'spotify' && sourceFilter !== 'youtube' && filteredArtists.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#F5EFE8]">Independent Artists</h2>
            <span className="text-xs text-[#A89C92] font-mono tabular-nums">
              {filteredArtists.length} creators
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {filteredArtists.map((artist) => {
              const tipTotal = tipTotalsByArtist.get(artist.id) || 0;
              return (
                <button
                  key={artist.id}
                  type="button"
                  onClick={() => onOpenArtist(artist.id)}
                  className="group bg-[#1A1816] border border-white/[0.08] hover:border-[#FF8A36]/35 rounded-2xl p-3 text-left transition-colors cursor-pointer"
                >
                  <CoverArt preset={artist.coverPreset} label={artist.name} size="md" />
                  <div className="mt-2.5 space-y-0.5">
                    <div className="text-sm font-semibold text-[#F5EFE8] truncate group-hover:text-[#FFC06B]">
                      {artist.name}
                    </div>
                    <div className="text-xs text-[#A89C92] truncate">
                      {artist.genre}
                      {tipTotal > 0 ? ` · ${tipTotal.toLocaleString()} coins` : ''}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Filtered Tracks */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#F5EFE8]">Unified Catalog</h2>
          <span className="text-xs text-[#A89C92] font-mono tabular-nums">
            {filteredTracks.length} tracks
          </span>
        </div>

        {filteredTracks.length === 0 ? (
          <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm text-[#F5EFE8] font-medium">
              {sourceFilter === 'spotify' && spotifyCount === 0
                ? 'Connect your Spotify account to stream your saved songs here'
                : sourceFilter === 'youtube' && youtubeCount === 0
                ? 'Connect your YouTube Music account to import your liked songs and playlists'
                : 'No matching tracks found'}
            </p>
            {(sourceFilter === 'spotify' && spotifyCount === 0) ||
            (sourceFilter === 'youtube' && youtubeCount === 0) ? (
              <button
                type="button"
                onClick={onOpenConnect}
                className="px-4 py-2 rounded-xl bg-[#FF8A36] text-[#17110D] text-xs font-semibold cursor-pointer"
              >
                Connect Accounts
              </button>
            ) : (
              <p className="text-xs text-[#A89C92]">
                Try clearing your search or selecting a different genre filter.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            {filteredTracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={likedTrackIds.has(track.id)}
                onPlay={(t) => onPlayTrack(t, filteredTracks)}
                onToggleLike={onToggleLike}
                onTipArtist={onTipArtist}
                onAddToPlaylist={onAddToPlaylist}
                onOpenArtist={onOpenArtist}
                onStartRadio={onStartRadio}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
