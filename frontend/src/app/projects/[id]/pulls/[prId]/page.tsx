'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCommentsSubscription } from '@/hooks/useCommentsSubscription';
import { ConnectionBadge } from '@/components/ConnectionBadge';

interface PullRequest {
  id: string;
  repository_id: string;
  provider_pr_id: string | number;
  title: string;
  state: string;
  source_branch: string;
  target_branch: string;
  author: string;
  created_at_provider: string;
  updated_at_provider: string;
  merged_at_provider: string | null;
  repository: {
    id: string;
    display_name: string;
    owner_name: string;
    repo_name: string;
    provider: string;
  };
}

export default function PullRequestDetailPage() {
  const params = useParams();
  const router = useRouter();
  const prId = params.prId as string;
  const projectId = params.id as string;

  const [pr, setPr] = useState<PullRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [commentContent, setCommentContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Realtime subscription for PR comments
  const {
    comments,
    isLoading: commentsLoading,
    error: commentsError,
    connectionStatus,
    refetch,
  } = useCommentsSubscription('pr', prId);

  useEffect(() => {
    loadData();
  }, [prId]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const { supabase } = await import('@/lib/supabase');
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        router.push('/login');
        return;
      }

      // Load PR from Supabase directly
      const { data: prData, error: prError } = await supabase
        .from('pull_requests')
        .select(`
          *,
          repository:repositories!inner(id, display_name, owner_name, repo_name, provider, project_id)
        `)
        .eq('id', prId)
        .single();

      if (prError || !prData) {
        throw new Error('Pull request not found');
      }

      setPr(prData);
    } catch (err) {
      console.error('Failed to load data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!commentContent.trim()) return;

    try {
      setSubmitting(true);

      const { supabase } = await import('@/lib/supabase');
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) return;

      const token = session.access_token;
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

      const res = await fetch(`${apiUrl}/pull-requests/${prId}/comments`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content: commentContent }),
      });

      if (!res.ok) {
        throw new Error('Failed to create comment');
      }

      setCommentContent('');
      // Realtime subscription will pick up the INSERT event automatically.
      await refetch();
    } catch (err) {
      console.error('Failed to create comment:', err);
      setError('Failed to create comment');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-current border-r-transparent" />
          <p className="mt-4" style={{ color: 'var(--text-secondary)' }}>Loading pull request...</p>
        </div>
      </div>
    );
  }

  if (error || !pr) {
    return (
      <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="p-4 rounded-md" style={{ background: 'var(--error-bg)', color: 'var(--error)' }}>
            {error || 'Pull request not found'}
          </div>
          <Link href={`/projects/${projectId}/pulls`} className="mt-4 inline-block text-sm hover:underline" style={{ color: 'var(--signal)' }}>
            ← Back to pull requests
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <header className="border-b" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <Link href={`/projects/${projectId}/pulls`} className="text-sm hover:underline" style={{ color: 'var(--signal)' }}>
            ← Back to pull requests
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* PR Header */}
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <span
              className="px-2 py-1 text-xs rounded"
              style={{
                background: 'var(--error-bg)',
                color: 'var(--error)'
              }}
            >
              {pr.state}
            </span>
            {pr.merged_at_provider && (
              <span
                className="px-2 py-1 text-xs rounded"
                style={{
                  background: 'var(--accent-amber-bg)',
                  color: 'var(--accent-amber)'
                }}
              >
                merged
              </span>
            )}
            <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {pr.repository.owner_name}/{pr.repository.repo_name} #{pr.provider_pr_id}
            </span>
          </div>

          <h1 className="text-3xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
            {pr.title}
          </h1>

          <div className="flex items-center gap-4 text-sm" style={{ color: 'var(--text-secondary)' }}>
            <span>by {pr.author}</span>
            <span>Created {new Date(pr.created_at_provider).toLocaleDateString()}</span>
            {pr.merged_at_provider && (
              <span>Merged {new Date(pr.merged_at_provider).toLocaleDateString()}</span>
            )}
          </div>

          {/* Branch info */}
          <div className="mt-4 p-3 rounded-lg border" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Branches:
              </span>
            </div>
            <div className="flex gap-2 text-sm">
              <span className="align-middle">
                <span className="px-2 py-1 rounded text-xs font-mono" style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)' }}>
                  {pr.source_branch}
                </span>
                <span className="mx-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                  →
                </span>
                <span className="align-middle">
                  <span className="px-2 py-1 rounded text-xs font-mono" style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)' }}>
                    {pr.target_branch}
                  </span>
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Comments Section */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
              Comments ({comments.length})
            </h2>
            <ConnectionBadge status={connectionStatus} className="text-sm" />
          </div>

          {commentsError && (
            <div
              className="p-3 rounded-md mb-4"
              style={{ background: 'var(--error-bg)', color: 'var(--error)' }}
            >
              {commentsError.message || 'Failed to load comments'}
            </div>
          )}

          {commentsLoading && comments.length === 0 ? (
            <p className="text-center py-8" style={{ color: 'var(--text-secondary)' }}>
              Loading comments...
            </p>
          ) : comments.length === 0 ? (
            <p className="text-center py-8" style={{ color: 'var(--text-secondary)' }}>
              No comments yet. Be the first to comment!
            </p>
          ) : (
            <div className="space-y-4 mb-6">
              {comments.map((comment, index) => (
                <div
                  key={comment.id}
                  className="p-4 rounded-lg border animate-slide-in"
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--border)',
                    animationDelay: `${index * 0.1}s`,
                  }}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {(() => {
                          const u = Array.isArray(comment.user) ? comment.user[0] : comment.user;
                          return u?.username || u?.email || 'Anonymous';
                        })()}
                      </span>
                      <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                        {new Date(comment.created_at).toLocaleString()}
                      </span>
                      {comment.created_at !== comment.updated_at && (
                        <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          (edited)
                        </span>
                      )}
                    </div>
                  </div>

                  <pre className="whitespace-pre-wrap font-sans" style={{ color: 'var(--text-primary)' }}>
                    {comment.content}
                  </pre>
                </div>
              ))}
            </div>
          )}

          {/* Add Comment Form */}
          <form onSubmit={handleSubmitComment}>
            <textarea
              value={commentContent}
              onChange={(e) => setCommentContent(e.target.value)}
              placeholder="Write a comment..."
              className="w-full px-3 py-2 rounded-md border mb-2"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)'
              }}
              rows={4}
              required
            />
            <button
              type="submit"
              disabled={submitting || !commentContent.trim()}
              className="px-4 py-2 rounded-md disabled:opacity-50"
              style={{
                background: 'var(--signal)',
                color: 'white',
                cursor: submitting || !commentContent.trim() ? 'not-allowed' : 'pointer'
              }}
            >
              {submitting ? 'Posting...' : 'Post Comment'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
