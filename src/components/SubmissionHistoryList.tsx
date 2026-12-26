import { useState } from 'react';
import { ChevronDown, ChevronUp, Inbox, RefreshCw } from 'lucide-react';
import {
  buildReceiptCode,
  formatDateTime,
  KIND_META,
  STATUS_META,
} from '../lib/defaults';
import type { StudioForm, StudioSubmission } from '../types/forms';

interface SubmissionHistoryListProps {
  submissions: StudioSubmission[];
  formsById: Map<string, StudioForm>;
  isLoading: boolean;
  errorMessage: string | null;
  onRefresh: () => void;
  highlightId?: string | null;
}

export function SubmissionHistoryList({
  submissions,
  formsById,
  isLoading,
  errorMessage,
  onRefresh,
  highlightId = null,
}: SubmissionHistoryListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(highlightId);

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="h-16 bg-white border border-[#dceaf2] rounded-xl animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="px-4 py-4 bg-[#fdf6f5] border border-[#ebd0cc] rounded-xl flex flex-wrap items-center justify-between gap-3 text-sm text-[#7e3b33]">
        <span>{errorMessage}</span>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 font-bold underline underline-offset-2 whitespace-nowrap cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          再読み込み
        </button>
      </div>
    );
  }

  if (submissions.length === 0) {
    return (
      <div className="bg-white border border-[#dceaf2] rounded-xl px-6 py-10 text-center">
        <Inbox className="w-7 h-7 text-[#99d3e8] mx-auto mb-2.5" />
        <p className="text-sm font-bold text-[#132533] mb-1">
          送信履歴はまだありません
        </p>
        <p className="text-xs text-[#536878]">
          フォームを送信すると、こちらに受付番号と内容の履歴が表示されます。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {submissions.map((item) => {
        const isOpen = expandedId === item.id;
        const isHighlighted = highlightId === item.id;
        const formTitle = formsById.get(item.formId)?.title || item.formId;
        const statusMeta = STATUS_META[item.status];
        const kindMeta = KIND_META[item.kind];
        const receiptCode = buildReceiptCode(item.id);

        return (
          <div
            key={item.id}
            className={`bg-white border rounded-xl overflow-hidden transition-colors ${
              isHighlighted ? 'border-[#58bde0]' : 'border-[#dceaf2]'
            }`}
          >
            <button
              type="button"
              onClick={() => setExpandedId((prev) => (prev === item.id ? null : item.id))}
              aria-expanded={isOpen}
              className="w-full px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left hover:bg-[#f7fbfd] transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#536878] mb-1">
                  <span className="font-mono font-semibold tabular-nums text-[#0c6587]">
                    {receiptCode}
                  </span>
                  <span aria-hidden="true" className="text-[#c7e6f2]">
                    ·
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatDateTime(item.createdAt)}
                  </span>
                  <span aria-hidden="true" className="text-[#c7e6f2]">
                    ·
                  </span>
                  <span>{kindMeta.shortLabel}</span>
                </div>
                <p className="text-sm font-bold text-[#132533] truncate">
                  {formTitle}
                  {item.subject ? ` — ${item.subject}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span
                  className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold border rounded-md ${statusMeta.surfaceClass} ${statusMeta.textClass} ${statusMeta.borderClass}`}
                >
                  {statusMeta.label}
                </span>
                {isOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#536878]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#536878]" />
                )}
              </div>
            </button>

            {isOpen && (
              <div className="px-4 sm:px-5 py-4 border-t border-[#edf4f8] bg-[#fafcfe] space-y-3 text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                  <div>
                    <span className="text-[#728594]">お名前：</span>
                    <span className="text-[#132533] font-medium">{item.name}</span>
                  </div>
                  {item.email && (
                    <div>
                      <span className="text-[#728594]">メール：</span>
                      <span className="text-[#132533] font-mono break-all">{item.email}</span>
                    </div>
                  )}
                  {item.keyword && (
                    <div>
                      <span className="text-[#728594]">合言葉：</span>
                      <span className="text-[#132533] font-medium">{item.keyword}</span>
                    </div>
                  )}
                  {item.address && (
                    <div className="sm:col-span-2">
                      <span className="text-[#728594]">お届け先：</span>
                      <span className="text-[#132533]">{item.address}</span>
                    </div>
                  )}
                </div>
                <div className="pt-2 border-t border-[#edf4f8]">
                  <p className="text-xs text-[#728594] mb-1">送信内容</p>
                  <p className="text-sm text-[#2f4354] whitespace-pre-wrap leading-relaxed break-words">
                    {item.body}
                  </p>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
