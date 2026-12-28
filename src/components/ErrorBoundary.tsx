import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    // Prevent uncaught React render errors from crashing into a blank screen on APK/mobile WebViews
  }

  handleReload = () => {
    this.setState({ hasError: false });
    try {
      window.location.reload();
    } catch {
      // ignore
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-[100dvh] w-full items-center justify-center bg-[#050507] px-6 text-center text-white">
          <div className="w-full max-w-xs rounded-3xl border border-white/15 bg-white/[0.06] p-6 backdrop-blur-md">
            <img
              src="/app-icon.png"
              alt="Voidcam"
              className="mx-auto mb-3 h-14 w-14 rounded-2xl object-cover"
            />
            <h1 className="text-base font-bold text-white">Voidcam Camera</h1>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
              Terjadi gangguan sementara pada tampilan kamera. Ketuk tombol di bawah untuk memulihkan dengan cepat.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-4 w-full rounded-xl bg-violet-500 px-4 py-2.5 text-xs font-semibold text-white active:scale-95"
            >
              Muat Ulang Kamera
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
