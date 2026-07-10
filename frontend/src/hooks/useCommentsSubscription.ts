'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * Comment type discriminator.
 * Maps to the Supabase table name: `${type}_comments`.
 */
export type CommentType = 'issue' | 'pr' | 'document';

/**
 * Connection status of the realtime channel.
 * - 'connecting': channel is being subscribed
 * - 'connected': channel is subscribed and receiving events
 * - 'disconnected': channel error, timed out, or unmounted
 */
export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

/**
 * Author info joined from the users table.
 * Matches the shape returned by the backend API and Supabase FK join.
 */
export interface CommentAuthor {
  id: string;
  username: string | null;
  email: string | null;
}

/**
 * Base comment shape shared by all three comment tables.
 * Document comments add `text_selection` and `version_id`.
 */
export interface BaseComment {
  id: string;
  content: string;
  created_at: string;
  updated_at: string;
  user_id: string;
  user?: CommentAuthor | CommentAuthor[] | null;
  // Document-specific fields (null for issue/pr comments)
  version_id?: string | null;
  text_selection?: {
    start_offset: number;
    end_offset: number;
    selected_text: string;
    version_number?: number;
  } | null;
  // Parent id (issue_id / pr_id / document_id)
  issue_id?: string;
  pr_id?: string;
  document_id?: string;
}

/**
 * Maps a comment type to its parent foreign-key column.
 */
const PARENT_COLUMN: Record<CommentType, string> = {
  issue: 'issue_id',
  pr: 'pr_id',
  document: 'document_id',
};

/**
 * Maps a comment type to its Supabase table name.
 */
const TABLE_NAME: Record<CommentType, string> = {
  issue: 'issue_comments',
  pr: 'pr_comments',
  document: 'document_comments',
};

export interface UseCommentsSubscriptionOptions {
  /**
   * If provided, the hook will fetch the initial comment list from Supabase
   * using this query builder before subscribing to realtime changes.
   * Set to `false` to skip the initial fetch (caller manages initial data).
   */
  fetchInitial?: boolean;
}

export interface UseCommentsSubscriptionResult {
  comments: BaseComment[];
  isLoading: boolean;
  error: Error | null;
  connectionStatus: ConnectionStatus;
  /**
   * Manually refetch comments from Supabase.
   * Useful after optimistic mutations to reconcile state.
   */
  refetch: () => Promise<void>;
}

/**
 * Reusable realtime subscription hook for all comment types.
 *
 * Subscribes to a Supabase Postgres Changes channel filtered by the parent id
 * (issue_id / pr_id / document_id) and merges INSERT / UPDATE / DELETE events
 * into local state.
 *
 * @param type     - 'issue' | 'pr' | 'document'
 * @param parentId - The id of the parent (issue, PR, or document)
 * @param options  - Optional configuration
 *
 * @example
 * const { comments, connectionStatus } = useCommentsSubscription('issue', issueId);
 * const { comments, connectionStatus } = useCommentsSubscription('document', documentId);
 */
export function useCommentsSubscription(
  type: CommentType,
  parentId: string | null | undefined,
  options: UseCommentsSubscriptionOptions = {}
): UseCommentsSubscriptionResult {
  const { fetchInitial = true } = options;

  const [comments, setComments] = useState<BaseComment[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(fetchInitial && !!parentId);
  const [error, setError] = useState<Error | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('connecting');

  // Ref to avoid stale closure in the realtime callback
  const commentsRef = useRef<BaseComment[]>([]);
  commentsRef.current = comments;

  const tableName = TABLE_NAME[type];
  const filterColumn = PARENT_COLUMN[type];

  /**
   * Fetch the initial comment list from Supabase.
   * Joins the user table to get author info.
   */
  const fetchComments = useCallback(async () => {
    if (!parentId) return;

    try {
      setIsLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from(tableName)
        .select(
          type === 'document'
            ? `
            id,
            content,
            created_at,
            updated_at,
            user_id,
            document_id,
            version_id,
            text_selection,
            user:users!inner(id, username, email)
          `
            : `
            id,
            content,
            created_at,
            updated_at,
            user_id,
            ${filterColumn},
            user:users!inner(id, username, email)
          `
        )
        .eq(filterColumn, parentId)
        .order('created_at', { ascending: true });

      if (fetchError) {
        throw fetchError;
      }

      setComments((data || []) as unknown as BaseComment[]);
    } catch (err) {
      console.error(`[useCommentsSubscription] Failed to fetch ${type} comments:`, err);
      setError(err instanceof Error ? err : new Error('Failed to load comments'));
    } finally {
      setIsLoading(false);
    }
  }, [type, parentId, tableName, filterColumn]);

  // Initial fetch when parentId changes
  useEffect(() => {
    if (fetchInitial && parentId) {
      fetchComments();
    } else if (!parentId) {
      setComments([]);
      setIsLoading(false);
    }
  }, [fetchComments, fetchInitial, parentId]);

  // Realtime subscription
  useEffect(() => {
    if (!parentId) {
      setConnectionStatus('disconnected');
      return;
    }

    setConnectionStatus('connecting');

    const channel = supabase
      .channel(`${type}-comments-${parentId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: tableName,
          filter: `${filterColumn}=eq.${parentId}`,
        },
        (payload) => {
          const eventType = payload.eventType;

          if (eventType === 'INSERT') {
            const newComment = payload.new as BaseComment;
            setComments((prev) => {
              // Avoid duplicates (the initial fetch may have already included it)
              if (prev.some((c) => c.id === newComment.id)) {
                return prev;
              }
              return [...prev, newComment];
            });
          } else if (eventType === 'UPDATE') {
            const updatedComment = payload.new as BaseComment;
            setComments((prev) =>
              prev.map((c) => (c.id === updatedComment.id ? updatedComment : c))
            );
          } else if (eventType === 'DELETE') {
            const oldComment = payload.old as { id: string };
            setComments((prev) => prev.filter((c) => c.id !== oldComment.id));
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setConnectionStatus('connected');
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          setConnectionStatus('disconnected');
        }
      });

    return () => {
      supabase.removeChannel(channel);
      setConnectionStatus('disconnected');
    };
  }, [type, parentId, tableName, filterColumn]);

  return {
    comments,
    isLoading,
    error,
    connectionStatus,
    refetch: fetchComments,
  };
}
