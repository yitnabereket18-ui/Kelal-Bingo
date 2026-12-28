import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  title?: string;
  onReset?: () => void;
  resetLabel?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected display error.',
    };
  }

  componentDidCatch(error: Error) {
    // Keep console detail for debugging without breaking the screen
    console.error('[Kelal Bingo] Recovered UI error:', error);
  }

  private handleReload = () => {
    try {
      window.location.reload();
    } catch {
      this.setState({ hasError: false, message: '' });
    }
  };

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isChunkError = /loading chunk|dynamically imported module|failed to fetch|importing a module script/i.test(
      this.state.message,
    );

    return (
      <div className="flex min-h-[50vh] flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-[var(--surface,#0f172a)] p-6 text-center text-[var(--fg,#f8fafc)] shadow-2xl">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-extrabold">
            {this.props.title ?? (isChunkError ? 'App Update Available' : 'Could Not Open This Screen')}
          </h2>
          <p className="mt-2 text-xs text-[var(--fg-muted,#94a3b8)] leading-relaxed">
            {isChunkError
              ? 'A newer version of Kelal Bingo was deployed. Reload once to sync the latest files — your saved balance and rounds stay safe.'
              : this.state.message}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2 text-sm font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Reload App
            </button>
            {this.props.onReset && (
              <button
                type="button"
                onClick={this.handleReset}
                className="min-h-[42px] rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20 cursor-pointer"
              >
                {this.props.resetLabel ?? 'Back to Board'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
