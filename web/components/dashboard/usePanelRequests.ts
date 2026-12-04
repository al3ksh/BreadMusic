import { useCallback } from 'react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/components/ui/ToastProvider';

// What the panels shared with the Activity expect: library calls and short notices.
export function usePanelRequests(guildId: string) {
  const toast = useToast();

  const libraryRequest = useCallback(<T,>(path: string, body?: Record<string, unknown>) => (
    apiFetch<T>(`/guilds/${guildId}/library${path}`, body ? { method: 'POST', body: JSON.stringify(body) } : {})
  ), [guildId]);

  const notify = useCallback((message: string, tone: 'success' | 'error' | 'info') => toast[tone](message), [toast]);

  // Always false, so callers can return it as "nothing was applied".
  const reportError = useCallback((error: unknown, fallback: string) => {
    const status = (error as { status?: number })?.status;
    notify(error instanceof Error && error.message ? error.message : fallback, status === 409 ? 'info' : 'error');
    return false;
  }, [notify]);

  return { libraryRequest, notify, reportError };
}
