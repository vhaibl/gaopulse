'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCommentsSubscription } from '@/hooks/useCommentsSubscription';
import { ConnectionBadge } from '@/components/ConnectionBadge';

interface Issue {
  id: string;
  repository_id: string;
  provider_issue_id: string | number;
  title: string;
  state: string;
  author: string;
  body: string;
  labels: string[];
  assignees: string[];
  created_at_provider: string;
  updated_at_provider: string;
  closed_at_provider: string | null;
  repository: {
    id: string;
    display_name: string;
    owner_name: string;
    repo_name: string;
    provider: string;
  };
}

export default function IssueDetailPage() {
  const params = useParams();
  const router = useRouter();
  const issueId = params.issueId as string;
  const projectId = params.id as string;

  const [issue, setIssue] = useState<Issue | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [commentContent, setCommentContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  // Realtime subscription for issue comments
  const {
    comments,
    isLoading: commentsLoading,
    error: commentsError,
    connectionStatus,
    refetch,
  } = useCommentsSubscription('issue', issueId);

  useEffect(() => {
    loadData();
  }, [issueId]);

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

      setCurrentUserId(session.user.id);

      // Load issue from Supabase directly to get repository info
      const { data: issueData, error: issueError } = await supabase
        .from('issues')
        .select(`
          *,
          repository:repositories!inner(id, display_name, owner_name, repo_name, provider, project_id)
        `)
        .eq('id', issueId)
        .single();

      if (issueError || !issueData) {
        throw new Error('Issue not found');
      }

      setIssue(issueData);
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

      const res = await fetch(`${apiUrl}/issues/${issueId}/comments`, {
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
      // Refetch as a fallback in case realtime is disconnected.
      await refetch();
    } catch (err) {
      console.error('Failed to create comment:', err);
      setError('Failed to create comment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditComment = async (commentId: string) => {
    if (!editContent.trim()) return;

    try {
      const { supabase } = await import('@/lib/supabase');
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) return;

      const token = session.access_token;
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

      const res = await fetch(`${apiUrl}/comments/${commentId}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content: editContent }),
      });

      if (!res.ok) {
        throw new Error('Failed to update comment');
      }

      setEditingCommentId(null);
      setEditContent('');
      // Realtime will update via UPDATE event; refetch as fallback.
      await refetch();
    } catch (err) {
      console.error('Failed to update comment:', err);
      setError('Failed to update comment');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!confirm('Are you sure you want to delete this comment?')) return;

    try {
      const { supabase } = await import('@/lib/supabase');
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) return;

      const token = session.access_token;
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

      const res = await fetch(`${apiUrl}/comments/${commentId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        throw new Error('Failed to delete comment');
      }

      // Realtime will remove via DELETE event; refetch as fallback.
      await refetch();
    } catch (err) {
      console.error('Failed to delete comment:', err);
      setError('Failed to delete comment');
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-current border-r-transparent" />
          <p className="mt-4" style={{ color: 'var(--text-secondary)' }}>Loading issue...</p>
        </div>
      </div>
    );
  }

  if (error || !issue) {
    return (
      <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="p-4 rounded-md" style={{ background: 'var(--error-bg)', color: 'var(--error)' }}>
            {error || 'Issue not found'}
          </div>
          <Link href={`/projects/${projectId}/issues`} className="mt-4 inline-block text-sm hover:underline" style={{ color: 'var(--signal)' }}>
            ← Back to issues
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <header className="border-b" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <Link href={`/projects/${projectId}/issues`} className="text-sm hover:underline" style={{ color: 'var(--signal)' }}>
            ← Back to issues
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Issue Header */}
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <span
              className="px-2 py-1 text-xs rounded"
              style={{
                background: issue.state === 'open' ? 'var(--success-bg)' : 'var(--error-bg)',
                color: issue.state === 'open' ? 'var(--success)' : 'var(--error)'
              }}
            >
              {issue.state}
            </span>
            <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {issue.repository.owner_name}/{issue.repository.repo_name} #{issue.provider_issue_id}
            </span>
          </div>

          <h1 className="text-3xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
            {issue.title}
          </h1>

          <div className="flex items-center gap-4 text-sm" style={{ color: 'var(--text-secondary)' }}>
            <span>by {issue.author}</span>
            <span>Created {new Date(issue.created_at_provider).toLocaleDateString()}</span>
            {issue.closed_at_provider && (
              <span>Closed {new Date(issue.closed_at_provider).toLocaleDateString()}</span>
            )}
          </div>

          {issue.labels.length > 0 && (
            <div className="flex gap-2 mt-3">
              {issue.labels.map((label, idx) => (
                <span
                  key={idx}
                  className="px-2 py-1 text-xs rounded"
                  style={{ background: 'var(--accent-bg)', color: 'var(--text-primary)' }}
                >
                  {label}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Issue Body */}
        {issue.body && (
          <div className="p-4 rounded-lg border mb-8" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
            <pre className="whitespace-pre-wrap font-sans" style={{ color: 'var(--text-primary)' }}>
              {issue.body}
            </pre>
          </div>
        )}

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
                  className="p-4 rounded-lg border transition-all duration-200"
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--border)',
                    // Add staggered animation for new comments
                    animationDelay: `${index * 0.1}s`,
                  }}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className="shrink-0">
                        <div
                          className="inline-block rounded-full px-3 py-1 text-xs font-medium"
                          style={{
                            background: 'var(--surface-2)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {(() => {
                            const u = Array.isArray(comment.user) ? comment.user[0] : comment.user;
                            return u?.username || u?.email || 'Anonymous';
                          })()}
                        </div>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {(() => {
                            const u = Array.isArray(comment.user) ? comment.user[0] : comment.user;
                            return u?.username || u?.email || 'Anonymous';
                          })()}
                        </span>
                        <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {new Date(comment.created_at).toLocaleString()}
                          {comment.created_at !== comment.updated_at && (
                            <span className="ml-1" style={{ color: 'var(--text-secondary)' }}>
                              (edited)
                            </span>
                          )}
                        </span>
                      </div>
                    </div>

                    {currentUserId === comment.user_id && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            setEditingCommentId(comment.id);
                            setEditContent(comment.content);
                          }}
                          className="text-xs px-2 py-1 rounded hover:opacity-80"
                          style={{ background: 'var(--accent-bg)', color: 'var(--text-primary)' }}
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDeleteComment(comment.id)}
                          className="text-xs px-2 py-1 rounded hover:opacity-80"
                          style={{ background: 'var(--error-bg)', color: 'var(--error)' }}
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>

                  {editingCommentId === comment.id ? (
                    <div className="animate-slide-in">
                      <textarea
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border mb-2"
                        style={{
                          background: 'var(--bg)',
                          borderColor: 'var(--border)',
                          color: 'var(--text-primary)'
                        }}
                        rows={3}
                      />
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleEditComment(comment.id)}
                          className="px-3 py-1 text-sm rounded-md"
                          style={{ background: 'var(--signal)', color: 'white' }}
                        >
                          Save
                        </button>
                        <button
                          onClick={() => {
                            setEditingCommentId(null);
                            setEditContent('');
                          }}
                          className="px-3 py-1 text-sm rounded-md"
                          style={{ background: 'var(--accent-bg)', color: 'var(--text-primary)' }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <pre className="whitespace-pre-wrap font-sans" style={{ color: 'var(--text-primary)' }}>
                      {comment.content}
                    </pre>
                  )}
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
