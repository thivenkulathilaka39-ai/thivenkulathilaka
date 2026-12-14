export type CoverPreset = 'amber' | 'cobalt' | 'crimson' | 'emerald' | 'plum' | 'obsidian';

export type TrackMood = 'warm' | 'calm' | 'energetic' | 'melancholic' | 'groove';

export type ForumCategory =
  | 'Track Feedback'
  | 'Production & Gear'
  | 'Artist Q&A'
  | 'Collaborations'
  | 'Listening Parties';

export type AppTab = 'home' | 'samples' | 'explore' | 'forums' | 'library' | 'studio';

export type ActivityMood =
  | 'All'
  | 'Energize'
  | 'Relax'
  | 'Workout'
  | 'Focus'
  | 'Commute'
  | 'Feel good'
  | 'Party'
  | 'Sad';

export interface UserPublicProfile {
  uid: string;
  displayName: string;
  role: 'listener' | 'artist';
  bio?: string;
  avatarHue?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Artist {
  id: string;
  ownerId: string;
  name: string;
  genre: string;
  location?: string;
  bio: string;
  payoutHandle?: string;
  coverPreset: CoverPreset;
  visibility: 'public';
  isCurated?: boolean;
  createdAtMs?: number;
}

export type TrackSource = 'thivify' | 'spotify' | 'youtube';

export interface Track {
  id: string;
  ownerId: string;
  artistId: string;
  artistName: string;
  title: string;
  album?: string;
  genre: string;
  durationSec: number;
  bpm: number;
  musicalKey?: string;
  mood: TrackMood;
  coverPreset: CoverPreset;
  coverImageUrl?: string;
  previewUrl?: string;
  externalId?: string;
  externalUrl?: string;
  source?: TrackSource;
  linerNotes?: string;
  lyrics?: string[];
  playCount: number;
  visibility: 'public';
  isCurated?: boolean;
  createdAtMs?: number;
}

export interface ExternalPlaylist {
  id: string;
  name: string;
  trackCount: number;
  externalUrl?: string;
  source: 'spotify' | 'youtube';
}

export interface IntegrationStatus {
  spotify: { configured: boolean; connected: boolean };
  youtube: { configured: boolean; connected: boolean };
}

export interface MixCollection {
  id: string;
  title: string;
  subtitle: string;
  coverPreset: CoverPreset;
  trackIds: string[];
}

export interface TipRecord {
  id: string;
  senderId: string;
  senderName: string;
  artistId: string;
  artistName: string;
  trackId?: string;
  trackTitle?: string;
  amountCents: number;
  message?: string;
  visibility: 'public';
  createdAtMs: number;
}

export interface ForumThread {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: 'listener' | 'artist';
  category: ForumCategory;
  title: string;
  body: string;
  linkedTrackId?: string;
  linkedTrackTitle?: string;
  replyCount: number;
  voteCount: number;
  visibility: 'public';
  isCurated?: boolean;
  createdAtMs: number;
}

export interface ForumReply {
  id: string;
  threadId: string;
  authorId: string;
  authorName: string;
  authorRole: 'listener' | 'artist';
  body: string;
  createdAtMs: number;
}

export interface Playlist {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  trackIds: string[];
  createdAtMs?: number;
}
