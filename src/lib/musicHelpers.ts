import { ActivityMood, Track } from '../types/thivify';

export const ACTIVITY_MOODS: ActivityMood[] = [
  'All',
  'Energize',
  'Relax',
  'Workout',
  'Focus',
  'Commute',
  'Feel good',
  'Party',
  'Sad',
];

export function trackMatchesActivityMood(track: Track, mood: ActivityMood): boolean {
  if (mood === 'All') return true;
  switch (mood) {
    case 'Energize':
      return track.mood === 'energetic' || track.mood === 'groove' || track.bpm >= 110;
    case 'Relax':
      return track.mood === 'calm' || track.mood === 'warm' || track.bpm <= 92;
    case 'Workout':
      return track.bpm >= 112 || track.mood === 'energetic';
    case 'Focus':
      return (
        track.mood === 'calm' ||
        track.genre.toLowerCase().includes('lo-fi') ||
        track.genre.toLowerCase().includes('folk') ||
        track.bpm <= 96
      );
    case 'Commute':
      return track.mood === 'groove' || track.mood === 'warm' || (track.bpm >= 90 && track.bpm <= 118);
    case 'Feel good':
      return track.mood === 'warm' || track.mood === 'groove';
    case 'Party':
      return track.mood === 'energetic' || track.mood === 'groove' || track.bpm >= 114;
    case 'Sad':
      return track.mood === 'melancholic' || track.mood === 'calm';
    default:
      return true;
  }
}

export function scoreTrackSimilarity(seed: Track, candidate: Track): number {
  if (seed.id === candidate.id) return -1;
  let score = 0;
  if (candidate.genre === seed.genre) score += 4;
  if (candidate.mood === seed.mood) score += 3;
  if (candidate.artistId === seed.artistId) score += 2;
  const bpmDiff = Math.abs((candidate.bpm || 100) - (seed.bpm || 100));
  if (bpmDiff <= 10) score += 2;
  else if (bpmDiff <= 22) score += 1;
  if ((candidate.source || 'thivify') === (seed.source || 'thivify')) score += 1;
  return score;
}

export function buildTrackRadioQueue(
  seed: Track,
  allTracks: Track[],
  dislikedIds?: Set<string>
): Track[] {
  const others = allTracks
    .filter((t) => t.id !== seed.id && !(dislikedIds && dislikedIds.has(t.id)))
    .map((t) => ({ track: t, score: scoreTrackSimilarity(seed, t) + Math.random() * 0.8 }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.track);

  return [seed, ...others.slice(0, 19)];
}

export function getRelatedTracks(
  seed: Track,
  allTracks: Track[],
  limit = 6
): Track[] {
  return allTracks
    .filter((t) => t.id !== seed.id)
    .map((t) => ({ track: t, score: scoreTrackSimilarity(seed, t) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.track);
}
