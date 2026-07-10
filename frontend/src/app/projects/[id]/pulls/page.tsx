'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useRepositories } from '@/lib/hooks/useRepositories';
import { usePullRequests } from '@/lib/hooks/usePullRequests';
import { useSyncRepository } from '@/lib/hooks/useSyncRepository';
import GlobalSyncIndicator from '@/components/GlobalSyncIndicator';

export default function PullRequestsPage() {
  const params = useParams();
  const projectId = params.id as string;

  const [filterState, setFilterState] = useState<string>('all');
  const [filterRepo, setFilterRepo] = useState<string>('all');
  const [initialSyncDone, setInitialSyncDone] = useState(false);

  // React Query hooks
  const { data: repositories = [], status: repoStatus, error: repoError } = useRepositories(projectId);
  const repositoryIds = repositories.map(r => r.id);
  const { data: prs = [], status: prsStatus, error: prsError, isFetching } = usePullRequests(repositoryIds);
  const { mutate: syncRepo, isPending: isSyncing } = useSyncRepository();

  // Auto-sync on mount when repositories are loaded
  useEffect(() => {
    if (repositories.length > 0 && !isSyncing && !initialSyncDone) {
      setInitialSyncDone(true);
      syncAllRepositories();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repositories.length, initialSyncDone]);

  const syncAllRepositories = () => {
    repositories.forEach(repo => {
      syncRepo(
        { repositoryId: repo.id, syncType: 'pull_requests' },
        {
          onError: (error) => {
            console.error(`Failed to sync repository ${repo.id}:`, error);
          }
        }
      );
    });
  };

  const filteredPRs = prs.filter(pr => {
    if (filterState !== 'all') {
      const prStatus = pr.merged_at_provider ? 'merged' : pr.state;
      if (prStatus !== filterState) return false;
    }
    if (filterRepo !== 'all' && pr.repository_id !== filterRepo) return false;
    return true;
  });

  // Handle loading state
  if (repoStatus === 'pending' || prsStatus === 'pending') {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-current border-r-transparent" />
          <p className="mt-4" style={{ color: 'var(--text-secondary)' }}>Loading pull requests...</p>
        </div>
      </div>
    );
  }

  // Handle errors
  const error = repoError || prsError;
  if (error && repositories.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="text-center">
          <p style={{ color: 'var(--error)' }}>Failed to load data</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 rounded-md"
            style={{ background: 'var(--signal)', color: 'white' }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <GlobalSyncIndicator />

      <header className="border-b" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div>
              <Link href={`/projects/${projectId}`} className="text-sm hover:underline" style={{ color: 'var(--signal)' }}>
                ← Back to project
              </Link>
              <h1 className="text-2xl font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                Pull Requests
              </h1>
            </div>
            <button
              onClick={syncAllRepositories}
              disabled={isSyncing || repositories.length === 0}
              className="px-4 py-2 rounded-md disabled:opacity-50 transition-opacity"
              style={{
                background: 'var(--signal)',
                color: 'white',
                cursor: isSyncing ? 'not-allowed' : 'pointer'
              }}
            >
              {isSyncing ? 'Syncing...' : 'Sync All'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-4 p-3 rounded-md" style={{ background: 'var(--error-bg)', color: 'var(--error)' }}>
            {error.message || 'An error occurred'}
          </div>
        )}

        {/* Background sync indicator */}
        {isFetching && !isSyncing && (
          <div className="mb-4 p-2 rounded-md text-sm" style={{ background: 'var(--accent-bg)', color: 'var(--text-secondary)' }}>
            Refreshing data...
          </div>
        )}

        {/* Filters */}
        <div className="flex gap-4 mb-6">
          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--text-secondary)' }}>State</label>
            <select
              value={filterState}
              onChange={(e) => setFilterState(e.target.value)}
              className="px-3 py-2 rounded-md border text-sm"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            >
              <option value="all">All</option>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
              <option value="merged">Merged</option>
            </select>
          </div>

          <div>
            <label className="block text-sm mb-1" style={{ color: 'var(--text-secondary)' }}>Repository</label>
            <select
              value={filterRepo}
              onChange={(e) => setFilterRepo(e.target.value)}
              className="px-3 py-2 rounded-md border text-sm"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            >
              <option value="all">All Repositories</option>
              {repositories.map(repo => (
                <option key={repo.id} value={repo.id}>
                  {repo.owner_name}/{repo.repo_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* PRs List - Compact Design */}
        {filteredPRs.length === 0 ? (
          <div className="text-center py-12">
            <p style={{ color: 'var(--text-secondary)' }}>
              {prs.length === 0
                ? 'No pull requests found. Click "Sync All" to fetch PRs from repositories.'
                : 'No pull requests match the selected filters.'
              }
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredPRs.map(pr => {
              const repo = repositories.find(r => r.id === pr.repository_id);
              const statusColor = pr.merged_at_provider
                ? 'var(--signal)'
                : pr.state === 'open'
                ? 'var(--success)'
                : 'var(--error)';
              const statusBg = pr.merged_at_provider
                ? 'var(--accent-bg)'
                : pr.state === 'open'
                ? 'var(--success-bg)'
                : 'var(--error-bg)';
              const statusText = pr.merged_at_provider ? 'merged' : pr.state;

              const createdDate = new Date(pr.created_at_provider);
              const updatedDate = new Date(pr.updated_at_provider);
              const displayDate = pr.merged_at_provider
                ? `merged ${new Date(pr.merged_at_provider).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                : pr.state === 'closed'
                ? `closed ${updatedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                : `opened ${createdDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

              return (
                <Link
                  key={pr.id}
                  href={`/projects/${projectId}/pulls/${pr.id}`}
                  className="p-3 rounded-lg border hover:border-opacity-80 transition-all block"
                  style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  {/* Title - single line with truncation */}
                  <h3
                    className="text-base font-semibold mb-1 truncate"
                    style={{ color: 'var(--text-primary)' }}
                    title={pr.title}
                  >
                    {pr.title}
                  </h3>

                  {/* Metadata line - status, repo, number, author, date */}
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span
                      className="px-2 py-0.5 text-xs rounded font-medium"
                      style={{ background: statusBg, color: statusColor }}
                    >
                      {statusText}
                    </span>
                    {repo && (
                      <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {repo.owner_name}/{repo.repo_name}
                      </span>
                    )}
                    <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      #{pr.provider_pr_id}
                    </span>
                    <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      •
                    </span>
                    <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      by {pr.author}
                    </span>
                    <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      •
                    </span>
                    <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {displayDate}
                    </span>
                  </div>

                  {/* Branch info - compact format */}
                  <div className="text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
                    <span className="font-mono">{pr.source_branch}</span>
                    <span className="mx-1">→</span>
                    <span className="font-mono">{pr.target_branch}</span>
                  </div>

                  {/* Labels - compact pills */}
                  {pr.labels.length > 0 && (
                    <div className="flex gap-1 flex-wrap">
                      {pr.labels.map((label, idx) => (
                        <span
                          key={idx}
                          className="px-1.5 py-0.5 text-xs rounded"
                          style={{ background: 'var(--accent-bg)', color: 'var(--text-primary)' }}
                        >
                          {label}
                        </span>
                      ))}
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
