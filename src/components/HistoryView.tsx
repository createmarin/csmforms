import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getReadableFirestoreMessage } from '../lib/firebase';
import { fetchMySubmissions } from '../lib/firestoreService';
import type { StudioForm, StudioSubmission } from '../types/forms';
import { CsmIdLogo } from './CsmIdLogo';
import { SubmissionHistoryList } from './SubmissionHistoryList';

interface HistoryViewProps {
  formsById: Map<string, StudioForm>;
  onBack: () => void;
}

export function HistoryView({ formsById, onBack }: HistoryViewProps) {
  const { authReady, user, isSigningIn, signInWithGoogle } = useAuth();
  const [submissions, setSubmissions] = useState<StudioSubmission[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const list = await fetchMySubmissions(user.uid);
      setSubmissions(list);
    } catch (err) {
      setErrorMessage(getReadableFirestoreMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authReady && user) {
      void loadHistory();
    }
  }, [authReady, user, loadHistory]);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-16 sm:pt-8 sm:pb-20">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2f4354] hover:text-[#0e7fa8] transition-colors whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          フォーム一覧に戻る
        </button>

        {user && (
          <button
            type="button"
            onClick={() => void loadHistory()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0c6587] bg-[#ebf6fb] hover:bg-[#daf0f8] border border-[#c5e4f0] leaf-shape-btn transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            更新
          </button>
        )}
      </div>

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#132533] mb-1.5">自分の送信履歴</h1>
        <p className="text-sm text-[#536878]">
          現在ログイン中の <CsmIdLogo /> から送信されたメッセージ・お問い合わせ・企画応募の履歴を確認できます。
        </p>
      </div>

      {!authReady ? (
        <div className="h-32 bg-white border border-[#dceaf2] rounded-xl animate-pulse" />
      ) : !user ? (
        <div className="bg-white border border-[#dceaf2] leaf-shape p-8 text-center">
          <img
            src="/assets/aistudio/CSM-ID_______3c9593d1.png"
            alt="CSM-ID"
            className="h-9 w-auto object-contain mx-auto mb-4"
          />
          <p className="text-base font-bold text-[#132533] mb-2">
            送信履歴を表示するにはログインが必要です
          </p>
          <p className="text-sm text-[#536878] mb-6">
            送信時と同じ <CsmIdLogo />（Googleアカウント）でログインしてください。
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={isSigningIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#132533] bg-white hover:bg-[#f2f9fc] border border-[#b9dfee] hover:border-[#58bde0] leaf-shape-btn transition-colors cursor-pointer"
          >
            <img
              src="/assets/aistudio/CSM-ID_______3c9593d1.png"
              alt=""
              className="h-5 w-auto object-contain shrink-0"
            />
            <span>{isSigningIn ? '接続中...' : 'でログイン'}</span>
          </button>
        </div>
      ) : (
        <SubmissionHistoryList
          submissions={submissions}
          formsById={formsById}
          isLoading={isLoading}
          errorMessage={errorMessage}
          onRefresh={() => void loadHistory()}
        />
      )}
    </div>
  );
}
