import React, { useState } from 'react';
import { Coins, CheckCircle2, X } from 'lucide-react';
import { Artist, Track } from '../types/thivify';
import { CoverArt } from './CoverArt';

interface TipModalProps {
  artist: Artist;
  track?: Track | null;
  isSignedIn: boolean;
  onSignIn: () => void;
  onClose: () => void;
  onSubmitTip: (amountCoins: number, message: string) => Promise<void>;
}

const PRESET_COINS = [100, 500, 1000, 2500];

export const TipModal: React.FC<TipModalProps> = ({
  artist,
  track,
  isSignedIn,
  onSignIn,
  onClose,
  onSubmitTip,
}) => {
  const [selectedCoins, setSelectedCoins] = useState<number>(500);
  const [customCoins, setCustomCoins] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>('');
  const [sentCoins, setSentCoins] = useState<number | null>(null);

  const effectiveCoins = customCoins.trim() ? Number(customCoins) : selectedCoins;
  const isValidAmount =
    Number.isFinite(effectiveCoins) && effectiveCoins >= 100 && effectiveCoins <= 50000;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    if (!isValidAmount) {
      setError('Enter between 100 and 50,000 free support coins.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const coins = Math.round(effectiveCoins);
      await onSubmitTip(coins, message.trim());
      setSentCoins(coins);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send tip. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tip-modal-title"
    >
      <div className="w-full max-w-md bg-[#1A1816] border border-white/10 rounded-2xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <CoverArt preset={artist.coverPreset} label={artist.name} size="sm" />
            <div className="min-w-0">
              <h2 id="tip-modal-title" className="text-lg font-bold text-[#F5EFE8] truncate">
                Tip {artist.name}
              </h2>
              <p className="text-xs text-[#A89C92] truncate">
                {track ? `For "${track.title}" · ` : ''}100% free virtual fan coins ($0 cost)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tip dialog"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#A89C92] hover:text-[#F5EFE8] hover:bg-white/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {sentCoins !== null ? (
          <div className="py-4 space-y-4 text-center">
            <CheckCircle2 className="w-11 h-11 text-[#49C69B] mx-auto" />
            <div className="space-y-1">
              <p className="text-lg font-bold text-[#F5EFE8] tabular-nums">
                {sentCoins.toLocaleString()} free coins sent to {artist.name}
              </p>
              <p className="text-sm text-[#A89C92]">
                Your free boost is now live on the artist’s supporter wall.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 rounded-xl bg-[#FF8A36] text-[#17110D] font-semibold text-sm hover:bg-[#ff9c54] transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#A89C92]">
                Choose free support amount (no real money)
              </label>
              <div className="grid grid-cols-4 gap-2">
                {PRESET_COINS.map((amt) => {
                  const active = !customCoins.trim() && selectedCoins === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setSelectedCoins(amt);
                        setCustomCoins('');
                      }}
                      className={`py-2.5 rounded-xl font-mono text-xs font-semibold tabular-nums border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#FF8A36] text-[#17110D] border-[#FF8A36]'
                          : 'bg-[#231F1D] text-[#F5EFE8] border-white/10 hover:border-white/25'
                      }`}
                    >
                      {amt.toLocaleString()}
                    </button>
                  );
                })}
              </div>
              <div className="pt-1">
                <input
                  type="number"
                  min={100}
                  max={50000}
                  step={50}
                  value={customCoins}
                  onChange={(e) => setCustomCoins(e.target.value)}
                  placeholder="Custom free coins (100 – 50,000)"
                  className="w-full bg-[#11100F] border border-white/10 rounded-xl px-4 py-2.5 text-sm font-mono text-[#F5EFE8] placeholder:text-[#786D65] focus:outline-none focus:border-[#FF8A36]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tip-note" className="block text-xs font-medium text-[#A89C92]">
                Supporter note (optional)
              </label>
              <textarea
                id="tip-note"
                rows={3}
                maxLength={240}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={`Leave a message for ${artist.name}...`}
                className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F5EFE8] placeholder:text-[#786D65] focus:outline-none focus:border-[#FF8A36] resize-none"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-[#A89C92] pt-1 border-t border-white/[0.06]">
              <span>Cost to you</span>
              <span className="font-mono text-[#49C69B] font-semibold">Free ($0.00)</span>
            </div>

            {error && (
              <p className="text-xs text-[#FF6B7A]" role="alert">
                {error}
              </p>
            )}

            {!isSignedIn ? (
              <button
                type="button"
                onClick={onSignIn}
                className="w-full py-3 px-4 rounded-xl bg-[#FF8A36] text-[#17110D] font-semibold text-sm hover:bg-[#ff9c54] transition-colors cursor-pointer"
              >
                Sign in free with Google to Tip
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting || !isValidAmount}
                className="w-full py-3 px-4 rounded-xl bg-[#FF8A36] text-[#17110D] font-semibold text-sm hover:bg-[#ff9c54] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Coins className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Sending Free Tip...'
                    : `Send ${isValidAmount ? Math.round(effectiveCoins).toLocaleString() : '0'} Free Coins`}
                </span>
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
