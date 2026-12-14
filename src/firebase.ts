import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  Artist,
  CoverPreset,
  ForumCategory,
  ForumReply,
  ForumThread,
  Playlist,
  TipRecord,
  Track,
  TrackMood,
  UserPublicProfile,
} from './types/thivify';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || 'id_' + Date.now();
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`);
}

function clampStr(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function toMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number') return ts;
  return Date.now();
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  return signOut(auth);
}

export async function ensureUserProfile(user: User): Promise<UserPublicProfile> {
  const publicPath = `users/${user.uid}/public/profile`;
  const privatePath = `users/${user.uid}/private/info`;
  const publicRef = doc(db, 'users', user.uid, 'public', 'profile');
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');

  try {
    const snap = await getDoc(publicRef);
    const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'Listener', 60);

    // Sync private PII doc
    await setDoc(
      privateRef,
      {
        uid: user.uid,
        email: clampStr(user.email || '', 160),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: user.uid,
        displayName: String(data.displayName || displayName),
        role: data.role === 'artist' ? 'artist' : 'listener',
        bio: data.bio ? String(data.bio) : undefined,
        avatarHue: typeof data.avatarHue === 'number' ? data.avatarHue : 28,
      };
    }

    const hue = (user.uid.charCodeAt(0) * 37) % 360;
    await setDoc(publicRef, {
      uid: user.uid,
      displayName,
      role: 'listener',
      bio: '',
      avatarHue: hue,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid: user.uid,
      displayName,
      role: 'listener',
      bio: '',
      avatarHue: hue,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${publicPath} | ${privatePath}`);
  }
}

export function subscribePublicArtists(
  onData: (artists: Artist[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'artists';
  const q = query(collection(db, path), where('visibility', '==', 'public'), limit(60));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Artist[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId),
          name: String(data.name),
          genre: String(data.genre),
          location: data.location ? String(data.location) : undefined,
          bio: String(data.bio),
          payoutHandle: data.payoutHandle ? String(data.payoutHandle) : undefined,
          coverPreset: (data.coverPreset || 'amber') as CoverPreset,
          visibility: 'public',
          createdAtMs: toMs(data.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else console.warn('Artists listener error:', error);
    }
  );
}

export function subscribePublicTracks(
  onData: (tracks: Track[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'tracks';
  const q = query(collection(db, path), where('visibility', '==', 'public'), limit(80));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Track[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId),
          artistId: String(data.artistId),
          artistName: String(data.artistName),
          title: String(data.title),
          album: data.album ? String(data.album) : undefined,
          genre: String(data.genre),
          durationSec: Number(data.durationSec || 180),
          bpm: Number(data.bpm || 96),
          musicalKey: data.musicalKey ? String(data.musicalKey) : undefined,
          mood: (data.mood || 'warm') as TrackMood,
          coverPreset: (data.coverPreset || 'amber') as CoverPreset,
          linerNotes: data.linerNotes ? String(data.linerNotes) : undefined,
          playCount: Number(data.playCount || 0),
          visibility: 'public',
          createdAtMs: toMs(data.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else console.warn('Tracks listener error:', error);
    }
  );
}

export function subscribePublicTips(
  onData: (tips: TipRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'tips';
  const q = query(collection(db, path), where('visibility', '==', 'public'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: TipRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          senderId: String(data.senderId),
          senderName: String(data.senderName),
          artistId: String(data.artistId),
          artistName: String(data.artistName),
          trackId: data.trackId ? String(data.trackId) : undefined,
          trackTitle: data.trackTitle ? String(data.trackTitle) : undefined,
          amountCents: Number(data.amountCents || 0),
          message: data.message ? String(data.message) : undefined,
          visibility: 'public',
          createdAtMs: toMs(data.createdAt),
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else console.warn('Tips listener error:', error);
    }
  );
}

export function subscribeForumThreads(
  onData: (threads: ForumThread[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'forumThreads';
  const q = query(collection(db, path), where('visibility', '==', 'public'), limit(60));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: ForumThread[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          authorId: String(data.authorId),
          authorName: String(data.authorName),
          authorRole: data.authorRole === 'artist' ? 'artist' : 'listener',
          category: data.category as ForumCategory,
          title: String(data.title),
          body: String(data.body),
          linkedTrackId: data.linkedTrackId ? String(data.linkedTrackId) : undefined,
          linkedTrackTitle: data.linkedTrackTitle ? String(data.linkedTrackTitle) : undefined,
          replyCount: Number(data.replyCount || 0),
          voteCount: Number(data.voteCount || 0),
          visibility: 'public',
          createdAtMs: toMs(data.createdAt),
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else console.warn('Forum threads listener error:', error);
    }
  );
}

export function subscribeLikedTrackIds(
  uid: string,
  onData: (trackIds: Set<string>) => void
): Unsubscribe {
  const path = `users/${uid}/likedTracks`;
  const q = query(collection(db, 'users', uid, 'likedTracks'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const set = new Set<string>();
      snapshot.docs.forEach((d) => set.add(d.id));
      onData(set);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserPlaylists(
  uid: string,
  onData: (playlists: Playlist[]) => void
): Unsubscribe {
  const path = 'playlists';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Playlist[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId),
          name: String(data.name),
          description: data.description ? String(data.description) : undefined,
          trackIds: Array.isArray(data.trackIds) ? data.trackIds.map(String) : [],
          createdAtMs: toMs(data.createdAt),
        };
      });
      items.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function toggleLikeTrack(uid: string, trackId: string, currentlyLiked: boolean) {
  const safeTrackId = sanitizeId(trackId);
  const path = `users/${uid}/likedTracks/${safeTrackId}`;
  const ref = doc(db, 'users', uid, 'likedTracks', safeTrackId);
  try {
    if (currentlyLiked) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        userId: uid,
        trackId: safeTrackId,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, currentlyLiked ? OperationType.DELETE : OperationType.CREATE, path);
  }
}

export async function createPlaylist(uid: string, name: string, description = '', initialTrackIds: string[] = []) {
  const id = makeSafeId('pl');
  const path = `playlists/${id}`;
  try {
    await setDoc(doc(db, 'playlists', id), {
      ownerId: uid,
      name: clampStr(name, 80),
      description: clampStr(description, 240),
      trackIds: initialTrackIds.slice(0, 50).map(sanitizeId),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePlaylistTracks(playlistId: string, trackIds: string[]) {
  const safeId = sanitizeId(playlistId);
  const path = `playlists/${safeId}`;
  try {
    await updateDoc(doc(db, 'playlists', safeId), {
      trackIds: trackIds.slice(0, 50).map(sanitizeId),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePlaylist(playlistId: string) {
  const safeId = sanitizeId(playlistId);
  const path = `playlists/${safeId}`;
  try {
    await deleteDoc(doc(db, 'playlists', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function sendDirectTip(params: {
  senderId: string;
  senderName: string;
  artistId: string;
  artistName: string;
  trackId?: string;
  trackTitle?: string;
  amountCents: number;
  message?: string;
}) {
  const id = makeSafeId('tip');
  const path = `tips/${id}`;
  const clampedCents = Math.max(100, Math.min(50000, Math.round(params.amountCents)));
  const payload: Record<string, unknown> = {
    senderId: params.senderId,
    senderName: clampStr(params.senderName || 'Fan', 60),
    artistId: sanitizeId(params.artistId),
    artistName: clampStr(params.artistName, 80),
    amountCents: clampedCents,
    visibility: 'public',
    createdAt: serverTimestamp(),
  };
  if (params.trackId) payload.trackId = sanitizeId(params.trackId);
  if (params.trackTitle) payload.trackTitle = clampStr(params.trackTitle, 100);
  if (params.message && params.message.trim()) {
    payload.message = clampStr(params.message, 240);
  }

  try {
    await setDoc(doc(db, 'tips', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createForumThread(params: {
  authorId: string;
  authorName: string;
  authorRole: 'listener' | 'artist';
  category: ForumCategory;
  title: string;
  body: string;
  linkedTrackId?: string;
  linkedTrackTitle?: string;
}) {
  const id = makeSafeId('thread');
  const path = `forumThreads/${id}`;
  const payload: Record<string, unknown> = {
    authorId: params.authorId,
    authorName: clampStr(params.authorName || 'Member', 60),
    authorRole: params.authorRole,
    category: params.category,
    title: clampStr(params.title, 140),
    body: clampStr(params.body, 2000),
    replyCount: 0,
    voteCount: 0,
    visibility: 'public',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.linkedTrackId) payload.linkedTrackId = sanitizeId(params.linkedTrackId);
  if (params.linkedTrackTitle) payload.linkedTrackTitle = clampStr(params.linkedTrackTitle, 100);

  try {
    await setDoc(doc(db, 'forumThreads', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchThreadReplies(threadId: string): Promise<ForumReply[]> {
  const safeThreadId = sanitizeId(threadId);
  const path = `forumThreads/${safeThreadId}/replies`;
  try {
    const q = query(collection(db, 'forumThreads', safeThreadId, 'replies'), limit(80));
    const snap = await getDocs(q);
    const items: ForumReply[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        threadId: safeThreadId,
        authorId: String(data.authorId),
        authorName: String(data.authorName),
        authorRole: data.authorRole === 'artist' ? 'artist' : 'listener',
        body: String(data.body),
        createdAtMs: toMs(data.createdAt),
      };
    });
    items.sort((a, b) => a.createdAtMs - b.createdAtMs);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addThreadReply(params: {
  threadId: string;
  authorId: string;
  authorName: string;
  authorRole: 'listener' | 'artist';
  body: string;
}) {
  const safeThreadId = sanitizeId(params.threadId);
  const replyId = makeSafeId('reply');
  const path = `forumThreads/${safeThreadId}/replies/${replyId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'forumThreads', safeThreadId, 'replies', replyId), {
      threadId: safeThreadId,
      authorId: params.authorId,
      authorName: clampStr(params.authorName || 'Member', 60),
      authorRole: params.authorRole,
      body: clampStr(params.body, 1000),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'forumThreads', safeThreadId), {
      replyCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return replyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function checkUserVotedThread(threadId: string, uid: string): Promise<boolean> {
  const safeThreadId = sanitizeId(threadId);
  const path = `forumThreads/${safeThreadId}/votes/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'forumThreads', safeThreadId, 'votes', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function toggleThreadVote(threadId: string, uid: string, currentlyVoted: boolean) {
  const safeThreadId = sanitizeId(threadId);
  const path = `forumThreads/${safeThreadId}/votes/${uid}`;
  try {
    const batch = writeBatch(db);
    const voteRef = doc(db, 'forumThreads', safeThreadId, 'votes', uid);
    const threadRef = doc(db, 'forumThreads', safeThreadId);

    if (currentlyVoted) {
      batch.delete(voteRef);
      batch.update(threadRef, {
        voteCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(voteRef, {
        threadId: safeThreadId,
        userId: uid,
        createdAt: serverTimestamp(),
      });
      batch.update(threadRef, {
        voteCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertArtistProfile(params: {
  existingArtistId?: string;
  ownerId: string;
  name: string;
  genre: string;
  location: string;
  bio: string;
  payoutHandle: string;
  coverPreset: CoverPreset;
}): Promise<string> {
  const artistId = params.existingArtistId ? sanitizeId(params.existingArtistId) : sanitizeId(`artist_${params.ownerId}`);
  const path = `artists/${artistId}`;
  try {
    const ref = doc(db, 'artists', artistId);
    const snap = await getDoc(ref);

    if (snap.exists()) {
      await updateDoc(ref, {
        name: clampStr(params.name, 80),
        genre: clampStr(params.genre, 40),
        location: clampStr(params.location, 80),
        bio: clampStr(params.bio, 500),
        payoutHandle: clampStr(params.payoutHandle, 60),
        coverPreset: params.coverPreset,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: params.ownerId,
        name: clampStr(params.name, 80),
        genre: clampStr(params.genre, 40),
        location: clampStr(params.location, 80),
        bio: clampStr(params.bio, 500),
        payoutHandle: clampStr(params.payoutHandle, 60),
        coverPreset: params.coverPreset,
        visibility: 'public',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Also mark public profile role as artist
      await updateDoc(doc(db, 'users', params.ownerId, 'public', 'profile'), {
        role: 'artist',
        displayName: clampStr(params.name, 60),
        updatedAt: serverTimestamp(),
      });
    }
    return artistId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function publishTrack(params: {
  ownerId: string;
  artistId: string;
  artistName: string;
  title: string;
  album: string;
  genre: string;
  durationSec: number;
  bpm: number;
  musicalKey: string;
  mood: TrackMood;
  coverPreset: CoverPreset;
  linerNotes: string;
}): Promise<string> {
  const trackId = makeSafeId('trk');
  const path = `tracks/${trackId}`;
  try {
    await setDoc(doc(db, 'tracks', trackId), {
      ownerId: params.ownerId,
      artistId: sanitizeId(params.artistId),
      artistName: clampStr(params.artistName, 80),
      title: clampStr(params.title, 100),
      album: clampStr(params.album || 'Single', 100),
      genre: clampStr(params.genre, 40),
      durationSec: Math.max(30, Math.min(900, Math.round(params.durationSec))),
      bpm: Math.max(50, Math.min(200, Math.round(params.bpm))),
      musicalKey: clampStr(params.musicalKey || 'D Major', 20),
      mood: params.mood,
      coverPreset: params.coverPreset,
      linerNotes: clampStr(params.linerNotes, 400),
      playCount: 0,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return trackId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function incrementTrackPlayCount(trackId: string) {
  const safeId = sanitizeId(trackId);
  const path = `tracks/${safeId}`;
  try {
    await updateDoc(doc(db, 'tracks', safeId), {
      playCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking telemetry update for community tracks
  }
}
