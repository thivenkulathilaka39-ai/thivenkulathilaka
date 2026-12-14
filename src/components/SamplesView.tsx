import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Coins,
  ListPlus,
  Pause,
  Play,
  Radio,
  ThumbsUp,
} from 'lucide-react';
import { Track } from '../types/thivify';
import { formatDuration } from '../audio/synthEngine';
import { CoverArt } from './CoverArt';

interface SamplesViewProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedTrackIds: Set<string>;
  onPreviewSample: (track: Track) => void;
  onPlayFull: (track: Track, queueList: Track[]) => void;
  onToggleLike: (trackId: string) => void;
  onAddToPlaylist: (track: Track) => void;
  onStartRadio: (track: Track) => void;
  onTipArtist: (track: Track) => void;
  onOpenArtist: (artistId: string) => void;
}

export const SamplesView: React.FC<SamplesViewProps> = ({
  tracks,
  currentTrack,
  isPlaying,
  likedTrackIds,
  onPreviewSample,
  onPlayFull,
  onToggleLike,
  onAddToPlaylist,
  onStartRadio,
  onTipArtist,
  onOpenArtist,
}) => {
  const [index, setIndex] = useState(0);

  const safeTracks = tracks.length > 0 ? tracks : [];
  const activeIndex = Math.min(index, Math.max(0, safeTracks.length - 1));
  const sample = safeTracks[activeIndex] || null;

  const goNext = () => {
    if (safeTracks.length === 0) return;
    const nextIdx = (activeIndex + 1) % safeTracks.length;
    setIndex(nextIdx);
    onPreviewSample(safeTracks[nextIdx]);
  };

  const goPrev = () => {
    if (safeTracks.length === 0) return;
    const prevIdx = (activeIndex - 1 + safeTracks.length) % safeTracks.length;
    setIndex(prevIdx);
    onPreviewSample(safeTracks[prevIdx]);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!sample) {
    return (
      <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-10 text-center text-sm text-[#A89C92]">
        No tracks available for Samples yet.
      </div>
    );
  }

  const isCurrentSample = currentTrack?.id === sample.id;
  const isLiked = likedTrackIds.has(sample.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F5EFE8] tracking-tight">
            Samples
          </h1>
          <p className="text-sm text-[#A89C92] mt-1">
            Flip through quick song previews across THIVIFY, Spotify, and YouTube Music.
          </p>
        </div>
        <div className="text-xs font-mono text-[#A89C92] tabular-nums">
          {activeIndex + 1} / {safeTracks.length}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Main Sample Stage */}
        <div className="lg:col-span-8 bg-[#1A1816] border border-white/[0.08] rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row gap-7 items-center">
          <div className="shrink-0">
            {sample.source === 'youtube' && sample.externalId ? (
              <div className="w-64 sm:w-72 aspect-square rounded-2xl overflow-hidden border border-white/10 bg-black">
                <iframe
                  src={`https://www.youtube.com/embed/${encodeURIComponent(sample.externalId)}?start=30`}
                  title={sample.title}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onPreviewSample(sample)}
                className="relative group cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-[#FF8A36]"
                aria-label={`Preview ${sample.title}`}
              >
                <CoverArt
                  preset={sample.coverPreset}
                  label={sample.title}
                  imageUrl={sample.coverImageUrl}
                  size="xl"
                  isPlaying={isCurrentSample && isPlaying}
                />
                <span className="absolute inset-0 rounded-2xl bg-black/35 flex items-center justify-center opacity-90 group-hover:bg-black/50 transition-colors">
                  <span className="w-14 h-14 rounded-full bg-[#FF8A36] text-[#17110D] flex items-center justify-center shadow-xl">
                    {isCurrentSample && isPlaying ? (
                      <Pause className="w-6 h-6 fill-current" />
                    ) : (
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    )}
                  </span>
                </span>
              </button>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-5 w-full">
            <div className="space-y-1.5">
              <div className="text-xs text-[#A89C92] font-mono tabular-nums">
                {sample.source === 'spotify'
                  ? 'Spotify'
                  : sample.source === 'youtube'
                  ? 'YouTube Music'
                  : sample.genre}{' '}
                · {sample.bpm} BPM · {formatDuration(sample.durationSec)}
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#F5EFE8] tracking-tight truncate">
                {sample.title}
              </h2>
              {sample.source === 'spotify' || sample.source === 'youtube' ? (
                <div className="text-sm font-semibold text-[#FFC06B] truncate">
                  {sample.artistName}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenArtist(sample.artistId)}
                  className="text-sm font-semibold text-[#FFC06B] hover:underline cursor-pointer truncate"
                >
                  {sample.artistName}
                </button>
              )}
              {sample.linerNotes && (
                <p className="text-sm text-[#D8CFC6] leading-relaxed pt-2 line-clamp-3">
                  {sample.linerNotes}
                </p>
              )}
            </div>

            {/* Action Grid */}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onPlayFull(sample, safeTracks)}
                className="px-4 py-2.5 rounded-xl bg-[#FF8A36] text-[#17110D] text-xs font-bold hover:bg-[#ff9c54] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play Full Song</span>
              </button>

              <button
                type="button"
                onClick={() => onStartRadio(sample)}
                className="px-3.5 py-2.5 rounded-xl bg-[#231F1D] border border-white/10 text-xs font-semibold text-[#F5EFE8] hover:border-[#FF8A36]/40 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5 text-[#FF8A36]" />
                <span>Start Radio</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleLike(sample.id)}
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  isLiked
                    ? 'bg-[#FF8A36]/15 border-[#FF8A36]/40 text-[#FFC06B]'
                    : 'bg-[#231F1D] border-white/10 text-[#F5EFE8]'
                }`}
              >
                <ThumbsUp className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                <span>{isLiked ? 'Liked' : 'Like'}</span>
              </button>

              <button
                type="button"
                onClick={() => onAddToPlaylist(sample)}
                className="px-3.5 py-2.5 rounded-xl bg-[#231F1D] border border-white/10 text-xs font-semibold text-[#F5EFE8] hover:border-white/25 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ListPlus className="w-3.5 h-3.5 text-[#A89C92]" />
                <span>Save</span>
              </button>

              <button
                type="button"
                onClick={() => onTipArtist(sample)}
                className="px-3.5 py-2.5 rounded-xl bg-[#FF8A36]/12 border border-[#FF8A36]/30 text-xs font-semibold text-[#FFC06B] hover:bg-[#FF8A36]/22 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>Free Tip</span>
              </button>
            </div>
          </div>
        </div>

        {/* Vertical Sample Switcher Controls */}
        <div className="lg:col-span-4 flex lg:flex-col items-center justify-center gap-4">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous sample"
            className="w-12 h-12 rounded-full bg-[#1A1816] border border-white/10 hover:border-[#FF8A36]/40 text-[#F5EFE8] flex items-center justify-center cursor-pointer"
          >
            <ChevronUp className="w-5 h-5" />
          </button>

          <div className="text-center space-y-1">
            <div className="text-xs font-semibold text-[#F5EFE8]">Next preview</div>
            <div className="text-xs text-[#A89C92] max-w-[180px] truncate">
              {safeTracks[(activeIndex + 1) % safeTracks.length]?.title}
            </div>
          </div>

          <button
            type="button"
            onClick={goNext}
            aria-label="Next sample"
            className="w-12 h-12 rounded-full bg-[#FF8A36] text-[#17110D] hover:bg-[#ff9c54] flex items-center justify-center cursor-pointer shadow-lg"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
