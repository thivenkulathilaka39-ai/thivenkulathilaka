import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Compass,
  Home,
  Library,
  LogIn,
  LogOut,
  MessageSquare,
  Mic2,
  Play,
  Search,
  Coins,
  ArrowRight,
  Link2,
  Flame,
  Radio,
} from 'lucide-react';
import {
  auth,
  createPlaylist,
  deletePlaylist,
  ensureUserProfile,
  incrementTrackPlayCount,
  sendDirectTip,
  signInWithGoogle,
  signOutUser,
  subscribeForumThreads,
  subscribeLikedTrackIds,
  subscribePublicArtists,
  subscribePublicTips,
  subscribePublicTracks,
  subscribeUserPlaylists,
  toggleLikeTrack,
  updatePlaylistTracks,
} from './firebase';
import {
  CURATED_ARTISTS,
  CURATED_MIXES,
  CURATED_THREADS,
  CURATED_TIPS,
  CURATED_TRACKS,
} from './data/catalog';
import {
  ActivityMood,
  AppTab,
  Artist,
  ExternalPlaylist,
  ForumThread,
  IntegrationStatus,
  MixCollection,
  Playlist,
  TipRecord,
  Track,
  UserPublicProfile,
} from './types/thivify';
import { synthEngine } from './audio/synthEngine';
import {
  ACTIVITY_MOODS,
  buildTrackRadioQueue,
  getRelatedTracks,
  trackMatchesActivityMood,
} from './lib/musicHelpers';
import { CoverArt } from './components/CoverArt';
import { TrackRow } from './components/TrackRow';
import { PlayerBar } from './components/PlayerBar';
import { TipModal } from './components/TipModal';
import { PlaylistModal } from './components/PlaylistModal';
import { ArtistProfileView } from './components/ArtistProfileView';
import { ExploreView } from './components/ExploreView';
import { ForumsView } from './components/ForumsView';
import { LibraryView } from './components/LibraryView';
import { ArtistStudioView } from './components/ArtistStudioView';
import { SamplesView } from './components/SamplesView';
import { ConnectServicesModal } from './components/ConnectServicesModal';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function App() {
  // Auth & Profile state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserPublicProfile | null>(null);
  const [authError, setAuthError] = useState<string>('');

  // Firestore community streams
  const [dbArtists, setDbArtists] = useState<Artist[]>([]);
  const [dbTracks, setDbTracks] = useState<Track[]>([]);
  const [dbTips, setDbTips] = useState<TipRecord[]>([]);
  const [dbThreads, setDbThreads] = useState<ForumThread[]>([]);
  const [likedTrackIds, setLikedTrackIds] = useState<Set<string>>(new Set());
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [activityMood, setActivityMood] = useState<ActivityMood>('All');
  const [selectedArtistId, setSelectedArtistId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [tipTarget, setTipTarget] = useState<{ artist: Artist; track?: Track } | null>(null);
  const [playlistTargetTrack, setPlaylistTargetTrack] = useState<Track | null>(null);

  // Connected Spotify & YouTube Music libraries
  const [integrationStatus, setIntegrationStatus] = useState<IntegrationStatus>({
    spotify: { configured: false, connected: false },
    youtube: { configured: false, connected: false },
  });
  const [spotifyTracks, setSpotifyTracks] = useState<Track[]>([]);
  const [youtubeTracks, setYoutubeTracks] = useState<Track[]>([]);
  const [externalPlaylists, setExternalPlaylists] = useState<ExternalPlaylist[]>([]);
  const [showConnectModal, setShowConnectModal] = useState(false);

  // YouTube Music preferences & history
  const [historyIds, setHistoryIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('thivify_listen_history');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [dislikedTrackIds, setDislikedTrackIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem('thivify_disliked_ids');
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });
  const [autoplay, setAutoplay] = useState(true);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);

  // Audio playback state
  const [currentTrack, setCurrentTrack] = useState<Track | null>(CURATED_TRACKS[0]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [volume, setVolume] = useState(0.75);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [queue, setQueue] = useState<Track[]>(CURATED_TRACKS);

  // Merged data (Curated + Live Firestore + Synced Spotify / YouTube Music)
  const allArtists = useMemo(() => {
    const map = new Map<string, Artist>();
    CURATED_ARTISTS.forEach((a) => map.set(a.id, a));
    dbArtists.forEach((a) => map.set(a.id, a));
    return Array.from(map.values());
  }, [dbArtists]);

  const allTracks = useMemo(() => {
    const map = new Map<string, Track>();
    CURATED_TRACKS.forEach((t) => map.set(t.id, t));
    dbTracks.forEach((t) => map.set(t.id, t));
    spotifyTracks.forEach((t) => map.set(t.id, t));
    youtubeTracks.forEach((t) => map.set(t.id, t));
    return Array.from(map.values());
  }, [dbTracks, spotifyTracks, youtubeTracks]);

  const allTips = useMemo(() => {
    const map = new Map<string, TipRecord>();
    CURATED_TIPS.forEach((t) => map.set(t.id, t));
    dbTips.forEach((t) => map.set(t.id, t));
    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [dbTips]);

  const allThreads = useMemo(() => {
    const map = new Map<string, ForumThread>();
    CURATED_THREADS.forEach((t) => map.set(t.id, t));
    dbThreads.forEach((t) => map.set(t.id, t));
    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [dbThreads]);

  const myArtist = useMemo(() => {
    if (!firebaseUser) return null;
    return dbArtists.find((a) => a.ownerId === firebaseUser.uid) || null;
  }, [dbArtists, firebaseUser]);

  const myTracks = useMemo(() => {
    if (!firebaseUser) return [];
    return dbTracks.filter((t) => t.ownerId === firebaseUser.uid);
  }, [dbTracks, firebaseUser]);

  const selectedArtist = useMemo(
    () => allArtists.find((a) => a.id === selectedArtistId) || null,
    [allArtists, selectedArtistId]
  );

  // Auth subscription
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        try {
          const prof = await ensureUserProfile(user);
          setUserProfile(prof);
        } catch (err) {
          console.error('Failed to sync profile:', err);
        }
      } else {
        setUserProfile(null);
        setPlaylists([]);
      }
    });
    return unsub;
  }, []);

  // Public Firestore subscriptions
  useEffect(() => {
    const unsubArtists = subscribePublicArtists(setDbArtists);
    const unsubTracks = subscribePublicTracks(setDbTracks);
    const unsubTips = subscribePublicTips(setDbTips);
    const unsubThreads = subscribeForumThreads(setDbThreads);
    return () => {
      unsubArtists();
      unsubTracks();
      unsubTips();
      unsubThreads();
    };
  }, []);

  // User-scoped Firestore subscriptions (gated on authReady + uid)
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!authReady || !uid) return;
    const unsubLikes = subscribeLikedTrackIds(uid, setLikedTrackIds);
    const unsubPlaylists = subscribeUserPlaylists(uid, setPlaylists);
    return () => {
      unsubLikes();
      unsubPlaylists();
    };
  }, [authReady, firebaseUser?.uid]);

  const loadProviderLibrary = useCallback(async (provider: 'spotify' | 'youtube') => {
    const resp = await fetch(`/api/integrations/${provider}/library`, {
      credentials: 'include',
    });
    if (resp.status === 401) {
      setIntegrationStatus((prev) => ({
        ...prev,
        [provider]: { ...prev[provider], connected: false },
      }));
      if (provider === 'spotify') setSpotifyTracks([]);
      else setYoutubeTracks([]);
      setExternalPlaylists((prev) => prev.filter((p) => p.source !== provider));
      return;
    }
    if (!resp.ok) {
      const errBody = (await resp.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Failed to load ${provider} library`);
    }
    const data = (await resp.json()) as {
      tracks?: Track[];
      playlists?: Omit<ExternalPlaylist, 'source'>[];
    };
    const tracks = data.tracks || [];
    const playlistsWithSource: ExternalPlaylist[] = (data.playlists || []).map((p) => ({
      ...p,
      source: provider,
    }));

    setIntegrationStatus((prev) => ({
      ...prev,
      [provider]: { ...prev[provider], connected: true },
    }));
    if (provider === 'spotify') setSpotifyTracks(tracks);
    else setYoutubeTracks(tracks);

    setExternalPlaylists((prev) => [
      ...prev.filter((p) => p.source !== provider),
      ...playlistsWithSource,
    ]);
  }, []);

  const disconnectProvider = useCallback(async (provider: 'spotify' | 'youtube') => {
    await fetch(`/api/integrations/${provider}/logout`, {
      method: 'POST',
      credentials: 'include',
    });
    setIntegrationStatus((prev) => ({
      ...prev,
      [provider]: { ...prev[provider], connected: false },
    }));
    if (provider === 'spotify') setSpotifyTracks([]);
    else setYoutubeTracks([]);
    setExternalPlaylists((prev) => prev.filter((p) => p.source !== provider));
  }, []);

  // Load integration status & synced libraries on mount
  useEffect(() => {
    let cancelled = false;
    async function initIntegrations() {
      try {
        const resp = await fetch('/api/integrations/status', { credentials: 'include' });
        if (!resp.ok || cancelled) return;
        const st = (await resp.json()) as IntegrationStatus;
        if (cancelled) return;
        setIntegrationStatus(st);
        if (st.spotify.connected) {
          void loadProviderLibrary('spotify').catch(() => {});
        }
        if (st.youtube.connected) {
          void loadProviderLibrary('youtube').catch(() => {});
        }
      } catch {
        // Integration server optional check
      }
    }
    void initIntegrations();
    return () => {
      cancelled = true;
    };
  }, [loadProviderLibrary]);

  const recordHistory = useCallback((trackId: string) => {
    setHistoryIds((prev) => {
      const next = [trackId, ...prev.filter((id) => id !== trackId)].slice(0, 12);
      try {
        localStorage.setItem('thivify_listen_history', JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
      return next;
    });
  }, []);

  // Playback navigation handlers using refs so Web Audio ended callback stays fresh
  const playTrack = useCallback(
    (track: Track, customQueue?: Track[]) => {
      if (customQueue && customQueue.length > 0) {
        setQueue(customQueue);
      }
      if (currentTrack?.id === track.id) {
        if (isPlaying) {
          synthEngine.pause();
          setIsPlaying(false);
        } else {
          synthEngine.startTrack(track, elapsedSec >= track.durationSec ? 0 : elapsedSec);
          setIsPlaying(true);
        }
        return;
      }

      setCurrentTrack(track);
      setElapsedSec(0);
      setIsPlaying(true);
      synthEngine.startTrack(track, 0);
      recordHistory(track.id);

      if (!track.isCurated && firebaseUser) {
        void incrementTrackPlayCount(track.id);
      }
    },
    [currentTrack, isPlaying, elapsedSec, firebaseUser, recordHistory]
  );

  const handlePreviewSample = useCallback(
    (track: Track) => {
      const hookOffset =
        track.source === 'spotify' || track.source === 'youtube'
          ? 0
          : Math.min(45, Math.round(track.durationSec * 0.35));
      if (currentTrack?.id === track.id && isPlaying) {
        synthEngine.pause();
        setIsPlaying(false);
        return;
      }
      setCurrentTrack(track);
      setElapsedSec(hookOffset);
      setIsPlaying(true);
      synthEngine.startTrack(track, hookOffset);
      recordHistory(track.id);
    },
    [currentTrack, isPlaying, recordHistory]
  );

  const handleStartRadio = useCallback(
    (seedTrack: Track) => {
      const radioQueue = buildTrackRadioQueue(seedTrack, allTracks, dislikedTrackIds);
      setQueue(radioQueue);
      setCurrentTrack(seedTrack);
      setElapsedSec(0);
      setIsPlaying(true);
      synthEngine.startTrack(seedTrack, 0);
      recordHistory(seedTrack.id);
    },
    [allTracks, dislikedTrackIds, recordHistory]
  );

  const playNext = useCallback(() => {
    if (!currentTrack || queue.length === 0) return;
    if (repeat) {
      setElapsedSec(0);
      setIsPlaying(true);
      synthEngine.startTrack(currentTrack, 0);
      return;
    }
    if (shuffle && queue.length > 1) {
      const candidates = queue.filter((t) => t.id !== currentTrack.id && !dislikedTrackIds.has(t.id));
      const pool = candidates.length > 0 ? candidates : queue.filter((t) => t.id !== currentTrack.id);
      const next = pool[Math.floor(Math.random() * pool.length)];
      if (next) {
        setCurrentTrack(next);
        setElapsedSec(0);
        setIsPlaying(true);
        synthEngine.startTrack(next, 0);
        recordHistory(next.id);
      }
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    if (idx === queue.length - 1 && autoplay) {
      const related = getRelatedTracks(currentTrack, allTracks, 10).filter(
        (t) => !queue.some((qItem) => qItem.id === t.id) && !dislikedTrackIds.has(t.id)
      );
      if (related.length > 0) {
        const nextTrack = related[0];
        setQueue((prev) => [...prev, ...related.slice(0, 5)]);
        setCurrentTrack(nextTrack);
        setElapsedSec(0);
        setIsPlaying(true);
        synthEngine.startTrack(nextTrack, 0);
        recordHistory(nextTrack.id);
        return;
      }
    }
    const nextIdx = (idx + 1) % queue.length;
    const nextTrack = queue[nextIdx];
    setCurrentTrack(nextTrack);
    setElapsedSec(0);
    setIsPlaying(true);
    synthEngine.startTrack(nextTrack, 0);
    recordHistory(nextTrack.id);
  }, [currentTrack, queue, repeat, shuffle, autoplay, allTracks, dislikedTrackIds, recordHistory]);

  const playPrev = useCallback(() => {
    if (!currentTrack || queue.length === 0) return;
    if (elapsedSec > 4) {
      setElapsedSec(0);
      synthEngine.seek(0);
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = (idx - 1 + queue.length) % queue.length;
    const prevTrack = queue[prevIdx];
    setCurrentTrack(prevTrack);
    setElapsedSec(0);
    setIsPlaying(true);
    synthEngine.startTrack(prevTrack, 0);
    recordHistory(prevTrack.id);
  }, [currentTrack, queue, elapsedSec, recordHistory]);

  const playNextRef = useRef(playNext);
  playNextRef.current = playNext;

  useEffect(() => {
    synthEngine.setCallbacks(
      (sec) => setElapsedSec(sec),
      () => playNextRef.current()
    );
  }, []);

  useEffect(() => {
    if (sleepRemainingSec === null) return;
    const id = window.setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          synthEngine.pause();
          setIsPlaying(false);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepRemainingSec !== null]);

  useEffect(() => {
    return () => synthEngine.dispose();
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (!currentTrack) return;
    if (isPlaying) {
      synthEngine.pause();
      setIsPlaying(false);
    } else {
      if (elapsedSec === 0) {
        synthEngine.startTrack(currentTrack, 0);
      } else {
        synthEngine.resume();
      }
      setIsPlaying(true);
    }
  }, [currentTrack, isPlaying, elapsedSec]);

  const handleSeek = useCallback((sec: number) => {
    setElapsedSec(sec);
    synthEngine.seek(sec);
  }, []);

  const handleVolumeChange = useCallback((vol: number) => {
    setVolume(vol);
    if (vol > 0 && muted) {
      setMuted(false);
      synthEngine.setMuted(false);
    }
    synthEngine.setVolume(vol);
  }, [muted]);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    setMuted(next);
    synthEngine.setMuted(next);
  }, [muted]);

  const handleSignIn = useCallback(async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled.');
    }
  }, []);

  const handleToggleLike = useCallback(
    async (trackId: string) => {
      const currentlyLiked = likedTrackIds.has(trackId);
      setLikedTrackIds((prev) => {
        const next = new Set(prev);
        if (currentlyLiked) next.delete(trackId);
        else next.add(trackId);
        return next;
      });
      if (firebaseUser) {
        await toggleLikeTrack(firebaseUser.uid, trackId, currentlyLiked);
      }
    },
    [likedTrackIds, firebaseUser]
  );

  const handleOpenTipForTrack = useCallback(
    (track: Track) => {
      const foundArtist =
        allArtists.find((a) => a.id === track.artistId) || {
          id: track.artistId,
          ownerId: track.ownerId,
          name: track.artistName,
          genre: track.genre,
          bio: 'Independent artist on THIVIFY.',
          coverPreset: track.coverPreset,
          visibility: 'public' as const,
        };
      setTipTarget({ artist: foundArtist, track });
    },
    [allArtists]
  );

  const handleOpenArtist = useCallback((artistId: string) => {
    setSelectedArtistId(artistId);
  }, []);

  const handlePlayMix = useCallback(
    (mix: MixCollection) => {
      const mixTracks = mix.trackIds
        .map((id) => allTracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));
      if (mixTracks.length > 0) {
        playTrack(mixTracks[0], mixTracks);
      }
    },
    [allTracks, playTrack]
  );

  const handleToggleDislike = useCallback(
    (trackId: string) => {
      const willDislike = !dislikedTrackIds.has(trackId);
      setDislikedTrackIds((prev) => {
        const next = new Set(prev);
        if (willDislike) next.add(trackId);
        else next.delete(trackId);
        try {
          localStorage.setItem('thivify_disliked_ids', JSON.stringify(Array.from(next)));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
      if (willDislike && currentTrack?.id === trackId) {
        playNext();
      }
    },
    [dislikedTrackIds, currentTrack?.id, playNext]
  );

  // Filtered home content when typing in search bar or selecting YouTube Music mood chip
  const q = searchQuery.toLowerCase().trim();
  const moodFilteredTracks = useMemo(
    () => allTracks.filter((t) => trackMatchesActivityMood(t, activityMood)),
    [allTracks, activityMood]
  );

  const homeTracks = useMemo(() => {
    if (!q) return moodFilteredTracks.slice(0, 10);
    return moodFilteredTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artistName.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        (t.album || '').toLowerCase().includes(q) ||
        (t.lyrics || []).some((line) => line.toLowerCase().includes(q))
    );
  }, [moodFilteredTracks, q]);

  const homeMixes = useMemo(() => {
    if (!q) return CURATED_MIXES;
    return CURATED_MIXES.filter(
      (m) => m.title.toLowerCase().includes(q) || m.subtitle.toLowerCase().includes(q)
    );
  }, [q]);

  const quickPickTracks = useMemo(() => moodFilteredTracks.slice(0, 6), [moodFilteredTracks]);

  const speedDialTracks = useMemo(() => {
    const liked = allTracks.filter((t) => likedTrackIds.has(t.id));
    const merged = [...liked, ...moodFilteredTracks.filter((t) => !likedTrackIds.has(t.id))];
    return merged.slice(0, 9);
  }, [allTracks, likedTrackIds, moodFilteredTracks]);

  const listenAgainTracks = useMemo(() => {
    if (historyIds.length === 0) return allTracks.slice(0, 6);
    return historyIds
      .map((id) => allTracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t))
      .slice(0, 6);
  }, [historyIds, allTracks]);

  const firstName =
    userProfile?.displayName?.split(' ')[0] ||
    firebaseUser?.displayName?.split(' ')[0] ||
    'Thiven';

  const navItems: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'samples', label: 'Samples', icon: Flame },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'forums', label: 'Community Forums', icon: MessageSquare },
    { id: 'library', label: 'Your Library', icon: Library },
    { id: 'studio', label: 'Artist Studio', icon: Mic2 },
  ];

  return (
    <div className="min-h-screen bg-[#11100F] text-[#F5EFE8] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-white/[0.08] bg-[#141210] fixed top-0 bottom-20 left-0 z-30">
        <div className="px-6 pt-7 pb-5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('home');
              setSelectedArtistId(null);
            }}
            className="font-display text-lg font-extrabold tracking-[0.22em] text-[#FF8A36] whitespace-nowrap cursor-pointer"
          >
            THIVIFY
          </button>
        </div>

        <nav className="px-3 space-y-1 flex-1 overflow-y-auto" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id && !selectedArtistId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setSelectedArtistId(null);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#251E1A] text-[#FFC06B]'
                    : 'text-[#A89C92] hover:text-[#F5EFE8] hover:bg-white/[0.04]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          <div className="pt-4 px-1">
            <button
              type="button"
              onClick={() => setShowConnectModal(true)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#1A1816] border border-white/[0.08] hover:border-[#FF8A36]/40 text-xs font-semibold text-[#F5EFE8] cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Link2 className="w-3.5 h-3.5 text-[#FF8A36] shrink-0" />
                <span className="truncate">Connect Spotify / YT</span>
              </span>
              {(integrationStatus.spotify.connected || integrationStatus.youtube.connected) && (
                <span className="text-[11px] font-mono text-[#49C69B] shrink-0">
                  {[integrationStatus.spotify.connected, integrationStatus.youtube.connected].filter(Boolean).length} linked
                </span>
              )}
            </button>
          </div>

          {playlists.length > 0 && (
            <div className="pt-6 px-3.5 space-y-2">
              <div className="text-xs font-medium text-[#786D65]">Playlists</div>
              <div className="space-y-1">
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => {
                      setActiveTab('library');
                      setSelectedArtistId(null);
                    }}
                    className="block w-full text-left text-xs text-[#A89C92] hover:text-[#F5EFE8] truncate py-1 cursor-pointer"
                  >
                    {pl.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </nav>

        {/* Sidebar Account Footer */}
        <div className="p-4 border-t border-white/[0.08]">
          {firebaseUser ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F5EFE8] truncate">
                  {userProfile?.displayName || firebaseUser.displayName || 'Member'}
                </div>
                <div className="text-[11px] text-[#A89C92] truncate">
                  {userProfile?.role === 'artist' ? 'Independent Artist' : 'Supporter'}
                </div>
              </div>
              <button
                type="button"
                onClick={signOutUser}
                aria-label="Sign out"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#A89C92] hover:text-[#F5EFE8] hover:bg-white/5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="w-full py-2.5 px-3 rounded-xl bg-[#FF8A36] text-[#17110D] text-xs font-semibold hover:bg-[#ff9c54] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in with Google</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 lg:pl-64 pb-32 lg:pb-28 min-w-0">
        {/* Top Bar (Clean 3-Zone Header) */}
        <header className="sticky top-0 z-30 bg-[#11100F]/90 backdrop-blur-md border-b border-white/[0.06]">
          <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
            <div className="flex items-center gap-3 lg:hidden shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('home');
                  setSelectedArtistId(null);
                }}
                className="font-display text-sm font-extrabold tracking-[0.2em] text-[#FF8A36] whitespace-nowrap cursor-pointer"
              >
                THIVIFY
              </button>
            </div>

            <div className="flex-1 max-w-xl relative">
              <Search className="w-4 h-4 text-[#A89C92] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search songs, lyrics, artists, albums, or forums…"
                aria-label="Search music and community"
                className="w-full bg-[#1A1816] border border-white/[0.08] rounded-xl pl-10 pr-4 py-2 text-sm text-[#F5EFE8] placeholder:text-[#786D65] focus:outline-none focus:border-[#FF8A36]"
              />
            </div>

            <div className="shrink-0">
              {firebaseUser ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('studio');
                    setSelectedArtistId(null);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#1A1816] border border-white/10 text-xs font-semibold text-[#F5EFE8] hover:border-[#FF8A36]/40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {myArtist ? myArtist.name : firstName}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="px-4 py-2 rounded-xl bg-[#FF8A36] text-[#17110D] text-xs font-semibold hover:bg-[#ff9c54] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign in
                </button>
              )}
            </div>
          </div>
        </header>

        {authError && (
          <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-4">
            <div className="bg-[#2B181A] border border-[#FF6B7A]/30 rounded-xl px-4 py-2.5 text-xs text-[#FFB3BB]">
              {authError}
            </div>
          </div>
        )}

        <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-7 pb-10">
          {selectedArtist ? (
            <ArtistProfileView
              artist={selectedArtist}
              tracks={allTracks}
              tips={allTips}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              likedTrackIds={likedTrackIds}
              onBack={() => setSelectedArtistId(null)}
              onPlayTrack={playTrack}
              onToggleLike={handleToggleLike}
              onTipArtist={(artist, track) => setTipTarget({ artist, track })}
              onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
            />
          ) : activeTab === 'samples' ? (
            <SamplesView
              tracks={allTracks}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              likedTrackIds={likedTrackIds}
              onPreviewSample={handlePreviewSample}
              onPlayFull={playTrack}
              onToggleLike={handleToggleLike}
              onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
              onStartRadio={handleStartRadio}
              onTipArtist={handleOpenTipForTrack}
              onOpenArtist={handleOpenArtist}
            />
          ) : activeTab === 'explore' ? (
            <ExploreView
              tracks={allTracks}
              artists={allArtists}
              tips={allTips}
              searchQuery={searchQuery}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              likedTrackIds={likedTrackIds}
              onPlayTrack={playTrack}
              onToggleLike={handleToggleLike}
              onTipArtist={handleOpenTipForTrack}
              onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
              onOpenArtist={handleOpenArtist}
              onStartRadio={handleStartRadio}
              onOpenConnect={() => setShowConnectModal(true)}
            />
          ) : activeTab === 'forums' ? (
            <ForumsView
              threads={allThreads}
              tracks={allTracks}
              searchQuery={searchQuery}
              currentUserUid={firebaseUser?.uid || null}
              currentUserName={userProfile?.displayName || firebaseUser?.displayName || 'Member'}
              currentUserRole={userProfile?.role || 'listener'}
              onSignIn={handleSignIn}
              onPlayTrack={(t) => playTrack(t)}
            />
          ) : activeTab === 'library' ? (
            <LibraryView
              tracks={allTracks}
              likedTrackIds={likedTrackIds}
              playlists={playlists}
              externalPlaylists={externalPlaylists}
              tips={allTips}
              currentUserUid={firebaseUser?.uid || null}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              onSignIn={handleSignIn}
              onPlayTrack={playTrack}
              onToggleLike={handleToggleLike}
              onTipArtist={handleOpenTipForTrack}
              onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
              onOpenArtist={handleOpenArtist}
              onCreatePlaylist={async (name) => {
                if (firebaseUser) await createPlaylist(firebaseUser.uid, name);
              }}
              onDeletePlaylist={async (id) => {
                await deletePlaylist(id);
              }}
              onOpenConnect={() => setShowConnectModal(true)}
            />
          ) : activeTab === 'studio' ? (
            <ArtistStudioView
              currentUserUid={firebaseUser?.uid || null}
              currentUserName={userProfile?.displayName || firebaseUser?.displayName || ''}
              myArtist={myArtist}
              myTracks={myTracks}
              tips={allTips}
              onSignIn={handleSignIn}
              onPlayTrack={playTrack}
            />
          ) : (
            /* HOME VIEW (YouTube Music Flow + THIVIFY Indie, Tipping & Community) */
            <div className="space-y-10">
              {/* Greeting + Mood/Activity Filter Bar */}
              <section className="space-y-4">
                <div className="space-y-1.5">
                  <h1 className="text-3xl sm:text-4xl font-extrabold text-[#F5EFE8] tracking-tight text-balance">
                    {getGreeting()}, {firstName}
                  </h1>
                  <p className="text-sm text-[#A89C92]">
                    100% free streaming with YouTube Music & Spotify sync, radio mixes, lyrics, Samples, and free fan tipping.
                  </p>
                </div>

                {/* YouTube Music Activity Mood Bar */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filter by activity mood">
                  {ACTIVITY_MOODS.map((mood) => {
                    const active = activityMood === mood;
                    return (
                      <button
                        key={mood}
                        type="button"
                        onClick={() => setActivityMood(mood)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                          active
                            ? 'bg-[#F5EFE8] text-[#11100F] border-[#F5EFE8]'
                            : 'bg-[#1A1816] text-[#A89C92] border-white/[0.08] hover:text-[#F5EFE8] hover:border-white/20'
                        }`}
                      >
                        {mood}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Speed Dial (3x3 Artwork Grid) + Listen Again */}
              {!q && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  {/* Speed Dial */}
                  <div className="lg:col-span-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-bold text-[#F5EFE8]">Speed dial</h2>
                      <button
                        type="button"
                        onClick={() => speedDialTracks[0] && handleStartRadio(speedDialTracks[0])}
                        className="text-xs text-[#FFC06B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>Start radio</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      {speedDialTracks.map((track) => {
                        const active = currentTrack?.id === track.id;
                        return (
                          <button
                            key={track.id}
                            type="button"
                            onClick={() => playTrack(track, speedDialTracks)}
                            className={`group relative rounded-xl overflow-hidden border text-left transition-colors cursor-pointer ${
                              active ? 'border-[#FF8A36]' : 'border-white/[0.08] hover:border-white/25'
                            }`}
                          >
                            <CoverArt
                              preset={track.coverPreset}
                              label={track.title}
                              imageUrl={track.coverImageUrl}
                              size="md"
                            />
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-2 pt-5">
                              <div className="text-[11px] font-bold text-[#F5EFE8] truncate">
                                {track.title}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Listen Again */}
                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-bold text-[#F5EFE8]">Listen again</h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('samples')}
                        className="text-xs text-[#FFC06B] hover:underline cursor-pointer"
                      >
                        Open Samples
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {listenAgainTracks.map((track) => {
                        const active = currentTrack?.id === track.id;
                        return (
                          <button
                            key={track.id}
                            type="button"
                            onClick={() => playTrack(track, listenAgainTracks)}
                            className={`group bg-[#1A1816] border rounded-2xl p-2.5 text-left transition-colors cursor-pointer ${
                              active
                                ? 'border-[#FF8A36]/50 bg-[#251E1A]'
                                : 'border-white/[0.08] hover:border-white/20'
                            }`}
                          >
                            <div className="relative">
                              <CoverArt
                                preset={track.coverPreset}
                                label={track.title}
                                imageUrl={track.coverImageUrl}
                                size="md"
                                isPlaying={active && isPlaying}
                              />
                              <span className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-[#FF8A36] text-[#17110D] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                              </span>
                            </div>
                            <div className="text-xs font-bold text-[#F5EFE8] mt-2 truncate">
                              {track.title}
                            </div>
                            <div className="text-[11px] text-[#A89C92] truncate">
                              {track.artistName}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}

              {/* Quick Picks */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-[#F5EFE8]">
                    {activityMood === 'All' ? 'Quick picks' : `${activityMood} quick picks`}
                  </h2>
                  <button
                    type="button"
                    onClick={() => quickPickTracks[0] && playTrack(quickPickTracks[0], quickPickTracks)}
                    className="px-3 py-1.5 rounded-lg bg-[#1A1816] border border-white/10 text-xs font-semibold text-[#F5EFE8] hover:border-[#FF8A36]/40 cursor-pointer"
                  >
                    Play all
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {quickPickTracks.map((track) => {
                    const active = currentTrack?.id === track.id;
                    return (
                      <div
                        key={track.id}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors ${
                          active
                            ? 'bg-[#28201B] border-[#FF8A36]/40 text-[#FFC06B]'
                            : 'bg-[#1A1816] border-white/[0.08] hover:border-white/20 text-[#F5EFE8]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => playTrack(track, quickPickTracks)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <CoverArt
                            preset={track.coverPreset}
                            label={track.title}
                            imageUrl={track.coverImageUrl}
                            size="xs"
                            isPlaying={active && isPlaying}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate">{track.title}</div>
                            <div className="text-xs text-[#A89C92] truncate">
                              {track.artistName} · {track.genre}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartRadio(track)}
                          title="Start Radio"
                          aria-label={`Start radio from ${track.title}`}
                          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#A89C92] hover:text-[#FFC06B] cursor-pointer shrink-0"
                        >
                          <Radio className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Made For You Mixes */}
              {homeMixes.length > 0 && (
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-[#F5EFE8]">Mixed for you</h2>
                    <span className="text-xs text-[#A89C92]">Radio & daily mixes</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {homeMixes.map((mix) => (
                      <button
                        key={mix.id}
                        type="button"
                        onClick={() => handlePlayMix(mix)}
                        className="group bg-[#1A1816] border border-white/[0.08] hover:border-[#FF8A36]/40 rounded-2xl p-3 text-left transition-colors cursor-pointer"
                      >
                        <div className="relative">
                          <CoverArt preset={mix.coverPreset} label={mix.title} size="md" />
                          <span className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full bg-[#FF8A36] text-[#17110D] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[#F5EFE8] mt-3 truncate">
                          {mix.title}
                        </h3>
                        <p className="text-xs text-[#A89C92] mt-0.5 line-clamp-1">
                          {mix.subtitle}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Main Track Stream */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <h2 className="text-lg font-bold text-[#F5EFE8]">
                    {q ? 'Matching releases' : 'All music in one place'}
                  </h2>
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setShowConnectModal(true)}
                      className="text-xs text-[#A89C92] hover:text-[#FFC06B] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Connect Spotify & YouTube Music</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('explore')}
                      className="text-xs text-[#FFC06B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Explore all</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {homeTracks.length === 0 ? (
                  <p className="text-sm text-[#A89C92] py-4">
                    No tracks match “{searchQuery}”.
                  </p>
                ) : (
                  <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-2 space-y-0.5">
                    {homeTracks.map((track, idx) => (
                      <TrackRow
                        key={track.id}
                        track={track}
                        index={idx}
                        isCurrent={currentTrack?.id === track.id}
                        isPlaying={isPlaying}
                        isLiked={likedTrackIds.has(track.id)}
                        onPlay={(t) => playTrack(t, homeTracks)}
                        onToggleLike={handleToggleLike}
                        onTipArtist={handleOpenTipForTrack}
                        onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
                        onOpenArtist={handleOpenArtist}
                        onStartRadio={handleStartRadio}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* Two-Column Strip: Direct Tipping Feed + Community Forum Highlights */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Recent Direct Tips */}
                <div className="lg:col-span-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-[#F5EFE8]">Recent free fan tips</h2>
                    <span className="text-xs text-[#A89C92]">$0 cost · Free coins</span>
                  </div>
                  <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl divide-y divide-white/[0.06] px-5">
                    {allTips.slice(0, 4).map((tip) => (
                      <div key={tip.id} className="py-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="truncate text-[#F5EFE8]">
                            <strong>{tip.senderName}</strong>{' '}
                            <span className="text-[#A89C92]">boosted</span>{' '}
                            <button
                              type="button"
                              onClick={() => handleOpenArtist(tip.artistId)}
                              className="font-semibold text-[#FFC06B] hover:underline cursor-pointer"
                            >
                              {tip.artistName}
                            </button>
                          </span>
                          <span className="font-mono text-xs font-semibold text-[#FFC06B] tabular-nums shrink-0 inline-flex items-center gap-1">
                            <Coins className="w-3 h-3" />
                            {tip.amountCents.toLocaleString()} coins
                          </span>
                        </div>
                        {tip.message && (
                          <p className="text-xs text-[#A89C92] line-clamp-2">{tip.message}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Community Forum Highlights */}
                <div className="lg:col-span-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-[#F5EFE8]">Community discussions</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('forums')}
                      className="text-xs text-[#FFC06B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Open forums</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl divide-y divide-white/[0.06] px-5">
                    {allThreads.slice(0, 4).map((thread) => (
                      <button
                        key={thread.id}
                        type="button"
                        onClick={() => setActiveTab('forums')}
                        className="w-full py-3.5 text-left space-y-1 hover:opacity-90 cursor-pointer block"
                      >
                        <div className="flex items-center gap-2 text-xs text-[#A89C92]">
                          <span className="text-[#FFC06B]">{thread.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{thread.authorName}</span>
                        </div>
                        <div className="text-sm font-semibold text-[#F5EFE8] line-clamp-1">
                          {thread.title}
                        </div>
                        <div className="text-xs text-[#A89C92] font-mono tabular-nums">
                          {thread.replyCount} replies · {thread.voteCount} upvotes
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          )}
        </main>
      </div>

      {/* Persistent Player & Mobile Bottom Nav */}
      <PlayerBar
        currentTrack={currentTrack}
        allTracks={allTracks}
        isPlaying={isPlaying}
        elapsedSec={elapsedSec}
        volume={volume}
        muted={muted}
        shuffle={shuffle}
        repeat={repeat}
        autoplay={autoplay}
        queue={queue}
        isLiked={currentTrack ? likedTrackIds.has(currentTrack.id) : false}
        isDisliked={currentTrack ? dislikedTrackIds.has(currentTrack.id) : false}
        sleepRemainingSec={sleepRemainingSec}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setSelectedArtistId(null);
        }}
        onTogglePlay={handleTogglePlay}
        onNext={playNext}
        onPrev={playPrev}
        onSeek={handleSeek}
        onVolumeChange={handleVolumeChange}
        onToggleMute={handleToggleMute}
        onToggleShuffle={() => setShuffle((v) => !v)}
        onToggleRepeat={() => setRepeat((v) => !v)}
        onToggleAutoplay={() => setAutoplay((v) => !v)}
        onToggleLike={handleToggleLike}
        onToggleDislike={handleToggleDislike}
        onSetSleepTimer={(mins) => setSleepRemainingSec(mins === null ? null : mins * 60)}
        onStartRadio={handleStartRadio}
        onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
        onTipArtist={handleOpenTipForTrack}
        onOpenArtist={handleOpenArtist}
        onSelectQueueTrack={(t) => playTrack(t)}
      />

      {/* Direct Tipping Modal */}
      {tipTarget && (
        <TipModal
          artist={tipTarget.artist}
          track={tipTarget.track}
          isSignedIn={Boolean(firebaseUser)}
          onSignIn={handleSignIn}
          onClose={() => setTipTarget(null)}
          onSubmitTip={async (amountCents, message) => {
            if (!firebaseUser) return;
            await sendDirectTip({
              senderId: firebaseUser.uid,
              senderName: userProfile?.displayName || firebaseUser.displayName || 'Fan',
              artistId: tipTarget.artist.id,
              artistName: tipTarget.artist.name,
              trackId: tipTarget.track?.id,
              trackTitle: tipTarget.track?.title,
              amountCents,
              message,
            });
          }}
        />
      )}

      {/* Save to Playlist Modal */}
      {playlistTargetTrack && (
        <PlaylistModal
          track={playlistTargetTrack}
          playlists={playlists}
          isSignedIn={Boolean(firebaseUser)}
          onSignIn={handleSignIn}
          onClose={() => setPlaylistTargetTrack(null)}
          onAddToExisting={async (pl, trackId) => {
            const exists = pl.trackIds.includes(trackId);
            const nextIds = exists
              ? pl.trackIds.filter((id) => id !== trackId)
              : [...pl.trackIds, trackId];
            await updatePlaylistTracks(pl.id, nextIds);
          }}
          onCreateNew={async (name, trackId) => {
            if (!firebaseUser) return;
            await createPlaylist(firebaseUser.uid, name, '', [trackId]);
          }}
        />
      )}
      {/* Connect Spotify & YouTube Music Modal */}
      {showConnectModal && (
        <ConnectServicesModal
          status={integrationStatus}
          spotifyCount={spotifyTracks.length}
          youtubeCount={youtubeTracks.length}
          onClose={() => setShowConnectModal(false)}
          onRefreshProvider={loadProviderLibrary}
          onDisconnectProvider={disconnectProvider}
        />
      )}
    </div>
  );
}
