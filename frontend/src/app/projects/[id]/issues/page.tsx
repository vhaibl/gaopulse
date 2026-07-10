'use client';

import { useEffect, useState, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useIsFetching } from '@tanstack/react-query';
import Link from 'next/link';
import { useRepositories } from '@/lib/hooks/useRepositories';
import { useIssues } from '@/lib/hooks/useIssues';
import { useIssueSearch } from '@/lib/hooks/useIssueSearch';
import { useSyncRepository } from '@/lib/hooks/useSyncRepository';
import { Issue } from '@gaopulse/shared';

export default function IssuesPage() {
  const params = useParams();
  const projectId = params.id as string;

  // React Query hooks
  const { data: repositories = [], status: reposStatus } = useRepositories(projectId);
  const repositoryIds = useMemo(() => repositories.map(r => r.id), [repositories]);
  const { data: issues = [], status: issuesStatus, error: issuesError } = useIssues(repositoryIds);
  const { mutate: syncRepository, isPending: isSyncing } = useSyncRepository();
  const isFetching = useIsFetching();

  // Local UI state
  const [filterState, setFilterState] = useState<string>('all');
  const [filterRepo, setFilterRepo] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [initialSyncDone, setInitialSyncDone] = useState(false);

  // Debounce search query for API search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 500);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // API search with React Query
  const {
    data: searchData,
    isFetching: isSearching,
    error: searchError,
  } = useIssueSearch(projectId, debouncedQuery);

  // Auto-sync on first load
  useEffect(() => {
    if (repositoryIds.length > 0 && !initialSyncDone && !isSyncing) {
      setInitialSyncDone(true);

      // Trigger sync for all repositories in parallel
      repositoryIds.forEach(repoId => {
        syncRepository({ repositoryId: repoId, syncType: 'issues' });
      });
    }
  }, [repositoryIds.length, initialSyncDone, isSyncing, syncRepository, repositoryIds]);

  const handleSyncAll = () => {
    repositoryIds.forEach(repoId => {
      syncRepository({ repositoryId: repoId, syncType: 'issues' });
    });
  };

  // Use locally filtered issues for instant display while API search is running.
  // Once API search completes, use those results (they include cached + synced issues).
  const locallyFilteredIssues = useMemo(() => {
    if (!searchQuery.trim()) return issues;
    const lowerQuery = searchQuery.toLowerCase();
    return issues.filter((issue: Issue) =>
      issue.title.toLowerCase().includes(lowerQuery) ||
      (issue.body?.toLowerCase().includes(lowerQuery) ?? false)
    );
  }, [issues, searchQuery]);

  const displayIssues = searchData?.data ?? locallyFilteredIssues;

  const filteredIssues = useMemo(() => {
    return displayIssues.filter(issue => {
      if (filterState !== 'all' && issue.state !== filterState) return false;
      if (filterRepo !== 'all' && issue.repository_id !== filterRepo) return false;
      return true;
    });
  }, [displayIssues, filterState, filterRepo]);

  // Initial loading state
  if (reposStatus === 'pending' || issuesStatus === 'pending') {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-current border-r-transparent" />
          <p className="mt-4" style={{ color: 'var(--text-secondary)' }}>Loading issues...</p>
        </div>
      </div>
    );
  }

  const error = issuesError || searchError;

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <header className="border-b" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div>
                <Link href={`/projects/${projectId}`} className="text-sm hover:underline" style={{ color: 'var(--signal)' }}>
                  ← Back to project
                </Link>
                <h1 className="text-2xl font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                  Issues
                </h1>
              </div>
              {/* Global sync indicator */}
              {isFetching > 0 && (
                <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  <div className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-solid border-current border-r-transparent" />
                  <span>Syncing...</span>
                </div>
              )}
            </div>
            <button
              onClick={handleSyncAll}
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
          <div className="mb-4 p-3 rounded-md text-sm" style={{ background: 'var(--error-bg)', color: 'var(--error)' }}>
            {error instanceof Error ? error.message : String(error)}
          </div>
        )}

        {/* Search and Filters */}
        <div className="mb-6">
          {/* Search Bar */}
          <div className="mb-4">
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search issues by title or body..."
                className="w-full px-4 py-2 pr-10 rounded-md border text-sm"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-primary)'
                }}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-sm"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  ✕
                </button>
              )}
            </div>
            {isSearching && (
              <div className="flex items-center gap-2 text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                <div className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-solid border-current border-r-transparent" />
                <span>Searching repositories...</span>
              </div>
            )}
            {searchQuery && !isSearching && searchData && (
              <div className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                <span>
                  {searchData.count} result{searchData.count === 1 ? '' : 's'} for "{searchQuery}"
                </span>
                <span className="ml-2">
                  ({searchData.sync.successful}/{searchData.sync.total} repositories synced)
                </span>
              </div>
            )}
            {searchQuery && !isSearching && !searchData && (
              <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                Showing cached results for "{searchQuery}"
              </p>
            )}
          </div>

          {/* Filters */}
          <div className="flex gap-4 flex-wrap">
            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>State</label>
              <select
                value={filterState}
                onChange={(e) => setFilterState(e.target.value)}
                className="px-3 py-1.5 rounded-md border text-sm"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <option value="all">All</option>
                <option value="open">Open</option>
                <option value="closed">Closed</option>
              </select>
            </div>

            <div>
              <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>Repository</label>
              <select
                value={filterRepo}
                onChange={(e) => setFilterRepo(e.target.value)}
                className="px-3 py-1.5 rounded-md border text-sm"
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
        </div>

        {/* Compact Issues List */}
        {filteredIssues.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {displayIssues.length === 0
                ? 'No issues found. Click "Sync All" to fetch issues from repositories.'
                : 'No issues match the selected filters.'
              }
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredIssues.map(issue => {
              const repo = repositories.find(r => r.id === issue.repository_id);
              return (
                <Link
                  key={issue.id}
                  href={`/projects/${projectId}/issues/${issue.id}`}
                  className="block rounded-lg border hover:opacity-80 transition-opacity"
                  style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  {/* Compact single-row layout */}
                  <div className="px-3 py-2.5">
                    {/* Title - single line with truncation */}
                    <div className="flex items-center gap-2 mb-1.5">
                      <h3 className="text-sm font-semibold truncate flex-1" style={{ color: 'var(--text-primary)' }}>
                        {issue.title}
                      </h3>
                    </div>

                    {/* Metadata - all inline */}
                    <div className="flex items-center gap-3 flex-wrap text-xs" style={{ color: 'var(--text-secondary)' }}>
                      <span
                        className="px-1.5 py-0.5 rounded font-medium"
                        style={{
                          background: issue.state === 'open' ? 'var(--success-bg)' : 'var(--error-bg)',
                          color: issue.state === 'open' ? 'var(--success)' : 'var(--error)'
                        }}
                      >
                        {issue.state}
                      </span>
                      {repo && (
                        <span className="font-mono">
                          {repo.owner_name}/{repo.repo_name}
                        </span>
                      )}
                      <span>#{issue.provider_issue_id}</span>
                      <span>•</span>
                      <span>by {issue.author}</span>
                      <span>•</span>
                      <span>{new Date(issue.created_at_provider).toLocaleDateString()}</span>
                      {issue.closed_at_provider && (
                        <>
                          <span>•</span>
                          <span>closed {new Date(issue.closed_at_provider).toLocaleDateString()}</span>
                        </>
                      )}
                    </div>

                    {/* Labels - compact pills if present */}
                    {issue.labels.length > 0 && (
                      <div className="flex gap-1.5 mt-1.5 flex-wrap">
                        {issue.labels.map((label, idx) => (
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
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
