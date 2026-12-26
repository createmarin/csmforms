import { useMemo, useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import {
  escapeCsvCell,
  formatDateTime,
  formatShortDate,
  parseAnswersFromBody,
  STATUS_META,
  toMillis,
} from '../lib/defaults';
import type { StudioForm, StudioSubmission, SubmissionStatus } from '../types/forms';

interface ResponseAnalyticsProps {
  submissions: StudioSubmission[];
  formsById: Map<string, StudioForm>;
}

const ALL_STATUSES: SubmissionStatus[] = ['new', 'read', 'replied', 'archived'];

interface QuestionSummary {
  question: string;
  totalResponses: number;
  isScale: boolean;
  averageScore?: number;
  counts: { label: string; count: number; percent: number }[];
  rawResponses: string[];
}

export function ResponseAnalytics({ submissions, formsById }: ResponseAnalyticsProps) {
  const [selectedFormId, setSelectedFormId] = useState<string>('all');

  const formOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const [id, form] of formsById.entries()) {
      map.set(id, form.title);
    }
    for (const sub of submissions) {
      if (!map.has(sub.formId)) map.set(sub.formId, sub.formId);
    }
    return Array.from(map.entries());
  }, [formsById, submissions]);

  const targetSubmissions = useMemo(() => {
    if (selectedFormId === 'all') return submissions;
    return submissions.filter((s) => s.formId === selectedFormId);
  }, [submissions, selectedFormId]);

  const latestSubmissionAt = useMemo(() => {
    if (targetSubmissions.length === 0) return null;
    const latest = [...targetSubmissions].sort(
      (a, b) => toMillis(b.createdAt) - toMillis(a.createdAt),
    )[0];
    return latest.createdAt;
  }, [targetSubmissions]);

  // Status distribution
  const statusCounts = useMemo(() => {
    const counts: Record<SubmissionStatus, number> = {
      new: 0,
      read: 0,
      replied: 0,
      archived: 0,
    };
    for (const s of targetSubmissions) {
      counts[s.status] += 1;
    }
    return counts;
  }, [targetSubmissions]);

  // Daily submission trend (last 7 active dates)
  const dailyTrend = useMemo(() => {
    const buckets = new Map<string, { label: string; count: number; sortKey: number }>();
    for (const sub of targetSubmissions) {
      const ms = toMillis(sub.createdAt);
      if (!ms) continue;
      const d = new Date(ms);
      const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const key = String(dayStart);
      const existing = buckets.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        buckets.set(key, {
          label: formatShortDate(sub.createdAt),
          count: 1,
          sortKey: dayStart,
        });
      }
    }
    const list = Array.from(buckets.values())
      .sort((a, b) => a.sortKey - b.sortKey)
      .slice(-10);
    const maxCount = list.reduce((m, item) => Math.max(m, item.count), 1);
    return { list, maxCount };
  }, [targetSubmissions]);

  // Parse `Q. 質問：回答` entries across target submissions
  const questionSummaries = useMemo<QuestionSummary[]>(() => {
    const byQuestion = new Map<string, string[]>();
    for (const sub of targetSubmissions) {
      const parsed = parseAnswersFromBody(sub.body);
      for (const [q, val] of Object.entries(parsed)) {
        const list = byQuestion.get(q) ?? [];
        list.push(val);
        byQuestion.set(q, list);
      }
    }

    const results: QuestionSummary[] = [];
    for (const [question, responses] of byQuestion.entries()) {
      const scaleMatches = responses.map((r) => r.match(/^(\d+)\s*\/\s*(\d+)$/));
      const allScale = responses.length > 0 && scaleMatches.every(Boolean);

      if (allScale) {
        const numbers = scaleMatches.map((m) => Number(m![1]));
        const maxScale = Number(scaleMatches[0]![2]);
        const avg =
          numbers.reduce((sum, n) => sum + n, 0) / Math.max(1, numbers.length);
        const countMap = new Map<string, number>();
        for (let i = 1; i <= maxScale; i += 1) {
          countMap.set(String(i), 0);
        }
        for (const n of numbers) {
          countMap.set(String(n), (countMap.get(String(n)) ?? 0) + 1);
        }
        results.push({
          question,
          totalResponses: responses.length,
          isScale: true,
          averageScore: Math.round(avg * 100) / 100,
          counts: Array.from(countMap.entries()).map(([label, count]) => ({
            label: `${label} / ${maxScale}`,
            count,
            percent: Math.round((count / responses.length) * 100),
          })),
          rawResponses: responses,
        });
      } else {
        // Count options (split comma-separated multi-select checkbox answers)
        const countMap = new Map<string, number>();
        let looksLikeChoices = true;
        for (const r of responses) {
          const parts = r.split(/\s*,\s*/).filter(Boolean);
          if (parts.some((p) => p.length > 40)) {
            looksLikeChoices = false;
          }
          for (const part of parts) {
            countMap.set(part, (countMap.get(part) ?? 0) + 1);
          }
        }

        if (looksLikeChoices && countMap.size <= 15) {
          const counts = Array.from(countMap.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([label, count]) => ({
              label,
              count,
              percent: Math.round((count / responses.length) * 100),
            }));
          results.push({
            question,
            totalResponses: responses.length,
            isScale: false,
            counts,
            rawResponses: responses,
          });
        } else {
          results.push({
            question,
            totalResponses: responses.length,
            isScale: false,
            counts: [],
            rawResponses: responses,
          });
        }
      }
    }

    return results;
  }, [targetSubmissions]);

  const handleExportSummaryCsv = () => {
    const questionHeaders = questionSummaries.map((q) => q.question);
    const headers = ['受付日時', 'フォーム', 'ステータス', 'お名前', ...questionHeaders, '本文'];
    const rows = targetSubmissions.map((sub) => {
      const parsed = parseAnswersFromBody(sub.body);
      return [
        formatDateTime(sub.createdAt),
        formsById.get(sub.formId)?.title || sub.formId,
        STATUS_META[sub.status].label,
        sub.name,
        ...questionHeaders.map((qh) => parsed[qh] || ''),
        sub.body,
      ];
    });
    const csvContent =
      '\uFEFF' +
      [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `csm-forms-analytics-${selectedFormId}-${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Control bar */}
      <div className="bg-white border border-[#dceaf2] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="analytics-form-select" className="text-xs font-bold text-[#536878]">
            集計対象
          </label>
          <select
            id="analytics-form-select"
            value={selectedFormId}
            onChange={(e) => setSelectedFormId(e.target.value)}
            className="px-3 py-2 text-sm font-bold text-[#132533] bg-[#f2f9fc] border border-[#c5e4f0] rounded-lg focus:border-[#0e7fa8] focus:outline-none cursor-pointer"
          >
            <option value="all">すべてのフォーム</option>
            {formOptions.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleExportSummaryCsv}
          disabled={targetSubmissions.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#2f4354] bg-[#f2f9fc] hover:bg-[#e2f2f8] disabled:opacity-50 border border-[#cfe0ea] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          質問別CSV書き出し
        </button>
      </div>

      {targetSubmissions.length === 0 ? (
        <div className="bg-white border border-[#dceaf2] rounded-xl px-6 py-12 text-center">
          <BarChart3 className="w-8 h-8 text-[#99d3e8] mx-auto mb-2.5" />
          <p className="text-sm font-bold text-[#132533] mb-1">
            まだ集計できる回答がありません
          </p>
          <p className="text-xs text-[#536878]">
            回答が集まると、日別の推移と質問ごとのグラフがここに自動表示されます。
          </p>
        </div>
      ) : (
        <>
          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-[#dceaf2] rounded-xl px-4 py-3.5">
              <p className="text-xs text-[#536878]">対象回答数</p>
              <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#0c6587]">
                {targetSubmissions.length}
              </p>
            </div>
            <div className="bg-white border border-[#dceaf2] rounded-xl px-4 py-3.5">
              <p className="text-xs text-[#536878]">質問項目数（集計済）</p>
              <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#132533]">
                {questionSummaries.length}
              </p>
            </div>
            <div className="bg-white border border-[#dceaf2] rounded-xl px-4 py-3.5 col-span-2">
              <p className="text-xs text-[#536878]">最新の回答日時</p>
              <p className="mt-1 text-lg font-mono font-semibold tabular-nums text-[#132533]">
                {formatDateTime(latestSubmissionAt)}
              </p>
            </div>
          </div>

          {/* Status & Daily trend */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-[#dceaf2] rounded-xl p-5">
              <h3 className="text-sm font-bold text-[#132533] mb-4">ステータス内訳</h3>
              <div className="space-y-3">
                {ALL_STATUSES.map((st) => {
                  const count = statusCounts[st];
                  const pct = Math.round((count / targetSubmissions.length) * 100);
                  return (
                    <div key={st}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-bold text-[#2f4354]">
                          {STATUS_META[st].label}
                        </span>
                        <span className="font-mono tabular-nums text-[#536878]">
                          {count} 件（{pct}%）
                        </span>
                      </div>
                      <div className="h-2.5 bg-[#eef5f9] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0e7fa8] rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-[#dceaf2] rounded-xl p-5">
              <h3 className="text-sm font-bold text-[#132533] mb-4">日別の回答推移</h3>
              {dailyTrend.list.length === 0 ? (
                <p className="text-xs text-[#728594]">日時データがありません。</p>
              ) : (
                <div className="flex items-end gap-2 h-36 pt-4">
                  {dailyTrend.list.map((bucket) => {
                    const heightPct = Math.max(
                      10,
                      Math.round((bucket.count / dailyTrend.maxCount) * 100),
                    );
                    return (
                      <div
                        key={bucket.label}
                        className="flex-1 flex flex-col items-center justify-end h-full min-w-0"
                        title={`${bucket.label}：${bucket.count}件`}
                      >
                        <span className="text-[11px] font-mono tabular-nums text-[#0c6587] font-bold mb-1">
                          {bucket.count}
                        </span>
                        <div
                          className="w-full max-w-[36px] bg-[#58bde0] hover:bg-[#0e7fa8] rounded-t-md transition-colors"
                          style={{ height: `${heightPct}%` }}
                        />
                        <span className="mt-1.5 text-[10px] font-mono tabular-nums text-[#536878] truncate max-w-full">
                          {bucket.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Per-question charts */}
          {questionSummaries.length === 0 ? (
            <div className="bg-white border border-[#dceaf2] rounded-xl px-5 py-8 text-center text-xs sm:text-sm text-[#536878]">
              カスタム質問（`Q. 質問：回答` 形式）の回答データはまだありません。「企画フォーム管理」で質問を追加すると自動で集計グラフが表示されます。
            </div>
          ) : (
            <div className="space-y-4">
              {questionSummaries.map((summary) => (
                <div
                  key={summary.question}
                  className="bg-white border border-[#dceaf2] rounded-xl p-5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                    <h3 className="text-sm sm:text-base font-bold text-[#132533]">
                      {summary.question}
                    </h3>
                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#536878]">
                      {summary.isScale && summary.averageScore !== undefined && (
                        <span className="text-[#0f6b69] font-bold">
                          平均 {summary.averageScore.toFixed(2)}
                        </span>
                      )}
                      <span>{summary.totalResponses} 件の回答</span>
                    </div>
                  </div>

                  {summary.counts.length > 0 ? (
                    <div className="space-y-2.5">
                      {summary.counts.map((row) => (
                        <div key={row.label}>
                          <div className="flex items-center justify-between gap-3 text-xs mb-1">
                            <span className="text-[#2f4354] truncate">{row.label}</span>
                            <span className="font-mono tabular-nums text-[#536878] shrink-0">
                              {row.count} 件（{row.percent}%）
                            </span>
                          </div>
                          <div className="h-3 bg-[#eef5f9] rounded-md overflow-hidden">
                            <div
                              className={`h-full rounded-md transition-all duration-300 ${
                                summary.isScale ? 'bg-[#17948e]' : 'bg-[#0e7fa8]'
                              }`}
                              style={{ width: `${row.percent}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <ul className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {summary.rawResponses.map((ans, idx) => (
                        <li
                          key={idx}
                          className="px-3.5 py-2 bg-[#f7fbfd] border border-[#e3eff6] rounded-lg text-xs sm:text-sm text-[#2f4354] leading-relaxed"
                        >
                          {ans}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
