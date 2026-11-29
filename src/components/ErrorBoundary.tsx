import {Component, ErrorInfo, ReactNode} from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected application error.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-white text-black p-[7px] flex flex-col items-center justify-center gap-[7px]">
          <div className="w-full max-w-md border-2 border-black bg-rose-200 p-2 flex flex-col gap-[7px]">
            <div className="bg-rose-400 border border-black px-1 py-0.5 text-[12px] font-bold uppercase">
              SYNC / APP ERROR
            </div>
            <div className="bg-white border border-black p-1 text-[11px] font-bold break-words">
              {this.state.errorMessage}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[30px] p-0 bg-amber-300 text-black border border-black text-[12px] font-bold uppercase"
            >
              RELOAD APP
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
