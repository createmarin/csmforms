import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false };

  public static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled application error:', error, info);
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center px-6 py-16 bg-[#fafcfe] text-[#132533]">
          <div className="max-w-md w-full bg-white border border-[#dceaf2] leaf-shape p-8 text-center">
            <h1 className="text-xl font-bold mb-3">画面の表示中にエラーが発生しました</h1>
            <p className="text-sm text-[#536878] leading-relaxed mb-6">
              一時的な問題が発生した可能性があります。ページを再読み込みしても解消しない場合は、時間をおいて再度お試しください。
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#0e7fa8] hover:bg-[#0c6587] leaf-shape-btn transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              ページを再読み込み
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
