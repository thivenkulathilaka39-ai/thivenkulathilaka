import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { Playlist, Track } from '../types/thivify';

interface PlaylistModalProps {
  track: Track;
  playlists: Playlist[];
  isSignedIn: boolean;
  onSignIn: () => void;
  onClose: () => void;
  onAddToExisting: (playlist: Playlist, trackId: string) => Promise<void>;
  onCreateNew: (name: string, trackId: string) => Promise<void>;
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({
  track,
  playlists,
  isSignedIn,
  onSignIn,
  onClose,
  onAddToExisting,
  onCreateNew,
}) => {
  const [newName, setNewName] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      await onCreateNew(newName.trim(), track.id);
      setNewName('');
      onClose();
    } finally {
      setCreating(false);
    }
  }

  async function handleToggle(pl: Playlist) {
    setBusyId(pl.id);
    try {
      await onAddToExisting(pl, track.id);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="playlist-modal-title"
    >
      <div className="w-full max-w-sm bg-[#1A1816] border border-white/10 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <h2 id="playlist-modal-title" className="text-base font-bold text-[#F5EFE8] truncate">
              Save to playlist
            </h2>
            <p className="text-xs text-[#A89C92] truncate">{track.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close playlist modal"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#A89C92] hover:text-[#F5EFE8] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isSignedIn ? (
          <div className="space-y-3 py-2">
            <p className="text-sm text-[#A89C92]">
              Sign in with Google to save custom playlists across your devices.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className="w-full py-2.5 px-4 rounded-xl bg-[#FF8A36] text-[#17110D] font-semibold text-sm hover:bg-[#ff9c54] transition-colors cursor-pointer"
            >
              Sign in with Google
            </button>
          </div>
        ) : (
          <>
            <div className="max-h-52 overflow-y-auto space-y-1.5">
              {playlists.length === 0 ? (
                <p className="text-xs text-[#A89C92] py-2">No playlists yet. Create one below.</p>
              ) : (
                playlists.map((pl) => {
                  const hasTrack = pl.trackIds.includes(track.id);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      disabled={busyId === pl.id}
                      onClick={() => handleToggle(pl)}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#231F1D] hover:bg-[#2C2724] text-left transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F5EFE8] truncate">{pl.name}</div>
                        <div className="text-xs text-[#A89C92] tabular-nums">
                          {pl.trackIds.length} tracks
                        </div>
                      </div>
                      {hasTrack && <Check className="w-4 h-4 text-[#FF8A36] shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>

            <form onSubmit={handleCreate} className="flex gap-2 pt-2 border-t border-white/[0.06]">
              <input
                type="text"
                maxLength={80}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="New playlist name..."
                className="flex-1 bg-[#11100F] border border-white/10 rounded-xl px-3 py-2 text-sm text-[#F5EFE8] placeholder:text-[#786D65] focus:outline-none focus:border-[#FF8A36]"
              />
              <button
                type="submit"
                disabled={creating || !newName.trim()}
                className="px-3.5 py-2 rounded-xl bg-[#FF8A36] text-[#17110D] font-semibold text-sm hover:bg-[#ff9c54] disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
