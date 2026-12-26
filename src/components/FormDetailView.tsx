import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Link2,
  RotateCcw,
  Send,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  buildReceiptCode,
  composeSubmissionBody,
  formatDateTime,
  getShareUrl,
  isValidEmail,
  KIND_META,
} from '../lib/defaults';
import { getReadableFirestoreMessage } from '../lib/firebase';
import { createStudioSubmission, fetchMySubmissions } from '../lib/firestoreService';
import { isTurnstileEnabled, verifyTurnstileToken } from '../lib/turnstile';
import {
  COOLDOWN_SECONDS,
  PRIVACY_URL,
  SUBMISSION_LIMITS,
  TERMS_URL,
  type CustomFieldAnswers,
  type StudioForm,
  type StudioSubmission,
} from '../types/forms';
import { CsmIdLogo } from './CsmIdLogo';
import { DynamicFieldRenderer } from './DynamicFieldRenderer';
import { copyTextSafely } from './FormDirectoryView';
import { SubmissionHistoryList } from './SubmissionHistoryList';
import { TurnstileWidget } from './TurnstileWidget';

const COOLDOWN_STORAGE_KEY = 'csm_forms_last_submit_at';

function getDraftKey(formId: string): string {
  return `csm_forms_draft_${formId}`;
}

interface SavedDraft {
  name?: string;
  email?: string;
  subject?: string;
  keyword?: string;
  address?: string;
  body?: string;
  customAnswers?: CustomFieldAnswers;
}

interface FormDetailViewProps {
  form: StudioForm;
  formsById: Map<string, StudioForm>;
  onBack: () => void;
}

export function FormDetailView({ form, formsById, onBack }: FormDetailViewProps) {
  const { user, profile, isEmailVerified, isSigningIn, signInWithGoogle } = useAuth();
  const meta = KIND_META[form.kind];
  const hasCustomFields = Boolean(form.customFields && form.customFields.length > 0);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [keyword, setKeyword] = useState('');
  const [address, setAddress] = useState('');
  const [body, setBody] = useState('');
  const [agreedToPolicy, setAgreedToPolicy] = useState(false);
  const [customAnswers, setCustomAnswers] = useState<CustomFieldAnswers>({});
  // Hidden honeypot field to catch automated bots
  const [honeypot, setHoneypot] = useState('');

  const [draftRestored, setDraftRestored] = useState(false);
  const [isConfirmStep, setIsConfirmStep] = useState(false);

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  const [submittedReceipt, setSubmittedReceipt] = useState<{
    id: string;
    code: string;
    at: Date;
    formTitle: string;
  } | null>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [mySubmissions, setMySubmissions] = useState<StudioSubmission[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Restore saved draft when opening a form
  useEffect(() => {
    setSubmitError(null);
    setSubmittedReceipt(null);
    setIsConfirmStep(false);
    setAgreedToPolicy(false);

    let restored = false;
    try {
      const raw = localStorage.getItem(getDraftKey(form.id));
      if (raw) {
        const draft = JSON.parse(raw) as SavedDraft;
        const hasContent = Boolean(
          draft.subject ||
            draft.keyword ||
            draft.address ||
            draft.body ||
            (draft.customAnswers && Object.keys(draft.customAnswers).length > 0),
        );
        if (hasContent) {
          setName(typeof draft.name === 'string' ? draft.name : '');
          setEmail(typeof draft.email === 'string' ? draft.email : '');
          setSubject(typeof draft.subject === 'string' ? draft.subject : '');
          setKeyword(typeof draft.keyword === 'string' ? draft.keyword : '');
          setAddress(typeof draft.address === 'string' ? draft.address : '');
          setBody(typeof draft.body === 'string' ? draft.body : '');
          setCustomAnswers(
            draft.customAnswers && typeof draft.customAnswers === 'object'
              ? draft.customAnswers
              : {},
          );
          restored = true;
        }
      }
    } catch {
      // Ignore corrupt draft
    }

    if (!restored) {
      setSubject('');
      setKeyword('');
      setAddress('');
      setBody('');
      setCustomAnswers({});
    }
    setDraftRestored(restored);
  }, [form.id]);

  // Autofill name and email when signed in with CSM-ID (without overriding typed values)
  useEffect(() => {
    if (!user) return;
    const preferredName = (profile?.displayName || user.displayName || '').slice(
      0,
      SUBMISSION_LIMITS.nameMax,
    );
    const preferredEmail = (user.email || '').slice(0, SUBMISSION_LIMITS.emailMax);
    setName((prev) => (prev ? prev : preferredName));
    setEmail((prev) => (prev ? prev : preferredEmail));
  }, [user, profile]);

  // Autosave draft to localStorage while editing
  useEffect(() => {
    if (submittedReceipt || !form.isOpen) return;
    const hasMeaningfulInput = Boolean(
      subject.trim() ||
        keyword.trim() ||
        address.trim() ||
        body.trim() ||
        Object.values(customAnswers).some((v) =>
          Array.isArray(v) ? v.length > 0 : v.trim().length > 0,
        ),
    );

    const timer = window.setTimeout(() => {
      try {
        if (hasMeaningfulInput) {
          const payload: SavedDraft = {
            name,
            email,
            subject,
            keyword,
            address,
            body,
            customAnswers,
          };
          localStorage.setItem(getDraftKey(form.id), JSON.stringify(payload));
        } else {
          localStorage.removeItem(getDraftKey(form.id));
        }
      } catch {
        // Ignore storage errors
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [form.id, form.isOpen, name, email, subject, keyword, address, body, customAnswers, submittedReceipt]);

  // Restore remaining cooldown on mount and tick every second
  useEffect(() => {
    const computeRemaining = () => {
      try {
        const lastRaw = localStorage.getItem(COOLDOWN_STORAGE_KEY);
        if (!lastRaw) return 0;
        const last = Number(lastRaw);
        if (!Number.isFinite(last)) return 0;
        const elapsed = Math.floor((Date.now() - last) / 1000);
        return Math.max(0, COOLDOWN_SECONDS - elapsed);
      } catch {
        return 0;
      }
    };

    setCooldownLeft(computeRemaining());
    const timer = window.setInterval(() => {
      setCooldownLeft(computeRemaining());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadHistory = useCallback(async () => {
    if (!user) return;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const list = await fetchMySubmissions(user.uid);
      setMySubmissions(list);
    } catch (err) {
      setHistoryError(getReadableFirestoreMessage(err));
    } finally {
      setHistoryLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (historyOpen && user) {
      void loadHistory();
    }
  }, [historyOpen, user, loadHistory]);

  // Combined serialized body length (custom Q&A + free text)
  const composedBody = useMemo(
    () => composeSubmissionBody(form.customFields, customAnswers, body, form.bodyLabel),
    [form.customFields, customAnswers, body, form.bodyLabel],
  );

  // Live required-field completion progress
  const progressInfo = useMemo(() => {
    let total = 2; // name + agreedToPolicy
    let done = 0;
    if (name.trim().length > 0) done += 1;
    if (agreedToPolicy) done += 1;

    if (form.requireEmail) {
      total += 1;
      if (isValidEmail(email.trim())) done += 1;
    }

    if (!hasCustomFields) {
      total += 1;
      if (body.trim().length > 0) done += 1;
    } else {
      for (const field of form.customFields ?? []) {
        if (field.type === 'section' || !field.required) continue;
        total += 1;
        const val = customAnswers[field.id];
        const filled = Array.isArray(val)
          ? val.length > 0
          : typeof val === 'string' && val.trim().length > 0;
        if (filled) done += 1;
      }
      if (body.trim().length > 0) {
        total += 1;
        done += 1;
      }
    }

    const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 100;
    return { done, total, percent };
  }, [name, email, body, agreedToPolicy, form.requireEmail, form.customFields, hasCustomFields, customAnswers]);

  const handleCopyLink = async () => {
    const ok = await copyTextSafely(getShareUrl(form.id));
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleCopyReceipt = async (code: string) => {
    const ok = await copyTextSafely(code);
    if (ok) {
      setCopiedReceipt(true);
      window.setTimeout(() => setCopiedReceipt(false), 2000);
    }
  };

  const handleClearDraft = () => {
    setSubject('');
    setKeyword('');
    setAddress('');
    setBody('');
    setCustomAnswers({});
    setAgreedToPolicy(false);
    setDraftRestored(false);
    setIsConfirmStep(false);
    setSubmitError(null);
    try {
      localStorage.removeItem(getDraftKey(form.id));
    } catch {
      // Ignore
    }
  };

  const validateInputs = (): string | null => {
    if (!form.isOpen) {
      return 'このフォームは現在受付を終了しています。';
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName || trimmedName.length > SUBMISSION_LIMITS.nameMax) {
      return `お名前を 1〜${SUBMISSION_LIMITS.nameMax} 文字で入力してください。`;
    }

    if (form.requireEmail && !trimmedEmail) {
      return 'メールアドレスの入力が必須です。';
    }

    if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      return 'メールアドレスの形式が正しくありません。';
    }

    // Validate required custom fields
    for (const field of form.customFields ?? []) {
      if (field.type === 'section' || !field.required) continue;
      const val = customAnswers[field.id];
      const filled = Array.isArray(val)
        ? val.length > 0
        : typeof val === 'string' && val.trim().length > 0;
      if (!filled) {
        return `「${field.label}」への回答が必須です。`;
      }
    }

    if (!composedBody || composedBody.length === 0) {
      return `${form.bodyLabel}を入力してください。`;
    }

    if (composedBody.length > SUBMISSION_LIMITS.bodyMax) {
      return `回答内容の合計が上限（${SUBMISSION_LIMITS.bodyMax}文字）を超えています（現在 ${composedBody.length} 文字）。少し短く調整してください。`;
    }

    if (!agreedToPolicy) {
      return '利用規約とプライバシーポリシーへの同意チェックが必要です。';
    }

    return null;
  };

  const handleProceedToConfirm = (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const err = validateInputs();
    if (err) {
      setSubmitError(err);
      return;
    }
    setIsConfirmStep(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async () => {
    setSubmitError(null);

    const validationError = validateInputs();
    if (validationError) {
      setSubmitError(validationError);
      setIsConfirmStep(false);
      return;
    }

    if (!user) {
      setSubmitError('送信するには CSM-ID（Googleアカウント）でのログインが必要です。');
      return;
    }

    if (!isEmailVerified) {
      setSubmitError('メール認証済みの Google アカウント（CSM-ID）でログインしてから送信してください。');
      return;
    }

    if (cooldownLeft > 0) {
      setSubmitError(`連続送信防止のため、あと ${cooldownLeft} 秒お待ちください。`);
      return;
    }

    // Honeypot check: silently ignore automated bot submissions
    if (honeypot.trim().length > 0) {
      setSubmittedReceipt({
        id: 'received',
        code: 'CSM-RCVD-0000',
        at: new Date(),
        formTitle: form.title,
      });
      setIsConfirmStep(false);
      return;
    }

    setIsSubmitting(true);
    try {
      // Server-side Turnstile verification (auto-skipped when site key is unset)
      if (isTurnstileEnabled()) {
        const verification = await verifyTurnstileToken(turnstileToken);
        if (!verification.ok) {
          setSubmitError(verification.message || 'ボット検証を通過できませんでした。');
          setTurnstileResetSignal((s) => s + 1);
          return;
        }
      }

      const result = await createStudioSubmission(
        {
          formId: form.id,
          kind: form.kind,
          name: name.trim(),
          email: email.trim(),
          subject: subject.trim(),
          body: composedBody,
          keyword: form.askKeyword ? keyword.trim() : '',
          address: form.askAddress ? address.trim() : '',
          agreedToPolicy: true,
        },
        user.uid,
        profile?.csmIdCode || '',
      );

      // Clear draft & start 15-second cooldown
      try {
        localStorage.removeItem(getDraftKey(form.id));
        localStorage.setItem(COOLDOWN_STORAGE_KEY, String(Date.now()));
      } catch {
        // Ignore storage errors
      }
      setCooldownLeft(COOLDOWN_SECONDS);

      const receiptCode = buildReceiptCode(result.id);
      setSubmittedReceipt({
        id: result.id,
        code: receiptCode,
        at: new Date(),
        formTitle: form.title,
      });

      setBody('');
      setSubject('');
      setKeyword('');
      setAddress('');
      setCustomAnswers({});
      setAgreedToPolicy(false);
      setDraftRestored(false);
      setIsConfirmStep(false);
      setTurnstileResetSignal((s) => s + 1);

      // Automatically expand and refresh user's submission history below
      setHistoryOpen(true);
      await loadHistory();
    } catch (err) {
      setSubmitError(getReadableFirestoreMessage(err));
      setTurnstileResetSignal((s) => s + 1);
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm text-[#132533] bg-white border border-[#cfe0ea] rounded-xl focus:border-[#0e7fa8] focus:outline-none transition-colors disabled:bg-[#f4f8fb] disabled:text-[#728594]';

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-16 sm:pt-8 sm:pb-20">
      {/* Top action strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2f4354] hover:text-[#0e7fa8] transition-colors whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          フォーム一覧に戻る
        </button>

        <button
          type="button"
          onClick={() => void handleCopyLink()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0c6587] bg-[#ebf6fb] hover:bg-[#daf0f8] border border-[#c5e4f0] leaf-shape-btn transition-colors whitespace-nowrap cursor-pointer"
        >
          {copiedLink ? (
            <>
              <Check className="w-3.5 h-3.5" />
              コピーしました
            </>
          ) : (
            <>
              <Link2 className="w-3.5 h-3.5" />
              リンクをコピー
            </>
          )}
        </button>
      </div>

      {/* Form header with top accent bar */}
      <section className="overflow-hidden bg-white border border-[#dceaf2] leaf-shape mb-6">
        <div className="h-1.5 w-full bg-[#e5f2f8]">
          <div
            className="h-full bg-[#0e7fa8] transition-all duration-300"
            style={{ width: `${submittedReceipt ? 100 : isConfirmStep ? 95 : progressInfo.percent}%` }}
          />
        </div>
        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-bold border rounded-md ${meta.surfaceClass} ${meta.textClass} ${meta.borderClass}`}
              >
                {meta.label}
              </span>
              <span className="text-xs text-[#536878] font-mono tabular-nums">
                {form.deadlineText || '常時受付'}
              </span>
              <span aria-hidden="true" className="text-[#c7e6f2]">
                ·
              </span>
              <span
                className={`text-xs font-bold ${
                  form.isOpen ? 'text-[#0c6587]' : 'text-[#728594]'
                }`}
              >
                {form.isOpen ? '受付中' : '受付終了'}
              </span>
            </div>

            {form.isOpen && !submittedReceipt && (
              <span className="text-[11px] font-mono tabular-nums text-[#536878]">
                {isConfirmStep ? '内容確認' : `入力進捗 ${progressInfo.percent}%`}
              </span>
            )}
          </div>

          <h1
            className="text-xl sm:text-3xl font-bold tracking-tight text-[#132533] leading-snug mb-3"
            style={{ textWrap: 'balance' }}
          >
            {form.title}
          </h1>
          <p className="text-sm text-[#536878] leading-relaxed whitespace-pre-wrap">
            {form.description}
          </p>
        </div>
      </section>

      {/* Submission completed confirmation panel */}
      {submittedReceipt && (
        <section
          role="status"
          className="bg-[#f0faf9] border border-[#b4ded9] leaf-shape p-6 sm:p-8 mb-6"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-[#0f6b69] shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-[#132533] mb-1">
                送信を受け付けました
              </h2>
              <p className="text-sm text-[#2f4354] leading-relaxed mb-4">
                「{submittedReceipt.formTitle}」へのご回答ありがとうございます。お問い合わせ・応募の確認用として以下の受付番号をお控えください。
              </p>

              <div className="bg-white border border-[#cce7e3] rounded-xl px-4 py-3 mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] text-[#536878]">受付番号</p>
                  <p className="text-lg font-mono font-semibold tabular-nums text-[#0f6b69] tracking-wide">
                    {submittedReceipt.code}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleCopyReceipt(submittedReceipt.code)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#0f6b69] bg-[#e9f6f5] hover:bg-[#d8eeec] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {copiedReceipt ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        コピー済み
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        番号をコピー
                      </>
                    )}
                  </button>
                  <p className="text-xs font-mono tabular-nums text-[#536878]">
                    {formatDateTime(submittedReceipt.at)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSubmittedReceipt(null)}
                  className="px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#0e7fa8] hover:bg-[#0c6587] leaf-shape-btn transition-colors whitespace-nowrap cursor-pointer"
                >
                  続けて別の回答を送る
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  className="px-4 py-2 text-xs sm:text-sm font-bold text-[#2f4354] bg-white hover:bg-[#edf5f9] border border-[#dceaf2] leaf-shape-btn transition-colors whitespace-nowrap cursor-pointer"
                >
                  フォーム一覧へ戻る
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* CONFIRMATION STEP (Google Forms / official Japanese form review) */}
      {isConfirmStep && !submittedReceipt ? (
        <section className="bg-white border border-[#99d3e8] leaf-shape p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="text-lg font-bold text-[#132533] mb-1">
              入力内容の確認
            </h2>
            <p className="text-xs sm:text-sm text-[#536878]">
              以下の内容でよろしければ「この内容で送信する」を押してください。
            </p>
          </div>

          <dl className="divide-y divide-[#edf4f8] text-sm">
            <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
              <dt className="text-xs font-bold text-[#536878]">お名前</dt>
              <dd className="sm:col-span-2 text-[#132533] font-medium">{name}</dd>
            </div>
            {email && (
              <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                <dt className="text-xs font-bold text-[#536878]">メールアドレス</dt>
                <dd className="sm:col-span-2 text-[#132533] font-mono break-all">{email}</dd>
              </div>
            )}
            {subject && (
              <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                <dt className="text-xs font-bold text-[#536878]">件名</dt>
                <dd className="sm:col-span-2 text-[#132533]">{subject}</dd>
              </div>
            )}
            {form.askKeyword && keyword && (
              <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                <dt className="text-xs font-bold text-[#536878]">{form.keywordLabel || '合言葉'}</dt>
                <dd className="sm:col-span-2 text-[#132533]">{keyword}</dd>
              </div>
            )}
            {form.askAddress && address && (
              <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
                <dt className="text-xs font-bold text-[#536878]">お届け先</dt>
                <dd className="sm:col-span-2 text-[#132533] whitespace-pre-wrap">{address}</dd>
              </div>
            )}
            <div className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1">
              <dt className="text-xs font-bold text-[#536878]">送信内容</dt>
              <dd className="sm:col-span-2 text-[#2f4354] whitespace-pre-wrap leading-relaxed break-words">
                {composedBody}
              </dd>
            </div>
          </dl>

          {/* Turnstile verification on confirm step */}
          <TurnstileWidget
            onTokenChange={setTurnstileToken}
            resetSignal={turnstileResetSignal}
          />

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 px-4 py-3 bg-[#fdf6f5] border border-[#ebd0cc] rounded-xl text-sm text-[#7e3b33]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-3">
            {user ? (
              <button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={!isEmailVerified || isSubmitting || cooldownLeft > 0}
                className="inline-flex items-center justify-center gap-2 h-11 px-7 text-sm font-bold text-white bg-[#0e7fa8] hover:bg-[#0c6587] disabled:opacity-55 leaf-shape-btn transition-colors whitespace-nowrap cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {isSubmitting
                  ? '送信中...'
                  : cooldownLeft > 0
                    ? `次の送信まで ${cooldownLeft} 秒`
                    : 'この内容で送信する'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={isSigningIn}
                className="inline-flex items-center justify-center gap-2 h-11 px-6 text-sm font-bold text-[#132533] bg-white hover:bg-[#f2f9fc] disabled:opacity-60 border border-[#b9dfee] hover:border-[#58bde0] leaf-shape-btn transition-colors whitespace-nowrap cursor-pointer"
              >
                <img
                  src="/assets/aistudio/CSM-ID_______3c9593d1.png"
                  alt="CSM-ID"
                  className="h-5 w-auto object-contain block shrink-0"
                />
                <span>{isSigningIn ? '接続中...' : 'でログインして送信'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsConfirmStep(false)}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 h-11 px-5 text-sm font-bold text-[#2f4354] bg-[#f2f9fc] hover:bg-[#e2f2f8] border border-[#cfe0ea] leaf-shape-btn transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              戻って修正する
            </button>
          </div>
        </section>
      ) : (
        /* Main form entry card */
        <form
          onSubmit={handleProceedToConfirm}
          noValidate
          className="bg-white border border-[#dceaf2] leaf-shape p-6 sm:p-8 space-y-6"
        >
          {!form.isOpen && (
            <div className="px-4 py-3 bg-[#f5f7f9] border border-[#d9e2e8] rounded-xl text-sm text-[#536878]">
              このフォームは現在受付を終了しています。過去の送信履歴は下部の「自分の送信履歴」からご確認いただけます。
            </div>
          )}

          {/* Draft restored banner */}
          {draftRestored && form.isOpen && (
            <div className="px-4 py-2.5 bg-[#f2f9fc] border border-[#d2eaf4] rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-[#2f4354]">
              <span>前回の入力途中の下書きを自動復元しました。</span>
              <button
                type="button"
                onClick={handleClearDraft}
                className="inline-flex items-center gap-1 font-bold text-[#0c6587] hover:text-[#0e7fa8] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                入力をクリア
              </button>
            </div>
          )}

          {/* CSM-ID status banner */}
          {user ? (
            <div className="px-4 py-3 bg-[#f2f9fc] border border-[#d2eaf4] rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex flex-wrap items-center gap-2 text-[#2f4354]">
                <img
                  src="/assets/aistudio/CSM-ID_______3c9593d1.png"
                  alt="CSM-ID"
                  className="h-5 w-auto object-contain block shrink-0"
                />
                <span className="font-bold text-[#132533]">
                  {profile?.displayName || user.displayName || 'CSM-IDユーザー'}
                </span>
                <span>としてログイン中</span>
                {profile?.csmIdCode && (
                  <span className="font-mono tabular-nums text-[#0c6587]">
                    ({profile.csmIdCode})
                  </span>
                )}
              </div>
              {!isEmailVerified && (
                <span className="text-[#9b3d3d] font-bold">
                  ※ メールアドレス未認証のため送信できません
                </span>
              )}
            </div>
          ) : (
            <div className="px-4 py-3.5 bg-[#f2f9fc] border border-[#d2eaf4] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-[#2f4354] leading-relaxed">
                内容はログイン前でも入力・確認できます。送信時に <CsmIdLogo />（Googleアカウント）でのログインが必要です。
              </p>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={isSigningIn}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-[#132533] bg-white hover:bg-[#ebf6fb] border border-[#b9dfee] hover:border-[#58bde0] leaf-shape-btn transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <img
                  src="/assets/aistudio/CSM-ID_______3c9593d1.png"
                  alt="CSM-ID"
                  className="h-5 w-auto object-contain block shrink-0"
                />
                <span>{isSigningIn ? '接続中...' : 'でログイン'}</span>
              </button>
            </div>
          )}

          {/* Hidden honeypot field */}
          <div
            aria-hidden="true"
            style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }}
          >
            <label htmlFor="company_website">Website</label>
            <input
              id="company_website"
              name="company_website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>

          {/* Name */}
          <div>
            <label htmlFor="field-name" className="block text-sm font-bold text-[#132533] mb-1.5">
              お名前（ニックネーム可）
              <span className="ml-2 text-xs font-normal text-[#0e7fa8]">必須</span>
            </label>
            <input
              id="field-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={SUBMISSION_LIMITS.nameMax}
              placeholder="例：眞凛 太郎"
              required
              disabled={!form.isOpen}
              className={inputClass}
            />
          </div>

          {/* Email */}
          <div>
            <label htmlFor="field-email" className="block text-sm font-bold text-[#132533] mb-1.5">
              メールアドレス
              {form.requireEmail ? (
                <span className="ml-2 text-xs font-normal text-[#0e7fa8]">必須</span>
              ) : (
                <span className="ml-2 text-xs font-normal text-[#728594]">任意</span>
              )}
            </label>
            <input
              id="field-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={SUBMISSION_LIMITS.emailMax}
              placeholder="example@email.com"
              required={form.requireEmail}
              disabled={!form.isOpen}
              className={inputClass}
            />
          </div>

          {/* Subject */}
          <div>
            <label htmlFor="field-subject" className="block text-sm font-bold text-[#132533] mb-1.5">
              件名
              <span className="ml-2 text-xs font-normal text-[#728594]">任意</span>
            </label>
            <input
              id="field-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={SUBMISSION_LIMITS.subjectMax}
              placeholder="例：配信の感想・コラボのご相談など"
              disabled={!form.isOpen}
              className={inputClass}
            />
          </div>

          {/* Keyword (conditional) */}
          {form.askKeyword && (
            <div>
              <label htmlFor="field-keyword" className="block text-sm font-bold text-[#132533] mb-1.5">
                {form.keywordLabel || '合言葉'}
                <span className="ml-2 text-xs font-normal text-[#728594]">任意</span>
              </label>
              <input
                id="field-keyword"
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                maxLength={SUBMISSION_LIMITS.keywordMax}
                placeholder="配信や企画内で案内された合言葉をご入力ください"
                disabled={!form.isOpen}
                className={inputClass}
              />
            </div>
          )}

          {/* Shipping address (conditional) */}
          {form.askAddress && (
            <div>
              <label htmlFor="field-address" className="block text-sm font-bold text-[#132533] mb-1.5">
                お届け先（郵便番号・ご住所）
                <span className="ml-2 text-xs font-normal text-[#728594]">任意</span>
              </label>
              <textarea
                id="field-address"
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                maxLength={SUBMISSION_LIMITS.addressMax}
                placeholder="〒000-0000 都道府県 市区町村 番地・建物名"
                disabled={!form.isOpen}
                className={inputClass}
              />
              <p className="mt-1 text-xs text-[#728594]">
                プレゼント発送などの目的以外では使用せず、完了後に適切に管理・削除します。
              </p>
            </div>
          )}

          {/* Google Forms-style custom questions */}
          {hasCustomFields && (
            <DynamicFieldRenderer
              fields={form.customFields ?? []}
              values={customAnswers}
              onChange={(fieldId, val) =>
                setCustomAnswers((prev) => ({ ...prev, [fieldId]: val }))
              }
              disabled={!form.isOpen}
            />
          )}

          {/* Free body */}
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <label htmlFor="field-body" className="text-sm font-bold text-[#132533]">
                {form.bodyLabel}
                {hasCustomFields ? (
                  <span className="ml-2 text-xs font-normal text-[#728594]">任意</span>
                ) : (
                  <span className="ml-2 text-xs font-normal text-[#0e7fa8]">必須</span>
                )}
              </label>
              <span
                className={`text-xs font-mono tabular-nums ${
                  composedBody.length > SUBMISSION_LIMITS.bodyMax
                    ? 'text-[#b43c3c] font-bold'
                    : 'text-[#728594]'
                }`}
              >
                {hasCustomFields ? '合計 ' : ''}
                {composedBody.length} / {SUBMISSION_LIMITS.bodyMax}
              </span>
            </div>
            <textarea
              id="field-body"
              rows={hasCustomFields ? 4 : 6}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={SUBMISSION_LIMITS.bodyMax}
              placeholder={form.bodyPlaceholder}
              required={!hasCustomFields}
              disabled={!form.isOpen}
              className={`${inputClass} leading-relaxed`}
            />
          </div>

          {/* Policy agreement */}
          <div className="pt-2 border-t border-[#edf4f8]">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreedToPolicy}
                onChange={(e) => setAgreedToPolicy(e.target.checked)}
                disabled={!form.isOpen}
                className="mt-0.5 w-4 h-4 accent-[#0e7fa8] rounded shrink-0"
              />
              <span className="text-xs sm:text-sm text-[#2f4354] leading-relaxed">
                <a
                  href={TERMS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 text-[#0c6587] underline underline-offset-2 hover:text-[#0e7fa8]"
                >
                  利用規約
                  <ExternalLink className="w-3 h-3" />
                </a>
                および
                <a
                  href={PRIVACY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 text-[#0c6587] underline underline-offset-2 hover:text-[#0e7fa8] ml-0.5"
                >
                  プライバシーポリシー
                  <ExternalLink className="w-3 h-3" />
                </a>
                に同意して送信します。
              </span>
            </label>
          </div>

          {/* Inline error message */}
          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 px-4 py-3 bg-[#fdf6f5] border border-[#ebd0cc] rounded-xl text-sm text-[#7e3b33]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Review step trigger + clear draft */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              disabled={!form.isOpen}
              className="inline-flex items-center justify-center gap-2 h-11 px-7 text-sm font-bold text-white bg-[#0e7fa8] hover:bg-[#0c6587] disabled:opacity-55 leaf-shape-btn transition-colors whitespace-nowrap cursor-pointer"
            >
              入力内容を確認する
            </button>

            <button
              type="button"
              onClick={handleClearDraft}
              className="inline-flex items-center gap-1.5 text-xs text-[#536878] hover:text-[#132533] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              フォームをクリア
            </button>
          </div>
        </form>
      )}

      {/* Collapsible own submission history below form */}
      {user && (
        <section className="mt-8 bg-white border border-[#dceaf2] leaf-shape-sm overflow-hidden">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            aria-expanded={historyOpen}
            className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#f7fbfd] transition-colors cursor-pointer"
          >
            <span className="text-sm font-bold text-[#132533]">
              自分の送信履歴を確認する
              {mySubmissions.length > 0 && (
                <span className="ml-2 font-mono font-normal tabular-nums text-xs text-[#536878]">
                  ({mySubmissions.length}件)
                </span>
              )}
            </span>
            {historyOpen ? (
              <ChevronUp className="w-4 h-4 text-[#536878]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#536878]" />
            )}
          </button>

          {historyOpen && (
            <div className="px-5 pb-5 pt-2 border-t border-[#edf4f8]">
              <SubmissionHistoryList
                submissions={mySubmissions}
                formsById={formsById}
                isLoading={historyLoading}
                errorMessage={historyError}
                onRefresh={() => void loadHistory()}
                highlightId={submittedReceipt?.id ?? null}
              />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
