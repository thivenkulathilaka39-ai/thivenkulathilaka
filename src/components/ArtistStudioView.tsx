import React, { useEffect, useState } from 'react';
import { CheckCircle2, Coins, Disc3, Music2, Play } from 'lucide-react';
import { publishTrack, upsertArtistProfile } from '../firebase';
import { Artist, CoverPreset, TipRecord, Track, TrackMood } from '../types/thivify';
import { CoverArt } from './CoverArt';

interface ArtistStudioViewProps {
  currentUserUid: string | null;
  currentUserName: string;
  myArtist: Artist | null;
  myTracks: Track[];
  tips: TipRecord[];
  onSignIn: () => void;
  onPlayTrack: (track: Track, queue?: Track[]) => void;
}

const COVER_PRESETS: CoverPreset[] = ['amber', 'cobalt', 'crimson', 'emerald', 'plum', 'obsidian'];
const MOODS: TrackMood[] = ['warm', 'calm', 'energetic', 'melancholic', 'groove'];
const KEYS = ['C Major', 'D Major', 'E Minor', 'F Major', 'G Major', 'A Minor', 'Eb Major', 'D Minor'];

export const ArtistStudioView: React.FC<ArtistStudioViewProps> = ({
  currentUserUid,
  currentUserName,
  myArtist,
  myTracks,
  tips,
  onSignIn,
  onPlayTrack,
}) => {
  // Artist Profile form
  const [artistName, setArtistName] = useState(myArtist?.name || currentUserName || '');
  const [artistGenre, setArtistGenre] = useState(myArtist?.genre || 'Indie Folk');
  const [artistLocation, setArtistLocation] = useState(myArtist?.location || '');
  const [artistBio, setArtistBio] = useState(myArtist?.bio || '');
  const [payoutHandle, setPayoutHandle] = useState(myArtist?.payoutHandle || '');
  const [artistCover, setArtistCover] = useState<CoverPreset>(myArtist?.coverPreset || 'amber');
  const [savingArtist, setSavingArtist] = useState(false);
  const [artistStatus, setArtistStatus] = useState('');

  // Track Publisher form
  const [trackTitle, setTrackTitle] = useState('');
  const [trackAlbum, setTrackAlbum] = useState('');
  const [trackGenre, setTrackGenre] = useState(myArtist?.genre || 'Indie Folk');
  const [durationSec, setDurationSec] = useState(195);
  const [bpm, setBpm] = useState(98);
  const [musicalKey, setMusicalKey] = useState('D Major');
  const [mood, setMood] = useState<TrackMood>('warm');
  const [trackCover, setTrackCover] = useState<CoverPreset>(myArtist?.coverPreset || 'amber');
  const [linerNotes, setLinerNotes] = useState('');
  const [publishingTrack, setPublishingTrack] = useState(false);
  const [trackStatus, setTrackStatus] = useState('');

  useEffect(() => {
    if (myArtist) {
      setArtistName(myArtist.name);
      setArtistGenre(myArtist.genre);
      setArtistLocation(myArtist.location || '');
      setArtistBio(myArtist.bio);
      setPayoutHandle(myArtist.payoutHandle || '');
      setArtistCover(myArtist.coverPreset);
      setTrackGenre(myArtist.genre);
      setTrackCover(myArtist.coverPreset);
    }
  }, [myArtist]);

  const myTips = myArtist ? tips.filter((t) => t.artistId === myArtist.id) : [];
  const totalEarnedCents = myTips.reduce((acc, t) => acc + t.amountCents, 0);
  const totalStreams = myTracks.reduce((acc, t) => acc + t.playCount, 0);

  async function handleSaveArtist(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUserUid) {
      onSignIn();
      return;
    }
    if (!artistName.trim() || !artistBio.trim()) {
      setArtistStatus('Artist name and bio are required.');
      return;
    }
    setSavingArtist(true);
    setArtistStatus('');
    try {
      await upsertArtistProfile({
        existingArtistId: myArtist?.id,
        ownerId: currentUserUid,
        name: artistName.trim(),
        genre: artistGenre.trim(),
        location: artistLocation.trim(),
        bio: artistBio.trim(),
        payoutHandle: payoutHandle.trim(),
        coverPreset: artistCover,
      });
      setArtistStatus('Artist profile saved.');
    } catch (err) {
      setArtistStatus(err instanceof Error ? err.message : 'Failed to save artist profile.');
    } finally {
      setSavingArtist(false);
    }
  }

  async function handlePublishTrack(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUserUid || !myArtist) return;
    if (!trackTitle.trim()) {
      setTrackStatus('Please enter a track title.');
      return;
    }
    setPublishingTrack(true);
    setTrackStatus('');
    try {
      await publishTrack({
        ownerId: currentUserUid,
        artistId: myArtist.id,
        artistName: myArtist.name,
        title: trackTitle.trim(),
        album: trackAlbum.trim() || 'Single',
        genre: trackGenre.trim() || myArtist.genre,
        durationSec,
        bpm,
        musicalKey,
        mood,
        coverPreset: trackCover,
        linerNotes: linerNotes.trim(),
      });
      setTrackTitle('');
      setTrackAlbum('');
      setLinerNotes('');
      setTrackStatus('Track published to THIVIFY catalog.');
    } catch (err) {
      setTrackStatus(err instanceof Error ? err.message : 'Could not publish track.');
    } finally {
      setPublishingTrack(false);
    }
  }

  if (!currentUserUid) {
    return (
      <div className="max-w-xl bg-[#1A1816] border border-white/[0.08] rounded-2xl p-8 space-y-4">
        <Disc3 className="w-8 h-8 text-[#FF8A36]" />
        <h1 className="text-2xl font-extrabold text-[#F5EFE8]">THIVIFY Artist Studio</h1>
        <p className="text-sm text-[#A89C92] leading-relaxed">
          Launch your independent artist profile, publish playable releases directly to listeners,
          and receive 100% direct fan tips with zero middlemen.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-5 py-2.5 rounded-xl bg-[#FF8A36] text-[#17110D] text-sm font-semibold hover:bg-[#ff9c54] cursor-pointer"
        >
          Sign in with Google to Open Studio
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F5EFE8] tracking-tight">
          Artist Studio
        </h1>
        <p className="text-sm text-[#A89C92] mt-1">
          Manage your creator page, publish new tracks, and monitor direct fan tips.
        </p>
      </div>

      {/* Summary KPI Row */}
      {myArtist && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-5">
            <div className="text-xs text-[#A89C92]">Free Support Coins Received</div>
            <div className="text-2xl font-extrabold text-[#FFC06B] font-mono tabular-nums mt-1">
              {totalEarnedCents.toLocaleString()} coins
            </div>
          </div>
          <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-5">
            <div className="text-xs text-[#A89C92]">Published Releases</div>
            <div className="text-2xl font-extrabold text-[#F5EFE8] font-mono tabular-nums mt-1">
              {myTracks.length}
            </div>
          </div>
          <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-5">
            <div className="text-xs text-[#A89C92]">Total Plays</div>
            <div className="text-2xl font-extrabold text-[#F5EFE8] font-mono tabular-nums mt-1">
              {totalStreams.toLocaleString()}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Artist Profile Setup */}
        <section className="lg:col-span-6 bg-[#1A1816] border border-white/[0.08] rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <CoverArt preset={artistCover} label={artistName || 'Artist'} size="sm" />
            <div>
              <h2 className="text-lg font-bold text-[#F5EFE8]">
                {myArtist ? 'Artist Profile' : 'Create Artist Profile'}
              </h2>
              <p className="text-xs text-[#A89C92]">Public creator identity & tip destination</p>
            </div>
          </div>

          <form onSubmit={handleSaveArtist} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs text-[#A89C92]">Artist / Project Name</label>
                <input
                  type="text"
                  maxLength={80}
                  value={artistName}
                  onChange={(e) => setArtistName(e.target.value)}
                  placeholder="e.g. Harbor & Cedar"
                  className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs text-[#A89C92]">Primary Genre</label>
                <input
                  type="text"
                  maxLength={40}
                  value={artistGenre}
                  onChange={(e) => setArtistGenre(e.target.value)}
                  placeholder="Indie Folk"
                  className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs text-[#A89C92]">City / Scene</label>
                <input
                  type="text"
                  maxLength={80}
                  value={artistLocation}
                  onChange={(e) => setArtistLocation(e.target.value)}
                  placeholder="Colombo, LK"
                  className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs text-[#A89C92]">Tip Handle</label>
                <input
                  type="text"
                  maxLength={60}
                  value={payoutHandle}
                  onChange={(e) => setPayoutHandle(e.target.value)}
                  placeholder="@yourhandle"
                  className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs text-[#A89C92]">Artist Bio</label>
              <textarea
                rows={3}
                maxLength={500}
                value={artistBio}
                onChange={(e) => setArtistBio(e.target.value)}
                placeholder="Tell listeners about your sound, instruments, and upcoming releases..."
                className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36] resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-[#A89C92]">Artwork Theme</label>
              <div className="flex flex-wrap gap-2">
                {COVER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setArtistCover(preset)}
                    className={`px-3 py-1.5 rounded-lg text-xs capitalize border cursor-pointer ${
                      artistCover === preset
                        ? 'bg-[#FF8A36] text-[#17110D] border-[#FF8A36] font-semibold'
                        : 'bg-[#11100F] text-[#A89C92] border-white/10'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {artistStatus && (
              <p className="text-xs text-[#49C69B] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>{artistStatus}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={savingArtist}
              className="w-full py-2.5 px-4 rounded-xl bg-[#FF8A36] text-[#17110D] text-sm font-semibold hover:bg-[#ff9c54] disabled:opacity-50 cursor-pointer"
            >
              {savingArtist ? 'Saving...' : myArtist ? 'Update Artist Profile' : 'Launch Artist Profile'}
            </button>
          </form>
        </section>

        {/* Right: Publish New Release */}
        <section className="lg:col-span-6 bg-[#1A1816] border border-white/[0.08] rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <Music2 className="w-6 h-6 text-[#FF8A36]" />
            <div>
              <h2 className="text-lg font-bold text-[#F5EFE8]">Publish New Track</h2>
              <p className="text-xs text-[#A89C92]">
                Synthesized in real time with your chosen tempo, key, and mood
              </p>
            </div>
          </div>

          {!myArtist ? (
            <p className="text-sm text-[#A89C92] py-6">
              Create your artist profile on the left first to unlock publishing.
            </p>
          ) : (
            <form onSubmit={handlePublishTrack} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs text-[#A89C92]">Track Title</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={trackTitle}
                    onChange={(e) => setTrackTitle(e.target.value)}
                    placeholder="e.g. Dusk Over Galle"
                    className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs text-[#A89C92]">Album / EP</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={trackAlbum}
                    onChange={(e) => setTrackAlbum(e.target.value)}
                    placeholder="Single"
                    className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs text-[#A89C92]">BPM</label>
                  <input
                    type="number"
                    min={50}
                    max={200}
                    value={bpm}
                    onChange={(e) => setBpm(Number(e.target.value))}
                    className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3 py-2 text-sm font-mono text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs text-[#A89C92]">Duration (sec)</label>
                  <input
                    type="number"
                    min={30}
                    max={600}
                    value={durationSec}
                    onChange={(e) => setDurationSec(Number(e.target.value))}
                    className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3 py-2 text-sm font-mono text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs text-[#A89C92]">Key</label>
                  <select
                    value={musicalKey}
                    onChange={(e) => setMusicalKey(e.target.value)}
                    className="w-full bg-[#11100F] border border-white/10 rounded-xl px-2.5 py-2 text-sm text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36]"
                  >
                    {KEYS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs text-[#A89C92]">Mood / Synth Texture</label>
                  <select
                    value={mood}
                    onChange={(e) => setMood(e.target.value as TrackMood)}
                    className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3 py-2 text-sm capitalize text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36]"
                  >
                    {MOODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs text-[#A89C92]">Cover Palette</label>
                  <select
                    value={trackCover}
                    onChange={(e) => setTrackCover(e.target.value as CoverPreset)}
                    className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3 py-2 text-sm capitalize text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36]"
                  >
                    {COVER_PRESETS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs text-[#A89C92]">Liner Notes (optional)</label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={linerNotes}
                  onChange={(e) => setLinerNotes(e.target.value)}
                  placeholder="Gear used, recording story, credits..."
                  className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3.5 py-2 text-sm text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36] resize-none"
                />
              </div>

              {trackStatus && (
                <p className="text-xs text-[#49C69B] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{trackStatus}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={publishingTrack}
                className="w-full py-2.5 px-4 rounded-xl bg-[#FF8A36] text-[#17110D] text-sm font-semibold hover:bg-[#ff9c54] disabled:opacity-50 cursor-pointer"
              >
                {publishingTrack ? 'Publishing...' : 'Publish Track to THIVIFY'}
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Published Tracks + Received Tips */}
      {myArtist && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <section className="lg:col-span-6 space-y-3">
            <h2 className="text-lg font-bold text-[#F5EFE8]">Your Published Releases</h2>
            {myTracks.length === 0 ? (
              <p className="text-sm text-[#A89C92]">No tracks published yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.06] bg-[#1A1816] border border-white/[0.08] rounded-2xl px-4">
                {myTracks.map((t) => (
                  <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#F5EFE8] truncate">{t.title}</div>
                      <div className="text-xs text-[#A89C92] font-mono tabular-nums">
                        {t.bpm} BPM · {t.playCount} plays
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPlayTrack(t, myTracks)}
                      className="min-w-[38px] min-h-[38px] rounded-full bg-[#FF8A36] text-[#17110D] flex items-center justify-center cursor-pointer"
                      aria-label={`Play ${t.title}`}
                    >
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-6 space-y-3">
            <h2 className="text-lg font-bold text-[#F5EFE8]">Recent Fan Tips</h2>
            {myTips.length === 0 ? (
              <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-5 flex items-center gap-3 text-sm text-[#A89C92]">
                <Coins className="w-5 h-5 text-[#FF8A36] shrink-0" />
                <span>Direct fan tips and supporter notes will appear here.</span>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] bg-[#1A1816] border border-white/[0.08] rounded-2xl px-4">
                {myTips.map((tip) => (
                  <div key={tip.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#F5EFE8]">{tip.senderName}</span>
                      <span className="font-mono text-xs font-semibold text-[#FFC06B] tabular-nums">
                        +{tip.amountCents.toLocaleString()} coins
                      </span>
                    </div>
                    {tip.message && <p className="text-xs text-[#A89C92]">{tip.message}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
