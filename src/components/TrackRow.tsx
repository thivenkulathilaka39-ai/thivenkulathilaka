import React from 'react';
import { Heart, ListPlus, Pause, Play, Radio, Coins } from 'lucide-react';
import { Track } from '../types/thivify';
import { formatDuration } from '../audio/synthEngine';
import { CoverArt } from './CoverArt';

interface TrackRowProps {
  track: Track;
  index?: number;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  onPlay: (track: Track) => void;
  onToggleLike: (trackId: string) => void;
  onTipArtist: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenArtist: (artistId: string) => void;
  onStartRadio?: (track: Track) => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  index,
  isCurrent,
  isPlaying,
  isLiked,
  onPlay,
  onToggleLike,
  onTipArtist,
  onAddToPlaylist,
  onOpenArtist,
  onStartRadio,
}) => {
  return (
    <div
      className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
        isCurrent
          ? 'bg-[#251E1A] border border-[#FF8A36]/25'
          : 'hover:bg-white/[0.04] border border-transparent'
      }`}
    >
      {typeof index === 'number' && (
        <span className="hidden sm:inline-block w-6 text-right font-mono text-xs text-[#A89C92] tabular-nums shrink-0">
          {index + 1}
        </span>
      )}

      <button
        type="button"
        onClick={() => onPlay(track)}
        aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
        className="relative shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF8A36] rounded-xl"
      >
        <CoverArt
          preset={track.coverPreset}
          label={track.title}
          imageUrl={track.coverImageUrl}
          size="sm"
          isPlaying={isCurrent && isPlaying}
        />
        <span
          className={`absolute inset-0 flex items-center justify-center rounded-xl bg-black/45 transition-opacity ${
            isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
          }`}
        >
          {isCurrent && isPlaying ? (
            <Pause className="w-4 h-4 text-[#FFC06B] fill-current" />
          ) : (
            <Play className="w-4 h-4 text-[#F5EFE8] fill-current ml-0.5" />
          )}
        </span>
      </button>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onPlay(track)}
          className={`block text-left text-sm font-semibold truncate max-w-full cursor-pointer hover:underline ${
            isCurrent ? 'text-[#FFC06B]' : 'text-[#F5EFE8]'
          }`}
        >
          {track.title}
        </button>
        <div className="flex items-center gap-1.5 text-xs text-[#A89C92] truncate">
          {track.source === 'spotify' || track.source === 'youtube' ? (
            <span className="truncate">{track.artistName}</span>
          ) : (
            <button
              type="button"
              onClick={() => onOpenArtist(track.artistId)}
              className="hover:text-[#F5EFE8] hover:underline truncate cursor-pointer"
            >
              {track.artistName}
            </button>
          )}
          <span aria-hidden="true">·</span>
          <span className="truncate">
            {track.source === 'spotify'
              ? 'Spotify'
              : track.source === 'youtube'
              ? 'YouTube Music'
              : track.genre}
          </span>
          {track.album && (
            <>
              <span className="hidden md:inline" aria-hidden="true">·</span>
              <span className="hidden md:inline truncate">{track.album}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {onStartRadio && (
          <button
            type="button"
            onClick={() => onStartRadio(track)}
            aria-label={`Start radio based on ${track.title}`}
            title="Start radio"
            className="hidden md:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg text-[#A89C92] hover:text-[#FFC06B] hover:bg-white/[0.05] transition-colors cursor-pointer"
          >
            <Radio className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onTipArtist(track)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg text-xs font-semibold text-[#FFC06B] bg-[#FF8A36]/12 hover:bg-[#FF8A36]/22 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF8A36]"
          title={`Send a direct tip to ${track.artistName}`}
        >
          <Coins className="w-3.5 h-3.5" />
          <span>Free Tip</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleLike(track.id)}
          aria-label={isLiked ? `Remove ${track.title} from liked songs` : `Like ${track.title}`}
          className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF8A36] ${
            isLiked ? 'text-[#FF8A36]' : 'text-[#A89C92] hover:text-[#F5EFE8]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          onClick={() => onAddToPlaylist(track)}
          aria-label={`Add ${track.title} to playlist`}
          className="hidden sm:flex min-w-[40px] min-h-[40px] items-center justify-center rounded-lg text-[#A89C92] hover:text-[#F5EFE8] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF8A36]"
        >
          <ListPlus className="w-4 h-4" />
        </button>

        <span className="hidden sm:inline-block w-12 text-right font-mono text-xs text-[#A89C92] tabular-nums">
          {formatDuration(track.durationSec)}
        </span>
      </div>
    </div>
  );
};
