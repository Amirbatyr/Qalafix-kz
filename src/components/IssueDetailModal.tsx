import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  CopyPlus,
  MapPin,
  MessageSquarePlus,
  Send,
  ThumbsUp,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { IssueRecord } from '../types/qalafix.ts';
import {
  formatDateRu,
  PRIORITY_TEXT_COLOR,
  STATUS_DOT_COLOR,
  STATUS_TEXT_COLOR,
  TIMELINE_ORDER,
} from '../utils/issueStyles.ts';

export const IssueDetailModal: React.FC = () => {
  const {
    t,
    lang,
    user,
    selectedIssueId,
    setSelectedIssueId,
    setAuthModalOpen,
    setReportPrefill,
    setReportModalOpen,
    refreshIssues,
    apiFetch,
    addToast,
  } = useApp();

  const [issue, setIssue] = useState<IssueRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [showAddInfo, setShowAddInfo] = useState(false);
  const [infoNote, setInfoNote] = useState('');
  const [infoFile, setInfoFile] = useState<File | null>(null);
  const [infoError, setInfoError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchDetail = async (id: number) => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/issues/${id}`);
      if (res.ok) {
        const data = await res.json();
        setIssue(data.issue);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedIssueId) {
      fetchDetail(selectedIssueId);
    } else {
      setIssue(null);
      setShowAddInfo(false);
    }
  }, [selectedIssueId]);

  if (!selectedIssueId) return null;

  const requireLoginOrRun = (fn: () => Promise<void>) => {
    if (!user) {
      addToast(t.issue.loginToInteract, 'info');
      setAuthModalOpen(true);
      return;
    }
    fn();
  };

  const handleConfirm = () =>
    requireLoginOrRun(async () => {
      const res = await apiFetch(`/api/issues/${selectedIssueId}/confirm`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        setIssue(data.issue);
        refreshIssues();
      }
    });

  const handleSubscribe = () =>
    requireLoginOrRun(async () => {
      const res = await apiFetch(`/api/issues/${selectedIssueId}/subscribe`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        setIssue(data.issue);
        addToast(
          data.issue.user_subscribed ? t.issue.subscribedBtn : t.issue.subscribeBtn,
          'success'
        );
      }
    });

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (commentText.trim().length < 2) return;
    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/issues/${selectedIssueId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: commentText.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        setIssue(data.issue);
        setCommentText('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddInfoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    setInfoError('');
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append('note', infoNote.trim());
      form.append('lang', lang);
      if (infoFile) form.append('photo', infoFile);
      const res = await apiFetch(`/api/issues/${selectedIssueId}/info`, {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (res.ok) {
        setIssue(data.issue);
        setInfoNote('');
        setInfoFile(null);
        setShowAddInfo(false);
        addToast(t.issue.saveInfo, 'success');
      } else {
        const msg = data.error || data.message || t.common.errorGeneric;
        setInfoError(msg);
        addToast(msg, 'error');
      }
    } catch {
      setInfoError(t.common.errorGeneric);
      addToast(t.common.errorGeneric, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportSimilar = () => {
    if (!issue) return;
    setSelectedIssueId(null);
    setReportPrefill({
      lat: issue.latitude,
      lng: issue.longitude,
      category: issue.category,
      address: issue.address,
    });
    setReportModalOpen(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Top Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-mono font-semibold text-slate-700">
              #{selectedIssueId}
            </span>
            {issue && (
              <>
                <span aria-hidden="true">·</span>
                <span>{t.categories[issue.category]}</span>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold ${STATUS_TEXT_COLOR[issue.status]}`}>
                  {t.statuses[issue.status]}
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSelectedIssueId(null)}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-6">
          {loading || !issue ? (
            <div className="py-12 text-center text-sm text-slate-500">
              {t.common.loading}
            </div>
          ) : (
            <>
              {/* Explicit Demo Warning */}
              {issue.demo_flag && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-900 space-y-0.5">
                    <div className="font-bold">{t.issue.demoWarningTitle}</div>
                    <p>{t.issue.demoWarningDesc}</p>
                  </div>
                </div>
              )}

              {/* Title + Main Info */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 space-y-3">
                  <div className="aspect-[4/3] rounded-xl bg-slate-100 border border-slate-200 overflow-hidden">
                    {issue.images[0] ? (
                      <img
                        src={issue.images[0].image_url}
                        alt={issue.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                        {issue.address}
                      </div>
                    )}
                  </div>

                  {issue.images.length > 1 && (
                    <div className="grid grid-cols-4 gap-2">
                      {issue.images.map((img) => (
                        <div
                          key={img.id}
                          className="aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-50"
                        >
                          <img
                            src={img.image_url}
                            alt={issue.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-6 space-y-4">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 leading-snug">
                    {issue.title}
                  </h2>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {issue.description}
                  </p>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">{t.issue.address}</span>
                      <span className="font-medium text-slate-900 text-right">
                        {issue.city}, {issue.district}, {issue.address}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">{t.issue.coordinates}</span>
                      <span className="font-mono text-slate-900 tabular-nums">
                        {issue.latitude.toFixed(5)}, {issue.longitude.toFixed(5)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">{t.issue.createdAt}</span>
                      <span className="font-mono text-slate-900">
                        {formatDateRu(issue.created_at)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">{t.issue.priority}</span>
                      <span className={`font-semibold ${PRIORITY_TEXT_COLOR[issue.priority]}`}>
                        {t.priorities[issue.priority]}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">{t.issue.confirmations}</span>
                      <span className="font-mono font-bold text-slate-950 tabular-nums">
                        {issue.confirmations_count}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">{t.issue.sourceType}</span>
                      <span className="text-slate-800 font-medium">
                        {issue.source_type === 'demo'
                          ? t.issue.sourceDemo
                          : issue.source_type === 'citizen_photo'
                          ? t.issue.sourcePhoto
                          : t.issue.sourceMap}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleConfirm}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-xl border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    issue.user_confirmed
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span>
                    {issue.user_confirmed ? t.issue.confirmedBtn : t.issue.confirmBtn} (
                    {issue.confirmations_count})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    user ? setShowAddInfo((v) => !v) : setAuthModalOpen(true)
                  }
                  className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5 text-teal-600" />
                  <span>{t.issue.addInfoBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSubscribe}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-xl border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    issue.user_subscribed
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>
                    {issue.user_subscribed ? t.issue.subscribedBtn : t.issue.subscribeBtn}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleReportSimilar}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CopyPlus className="w-3.5 h-3.5 text-amber-600" />
                  <span>{t.issue.reportSimilarBtn}</span>
                </button>
              </div>

              {/* Add Info Inline Form */}
              {showAddInfo && (
                <form
                  onSubmit={handleAddInfoSubmit}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                >
                  <textarea
                    rows={2}
                    value={infoNote}
                    onChange={(e) => setInfoNote(e.target.value)}
                    placeholder={t.issue.addInfoPlaceholder}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        setInfoFile(e.target.files?.[0] || null);
                        setInfoError('');
                      }}
                      className="text-xs text-slate-600"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl cursor-pointer disabled:opacity-50"
                    >
                      {submitting ? t.common.loading : t.issue.saveInfo}
                    </button>
                  </div>
                  {infoError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                      {infoError}
                    </div>
                  )}
                </form>
              )}

              {/* 5-Stage Visual Timeline */}
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {t.issue.timelineTitle}
                  </h3>
                  {issue.demo_flag && (
                    <span className="text-[11px] font-medium text-amber-700">
                      {t.common.demoTag}
                    </span>
                  )}
                </div>

                {/* Progress Stepper */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {TIMELINE_ORDER.map((step, idx) => {
                    const historyMatch = issue.history?.find(
                      (h) => h.new_status === step
                    );
                    const activeIdx = TIMELINE_ORDER.indexOf(issue.status);
                    const reached =
                      Boolean(historyMatch) ||
                      (activeIdx >= 0 && idx <= activeIdx);

                    return (
                      <div
                        key={step}
                        className={`p-3 rounded-xl border text-xs space-y-1 ${
                          reached
                            ? 'bg-teal-50/70 border-teal-200'
                            : 'bg-slate-50 border-slate-200 opacity-65'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-slate-700">
                            0{idx + 1}
                          </span>
                          {reached ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                          ) : (
                            <span
                              className={`w-2 h-2 rounded-full ${STATUS_DOT_COLOR[step]}`}
                            />
                          )}
                        </div>
                        <div className="font-semibold text-slate-900">
                          {t.statuses[step]}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {historyMatch ? formatDateRu(historyMatch.created_at) : '—'}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Detailed History Log */}
                {issue.history && issue.history.length > 0 && (
                  <div className="space-y-2">
                    {issue.history.map((h) => (
                      <div
                        key={h.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              STATUS_DOT_COLOR[h.new_status]
                            }`}
                          />
                          <span className="font-semibold text-slate-900">
                            {t.statuses[h.new_status]}
                          </span>
                          <span className="text-slate-600">— {h.comment}</span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0">
                          {formatDateRu(h.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Comments Section */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <h3 className="font-display text-base font-bold text-slate-900">
                  {t.issue.commentsTitle}
                </h3>

                {(!issue.comments || issue.comments.length === 0) ? (
                  <p className="text-xs text-slate-500">{t.issue.noComments}</p>
                ) : (
                  <div className="space-y-2">
                    {issue.comments.map((c) => (
                      <div
                        key={c.id}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between text-slate-500">
                          <span className="font-semibold text-slate-900">
                            {c.author_name}
                            {c.author_role === 'admin' ? ' · Admin' : ''}
                          </span>
                          <span className="font-mono">{formatDateRu(c.created_at)}</span>
                        </div>
                        <p className="text-slate-700">{c.text}</p>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleCommentSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder={
                      user ? t.issue.commentPlaceholder : t.issue.loginToInteract
                    }
                    className="flex-1 px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{t.issue.sendComment}</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
