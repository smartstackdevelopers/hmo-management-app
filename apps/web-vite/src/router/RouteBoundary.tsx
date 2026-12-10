import { Component, type ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";
import { NotFoundSignal, RedirectSignal } from "@/compat/navigation";

type State = { error: unknown };

export class RouteBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error };
  }

  override render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
    if (error instanceof RedirectSignal) return <Navigate to={error.url} replace />;
    if (error instanceof NotFoundSignal) {
      return (
        <main className="mx-auto max-w-lg px-6 py-24 text-center">
          <h1 className="text-2xl font-bold text-slate-900">Page not found</h1>
          <p className="mt-2 text-sm text-slate-600">We could not find what you were looking for.</p>
          <Link to="/dashboard" className="mt-6 inline-block text-sm font-semibold text-brand-700 hover:underline">
            Back to dashboard
          </Link>
        </main>
      );
    }
    const message = error instanceof Error ? error.message : "Something went wrong.";
    return (
      <main className="mx-auto max-w-lg px-6 py-24 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Something went wrong</h1>
        <p className="mt-2 text-sm text-slate-600">{message}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
        >
          Reload
        </button>
      </main>
    );
  }
}
