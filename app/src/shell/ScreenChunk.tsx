import { Component, Suspense, type ReactNode } from 'react';

interface ScreenChunkProps {
  fallback: ReactNode;
  children: ReactNode;
}

/**
 * Suspense for a screen in its own chunk, with a way back when the chunk does not arrive
 * (offline, or the app was updated since the page opened): a message and "Try again" in place
 * of an empty page. The browser remembers a failed module import for the life of the page, so
 * trying again means loading the page again.
 */
export class ScreenChunk extends Component<ScreenChunkProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="page">
          <div role="alert" className="panel mt-6 p-5">
            <p className="text-base font-semibold text-[var(--ink-primary)]">This page did not load</p>
            <p className="mt-1 text-base text-[var(--ink-muted)]">Check your connection and try again.</p>
            <button type="button" onClick={() => window.location.reload()} className="practise-btn btn-quiet focus-ring mt-3 px-4">
              Try again
            </button>
          </div>
        </main>
      );
    }
    return <Suspense fallback={this.props.fallback}>{this.props.children}</Suspense>;
  }
}
