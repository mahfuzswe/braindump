import { Component, type ReactNode } from 'react';
import { buttonClasses } from './primitives/Button';

interface Props {
  children: ReactNode;
  /** Changing this clears a caught error, so navigating away recovers. */
  resetKey: string;
}

interface State {
  failedAt: string | null;
}

/**
 * A screen that throws while rendering shows a calm message instead of a blank page. The
 * user's cards are untouched by a render error, and saying so matters more than the details.
 * (A class because React still has no hook for catching render errors.)
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { failedAt: null };

  static getDerivedStateFromError(): Partial<State> {
    return { failedAt: '' };
  }

  override componentDidCatch(): void {
    this.setState({ failedAt: this.props.resetKey });
  }

  override componentDidUpdate(previous: Props): void {
    if (this.state.failedAt !== null && previous.resetKey !== this.props.resetKey) {
      this.setState({ failedAt: null });
    }
  }

  override render() {
    if (this.state.failedAt === null) return this.props.children;
    return (
      <div role="alert" className="max-w-[62ch]">
        <h1 tabIndex={-1} className="font-serif text-4xl font-medium tracking-tight">
          Something went wrong on this screen.
        </h1>
        <p className="mt-4 text-ink-muted">
          Your cards are safe: they are stored separately, and nothing was saved half-way. Reloading
          usually fixes it.
        </p>
        <button
          type="button"
          className={`${buttonClasses.primary} mt-6`}
          onClick={() => {
            window.location.reload();
          }}
        >
          Reload
        </button>
      </div>
    );
  }
}
