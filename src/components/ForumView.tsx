import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  HelpCircle,
  Lightbulb,
  MapPin,
  MessageSquare,
  MessageSquarePlus,
  Pin,
  Search,
  Send,
  ThumbsUp,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatDateRu } from '../utils/issueStyles.ts';
import type { ForumPost, ForumTopicType } from '../types/qalafix.ts';

const ALMATY_FORUM_DISTRICTS = [
  'Весь Алматы',
  'Алмалинский',
  'Бостандыкский',
  'Медеуский',
  'Ауэзовский',
  'Жетысуский',
  'Алатауский',
  'Наурызбайский',
  'Турксибский',
];

const TOPIC_COLOR_TEXT: Record<ForumTopicType, string> = {
  complaint: 'text-rose-700',
  discussion: 'text-teal-700',
  proposal: 'text-amber-700',
  question: 'text-sky-700',
};

function renderTopicIcon(type: ForumTopicType, className = 'w-3.5 h-3.5') {
  switch (type) {
    case 'complaint':
      return <TriangleAlert className={className} />;
    case 'proposal':
      return <Lightbulb className={className} />;
    case 'question':
      return <HelpCircle className={className} />;
    case 'discussion':
    default:
      return <MessageSquare className={className} />;
  }
}

export const ForumView: React.FC = () => {
  const {
    t,
    user,
    issues,
    apiFetch,
    addToast,
    setAuthModalOpen,
    setSelectedIssueId,
  } = useApp();

  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [topicFilter, setTopicFilter] = useState<'all' | ForumTopicType>('all');
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'latest' | 'popular' | 'discussed'>('latest');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [selectedPostId, setSelectedPostId] = useState<number | null>(null);
  const [activePost, setActivePost] = useState<ForumPost | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [mobileShowDetail, setMobileShowDetail] = useState<boolean>(false);

  const [replyText, setReplyText] = useState<string>('');
  const [submittingReply, setSubmittingReply] = useState<boolean>(false);
  const [togglingLikeId, setTogglingLikeId] = useState<number | null>(null);

  // Create Topic Modal state
  const [createOpen, setCreateOpen] = useState<boolean>(false);
  const [newTopicType, setNewTopicType] = useState<ForumTopicType>('complaint');
  const [newDistrict, setNewDistrict] = useState<string>('Алмалинский');
  const [newRelatedIssueId, setNewRelatedIssueId] = useState<string>('');
  const [newTitle, setNewTitle] = useState<string>('');
  const [newContent, setNewContent] = useState<string>('');
  const [creatingPost, setCreatingPost] = useState<boolean>(false);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (topicFilter !== 'all') params.set('topic_type', topicFilter);
      if (districtFilter !== 'all') params.set('district', districtFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      params.set('sort', sortBy);

      const res = await apiFetch(`/api/forum?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const nextPosts: ForumPost[] = data.posts || [];
        setPosts(nextPosts);
        setSelectedPostId((prev) => {
          if (prev && nextPosts.some((p) => p.id === prev)) return prev;
          return nextPosts[0]?.id ?? null;
        });
      }
    } catch {
      addToast(t.common.errorGeneric, 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, topicFilter, districtFilter, searchQuery, sortBy, addToast, t.common.errorGeneric]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPosts();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchPosts]);

  const fetchPostDetail = useCallback(
    async (postId: number) => {
      setLoadingDetail(true);
      try {
        const res = await apiFetch(`/api/forum/${postId}`);
        if (res.ok) {
          const data = await res.json();
          setActivePost(data.post || null);
        } else {
          setActivePost(null);
        }
      } catch {
        setActivePost(null);
      } finally {
        setLoadingDetail(false);
      }
    },
    [apiFetch]
  );

  useEffect(() => {
    if (selectedPostId) {
      fetchPostDetail(selectedPostId);
    } else {
      setActivePost(null);
    }
  }, [selectedPostId, fetchPostDetail]);

  const forumTotals = useMemo(() => {
    return posts.reduce(
      (acc, p) => {
        acc.replies += p.replies_count;
        acc.supports += p.likes_count;
        return acc;
      },
      { threads: posts.length, replies: 0, supports: 0 }
    );
  }, [posts]);

  const handleOpenCreateModal = () => {
    if (!user) {
      addToast(t.forum.loginToParticipate, 'info');
      setAuthModalOpen(true);
      return;
    }
    setCreateOpen(true);
  };

  const handleToggleLike = async (postId: number, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!user) {
      addToast(t.forum.loginToParticipate, 'info');
      setAuthModalOpen(true);
      return;
    }
    setTogglingLikeId(postId);
    try {
      const res = await apiFetch(`/api/forum/${postId}/like`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t.common.errorGeneric, 'error');
        return;
      }
      const updated: ForumPost = data.post;
      setPosts((prev) =>
        prev.map((p) =>
          p.id === updated.id
            ? {
                ...p,
                likes_count: updated.likes_count,
                user_liked: updated.user_liked,
              }
            : p
        )
      );
      if (activePost?.id === updated.id) {
        setActivePost(updated);
      }
    } catch {
      addToast(t.common.errorGeneric, 'error');
    } finally {
      setTogglingLikeId(null);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePost) return;
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const text = replyText.trim();
    if (text.length < 2) return;

    setSubmittingReply(true);
    try {
      const res = await apiFetch(`/api/forum/${activePost.id}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: text }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t.common.errorGeneric, 'error');
        return;
      }
      const updated: ForumPost = data.post;
      setActivePost(updated);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === updated.id
            ? {
                ...p,
                replies_count: updated.replies_count,
                updated_at: updated.updated_at,
              }
            : p
        )
      );
      setReplyText('');
    } catch {
      addToast(t.common.errorGeneric, 'error');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    setCreatingPost(true);
    try {
      const res = await apiFetch('/api/forum', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newTitle.trim(),
          content: newContent.trim(),
          topic_type: newTopicType,
          district: newDistrict,
          related_issue_id: newRelatedIssueId ? Number(newRelatedIssueId) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t.common.errorGeneric, 'error');
        return;
      }

      const created: ForumPost = data.post;
      setCreateOpen(false);
      setNewTitle('');
      setNewContent('');
      setNewRelatedIssueId('');
      setTopicFilter('all');
      setDistrictFilter('all');
      setSearchQuery('');
      setSortBy('latest');

      setPosts((prev) => [created, ...prev]);
      setSelectedPostId(created.id);
      setActivePost(created);
      setMobileShowDetail(true);
    } catch {
      addToast(t.common.errorGeneric, 'error');
    } finally {
      setCreatingPost(false);
    }
  };

  const handleDeletePost = async (postId: number) => {
    try {
      const res = await apiFetch(`/api/forum/${postId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t.common.errorGeneric, 'error');
        return;
      }
      const remaining = posts.filter((p) => p.id !== postId);
      setPosts(remaining);
      const nextId = remaining[0]?.id ?? null;
      setSelectedPostId(nextId);
      setMobileShowDetail(false);
      addToast('Тема удалена', 'info');
    } catch {
      addToast(t.common.errorGeneric, 'error');
    }
  };

  const resetFilters = () => {
    setTopicFilter('all');
    setDistrictFilter('all');
    setSearchQuery('');
    setSortBy('latest');
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Page Header & Summary Metrics */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight text-balance">
            {t.forum.title}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">{t.forum.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-6 shrink-0">
          <div className="flex items-center gap-6 text-xs text-slate-500">
            <div>
              <div className="font-mono text-xl font-bold text-slate-950 tabular-nums">
                {forumTotals.threads}
              </div>
              <div>{t.forum.statsThreads}</div>
            </div>
            <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
            <div>
              <div className="font-mono text-xl font-bold text-slate-950 tabular-nums">
                {forumTotals.replies}
              </div>
              <div>{t.forum.statsReplies}</div>
            </div>
            <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
            <div>
              <div className="font-mono text-xl font-bold text-teal-700 tabular-nums">
                {forumTotals.supports}
              </div>
              <div>{t.forum.statsSupports}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>{t.forum.newTopicBtn}</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Topic Segmented Tabs */}
          <div
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl"
            role="tablist"
            aria-label={t.forum.fieldTopicType}
          >
            {(
              [
                { id: 'all', label: t.forum.allTopics },
                { id: 'complaint', label: t.forum.topics.complaint },
                { id: 'discussion', label: t.forum.topics.discussion },
                { id: 'proposal', label: t.forum.topics.proposal },
                { id: 'question', label: t.forum.topics.question },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={topicFilter === tab.id}
                onClick={() => setTopicFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  topicFilter === tab.id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* District & Sort */}
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              aria-label={t.forum.fieldDistrict}
              className="px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
            >
              <option value="all">{t.forum.allDistricts}</option>
              {ALMATY_FORUM_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  { id: 'latest', label: t.forum.sortLatest },
                  { id: 'popular', label: t.forum.sortPopular },
                  { id: 'discussed', label: t.forum.sortDiscussed },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSortBy(s.id)}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sortBy === s.id
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.forum.searchPlaceholder}
            className="w-full pl-10 pr-10 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-teal-600"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={t.common.close}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Split Forum Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Thread List */}
        <div
          className={`lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden ${
            mobileShowDetail ? 'hidden lg:block' : 'block'
          }`}
        >
          {loading ? (
            <div className="divide-y divide-slate-100">
              {[1, 2, 3, 4].map((k) => (
                <div key={k} className="p-5 space-y-2.5 animate-pulse">
                  <div className="h-3 w-40 bg-slate-200 rounded" />
                  <div className="h-4 w-5/6 bg-slate-200 rounded" />
                  <div className="h-3 w-full bg-slate-100 rounded" />
                </div>
              ))}
            </div>
          ) : posts.length === 0 ? (
            <div className="p-8 text-center space-y-4">
              <p className="text-sm text-slate-600">{t.forum.emptyList}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  {t.map.resetFilters}
                </button>
                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  {t.forum.newTopicBtn}
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[760px] overflow-y-auto">
              {posts.map((post) => {
                const isSelected = selectedPostId === post.id;
                return (
                  <div
                    key={post.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setSelectedPostId(post.id);
                      setMobileShowDetail(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedPostId(post.id);
                        setMobileShowDetail(true);
                      }
                    }}
                    className={`p-5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                    }`}
                  >
                    {/* Quiet inline metadata (Zero-pill discipline) */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mb-1.5">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          TOPIC_COLOR_TEXT[post.topic_type]
                        }`}
                      >
                        {renderTopicIcon(post.topic_type, 'w-3.5 h-3.5')}
                        <span>{t.forum.topics[post.topic_type]}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{post.district}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{formatDateRu(post.created_at)}</span>
                      {post.pinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                            <Pin className="w-3 h-3" />
                            {t.forum.pinnedLabel}
                          </span>
                        </>
                      )}
                    </div>

                    <h2 className="font-display text-sm sm:text-base font-bold text-slate-950 leading-snug">
                      {post.title}
                    </h2>
                    <p className="mt-1.5 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {post.content}
                    </p>

                    <div className="mt-3 flex items-center justify-between gap-3 text-xs text-slate-500">
                      <span className="truncate font-medium text-slate-700">
                        {post.author_name}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => handleToggleLike(post.id, e)}
                          disabled={togglingLikeId === post.id}
                          className={`inline-flex items-center gap-1 font-mono tabular-nums transition-colors cursor-pointer ${
                            post.user_liked
                              ? 'text-teal-700 font-semibold'
                              : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          <span>{post.likes_count}</span>
                        </button>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>{post.replies_count}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Thread Reader & Discussion Panel */}
        <div
          className={`lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden ${
            mobileShowDetail ? 'block' : 'hidden lg:block'
          }`}
        >
          {loadingDetail && !activePost ? (
            <div className="p-8 space-y-4 animate-pulse">
              <div className="h-4 w-48 bg-slate-200 rounded" />
              <div className="h-7 w-3/4 bg-slate-200 rounded" />
              <div className="h-24 w-full bg-slate-100 rounded" />
            </div>
          ) : !activePost ? (
            <div className="p-12 text-center text-sm text-slate-500">
              {t.forum.selectThreadHint}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {/* Post Header & Body */}
              <div className="p-6 sm:p-8 space-y-4">
                <div className="flex items-center justify-between gap-3 lg:hidden pb-2">
                  <button
                    type="button"
                    onClick={() => setMobileShowDetail(false)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>{t.forum.backToList}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        TOPIC_COLOR_TEXT[activePost.topic_type]
                      }`}
                    >
                      {renderTopicIcon(activePost.topic_type, 'w-3.5 h-3.5')}
                      <span>{t.forum.topics[activePost.topic_type]}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-700">{activePost.district}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activePost.author_name}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatDateRu(activePost.created_at)}</span>
                  </div>

                  {user &&
                    (user.id === activePost.user_id || user.role === 'admin') && (
                      <button
                        type="button"
                        onClick={() => handleDeletePost(activePost.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-800 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t.forum.deletePost}</span>
                      </button>
                    )}
                </div>

                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950 leading-snug text-balance">
                  {activePost.title}
                </h2>

                <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed whitespace-pre-line">
                  {activePost.content}
                </p>

                {/* Optional Linked Issue Reference */}
                {activePost.related_issue_id && activePost.related_issue_title && (
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-xs bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
                    <div className="flex items-center gap-2 text-slate-700 min-w-0">
                      <MapPin className="w-4 h-4 text-teal-600 shrink-0" />
                      <span className="text-slate-500 shrink-0">{t.forum.linkedIssue}:</span>
                      <span className="font-semibold text-slate-900 truncate">
                        {activePost.related_issue_title}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedIssueId(activePost.related_issue_id)}
                      className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{t.forum.openOnMap}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Support Action Row */}
                <div className="pt-2 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => handleToggleLike(activePost.id)}
                    disabled={togglingLikeId === activePost.id}
                    className={`px-4 py-2 text-xs font-semibold rounded-xl border transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                      activePost.user_liked
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>
                      {activePost.user_liked ? t.forum.supportedBtn : t.forum.supportBtn}
                    </span>
                    <span className="font-mono tabular-nums">({activePost.likes_count})</span>
                  </button>

                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {activePost.replies?.length ?? activePost.replies_count}{' '}
                    {t.forum.repliesCount}
                  </span>
                </div>
              </div>

              {/* Replies Thread */}
              <div className="p-6 sm:p-8 space-y-5 bg-slate-50/50">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  {t.forum.repliesTitle} ({activePost.replies?.length ?? 0})
                </h3>

                {!activePost.replies || activePost.replies.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">{t.forum.noReplies}</p>
                ) : (
                  <div className="divide-y divide-slate-200/70">
                    {activePost.replies.map((reply) => (
                      <div key={reply.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-slate-900">
                            {reply.author_name}
                          </span>
                          {reply.author_role === 'admin' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-teal-700">Модератор</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{formatDateRu(reply.created_at)}</span>
                        </div>
                        <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                          {reply.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Reply Composer */}
                <div className="pt-4 border-t border-slate-200">
                  {user ? (
                    <form onSubmit={handleSendReply} className="space-y-3">
                      <textarea
                        rows={3}
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={t.forum.replyPlaceholder}
                        maxLength={2000}
                        className="w-full px-4 py-3 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
                      />
                      <div className="flex items-center justify-end">
                        <button
                          type="submit"
                          disabled={submittingReply || replyText.trim().length < 2}
                          className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{t.forum.sendReply}</span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
                      <p className="text-xs text-slate-600">{t.forum.loginToParticipate}</p>
                      <button
                        type="button"
                        onClick={() => setAuthModalOpen(true)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {t.forum.loginBtn}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create New Topic Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forum-create-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <h2
                id="forum-create-title"
                className="font-display text-lg font-bold text-slate-950"
              >
                {t.forum.modalTitle}
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label={t.common.close}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePost} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  {t.forum.fieldTopicType}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      'complaint',
                      'discussion',
                      'proposal',
                      'question',
                    ] as ForumTopicType[]
                  ).map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setNewTopicType(tp)}
                      className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        newTopicType === tp
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {renderTopicIcon(tp, 'w-3.5 h-3.5')}
                      <span>{t.forum.topics[tp]}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    {t.forum.fieldDistrict}
                  </label>
                  <select
                    value={newDistrict}
                    onChange={(e) => setNewDistrict(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
                  >
                    {ALMATY_FORUM_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    {t.forum.fieldRelatedIssue}
                  </label>
                  <select
                    value={newRelatedIssueId}
                    onChange={(e) => setNewRelatedIssueId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
                  >
                    <option value="">{t.forum.noRelatedIssue}</option>
                    {issues.slice(0, 40).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.district}: {item.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  {t.forum.fieldTitle}
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={160}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={t.forum.titlePlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  {t.forum.fieldContent}
                </label>
                <textarea
                  required
                  rows={5}
                  minLength={10}
                  maxLength={4000}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder={t.forum.contentPlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={creatingPost}
                  className="px-5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {creatingPost ? t.forum.publishing : t.forum.publishBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
