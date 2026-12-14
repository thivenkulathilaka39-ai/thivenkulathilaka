import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  MessageSquare,
  Play,
  Plus,
  Send,
  X,
} from 'lucide-react';
import { CURATED_REPLIES } from '../data/catalog';
import {
  addThreadReply,
  checkUserVotedThread,
  createForumThread,
  fetchThreadReplies,
  toggleThreadVote,
} from '../firebase';
import { ForumCategory, ForumReply, ForumThread, Track } from '../types/thivify';

interface ForumsViewProps {
  threads: ForumThread[];
  tracks: Track[];
  searchQuery: string;
  currentUserUid: string | null;
  currentUserName: string;
  currentUserRole: 'listener' | 'artist';
  onSignIn: () => void;
  onPlayTrack: (track: Track) => void;
}

const CATEGORIES: ('All' | ForumCategory)[] = [
  'All',
  'Track Feedback',
  'Production & Gear',
  'Artist Q&A',
  'Collaborations',
  'Listening Parties',
];

function formatRelativeDate(ms: number): string {
  const diffMin = Math.max(1, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export const ForumsView: React.FC<ForumsViewProps> = ({
  threads,
  tracks,
  searchQuery,
  currentUserUid,
  currentUserName,
  currentUserRole,
  onSignIn,
  onPlayTrack,
}) => {
  const [category, setCategory] = useState<'All' | ForumCategory>('All');
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [showComposer, setShowComposer] = useState(false);

  // Composer state
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<ForumCategory>('Track Feedback');
  const [newBody, setNewBody] = useState('');
  const [linkedTrackId, setLinkedTrackId] = useState('');
  const [posting, setPosting] = useState(false);
  const [composerError, setComposerError] = useState('');

  // Thread detail state
  const [replies, setReplies] = useState<ForumReply[]>([]);
  const [loadingReplies, setLoadingReplies] = useState(false);
  const [replyBody, setReplyBody] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [votedIds, setVotedIds] = useState<Record<string, boolean>>({});
  const [curatedVoteOffsets, setCuratedVoteOffsets] = useState<Record<string, number>>({});
  const [curatedReplyMap, setCuratedReplyMap] = useState<Record<string, ForumReply[]>>({});

  const selectedThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) || null,
    [threads, selectedThreadId]
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return threads.filter((t) => {
      const catOk = category === 'All' || t.category === category;
      const qOk =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.body.toLowerCase().includes(q) ||
        t.authorName.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [threads, category, searchQuery]);

  useEffect(() => {
    if (!selectedThread) return;
    if (selectedThread.isCurated) {
      const seed = CURATED_REPLIES[selectedThread.id] || [];
      const extra = curatedReplyMap[selectedThread.id] || [];
      setReplies([...seed, ...extra]);
      return;
    }

    let cancelled = false;
    setLoadingReplies(true);
    fetchThreadReplies(selectedThread.id)
      .then((list) => {
        if (!cancelled) setReplies(list);
      })
      .catch(() => {
        if (!cancelled) setReplies([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingReplies(false);
      });

    if (currentUserUid) {
      checkUserVotedThread(selectedThread.id, currentUserUid)
        .then((hasVoted) => {
          if (!cancelled) {
            setVotedIds((prev) => ({ ...prev, [selectedThread.id]: hasVoted }));
          }
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [selectedThread, currentUserUid, curatedReplyMap]);

  async function handleCreateThread(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUserUid) {
      onSignIn();
      return;
    }
    if (newTitle.trim().length < 3 || newBody.trim().length < 5) {
      setComposerError('Please enter a title (3+ chars) and message (5+ chars).');
      return;
    }
    setComposerError('');
    setPosting(true);
    try {
      const linked = tracks.find((t) => t.id === linkedTrackId);
      const id = await createForumThread({
        authorId: currentUserUid,
        authorName: currentUserName,
        authorRole: currentUserRole,
        category: newCategory,
        title: newTitle.trim(),
        body: newBody.trim(),
        linkedTrackId: linked?.id,
        linkedTrackTitle: linked?.title,
      });
      setNewTitle('');
      setNewBody('');
      setLinkedTrackId('');
      setShowComposer(false);
      setSelectedThreadId(id);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to post thread.');
    } finally {
      setPosting(false);
    }
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedThread) return;
    if (!currentUserUid) {
      onSignIn();
      return;
    }
    if (!replyBody.trim()) return;

    if (selectedThread.isCurated) {
      const newReply: ForumReply = {
        id: `local_reply_${Date.now()}`,
        threadId: selectedThread.id,
        authorId: currentUserUid,
        authorName: currentUserName,
        authorRole: currentUserRole,
        body: replyBody.trim(),
        createdAtMs: Date.now(),
      };
      setCuratedReplyMap((prev) => ({
        ...prev,
        [selectedThread.id]: [...(prev[selectedThread.id] || []), newReply],
      }));
      setReplyBody('');
      return;
    }

    setSendingReply(true);
    try {
      await addThreadReply({
        threadId: selectedThread.id,
        authorId: currentUserUid,
        authorName: currentUserName,
        authorRole: currentUserRole,
        body: replyBody.trim(),
      });
      setReplyBody('');
      const refreshed = await fetchThreadReplies(selectedThread.id);
      setReplies(refreshed);
    } finally {
      setSendingReply(false);
    }
  }

  async function handleToggleVote(thread: ForumThread) {
    if (!currentUserUid) {
      onSignIn();
      return;
    }
    const already = !!votedIds[thread.id];
    setVotedIds((prev) => ({ ...prev, [thread.id]: !already }));

    if (thread.isCurated) {
      setCuratedVoteOffsets((prev) => ({
        ...prev,
        [thread.id]: (prev[thread.id] || 0) + (already ? -1 : 1),
      }));
      return;
    }

    try {
      await toggleThreadVote(thread.id, currentUserUid, already);
    } catch {
      setVotedIds((prev) => ({ ...prev, [thread.id]: already }));
    }
  }

  if (selectedThread) {
    const linkedTrack = tracks.find((t) => t.id === selectedThread.linkedTrackId);
    const voteCount = selectedThread.voteCount + (curatedVoteOffsets[selectedThread.id] || 0);
    const hasVoted = !!votedIds[selectedThread.id];

    return (
      <div className="space-y-6 max-w-3xl">
        <button
          type="button"
          onClick={() => setSelectedThreadId(null)}
          className="inline-flex items-center gap-2 text-sm text-[#A89C92] hover:text-[#F5EFE8] min-h-[40px] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>All discussions</span>
        </button>

        <article className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#A89C92]">
            <span className="text-[#FFC06B] font-medium">{selectedThread.category}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#F5EFE8] font-medium">{selectedThread.authorName}</span>
            <span>({selectedThread.authorRole === 'artist' ? 'Artist' : 'Fan'})</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatRelativeDate(selectedThread.createdAtMs)}
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-bold text-[#F5EFE8] leading-snug">
            {selectedThread.title}
          </h1>

          <p className="text-sm sm:text-base text-[#DED5CC] leading-relaxed whitespace-pre-line">
            {selectedThread.body}
          </p>

          {linkedTrack && (
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#11100F] border border-white/[0.08]">
              <div className="min-w-0">
                <div className="text-xs text-[#A89C92]">Referenced track</div>
                <div className="text-sm font-semibold text-[#F5EFE8] truncate">
                  {linkedTrack.title} — {linkedTrack.artistName}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onPlayTrack(linkedTrack)}
                className="px-3.5 py-2 rounded-lg bg-[#FF8A36] text-[#17110D] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-4 pt-2 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={() => handleToggleVote(selectedThread)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition-colors ${
                hasVoted
                  ? 'bg-[#FF8A36]/20 border-[#FF8A36]/40 text-[#FFC06B]'
                  : 'bg-[#231F1D] border-white/10 text-[#A89C92] hover:text-[#F5EFE8]'
              }`}
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">{voteCount}</span>
            </button>
            <span className="inline-flex items-center gap-1.5 text-xs text-[#A89C92] font-mono tabular-nums">
              <MessageSquare className="w-3.5 h-3.5" />
              {replies.length} replies
            </span>
          </div>
        </article>

        {/* Replies */}
        <section className="space-y-4">
          <h2 className="text-base font-bold text-[#F5EFE8]">Replies</h2>

          <form onSubmit={handleSendReply} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              maxLength={1000}
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              placeholder={
                currentUserUid
                  ? 'Share your thoughts, mix notes, or reply...'
                  : 'Sign in with Google to join the conversation...'
              }
              className="flex-1 bg-[#1A1816] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-[#F5EFE8] placeholder:text-[#786D65] focus:outline-none focus:border-[#FF8A36]"
            />
            {currentUserUid ? (
              <button
                type="submit"
                disabled={sendingReply || !replyBody.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#FF8A36] text-[#17110D] text-sm font-semibold hover:bg-[#ff9c54] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{sendingReply ? 'Posting...' : 'Reply'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2.5 rounded-xl bg-[#FF8A36] text-[#17110D] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in to Reply
              </button>
            )}
          </form>

          {loadingReplies ? (
            <p className="text-xs text-[#A89C92]">Loading replies...</p>
          ) : replies.length === 0 ? (
            <p className="text-sm text-[#A89C92] py-4">No replies yet. Start the discussion.</p>
          ) : (
            <div className="divide-y divide-white/[0.06] bg-[#1A1816] border border-white/[0.08] rounded-2xl px-5">
              {replies.map((reply) => (
                <div key={reply.id} className="py-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-[#A89C92]">
                    <span className="font-semibold text-[#F5EFE8]">{reply.authorName}</span>
                    <span>({reply.authorRole === 'artist' ? 'Artist' : 'Fan'})</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatRelativeDate(reply.createdAtMs)}
                    </span>
                  </div>
                  <p className="text-sm text-[#DED5CC] leading-relaxed">{reply.body}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F5EFE8] tracking-tight">
            Community Forums
          </h1>
          <p className="text-sm text-[#A89C92] mt-1">
            Connect directly with independent artists, trade mix feedback, and plan listening sessions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (currentUserUid ? setShowComposer(true) : onSignIn())}
          className="px-4 py-2.5 rounded-xl bg-[#FF8A36] text-[#17110D] text-sm font-semibold hover:bg-[#ff9c54] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Discussion</span>
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Forum categories">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
              category === cat
                ? 'bg-[#28211D] text-[#FFC06B] border-[#FF8A36]/40'
                : 'bg-[#1A1816] text-[#A89C92] border-white/[0.07] hover:text-[#F5EFE8]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Thread List */}
      {filteredThreads.length === 0 ? (
        <div className="bg-[#1A1816] border border-white/[0.08] rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-[#F5EFE8]">No threads match this filter</p>
          <p className="text-xs text-[#A89C92]">Start a new topic to kick off the conversation.</p>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06] bg-[#1A1816] border border-white/[0.08] rounded-2xl">
          {filteredThreads.map((thread) => {
            const linked = tracks.find((t) => t.id === thread.linkedTrackId);
            const displayVotes = thread.voteCount + (curatedVoteOffsets[thread.id] || 0);
            const extraReplies = thread.isCurated ? (curatedReplyMap[thread.id] || []).length : 0;
            const hasVoted = !!votedIds[thread.id];

            return (
              <div
                key={thread.id}
                className="p-5 flex items-start gap-4 hover:bg-white/[0.02] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => handleToggleVote(thread)}
                  aria-label={`Upvote ${thread.title}`}
                  className={`flex flex-col items-center justify-center min-w-[44px] py-2 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                    hasVoted
                      ? 'bg-[#FF8A36]/20 border-[#FF8A36]/40 text-[#FFC06B]'
                      : 'bg-[#11100F] border-white/10 text-[#A89C92] hover:text-[#F5EFE8]'
                  }`}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span className="font-mono text-xs font-semibold tabular-nums mt-0.5">
                    {displayVotes}
                  </span>
                </button>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#A89C92]">
                    <span className="text-[#FFC06B] font-medium">{thread.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#F5EFE8]">{thread.authorName}</span>
                    <span>({thread.authorRole === 'artist' ? 'Artist' : 'Fan'})</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatRelativeDate(thread.createdAtMs)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedThreadId(thread.id)}
                    className="block text-left text-base font-bold text-[#F5EFE8] hover:text-[#FFC06B] transition-colors cursor-pointer"
                  >
                    {thread.title}
                  </button>

                  <p className="text-sm text-[#A89C92] line-clamp-2 leading-relaxed">
                    {thread.body}
                  </p>

                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#A89C92]">
                    <button
                      type="button"
                      onClick={() => setSelectedThreadId(thread.id)}
                      className="inline-flex items-center gap-1.5 hover:text-[#F5EFE8] font-mono tabular-nums cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{thread.replyCount + extraReplies} replies</span>
                    </button>

                    {linked && (
                      <button
                        type="button"
                        onClick={() => onPlayTrack(linked)}
                        className="inline-flex items-center gap-1.5 text-[#FFC06B] hover:underline cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Play {linked.title}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Thread Composer Modal */}
      {showComposer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-thread-title"
        >
          <div className="w-full max-w-lg bg-[#1A1816] border border-white/10 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="new-thread-title" className="text-lg font-bold text-[#F5EFE8]">
                Start a Community Discussion
              </h2>
              <button
                type="button"
                onClick={() => setShowComposer(false)}
                aria-label="Close composer"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#A89C92] hover:text-[#F5EFE8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateThread} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#A89C92]">Topic Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as ForumCategory)}
                  className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36]"
                >
                  {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="thread-title" className="block text-xs font-medium text-[#A89C92]">
                  Headline
                </label>
                <input
                  id="thread-title"
                  type="text"
                  maxLength={140}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ask a question, share a mix note, or invite collaborators..."
                  className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F5EFE8] placeholder:text-[#786D65] focus:outline-none focus:border-[#FF8A36]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="thread-track" className="block text-xs font-medium text-[#A89C92]">
                  Link a Track (optional)
                </label>
                <select
                  id="thread-track"
                  value={linkedTrackId}
                  onChange={(e) => setLinkedTrackId(e.target.value)}
                  className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F5EFE8] focus:outline-none focus:border-[#FF8A36]"
                >
                  <option value="">None</option>
                  {tracks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} — {t.artistName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="thread-body" className="block text-xs font-medium text-[#A89C92]">
                  Details
                </label>
                <textarea
                  id="thread-body"
                  rows={5}
                  maxLength={2000}
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  placeholder="Write your post..."
                  className="w-full bg-[#11100F] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-[#F5EFE8] placeholder:text-[#786D65] focus:outline-none focus:border-[#FF8A36] resize-none"
                />
              </div>

              {composerError && (
                <p className="text-xs text-[#FF6B7A]" role="alert">
                  {composerError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowComposer(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#231F1D] text-sm text-[#F5EFE8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={posting}
                  className="px-5 py-2.5 rounded-xl bg-[#FF8A36] text-[#17110D] text-sm font-semibold hover:bg-[#ff9c54] disabled:opacity-50 cursor-pointer"
                >
                  {posting ? 'Publishing...' : 'Publish Thread'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
