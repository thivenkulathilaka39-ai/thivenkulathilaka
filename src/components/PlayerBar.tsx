import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronUp,
  ChevronDown,
  Coins,
  Compass,
  ExternalLink,
  Flame,
  Home,
  Library,
  ListMusic,
  ListPlus,
  MessageSquare,
  Moon,
  Pause,
  Play,
  Radio,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AppTab, Track } from '../types/thivify';
import { formatDuration, synthEngine } from '../audio/synthEngine';
import { getRelatedTracks } from '../lib/musicHelpers';
import { CoverArt } from './CoverArt';

interface PlayerBarProps {
  currentTrack: Track | null;
  allTracks: Track[];
  isPlaying: boolean;
  elapsedSec: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: boolean;
  autoplay: boolean;
  queue: Track[];
  isLiked: boolean;
  isDisliked: boolean;
  sleepRemainingSec: number | null;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onToggleRepeat: () => void;
  onToggleAutoplay: () => void;
  onToggleLike: (trackId: string) => void;
  onToggleDislike: (trackId: string) => void;
  onSetSleepTimer: (minutes: number | null) => void;
  onStartRadio: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onTipArtist: (track: Track) => void;
  onOpenArtist: (artistId: string) => void;
  onSelectQueueTrack: (track: Track) => void;
}

type DrawerTab = 'upnext' | 'lyrics' | 'related';
type MediaMode = 'song' | 'video';

const MOBILE_NAV: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'samples', label: 'Samples', icon: Flame },
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'forums', label: 'Forums', icon: MessageSquare },
  { id: 'library', label: 'Library', icon: Library },
];

export const PlayerBar: React.FC<PlayerBarProps> = ({
  currentTrack,
  allTracks,
  isPlaying,
  elapsedSec,
  volume,
  muted,
  shuffle,
  repeat,
  autoplay,
  queue,
  isLiked,
  isDisliked,
  sleepRemainingSec,
  activeTab,
  onSelectTab,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onToggleRepeat,
  onToggleAutoplay,
  onToggleLike,
  onToggleDislike,
  onSetSleepTimer,
  onStartRadio,
  onAddToPlaylist,
  onTipArtist,
  onOpenArtist,
  onSelectQueueTrack,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [showQueuePopover, setShowQueuePopover] = useState(false);
  const [showSleepMenu, setShowSleepMenu] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('upnext');
  const [mediaMode, setMediaMode] = useState<MediaMode>('song');
  const [bars, setBars] = useState<number[]>(() => new Array(24).fill(6));
  const prevTrackIdRef = useRef<string | null>(currentTrack?.id || null);

  useEffect(() => {
    const nextId = currentTrack?.id || null;
    if (nextId && nextId !== prevTrackIdRef.current) {
      prevTrackIdRef.current = nextId;
      if (currentTrack?.source === 'youtube') {
        setMediaMode('video');
        if (isPlaying) setExpanded(true);
      } else {
        setMediaMode('song');
      }
    } else if (!nextId) {
      prevTrackIdRef.current = null;
    }
  }, [currentTrack?.id, currentTrack?.source, isPlaying]);

  useEffect(() => {
    if (!expanded || !isPlaying) return;
    const buffer = new Uint8Array(new ArrayBuffer(32));
    let raf = 0;
    const update = () => {
      synthEngine.getFrequencyData(buffer);
      const next: number[] = [];
      for (let i = 0; i < 24; i++) {
        const val = buffer[i % 16] || 0;
        next.push(Math.max(8, Math.round((val / 255) * 100)));
      }
      setBars(next);
      raf = requestAnimationFrame(update);
    };
    raf = requestAnimationFrame(update);
    return () => cancelAnimationFrame(raf);
  }, [expanded, isPlaying]);

  const relatedTracks = useMemo(() => {
    if (!currentTrack) return [];
    return getRelatedTracks(currentTrack, allTracks, 6);
  }, [currentTrack, allTracks]);

  const duration = currentTrack?.durationSec || 180;
  const pct = currentTrack ? Math.min(100, (elapsedSec / duration) * 100) : 0;

  return (
    <>
      {/* YouTube Music Style Expanded Player Drawer */}
      {expanded && currentTrack && (
        <div
          className="fixed inset-0 z-50 bg-[#11100F]/98 backdrop-blur-xl flex flex-col overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Expanded audio player"
        >
          {/* Top Bar: Minimize + Song/Video Switcher + Sleep Timer + Close */}
          <div className="max-w-6xl w-full mx-auto px-5 py-4 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="inline-flex items-center gap-2 text-sm text-[#A89C92] hover:text-[#F5EFE8] min-h-[40px] cursor-pointer"
            >
              <ChevronDown className="w-5 h-5" />
              <span>Minimize</span>
            </button>

            {/* Song / Video Toggle (Signature YouTube Music Control) */}
            <div className="inline-flex items-center p-1 bg-[#1A1816] border border-white/10 rounded-xl">
              <button
                type="button"
                onClick={() => setMediaMode('song')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  mediaMode === 'song'
                    ? 'bg-[#FF8A36] text-[#17110D]'
                    : 'text-[#A89C92] hover:text-[#F5EFE8]'
                }`}
              >
                Song
              </button>
              <button
                type="button"
                onClick={() => setMediaMode('video')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  mediaMode === 'video'
                    ? 'bg-[#FF8A36] text-[#17110D]'
                    : 'text-[#A89C92] hover:text-[#F5EFE8]'
                }`}
              >
                {currentTrack.source === 'youtube' ? 'Video' : 'Visualizer'}
              </button>
            </div>

            <div className="flex items-center gap-2 relative">
              <button
                type="button"
                onClick={() => setShowSleepMenu((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer border ${
                  sleepRemainingSec !== null
                    ? 'bg-[#FF8A36]/15 border-[#FF8A36]/40 text-[#FFC06B]'
                    : 'bg-[#1A1816] border-white/10 text-[#A89C92] hover:text-[#F5EFE8]'
                }`}
                aria-label="Sleep timer"
              >
                <Moon className="w-3.5 h-3.5" />
                <span className="font-mono tabular-nums">
                  {sleepRemainingSec !== null
                    ? `${Math.ceil(sleepRemainingSec / 60)}m`
                    : 'Timer'}
                </span>
              </button>

              {showSleepMenu && (
                <div className="absolute right-10 top-11 z-50 w-44 bg-[#1A1816] border border-white/15 rounded-xl p-1.5 shadow-2xl space-y-0.5">
                  <div className="px-2.5 py-1 text-[11px] font-semibold text-[#A89C92]">
                    Sleep timer
                  </div>
                  {[15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        onSetSleepTimer(mins);
                        setShowSleepMenu(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[#F5EFE8] hover:bg-white/[0.06] cursor-pointer"
                    >
                      {mins} minutes
                    </button>
                  ))}
                  {sleepRemainingSec !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        onSetSleepTimer(null);
                        setShowSleepMenu(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[#FF6B7A] hover:bg-white/[0.06] cursor-pointer"
                    >
                      Turn off timer
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Close expanded player"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#A89C92] hover:text-[#F5EFE8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Two-Column YouTube Music Split: Left Stage + Transport / Right Up Next-Lyrics-Related */}
          <div className="flex-1 max-w-6xl w-full mx-auto px-6 pb-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start pt-2">
            {/* Left Stage */}
            <div className="lg:col-span-6 flex flex-col items-center lg:items-start space-y-5 w-full">
              {currentTrack.source === 'youtube' && currentTrack.externalId && mediaMode === 'video' ? (
                <div className="w-full max-w-md aspect-video rounded-2xl overflow-hidden border border-white/10 bg-black shadow-2xl">
                  <iframe
                    src={`https://www.youtube.com/embed/${encodeURIComponent(currentTrack.externalId)}?autoplay=1`}
                    title={currentTrack.title}
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full"
                  />
                </div>
              ) : currentTrack.source === 'spotify' && currentTrack.externalId ? (
                <div className="w-full max-w-md space-y-4">
                  <CoverArt
                    preset={currentTrack.coverPreset}
                    label={currentTrack.title}
                    imageUrl={currentTrack.coverImageUrl}
                    size="lg"
                    isPlaying={isPlaying}
                    className="shadow-2xl"
                  />
                  <iframe
                    src={`https://open.spotify.com/embed/track/${encodeURIComponent(currentTrack.externalId)}?theme=0`}
                    title={currentTrack.title}
                    height="152"
                    allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                    loading="lazy"
                    className="w-full rounded-2xl border border-white/10"
                  />
                </div>
              ) : (
                <div className="w-full max-w-md space-y-4 flex flex-col items-center lg:items-start">
                  <CoverArt
                    preset={currentTrack.coverPreset}
                    label={currentTrack.title}
                    imageUrl={currentTrack.coverImageUrl}
                    size="xl"
                    isPlaying={isPlaying}
                    className="shadow-2xl"
                  />

                  {/* Live Frequency Visualizer */}
                  <div
                    className={`w-full max-w-sm flex items-end gap-1 pt-1 transition-all ${
                      mediaMode === 'video' ? 'h-24' : 'h-12'
                    }`}
                    aria-hidden="true"
                  >
                    {bars.map((h, i) => (
                      <div
                        key={i}
                        className="flex-1 rounded-t-sm bg-gradient-to-t from-[#FF8A36] to-[#FFC06B] transition-transform duration-75"
                        style={{
                          height: `${isPlaying ? h : 10}%`,
                          opacity: isPlaying ? 0.92 : 0.25,
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Title + Artist + Thumbs Up/Down */}
              <div className="w-full max-w-md space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-[#F5EFE8] tracking-tight truncate">
                      {currentTrack.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      {currentTrack.source === 'spotify' || currentTrack.source === 'youtube' ? (
                        <span className="text-sm text-[#FFC06B]">{currentTrack.artistName}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setExpanded(false);
                            onOpenArtist(currentTrack.artistId);
                          }}
                          className="text-sm text-[#FFC06B] hover:underline cursor-pointer"
                        >
                          {currentTrack.artistName}
                        </button>
                      )}
                      <span className="text-xs text-[#A89C92]">
                        · {currentTrack.genre} · {currentTrack.bpm} BPM
                      </span>
                      {currentTrack.externalUrl && (
                        <a
                          href={currentTrack.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-[#A89C92] hover:text-[#F5EFE8]"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* YouTube Music Thumbs Down / Thumbs Up */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleDislike(currentTrack.id)}
                      aria-label="Thumbs down and skip"
                      className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-white/10 cursor-pointer ${
                        isDisliked ? 'text-[#FF6B7A] bg-[#FF6B7A]/10' : 'text-[#A89C92] hover:text-[#F5EFE8]'
                      }`}
                    >
                      <ThumbsDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleLike(currentTrack.id)}
                      aria-label="Thumbs up"
                      className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-white/10 cursor-pointer ${
                        isLiked ? 'text-[#FF8A36] bg-[#FF8A36]/10' : 'text-[#A89C92] hover:text-[#F5EFE8]'
                      }`}
                    >
                      <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Scrub Bar */}
                <div className="space-y-1.5 pt-2">
                  <input
                    type="range"
                    min={0}
                    max={duration}
                    value={Math.min(elapsedSec, duration)}
                    onChange={(e) => onSeek(Number(e.target.value))}
                    aria-label="Seek track position"
                    className="w-full accent-[#FF8A36] cursor-pointer"
                  />
                  <div className="flex justify-between font-mono text-xs text-[#A89C92] tabular-nums">
                    <span>{formatDuration(elapsedSec)}</span>
                    <span>{formatDuration(duration)}</span>
                  </div>
                </div>

                {/* Transport */}
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={onToggleShuffle}
                    aria-label="Toggle shuffle"
                    className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg cursor-pointer ${
                      shuffle ? 'text-[#FF8A36]' : 'text-[#A89C92] hover:text-[#F5EFE8]'
                    }`}
                  >
                    <Shuffle className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={onPrev}
                    aria-label="Previous track"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#F5EFE8] cursor-pointer"
                  >
                    <SkipBack className="w-6 h-6 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={onTogglePlay}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-14 h-14 rounded-full bg-[#FF8A36] text-[#17110D] flex items-center justify-center hover:bg-[#ff9c54] transition-colors cursor-pointer"
                  >
                    {isPlaying ? (
                      <Pause className="w-6 h-6 fill-current" />
                    ) : (
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onNext}
                    aria-label="Next track"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#F5EFE8] cursor-pointer"
                  >
                    <SkipForward className="w-6 h-6 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleRepeat}
                    aria-label="Toggle repeat"
                    className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg cursor-pointer ${
                      repeat ? 'text-[#FF8A36]' : 'text-[#A89C92] hover:text-[#F5EFE8]'
                    }`}
                  >
                    <Repeat className="w-5 h-5" />
                  </button>
                </div>

                {/* Action Strip: Start Radio + Save + Free Tip */}
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onStartRadio(currentTrack)}
                    className="px-3.5 py-2.5 rounded-xl bg-[#1A1816] border border-white/10 text-xs font-semibold text-[#F5EFE8] hover:border-[#FF8A36]/40 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5 text-[#FF8A36]" />
                    <span>Start Radio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddToPlaylist(currentTrack)}
                    className="px-3.5 py-2.5 rounded-xl bg-[#1A1816] border border-white/10 text-xs font-semibold text-[#F5EFE8] hover:border-white/25 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ListPlus className="w-3.5 h-3.5 text-[#A89C92]" />
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTipArtist(currentTrack)}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-[#FF8A36]/15 border border-[#FF8A36]/35 text-[#FFC06B] text-xs font-semibold hover:bg-[#FF8A36]/25 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>Free Tip Artist</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Panel: YouTube Music 3-Tab Panel (UP NEXT | LYRICS | RELATED) */}
            <div className="lg:col-span-6 w-full bg-[#1A1816] border border-white/[0.08] rounded-2xl overflow-hidden flex flex-col max-h-[540px]">
              <div className="grid grid-cols-3 border-b border-white/[0.08]" role="tablist">
                {(
                  [
                    { id: 'upnext', label: 'Up Next' },
                    { id: 'lyrics', label: 'Lyrics' },
                    { id: 'related', label: 'Related' },
                  ] as { id: DrawerTab; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={drawerTab === tab.id}
                    onClick={() => setDrawerTab(tab.id)}
                    className={`py-3.5 text-xs font-bold tracking-wide transition-colors border-b-2 cursor-pointer ${
                      drawerTab === tab.id
                        ? 'text-[#FFC06B] border-[#FF8A36] bg-white/[0.02]'
                        : 'text-[#A89C92] border-transparent hover:text-[#F5EFE8]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="p-5 overflow-y-auto flex-1">
                {drawerTab === 'upnext' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3 pb-2 border-b border-white/[0.06]">
                      <div>
                        <div className="text-xs font-semibold text-[#F5EFE8]">Autoplay</div>
                        <div className="text-[11px] text-[#A89C92]">
                          Keep similar tracks playing when your queue ends
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={autoplay}
                        onClick={onToggleAutoplay}
                        className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                          autoplay ? 'bg-[#FF8A36]' : 'bg-[#2C2724]'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-[#11100F] transition-transform ${
                            autoplay ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="space-y-1">
                      {queue.map((item) => {
                        const active = item.id === currentTrack.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onSelectQueueTrack(item)}
                            className={`w-full flex items-center justify-between gap-3 py-2 px-2.5 rounded-xl text-left hover:bg-white/[0.04] cursor-pointer ${
                              active ? 'bg-[#251E1A] text-[#FFC06B]' : 'text-[#F5EFE8]'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <CoverArt
                                preset={item.coverPreset}
                                label={item.title}
                                imageUrl={item.coverImageUrl}
                                size="xs"
                                isPlaying={active && isPlaying}
                              />
                              <div className="min-w-0">
                                <div className="text-sm font-semibold truncate">{item.title}</div>
                                <div className="text-xs text-[#A89C92] truncate">{item.artistName}</div>
                              </div>
                            </div>
                            <span className="font-mono text-xs text-[#A89C92] tabular-nums shrink-0">
                              {formatDuration(item.durationSec)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {drawerTab === 'lyrics' && (
                  <div className="space-y-4">
                    {currentTrack.lyrics && currentTrack.lyrics.length > 0 ? (
                      <div className="space-y-2.5 py-2">
                        {currentTrack.lyrics.map((line, idx) =>
                          line === '' ? (
                            <div key={idx} className="h-3" />
                          ) : (
                            <p
                              key={idx}
                              className="text-base sm:text-lg font-medium text-[#F5EFE8] leading-relaxed"
                            >
                              {line}
                            </p>
                          )
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3 py-6">
                        <p className="text-sm font-semibold text-[#F5EFE8]">
                          Instrumental / Liner Notes
                        </p>
                        <p className="text-sm text-[#A89C92] leading-relaxed">
                          {currentTrack.linerNotes ||
                            'No synced lyrics available for this release yet.'}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {drawerTab === 'related' && (
                  <div className="space-y-5">
                    {currentTrack.linerNotes && (
                      <div className="space-y-1">
                        <div className="text-xs font-semibold text-[#A89C92]">About this track</div>
                        <p className="text-sm text-[#D8CFC6] leading-relaxed">
                          {currentTrack.linerNotes}
                        </p>
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold text-[#A89C92]">You might also like</h3>
                        <button
                          type="button"
                          onClick={() => onStartRadio(currentTrack)}
                          className="text-xs text-[#FFC06B] hover:underline cursor-pointer"
                        >
                          Play radio mix
                        </button>
                      </div>
                      <div className="space-y-1">
                        {relatedTracks.map((rel) => (
                          <button
                            key={rel.id}
                            type="button"
                            onClick={() => onSelectQueueTrack(rel)}
                            className="w-full flex items-center justify-between gap-3 py-2 px-2.5 rounded-xl text-left hover:bg-white/[0.04] cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <CoverArt
                                preset={rel.coverPreset}
                                label={rel.title}
                                imageUrl={rel.coverImageUrl}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-[#F5EFE8] truncate">
                                  {rel.title}
                                </div>
                                <div className="text-xs text-[#A89C92] truncate">
                                  {rel.artistName} · {rel.genre}
                                </div>
                              </div>
                            </div>
                            <span className="font-mono text-xs text-[#A89C92] tabular-nums shrink-0">
                              {formatDuration(rel.durationSec)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Queue Popover for Desktop */}
      {showQueuePopover && !expanded && (
        <div className="hidden lg:block fixed bottom-24 right-6 z-40 w-80 bg-[#1A1816] border border-white/10 rounded-2xl p-4 shadow-2xl">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
            <h3 className="text-sm font-bold text-[#F5EFE8]">Up Next</h3>
            <button
              type="button"
              onClick={() => setShowQueuePopover(false)}
              className="text-[#A89C92] hover:text-[#F5EFE8] cursor-pointer"
              aria-label="Close queue"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="max-h-64 overflow-y-auto mt-2 space-y-1">
            {queue.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectQueueTrack(t)}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left hover:bg-white/[0.05] cursor-pointer ${
                  currentTrack?.id === t.id ? 'bg-[#251E1A] text-[#FFC06B]' : 'text-[#F5EFE8]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{t.title}</div>
                  <div className="text-[11px] text-[#A89C92] truncate">{t.artistName}</div>
                </div>
                <span className="font-mono text-[11px] text-[#A89C92] tabular-nums ml-2">
                  {formatDuration(t.durationSec)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Persistent Bottom Dock: Compact on Mobile (<=15% height), Full Studio Bar on Desktop */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-[#161312]/95 backdrop-blur-lg border-t border-white/[0.08]">
        <div className="w-full h-[2px] bg-white/[0.06]">
          <div
            className="h-full bg-[#FF8A36] transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Desktop Player Bar */}
        <div className="hidden lg:grid grid-cols-12 items-center gap-4 px-6 h-20 max-w-[1440px] mx-auto">
          {/* Left: Track Identity + Thumbs */}
          <div className="col-span-4 flex items-center gap-3 min-w-0">
            {currentTrack ? (
              <>
                <button
                  type="button"
                  onClick={() => setExpanded(true)}
                  className="shrink-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-[#FF8A36]"
                  aria-label="Expand player"
                >
                  <CoverArt
                    preset={currentTrack.coverPreset}
                    label={currentTrack.title}
                    imageUrl={currentTrack.coverImageUrl}
                    size="sm"
                    isPlaying={isPlaying}
                  />
                </button>
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setExpanded(true)}
                    className="block text-sm font-semibold text-[#F5EFE8] truncate hover:underline cursor-pointer text-left max-w-full"
                  >
                    {currentTrack.title}
                  </button>
                  {currentTrack.source === 'spotify' || currentTrack.source === 'youtube' ? (
                    <span className="block text-xs text-[#A89C92] truncate text-left max-w-full">
                      {currentTrack.artistName} · {currentTrack.source === 'spotify' ? 'Spotify' : 'YouTube Music'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenArtist(currentTrack.artistId)}
                      className="block text-xs text-[#A89C92] hover:text-[#FFC06B] truncate cursor-pointer text-left max-w-full"
                    >
                      {currentTrack.artistName}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onToggleDislike(currentTrack.id)}
                  aria-label="Thumbs down"
                  className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg cursor-pointer ${
                    isDisliked ? 'text-[#FF6B7A]' : 'text-[#A89C92] hover:text-[#F5EFE8]'
                  }`}
                >
                  <ThumbsDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleLike(currentTrack.id)}
                  aria-label="Like current track"
                  className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg cursor-pointer ${
                    isLiked ? 'text-[#FF8A36]' : 'text-[#A89C92] hover:text-[#F5EFE8]'
                  }`}
                >
                  <ThumbsUp className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                </button>
              </>
            ) : (
              <div className="text-xs text-[#A89C92]">Select a track to start streaming</div>
            )}
          </div>

          {/* Center: Transport + Scrub */}
          <div className="col-span-4 flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Shuffle"
                className={`p-1.5 rounded-md cursor-pointer ${
                  shuffle ? 'text-[#FF8A36]' : 'text-[#A89C92] hover:text-[#F5EFE8]'
                }`}
              >
                <Shuffle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous"
                className="p-1.5 text-[#F5EFE8] hover:text-[#FFC06B] cursor-pointer"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                disabled={!currentTrack}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-9 h-9 rounded-full bg-[#FF8A36] text-[#17110D] flex items-center justify-center hover:bg-[#ff9c54] disabled:opacity-40 transition-colors cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onNext}
                aria-label="Next"
                className="p-1.5 text-[#F5EFE8] hover:text-[#FFC06B] cursor-pointer"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>
              <button
                type="button"
                onClick={onToggleRepeat}
                aria-label="Repeat"
                className={`p-1.5 rounded-md cursor-pointer ${
                  repeat ? 'text-[#FF8A36]' : 'text-[#A89C92] hover:text-[#F5EFE8]'
                }`}
              >
                <Repeat className="w-4 h-4" />
              </button>
            </div>

            <div className="w-full max-w-md flex items-center gap-2.5">
              <span className="font-mono text-[11px] text-[#A89C92] tabular-nums w-9 text-right">
                {formatDuration(elapsedSec)}
              </span>
              <input
                type="range"
                min={0}
                max={duration}
                value={Math.min(elapsedSec, duration)}
                disabled={!currentTrack}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Track progress"
                className="flex-1 h-1 accent-[#FF8A36] cursor-pointer"
              />
              <span className="font-mono text-[11px] text-[#A89C92] tabular-nums w-9">
                {formatDuration(duration)}
              </span>
            </div>
          </div>

          {/* Right: Radio + Free Tip + Queue + Volume + Expand */}
          <div className="col-span-4 flex items-center justify-end gap-2">
            {currentTrack && (
              <>
                <button
                  type="button"
                  onClick={() => onStartRadio(currentTrack)}
                  title="Start Radio"
                  aria-label="Start Radio"
                  className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#A89C92] hover:text-[#FFC06B] cursor-pointer"
                >
                  <Radio className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onTipArtist(currentTrack)}
                  className="px-3 py-1.5 rounded-lg bg-[#FF8A36]/15 text-[#FFC06B] hover:bg-[#FF8A36]/25 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>Free Tip</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setShowQueuePopover((v) => !v)}
              aria-label="Toggle queue"
              className={`min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg cursor-pointer ${
                showQueuePopover ? 'text-[#FF8A36]' : 'text-[#A89C92] hover:text-[#F5EFE8]'
              }`}
            >
              <ListMusic className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="min-w-[34px] min-h-[34px] flex items-center justify-center text-[#A89C92] hover:text-[#F5EFE8] cursor-pointer"
            >
              {muted || volume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Volume"
              className="w-16 h-1 accent-[#FF8A36] cursor-pointer"
            />
            {currentTrack && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                aria-label="Expand now playing"
                className="min-w-[34px] min-h-[34px] flex items-center justify-center text-[#A89C92] hover:text-[#F5EFE8] cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Mobile Compact Dock */}
        <div className="lg:hidden">
          {currentTrack && (
            <div className="flex items-center justify-between gap-2.5 px-3 py-1.5 border-b border-white/[0.06]">
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
              >
                <CoverArt
                  preset={currentTrack.coverPreset}
                  label={currentTrack.title}
                  imageUrl={currentTrack.coverImageUrl}
                  size="xs"
                  isPlaying={isPlaying}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F5EFE8] truncate">
                    {currentTrack.title}
                  </div>
                  <div className="text-[11px] text-[#A89C92] truncate">
                    {currentTrack.artistName}
                  </div>
                </div>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onTipArtist(currentTrack)}
                  aria-label="Tip artist"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#FFC06B] cursor-pointer"
                >
                  <Coins className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-9 h-9 rounded-full bg-[#FF8A36] text-[#17110D] flex items-center justify-center cursor-pointer"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next track"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#F5EFE8] cursor-pointer"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>
              </div>
            </div>
          )}

          <nav className="grid grid-cols-5 h-12 items-center" aria-label="Primary mobile navigation">
            {MOBILE_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 h-full cursor-pointer ${
                    active ? 'text-[#FFC06B]' : 'text-[#A89C92]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[10px] font-medium leading-none">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </>
  );
};
