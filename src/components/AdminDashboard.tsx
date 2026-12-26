import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Edit3,
  Link2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  buildMailtoHref,
  buildReceiptCode,
  DEFAULT_FORMS,
  escapeCsvCell,
  formatDateTime,
  getShareUrl,
  isValidEmail,
  KIND_META,
  sanitizeFormId,
  STATUS_META,
} from '../lib/defaults';
import { getReadableFirestoreMessage } from '../lib/firebase';
import {
  deleteStudioForm,
  deleteSubmission,
  fetchAllFormsAdmin,
  fetchAllSubmissionsAdmin,
  saveStudioForm,
  toggleStudioFormOpen,
  updateSubmissionStatus,
} from '../lib/firestoreService';
import {
  FORM_LIMITS,
  type CustomFieldDefinition,
  type FormKind,
  type StudioForm,
  type StudioFormInput,
  type StudioSubmission,
  type SubmissionStatus,
} from '../types/forms';
import { copyTextSafely } from './FormDirectoryView';
import { QuestionBuilder } from './QuestionBuilder';
import { ResponseAnalytics } from './ResponseAnalytics';

interface AdminDashboardProps {
  onFormsMutated: () => Promise<void>;
}

type AdminTab = 'forms' | 'inbox' | 'analytics';

const EMPTY_FORM_INPUT: StudioFormInput = {
  id: '',
  title: '',
  kind: 'present',
  description: '',
  deadlineText: '',
  bodyLabel: '応募メッセージ・コメント',
  bodyPlaceholder: '企画への参加コメントやご希望内容をご記入ください',
  askKeyword: false,
  keywordLabel: '合言葉',
  askAddress: false,
  requireEmail: false,
  isOpen: true,
  sortOrder: 100,
};

const ALL_STATUSES: SubmissionStatus[] = ['new', 'read', 'replied', 'archived'];

export function AdminDashboard({ onFormsMutated }: AdminDashboardProps) {
  const { user, isAdmin } = useAuth();
  const [tab, setTab] = useState<AdminTab>('inbox');

  // Forms state
  const [forms, setForms] = useState<StudioForm[]>([]);
  const [formsLoading, setFormsLoading] = useState(false);
  const [formsError, setFormsError] = useState<string | null>(null);
  const [editingFormId, setEditingFormId] = useState<string | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [formDraft, setFormDraft] = useState<StudioFormInput>(EMPTY_FORM_INPUT);
  const [customFieldsDraft, setCustomFieldsDraft] = useState<CustomFieldDefinition[]>([]);
  const [formSyncNotice, setFormSyncNotice] = useState<string | null>(null);
  const [formSaveError, setFormSaveError] = useState<string | null>(null);
  const [isSavingForm, setIsSavingForm] = useState(false);
  const [confirmDeleteFormId, setConfirmDeleteFormId] = useState<string | null>(null);
  const [copiedFormId, setCopiedFormId] = useState<string | null>(null);

  // Submissions state
  const [submissions, setSubmissions] = useState<StudioSubmission[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<'all' | FormKind>('all');
  const [formFilter, setFormFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SubmissionStatus>('all');
  const [searchText, setSearchText] = useState('');
  const [confirmDeleteSubId, setConfirmDeleteSubId] = useState<string | null>(null);
  const [updatingSubId, setUpdatingSubId] = useState<string | null>(null);

  const loadForms = useCallback(async () => {
    setFormsLoading(true);
    setFormsError(null);
    try {
      const list = await fetchAllFormsAdmin();
      setForms(list);
    } catch (err) {
      setFormsError(getReadableFirestoreMessage(err));
    } finally {
      setFormsLoading(false);
    }
  }, []);

  const loadSubmissions = useCallback(async () => {
    setInboxLoading(true);
    setInboxError(null);
    try {
      const list = await fetchAllSubmissionsAdmin();
      setSubmissions(list);
    } catch (err) {
      setInboxError(getReadableFirestoreMessage(err));
    } finally {
      setInboxLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void loadForms();
    void loadSubmissions();
  }, [isAdmin, loadForms, loadSubmissions]);

  const formsById = useMemo(() => {
    const map = new Map<string, StudioForm>();
    for (const def of DEFAULT_FORMS) map.set(def.id, def);
    for (const f of forms) map.set(f.id, f);
    return map;
  }, [forms]);

  const uniqueFormOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const def of DEFAULT_FORMS) seen.set(def.id, def.title);
    for (const f of forms) seen.set(f.id, f.title);
    for (const s of submissions) {
      if (!seen.has(s.formId)) seen.set(s.formId, s.formId);
    }
    return Array.from(seen.entries());
  }, [forms, submissions]);

  const filteredSubmissions = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return submissions.filter((sub) => {
      if (kindFilter !== 'all' && sub.kind !== kindFilter) return false;
      if (formFilter !== 'all' && sub.formId !== formFilter) return false;
      if (statusFilter !== 'all' && sub.status !== statusFilter) return false;
      if (q) {
        const haystack = [
          sub.name,
          sub.email,
          sub.subject,
          sub.body,
          sub.keyword,
          sub.csmIdCode,
          buildReceiptCode(sub.id),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [submissions, kindFilter, formFilter, statusFilter, searchText]);

  const stats = useMemo(() => {
    const newCount = submissions.filter((s) => s.status === 'new').length;
    const openFormsCount = forms.filter((f) => f.isOpen).length;
    return {
      totalSubmissions: submissions.length,
      newCount,
      openFormsCount,
      dbFormsCount: forms.length,
    };
  }, [submissions, forms]);

  if (!isAdmin || !user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <p className="text-base font-bold text-[#132533]">
          管理者権限が必要です
        </p>
      </div>
    );
  }

  const openCreateEditor = () => {
    setIsCreatingNew(true);
    setEditingFormId(null);
    setFormDraft({ ...EMPTY_FORM_INPUT });
    setCustomFieldsDraft([]);
    setFormSaveError(null);
    setFormSyncNotice(null);
  };

  const openEditEditor = (form: StudioForm) => {
    setIsCreatingNew(false);
    setEditingFormId(form.id);
    setFormDraft({
      id: form.id,
      title: form.title,
      kind: form.kind,
      description: form.description,
      deadlineText: form.deadlineText,
      bodyLabel: form.bodyLabel,
      bodyPlaceholder: form.bodyPlaceholder,
      askKeyword: form.askKeyword,
      keywordLabel: form.keywordLabel,
      askAddress: form.askAddress,
      requireEmail: form.requireEmail,
      isOpen: form.isOpen,
      sortOrder: form.sortOrder,
    });
    setCustomFieldsDraft(form.customFields ? [...form.customFields] : []);
    setFormSaveError(null);
    setFormSyncNotice(null);
  };

  const closeEditor = () => {
    setIsCreatingNew(false);
    setEditingFormId(null);
    setCustomFieldsDraft([]);
    setFormSaveError(null);
  };

  const handleSaveForm = async (e: FormEvent) => {
    e.preventDefault();
    setFormSaveError(null);
    setFormSyncNotice(null);

    const targetId = isCreatingNew
      ? sanitizeFormId(formDraft.id || `form-${Date.now()}`)
      : editingFormId || '';

    if (!targetId || targetId.length > FORM_LIMITS.formIdMax) {
      setFormSaveError('フォームIDは英数字・ハイフン・アンダースコア（1〜64文字）で入力してください。');
      return;
    }

    if (isCreatingNew && forms.some((f) => f.id === targetId)) {
      setFormSaveError(`フォームID「${targetId}」はすでに登録されています。別のIDを指定してください。`);
      return;
    }

    if (!formDraft.title.trim()) {
      setFormSaveError('企画名・タイトルを入力してください。');
      return;
    }

    if (!formDraft.bodyLabel.trim()) {
      setFormSaveError('本文欄のラベルを入力してください。');
      return;
    }

    setIsSavingForm(true);
    try {
      const saveResult = await saveStudioForm(
        targetId,
        formDraft,
        user.uid,
        isCreatingNew,
        customFieldsDraft,
      );
      if (customFieldsDraft.length > 0 && !saveResult.customFieldsSyncedToCloud) {
        setFormSyncNotice(
          '基本項目はFirestoreへ保存されました。カスタム質問は既存のルール制限によりこのブラウザのみに保存されています（全端末へ同期するには CSM-Hub の firestore.rules で studioForms の customFields を許可してください）。',
        );
      }
      closeEditor();
      await Promise.all([loadForms(), onFormsMutated()]);
    } catch (err) {
      setFormSaveError(getReadableFirestoreMessage(err));
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleToggleOpen = async (form: StudioForm) => {
    setFormsError(null);
    try {
      await toggleStudioFormOpen(form.id, !form.isOpen);
      await Promise.all([loadForms(), onFormsMutated()]);
    } catch (err) {
      setFormsError(getReadableFirestoreMessage(err));
    }
  };

  const handleDeleteForm = async (formId: string) => {
    setFormsError(null);
    try {
      await deleteStudioForm(formId);
      setConfirmDeleteFormId(null);
      await Promise.all([loadForms(), onFormsMutated()]);
    } catch (err) {
      setFormsError(getReadableFirestoreMessage(err));
    }
  };

  const handleCopyFormLink = async (formId: string) => {
    const ok = await copyTextSafely(getShareUrl(formId));
    if (ok) {
      setCopiedFormId(formId);
      window.setTimeout(() => {
        setCopiedFormId((prev) => (prev === formId ? null : prev));
      }, 2000);
    }
  };

  const handleStatusChange = async (subId: string, nextStatus: SubmissionStatus) => {
    setUpdatingSubId(subId);
    setInboxError(null);
    try {
      await updateSubmissionStatus(subId, nextStatus);
      setSubmissions((prev) =>
        prev.map((item) => (item.id === subId ? { ...item, status: nextStatus } : item)),
      );
    } catch (err) {
      setInboxError(getReadableFirestoreMessage(err));
    } finally {
      setUpdatingSubId(null);
    }
  };

  const handleDeleteSubmission = async (subId: string) => {
    setInboxError(null);
    try {
      await deleteSubmission(subId);
      setSubmissions((prev) => prev.filter((item) => item.id !== subId));
      setConfirmDeleteSubId(null);
    } catch (err) {
      setInboxError(getReadableFirestoreMessage(err));
    }
  };

  const handleExportCsv = () => {
    const headers = [
      '受付番号',
      '受信日時',
      'ステータス',
      'カテゴリ',
      'フォームID',
      '企画名',
      'CSM-ID',
      'お名前',
      'メールアドレス',
      '件名',
      '合言葉',
      'お届け先',
      '本文',
    ];

    const rows = filteredSubmissions.map((sub) => [
      buildReceiptCode(sub.id),
      formatDateTime(sub.createdAt),
      STATUS_META[sub.status].label,
      KIND_META[sub.kind].label,
      sub.formId,
      formsById.get(sub.formId)?.title || sub.formId,
      sub.csmIdCode,
      sub.name,
      sub.email,
      sub.subject,
      sub.keyword,
      sub.address,
      sub.body,
    ]);

    const csvContent =
      '\uFEFF' +
      [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.setAttribute('download', `csm-forms-submissions-${dateStamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const inputClass =
    'w-full px-3 py-2 text-sm text-[#132533] bg-white border border-[#cfe0ea] rounded-lg focus:border-[#0e7fa8] focus:outline-none';

  const isEditorVisible = isCreatingNew || editingFormId !== null;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 pb-16">
      {/* Header & stats strip */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-medium text-[#0e7fa8] mb-1">管理者コンソール</p>
          <h1 className="text-2xl font-bold text-[#132533]">CSM-Forms 管理画面</h1>
        </div>

        <button
          type="button"
          onClick={() => {
            void loadForms();
            void loadSubmissions();
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0c6587] bg-[#ebf6fb] hover:bg-[#daf0f8] border border-[#c5e4f0] leaf-shape-btn transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${inboxLoading || formsLoading ? 'animate-spin' : ''}`} />
          データを再取得
        </button>
      </div>

      {/* Compact single-row summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-7">
        <div className="bg-white border border-[#dceaf2] rounded-xl px-4 py-3.5">
          <p className="text-xs text-[#536878]">新着の受信</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#0c6587]">
            {stats.newCount}
          </p>
        </div>
        <div className="bg-white border border-[#dceaf2] rounded-xl px-4 py-3.5">
          <p className="text-xs text-[#536878]">総受信件数</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#132533]">
            {stats.totalSubmissions}
          </p>
        </div>
        <div className="bg-white border border-[#dceaf2] rounded-xl px-4 py-3.5">
          <p className="text-xs text-[#536878]">受付中の登録企画</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#0f6b69]">
            {stats.openFormsCount}
          </p>
        </div>
        <div className="bg-white border border-[#dceaf2] rounded-xl px-4 py-3.5">
          <p className="text-xs text-[#536878]">DB登録フォーム数</p>
          <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#132533]">
            {stats.dbFormsCount}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#edf5f9] rounded-xl w-fit mb-6">
        <button
          type="button"
          onClick={() => setTab('inbox')}
          className={`px-4 py-2 text-sm font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'inbox'
              ? 'bg-white text-[#132533] shadow-sm shadow-[#132533]/8'
              : 'text-[#536878] hover:text-[#132533]'
          }`}
        >
          受信ボックス
          <span className="ml-1.5 font-mono text-xs tabular-nums text-[#0c6587]">
            {submissions.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTab('analytics')}
          className={`px-4 py-2 text-sm font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'analytics'
              ? 'bg-white text-[#132533] shadow-sm shadow-[#132533]/8'
              : 'text-[#536878] hover:text-[#132533]'
          }`}
        >
          回答の集計
        </button>
        <button
          type="button"
          onClick={() => setTab('forms')}
          className={`px-4 py-2 text-sm font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'forms'
              ? 'bg-white text-[#132533] shadow-sm shadow-[#132533]/8'
              : 'text-[#536878] hover:text-[#132533]'
          }`}
        >
          企画フォーム管理
          <span className="ml-1.5 font-mono text-xs tabular-nums text-[#536878]">
            {forms.length}
          </span>
        </button>
      </div>

      {/* ANALYTICS TAB */}
      {tab === 'analytics' && (
        <ResponseAnalytics submissions={submissions} formsById={formsById} />
      )}

      {/* INBOX TAB */}
      {tab === 'inbox' && (
        <section>
          {/* Filter controls */}
          <div className="bg-white border border-[#dceaf2] rounded-xl p-4 mb-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="admin-filter-kind" className="block text-[11px] font-bold text-[#536878] mb-1">
                  カテゴリ
                </label>
                <select
                  id="admin-filter-kind"
                  value={kindFilter}
                  onChange={(e) => setKindFilter(e.target.value as 'all' | FormKind)}
                  className={inputClass}
                >
                  <option value="all">すべて</option>
                  <option value="message">応援メッセージ</option>
                  <option value="inquiry">お問い合わせ</option>
                  <option value="present">企画・プレゼント応募</option>
                </select>
              </div>

              <div>
                <label htmlFor="admin-filter-form" className="block text-[11px] font-bold text-[#536878] mb-1">
                  企画フォーム
                </label>
                <select
                  id="admin-filter-form"
                  value={formFilter}
                  onChange={(e) => setFormFilter(e.target.value)}
                  className={inputClass}
                >
                  <option value="all">すべて</option>
                  {uniqueFormOptions.map(([id, title]) => (
                    <option key={id} value={id}>
                      {title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="admin-filter-status" className="block text-[11px] font-bold text-[#536878] mb-1">
                  ステータス
                </label>
                <select
                  id="admin-filter-status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | SubmissionStatus)}
                  className={inputClass}
                >
                  <option value="all">すべて</option>
                  {ALL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="admin-filter-search" className="block text-[11px] font-bold text-[#536878] mb-1">
                  キーワード検索
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#728594] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-filter-search"
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="名前・本文・受付番号"
                    className={`${inputClass} pl-9`}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#edf4f8]">
              <p className="text-xs text-[#536878] font-mono tabular-nums">
                {filteredSubmissions.length} / {submissions.length} 件表示
              </p>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredSubmissions.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-[#2f4354] bg-[#f2f9fc] hover:bg-[#e2f2f8] disabled:opacity-50 border border-[#cfe0ea] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                CSV書き出し
              </button>
            </div>
          </div>

          {inboxError && (
            <div className="mb-4 px-4 py-3 bg-[#fdf6f5] border border-[#ebd0cc] rounded-xl text-sm text-[#7e3b33] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{inboxError}</span>
            </div>
          )}

          {inboxLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-32 bg-white border border-[#dceaf2] rounded-xl animate-pulse"
                />
              ))}
            </div>
          ) : filteredSubmissions.length === 0 ? (
            <div className="bg-white border border-[#dceaf2] rounded-xl px-6 py-12 text-center text-sm text-[#536878]">
              条件に一致する受信データはありません。
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSubmissions.map((sub) => {
                const formTitle = formsById.get(sub.formId)?.title || sub.formId;
                const kindMeta = KIND_META[sub.kind];
                const isConfirmingDelete = confirmDeleteSubId === sub.id;
                const canReplyByEmail = isValidEmail(sub.email);

                return (
                  <article
                    key={sub.id}
                    className="bg-white border border-[#dceaf2] rounded-xl p-5 space-y-3"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#536878] mb-1.5">
                          <span className="font-mono font-semibold tabular-nums text-[#0c6587]">
                            {buildReceiptCode(sub.id)}
                          </span>
                          <span aria-hidden="true" className="text-[#c7e6f2]">
                            ·
                          </span>
                          <span className="font-mono tabular-nums">
                            {formatDateTime(sub.createdAt)}
                          </span>
                          <span aria-hidden="true" className="text-[#c7e6f2]">
                            ·
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-[11px] font-bold border rounded ${kindMeta.surfaceClass} ${kindMeta.textClass} ${kindMeta.borderClass}`}
                          >
                            {kindMeta.shortLabel}
                          </span>
                          <span className="text-[#2f4354] font-medium">{formTitle}</span>
                        </div>
                        <h3 className="text-base font-bold text-[#132533]">
                          {sub.name}
                          {sub.csmIdCode && (
                            <span className="ml-2 text-xs font-mono font-normal tabular-nums text-[#536878]">
                              {sub.csmIdCode}
                            </span>
                          )}
                        </h3>
                        {sub.subject && (
                          <p className="text-sm font-medium text-[#2f4354] mt-0.5">
                            件名：{sub.subject}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label="ステータス変更"
                          value={sub.status}
                          disabled={updatingSubId === sub.id}
                          onChange={(e) =>
                            void handleStatusChange(sub.id, e.target.value as SubmissionStatus)
                          }
                          className="px-2.5 py-1.5 text-xs font-bold bg-[#f2f9fc] border border-[#c5e4f0] text-[#132533] rounded-lg focus:border-[#0e7fa8] focus:outline-none cursor-pointer"
                        >
                          {ALL_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {STATUS_META[st].label}
                            </option>
                          ))}
                        </select>

                        {canReplyByEmail && (
                          <a
                            href={buildMailtoHref(
                              sub.email,
                              `Re: ${sub.subject || formTitle} [${buildReceiptCode(sub.id)}]`,
                            )}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#0c6587] bg-[#ebf6fb] hover:bg-[#daf0f8] rounded-lg transition-colors whitespace-nowrap"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            返信
                          </a>
                        )}

                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDeleteSubmission(sub.id)}
                              className="px-2.5 py-1.5 text-xs font-bold text-white bg-[#b43c3c] hover:bg-[#993232] rounded-lg cursor-pointer"
                            >
                              削除確定
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSubId(null)}
                              className="px-2 py-1.5 text-xs font-bold text-[#536878] hover:text-[#132533] cursor-pointer"
                            >
                              取消
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSubId(sub.id)}
                            aria-label="この送信データを削除"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#728594] hover:text-[#b43c3c] hover:bg-[#fdf2f2] rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            削除
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs text-[#536878]">
                      {sub.email && (
                        <p className="truncate">
                          メール：<span className="font-mono text-[#2f4354]">{sub.email}</span>
                        </p>
                      )}
                      {sub.keyword && (
                        <p>
                          合言葉：<span className="font-medium text-[#2f4354]">{sub.keyword}</span>
                        </p>
                      )}
                      {sub.address && (
                        <p className="sm:col-span-2">
                          お届け先：<span className="text-[#2f4354]">{sub.address}</span>
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#edf4f8]">
                      <p className="text-sm text-[#2f4354] whitespace-pre-wrap leading-relaxed break-words">
                        {sub.body}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* FORMS MANAGEMENT TAB */}
      {tab === 'forms' && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[#536878]">
              追加した企画フォームは「受付中」にするとトップ一覧に自動表示されます。常設フォーム（応援メッセージ・お問い合わせ）はDB未登録でも表示されます。
            </p>
            <button
              type="button"
              onClick={openCreateEditor}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#0e7fa8] hover:bg-[#0c6587] leaf-shape-btn transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              新規企画フォームを作成
            </button>
          </div>

          {formSyncNotice && (
            <div className="px-4 py-3 bg-[#f2f9fc] border border-[#c5e4f0] rounded-xl text-xs sm:text-sm text-[#0c6587] flex items-start justify-between gap-3">
              <span>{formSyncNotice}</span>
              <button
                type="button"
                onClick={() => setFormSyncNotice(null)}
                aria-label="閉じる"
                className="p-0.5 hover:bg-[#e2f2f8] rounded cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {formsError && (
            <div className="px-4 py-3 bg-[#fdf6f5] border border-[#ebd0cc] rounded-xl text-sm text-[#7e3b33] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formsError}</span>
            </div>
          )}

          {/* Create / Edit form panel */}
          {isEditorVisible && (
            <form
              onSubmit={handleSaveForm}
              className="bg-white border border-[#99d3e8] leaf-shape p-6 space-y-5"
            >
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#edf4f8]">
                <h2 className="text-base font-bold text-[#132533]">
                  {isCreatingNew ? '新規企画フォームの作成' : `フォーム編集：${editingFormId}`}
                </h2>
                <button
                  type="button"
                  onClick={closeEditor}
                  aria-label="編集を閉じる"
                  className="p-1.5 text-[#536878] hover:text-[#132533] rounded-lg hover:bg-[#f2f9fc] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="editor-id" className="block text-xs font-bold text-[#132533] mb-1">
                    フォームID（URL用・英数字）
                  </label>
                  <input
                    id="editor-id"
                    type="text"
                    value={isCreatingNew ? formDraft.id || '' : editingFormId || ''}
                    disabled={!isCreatingNew}
                    onChange={(e) => setFormDraft((d) => ({ ...d, id: e.target.value }))}
                    placeholder="例：spring-present-2026"
                    maxLength={FORM_LIMITS.formIdMax}
                    className={`${inputClass} font-mono disabled:bg-[#f4f8fb]`}
                  />
                  <p className="mt-1 text-[11px] text-[#728594]">
                    未入力の場合は自動で採番されます。作成後は変更できません。
                  </p>
                </div>

                <div>
                  <label htmlFor="editor-kind" className="block text-xs font-bold text-[#132533] mb-1">
                    カテゴリ
                  </label>
                  <select
                    id="editor-kind"
                    value={formDraft.kind}
                    onChange={(e) => {
                      const nextKind = e.target.value as FormKind;
                      setFormDraft((d) => ({
                        ...d,
                        kind: nextKind,
                        bodyLabel:
                          isCreatingNew &&
                          (d.bodyLabel === EMPTY_FORM_INPUT.bodyLabel ||
                            Object.values(KIND_META).some((m) => m.defaultBodyLabel === d.bodyLabel))
                            ? KIND_META[nextKind].defaultBodyLabel
                            : d.bodyLabel,
                      }));
                    }}
                    className={inputClass}
                  >
                    <option value="message">応援メッセージ</option>
                    <option value="inquiry">お問い合わせ</option>
                    <option value="present">企画・プレゼント応募</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="editor-title" className="block text-xs font-bold text-[#132533] mb-1">
                    企画名・タイトル（必須・最大80文字）
                  </label>
                  <input
                    id="editor-title"
                    type="text"
                    required
                    maxLength={FORM_LIMITS.titleMax}
                    value={formDraft.title}
                    onChange={(e) => setFormDraft((d) => ({ ...d, title: e.target.value }))}
                    placeholder="例：2026年 春のプレゼント企画"
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="editor-desc" className="block text-xs font-bold text-[#132533] mb-1">
                    説明文（最大400文字）
                  </label>
                  <textarea
                    id="editor-desc"
                    rows={3}
                    maxLength={FORM_LIMITS.descriptionMax}
                    value={formDraft.description}
                    onChange={(e) => setFormDraft((d) => ({ ...d, description: e.target.value }))}
                    placeholder="企画の概要や注意事項をご記入ください"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="editor-deadline" className="block text-xs font-bold text-[#132533] mb-1">
                    締切表示テキスト（最大60文字）
                  </label>
                  <input
                    id="editor-deadline"
                    type="text"
                    maxLength={FORM_LIMITS.deadlineTextMax}
                    value={formDraft.deadlineText}
                    onChange={(e) => setFormDraft((d) => ({ ...d, deadlineText: e.target.value }))}
                    placeholder="例：2026/05/31 23:59まで"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="editor-sort" className="block text-xs font-bold text-[#132533] mb-1">
                    表示順（0〜999・小さい順）
                  </label>
                  <input
                    id="editor-sort"
                    type="number"
                    min={FORM_LIMITS.sortOrderMin}
                    max={FORM_LIMITS.sortOrderMax}
                    value={formDraft.sortOrder}
                    onChange={(e) =>
                      setFormDraft((d) => ({ ...d, sortOrder: Number(e.target.value) }))
                    }
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <label htmlFor="editor-body-label" className="block text-xs font-bold text-[#132533] mb-1">
                    本文欄の見出し（必須・最大60文字）
                  </label>
                  <input
                    id="editor-body-label"
                    type="text"
                    required
                    maxLength={FORM_LIMITS.bodyLabelMax}
                    value={formDraft.bodyLabel}
                    onChange={(e) => setFormDraft((d) => ({ ...d, bodyLabel: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="editor-body-ph" className="block text-xs font-bold text-[#132533] mb-1">
                    本文欄の入力例（最大120文字）
                  </label>
                  <input
                    id="editor-body-ph"
                    type="text"
                    maxLength={FORM_LIMITS.bodyPlaceholderMax}
                    value={formDraft.bodyPlaceholder}
                    onChange={(e) =>
                      setFormDraft((d) => ({ ...d, bodyPlaceholder: e.target.value }))
                    }
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center gap-2 text-sm text-[#2f4354] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formDraft.requireEmail}
                      onChange={(e) =>
                        setFormDraft((d) => ({ ...d, requireEmail: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#0e7fa8]"
                    />
                    メールアドレスを必須にする
                  </label>
                  <label className="flex items-center gap-2 text-sm text-[#2f4354] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formDraft.askAddress}
                      onChange={(e) =>
                        setFormDraft((d) => ({ ...d, askAddress: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#0e7fa8]"
                    />
                    お届け先（住所）欄を表示する
                  </label>
                  <label className="flex items-center gap-2 text-sm text-[#2f4354] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formDraft.askKeyword}
                      onChange={(e) =>
                        setFormDraft((d) => ({ ...d, askKeyword: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#0e7fa8]"
                    />
                    合言葉欄を表示する
                  </label>
                  <label className="flex items-center gap-2 text-sm text-[#2f4354] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formDraft.isOpen}
                      onChange={(e) =>
                        setFormDraft((d) => ({ ...d, isOpen: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#0e7fa8]"
                    />
                    受付中として公開する
                  </label>
                </div>

                {formDraft.askKeyword && (
                  <div className="sm:col-span-2">
                    <label htmlFor="editor-kw-label" className="block text-xs font-bold text-[#132533] mb-1">
                      合言葉欄の見出し（最大60文字）
                    </label>
                    <input
                      id="editor-kw-label"
                      type="text"
                      maxLength={FORM_LIMITS.keywordLabelMax}
                      value={formDraft.keywordLabel}
                      onChange={(e) =>
                        setFormDraft((d) => ({ ...d, keywordLabel: e.target.value }))
                      }
                      placeholder="例：配信内で発表したキーワード"
                      className={inputClass}
                    />
                  </div>
                )}
              </div>

              {/* Google Forms-style visual question builder */}
              <QuestionBuilder
                fields={customFieldsDraft}
                onChange={setCustomFieldsDraft}
              />

              {formSaveError && (
                <p className="text-sm text-[#7e3b33] bg-[#fdf6f5] border border-[#ebd0cc] px-3.5 py-2.5 rounded-lg">
                  {formSaveError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#edf4f8]">
                <button
                  type="button"
                  onClick={closeEditor}
                  className="px-4 py-2 text-sm font-bold text-[#536878] hover:text-[#132533] cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={isSavingForm}
                  className="px-5 py-2 text-sm font-bold text-white bg-[#0e7fa8] hover:bg-[#0c6587] disabled:opacity-60 leaf-shape-btn transition-colors cursor-pointer"
                >
                  {isSavingForm ? '保存中...' : isCreatingNew ? 'フォームを作成' : '変更を保存'}
                </button>
              </div>
            </form>
          )}

          {/* Forms list */}
          {formsLoading ? (
            <div className="h-32 bg-white border border-[#dceaf2] rounded-xl animate-pulse" />
          ) : forms.length === 0 ? (
            <div className="bg-white border border-[#dceaf2] rounded-xl px-6 py-10 text-center">
              <p className="text-sm font-bold text-[#132533] mb-1">
                DBに登録された企画フォームはまだありません
              </p>
              <p className="text-xs text-[#536878]">
                「新規企画フォームを作成」ボタンから期間限定企画などを追加できます。
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {forms.map((form) => {
                const kindMeta = KIND_META[form.kind];
                const isConfirmingDel = confirmDeleteFormId === form.id;
                const isCopied = copiedFormId === form.id;
                return (
                  <div
                    key={form.id}
                    className="bg-white border border-[#dceaf2] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#536878] mb-1">
                        <span
                          className={`px-2 py-0.5 text-[11px] font-bold border rounded ${kindMeta.surfaceClass} ${kindMeta.textClass} ${kindMeta.borderClass}`}
                        >
                          {kindMeta.shortLabel}
                        </span>
                        <span className="font-mono text-[#728594]">/{form.id}</span>
                        <span aria-hidden="true" className="text-[#c7e6f2]">
                          ·
                        </span>
                        <span className="font-mono tabular-nums">
                          表示順 {form.sortOrder}
                        </span>
                        {form.deadlineText && (
                          <>
                            <span aria-hidden="true" className="text-[#c7e6f2]">
                              ·
                            </span>
                            <span className="font-mono tabular-nums">{form.deadlineText}</span>
                          </>
                        )}
                        {form.customFields && form.customFields.length > 0 && (
                          <>
                            <span aria-hidden="true" className="text-[#c7e6f2]">
                              ·
                            </span>
                            <span className="font-mono tabular-nums text-[#0c6587]">
                              質問 {form.customFields.filter((f) => f.type !== 'section').length} 問
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-[#132533] truncate">
                        {form.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleOpen(form)}
                        className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                          form.isOpen
                            ? 'bg-[#e9f6f5] border-[#bce2de] text-[#0f6b69] hover:bg-[#daf0ee]'
                            : 'bg-[#f4f6f8] border-[#d8e0e6] text-[#536878] hover:bg-[#eaeef2]'
                        }`}
                      >
                        {form.isOpen ? '受付中' : '受付終了'}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopyFormLink(form.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#0c6587] bg-[#ebf6fb] hover:bg-[#daf0f8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            済
                          </>
                        ) : (
                          <>
                            <Link2 className="w-3.5 h-3.5" />
                            URL
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditEditor(form)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#2f4354] bg-[#f2f9fc] hover:bg-[#e2f2f8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        編集
                      </button>

                      {isConfirmingDel ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDeleteForm(form.id)}
                            className="px-2.5 py-1.5 text-xs font-bold text-white bg-[#b43c3c] hover:bg-[#993232] rounded-lg cursor-pointer"
                          >
                            削除確定
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFormId(null)}
                            className="px-2 py-1.5 text-xs font-bold text-[#536878] hover:text-[#132533] cursor-pointer"
                          >
                            取消
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFormId(form.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#728594] hover:text-[#b43c3c] hover:bg-[#fdf2f2] rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          削除
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
