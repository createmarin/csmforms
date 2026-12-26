import { useMemo, useState } from 'react';
import { ArrowRight, Check, Link2, RefreshCw } from 'lucide-react';
import { getShareUrl, KIND_META } from '../lib/defaults';
import type { FormKind, StudioForm } from '../types/forms';
import { CsmIdLogo } from './CsmIdLogo';

interface FormDirectoryViewProps {
  forms: StudioForm[];
  isLoading: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  onSelectForm: (form: StudioForm) => void;
}

type KindFilter = 'all' | FormKind;

const FILTER_OPTIONS: { key: KindFilter; label: string }[] = [
  { key: 'all', label: 'すべて' },
  { key: 'message', label: '応援メッセージ' },
  { key: 'inquiry', label: 'お問い合わせ' },
  { key: 'present', label: '企画・応募' },
];

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below when Clipboard API is blocked
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function FormDirectoryView({
  forms,
  isLoading,
  errorMessage,
  onRetry,
  onSelectForm,
}: FormDirectoryViewProps) {
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visibleForms = useMemo(() => {
    if (kindFilter === 'all') return forms;
    return forms.filter((f) => f.kind === kindFilter);
  }, [forms, kindFilter]);

  const handleCopy = async (e: React.MouseEvent, formId: string) => {
    e.stopPropagation();
    const ok = await copyTextSafely(getShareUrl(formId));
    if (ok) {
      setCopiedId(formId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === formId ? null : prev));
      }, 2000);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-10 pb-16 sm:pt-14 sm:pb-20">
      {/* Calm, airy hero intro */}
      <section className="relative overflow-hidden bg-white border border-[#dceaf2] leaf-shape p-7 sm:p-10 mb-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 w-56 h-56 marin-grid-wash rounded-full opacity-70"
        />
        <div className="relative max-w-2xl">
          <p className="text-xs font-medium tracking-wider text-[#0e7fa8] mb-3">
            CREATIVE STUDIO MARIN
          </p>
          <h1
            className="text-2xl sm:text-4xl font-bold tracking-tight text-[#132533] leading-snug mb-3"
            style={{ textWrap: 'balance' }}
          >
            公式フォーム・応募窓口
          </h1>
          <p className="text-sm sm:text-base text-[#536878] leading-relaxed">
            応援メッセージや制作・取材のお問い合わせ、現在受付中の期間限定企画への応募をひとつの窓口から受け付けています。<CsmIdLogo />（Googleアカウント）でログインすると、入力内容の自動補完や送信履歴の確認がご利用いただけます。
          </p>
        </div>
      </section>

      {/* Filter toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div
          role="tablist"
          aria-label="カテゴリ絞り込み"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#edf5f9] rounded-xl w-fit"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = kindFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setKindFilter(opt.key)}
                className={`px-3.5 py-1.5 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-[#132533] shadow-sm shadow-[#132533]/8'
                    : 'text-[#536878] hover:text-[#132533]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[#536878] font-mono tabular-nums">
          {visibleForms.length} 件の窓口を表示中
        </p>
      </div>

      {/* Inline error notice if Firestore fetch needed fallback */}
      {errorMessage && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#fdf6f5] border border-[#ebd0cc] rounded-xl text-xs sm:text-sm text-[#7e3b33]">
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 font-bold underline underline-offset-2 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            再読み込み
          </button>
        </div>
      )}

      {/* Forms grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-56 bg-white border border-[#dceaf2] leaf-shape p-6 animate-pulse flex flex-col justify-between"
            >
              <div>
                <div className="h-4 w-24 bg-[#e9f3f8] rounded mb-4" />
                <div className="h-6 w-2/3 bg-[#e9f3f8] rounded mb-3" />
                <div className="h-4 w-full bg-[#f1f7fa] rounded mb-2" />
                <div className="h-4 w-4/5 bg-[#f1f7fa] rounded" />
              </div>
              <div className="h-9 w-28 bg-[#e9f3f8] rounded-lg" />
            </div>
          ))}
        </div>
      ) : visibleForms.length === 0 ? (
        <div className="bg-white border border-[#dceaf2] leaf-shape p-10 text-center">
          <p className="text-base font-bold text-[#132533] mb-2">
            該当する受付中のフォームがありません
          </p>
          <p className="text-sm text-[#536878] mb-5">
            別のカテゴリに切り替えるか、しばらくしてから再度ご確認ください。
          </p>
          <button
            type="button"
            onClick={() => setKindFilter('all')}
            className="px-4 py-2 text-sm font-bold text-[#0e7fa8] bg-[#ebf6fb] hover:bg-[#daf0f8] leaf-shape-btn transition-colors cursor-pointer"
          >
            すべて表示する
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
          {visibleForms.map((form) => {
            const meta = KIND_META[form.kind];
            const isCopied = copiedId === form.id;
            return (
              <article
                key={form.id}
                onClick={() => onSelectForm(form)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectForm(form);
                  }
                }}
                className="group relative flex flex-col justify-between bg-white border border-[#dceaf2] hover:border-[#6ec2df] leaf-shape p-6 sm:p-7 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-[#0e7fa8]/8 cursor-pointer focus-visible:outline-[#0e7fa8]"
              >
                <div>
                  {/* Quiet metadata row: category badge + typographic deadline & status */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-bold border rounded-md ${meta.surfaceClass} ${meta.textClass} ${meta.borderClass}`}
                    >
                      {meta.shortLabel}
                    </span>
                    <div className="flex items-center gap-2 text-xs text-[#536878]">
                      <span className="font-mono tabular-nums">
                        {form.deadlineText || '常時受付'}
                      </span>
                      <span aria-hidden="true" className="text-[#c7e6f2]">
                        ·
                      </span>
                      <span className={form.isOpen ? 'text-[#0c6587] font-bold' : 'text-[#728594]'}>
                        {form.isOpen ? '受付中' : '受付終了'}
                      </span>
                    </div>
                  </div>

                  <h2 className="text-lg sm:text-xl font-bold text-[#132533] group-hover:text-[#0c6587] transition-colors mb-2.5">
                    {form.title}
                  </h2>

                  <p className="text-sm text-[#536878] leading-relaxed line-clamp-3">
                    {form.description || '必要事項をご入力のうえ送信してください。'}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-[#edf4f8] flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={(e) => void handleCopy(e, form.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#536878] hover:text-[#0e7fa8] hover:bg-[#f2f9fc] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    aria-label={`${form.title}のリンクをコピー`}
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#0f6b69]" />
                        <span className="text-[#0f6b69] font-bold">コピー済み</span>
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5" />
                        <span>リンクをコピー</span>
                      </>
                    )}
                  </button>

                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0e7fa8] group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
                    フォームを開く
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
