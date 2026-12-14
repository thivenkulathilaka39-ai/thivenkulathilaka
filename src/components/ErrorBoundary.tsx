import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#11100F] text-[#F5EFE8] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#1A1816] border border-white/10 rounded-2xl p-6 space-y-4">
            <h1 className="text-xl font-bold">Something went wrong</h1>
            <p className="text-sm text-[#A89C92] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 rounded-lg bg-[#FF8A36] text-[#17110D] text-sm font-semibold hover:bg-[#ff9c54] transition-colors cursor-pointer"
            >
              Reload THIVIFY
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
