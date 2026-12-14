import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import fs from 'fs';
import { doc, getDoc, setDoc, updateDoc, collection, getDocs, query, where, serverTimestamp, writeBatch, Timestamp } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

export async function runSecurityTests() {
  testEnv = await initializeTestEnvironment({
    projectId: 'thivify-security-test',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });

  const alice = testEnv.authenticatedContext('alice_uid', { email: 'alice@example.com', email_verified: true });
  const bob = testEnv.authenticatedContext('bob_uid', { email: 'bob@example.com', email_verified: true });
  const unverified = testEnv.authenticatedContext('unv_uid', { email: 'unv@example.com', email_verified: false });

  // 1. Shadow field injection on Track
  await assertFails(setDoc(doc(alice.firestore(), 'tracks', 't1'), {
    ownerId: 'alice_uid', artistId: 'a1', artistName: 'Alice', title: 'Song',
    genre: 'Indie', durationSec: 180, bpm: 110, mood: 'warm', coverPreset: 'amber',
    playCount: 0, visibility: 'public', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    isFeatured: true,
  }));

  // 2. Identity spoofing on Tip
  await assertFails(setDoc(doc(alice.firestore(), 'tips', 'tip1'), {
    senderId: 'bob_uid', senderName: 'Bob', artistId: 'a1', artistName: 'Alice',
    amountCents: 500, visibility: 'public', createdAt: serverTimestamp(),
  }));

  // 3. Negative tip amount
  await assertFails(setDoc(doc(alice.firestore(), 'tips', 'tip2'), {
    senderId: 'alice_uid', senderName: 'Alice', artistId: 'a1', artistName: 'Alice',
    amountCents: -500, visibility: 'public', createdAt: serverTimestamp(),
  }));

  // 4. PII Read Leak
  await assertSucceeds(setDoc(doc(alice.firestore(), 'users', 'alice_uid', 'private', 'info'), {
    uid: 'alice_uid', email: 'alice@example.com', updatedAt: serverTimestamp(),
  }));
  await assertFails(getDoc(doc(bob.firestore(), 'users', 'alice_uid', 'private', 'info')));

  // 5. Unverified email write
  await assertFails(setDoc(doc(unverified.firestore(), 'artists', 'a_unv'), {
    ownerId: 'unv_uid', name: 'Unverified', genre: 'Indie', bio: 'Hi',
    coverPreset: 'amber', visibility: 'public', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));

  // 6. Path ID poisoning
  await assertFails(setDoc(doc(alice.firestore(), 'tracks', 'x'.repeat(150)), {
    ownerId: 'alice_uid', artistId: 'a1', artistName: 'Alice', title: 'Song',
    genre: 'Indie', durationSec: 180, bpm: 110, mood: 'warm', coverPreset: 'amber',
    playCount: 0, visibility: 'public', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));

  // 7. Timestamp forgery
  await assertFails(setDoc(doc(alice.firestore(), 'forumThreads', 'th_bad'), {
    authorId: 'alice_uid', authorName: 'Alice', authorRole: 'listener',
    category: 'Track Feedback', title: 'Test Thread', body: 'Hello world',
    replyCount: 0, voteCount: 0, visibility: 'public',
    createdAt: Timestamp.fromMillis(1577836800000), updatedAt: serverTimestamp(),
  }));

  // 8. Immutable ownerId tampering
  await assertSucceeds(setDoc(doc(alice.firestore(), 'artists', 'a_alice'), {
    ownerId: 'alice_uid', name: 'Alice', genre: 'Indie', bio: 'Bio',
    coverPreset: 'amber', visibility: 'public', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(doc(alice.firestore(), 'artists', 'a_alice'), {
    ownerId: 'bob_uid', updatedAt: serverTimestamp(),
  }));

  // 9. Unbounded playlist array (>50)
  await assertFails(setDoc(doc(alice.firestore(), 'playlists', 'pl1'), {
    ownerId: 'alice_uid', name: 'Too Big',
    trackIds: Array.from({ length: 51 }, (_, i) => `t_${i}`),
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));

  // 10. Fake vote count manipulation without vote doc
  await assertSucceeds(setDoc(doc(alice.firestore(), 'forumThreads', 'th_valid'), {
    authorId: 'alice_uid', authorName: 'Alice', authorRole: 'listener',
    category: 'Track Feedback', title: 'Valid Thread', body: 'Testing atomicity',
    replyCount: 0, voteCount: 0, visibility: 'public',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(doc(bob.firestore(), 'forumThreads', 'th_valid'), {
    voteCount: 1, updatedAt: serverTimestamp(),
  }));

  // 11. Orphan forum reply
  await assertFails(setDoc(doc(bob.firestore(), 'forumThreads', 'missing_thread', 'replies', 'r1'), {
    threadId: 'missing_thread', authorId: 'bob_uid', authorName: 'Bob',
    authorRole: 'listener', body: 'Orphan reply', createdAt: serverTimestamp(),
  }));

  // 12. Blanket playlist scraping
  await assertFails(getDocs(query(collection(bob.firestore(), 'playlists'))));
  await assertSucceeds(getDocs(query(collection(bob.firestore(), 'playlists'), where('ownerId', '==', 'bob_uid'))));

  // Valid atomic vote batch succeeds
  const batch = writeBatch(bob.firestore());
  batch.set(doc(bob.firestore(), 'forumThreads', 'th_valid', 'votes', 'bob_uid'), {
    threadId: 'th_valid', userId: 'bob_uid', createdAt: serverTimestamp(),
  });
  batch.update(doc(bob.firestore(), 'forumThreads', 'th_valid'), {
    voteCount: 1, updatedAt: serverTimestamp(),
  });
  await assertSucceeds(batch.commit());

  await testEnv.cleanup();
}
