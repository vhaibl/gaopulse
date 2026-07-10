/**
 * Comment color assignment system
 *
 * Colors are assigned to authors in the context of a specific document.
 * The first unique author to comment gets color 0, the second gets color 1, etc.
 *
 * This ensures:
 * - All comments by the same author have the same color within a document
 * - Colors are deterministic and predictable
 * - No color conflicts between different users
 * - Visual differentiation when comments overlap (rgba blending)
 *
 * @example
 * ```typescript
 * const comments = await fetchDocumentComments(documentId);
 * const colorMap = assignColorsByAuthor(comments);
 * const myColor = getCommentColor(comments[0], colorMap);
 * const highlightable = getHighlightableComments(comments);
 * const authorMap = getAuthorColorMap(comments);
 * const myComments = getCommentsByAuthor(comments, currentUserId);
 * ```
 */

export const COMMENT_COLORS = [
  { bg: 'rgba(13, 148, 136, 0.25)', solid: '#0d9488', name: 'teal' },      // teal (replaces blue)
  { bg: 'rgba(240, 180, 41, 0.25)', solid: '#f0b429', name: 'amber' },     // amber (design system accent)
  { bg: 'rgba(239, 68, 68, 0.25)', solid: '#ef4444', name: 'red' },        // red
  { bg: 'rgba(34, 197, 94, 0.25)', solid: '#22c55e', name: 'green' },      // green
  { bg: 'rgba(8, 145, 178, 0.25)', solid: '#0891b2', name: 'cyan' },       // dark cyan (replaces purple)
  { bg: 'rgba(236, 72, 153, 0.25)', solid: '#ec4899', name: 'pink' },      // pink
  { bg: 'rgba(14, 165, 233, 0.25)', solid: '#0ea5e9', name: 'sky' },       // sky blue
  { bg: 'rgba(249, 115, 22, 0.25)', solid: '#f97316', name: 'orange' },    // orange
] as const;

export type Color = typeof COMMENT_COLORS[number];
export type ColorMap = Map<string, Color>;

export interface DocumentComment {
  id: string;
  user_id: string;
  author_name?: string;
  text_selection?: {
    start_offset: number;
    end_offset: number;
    selected_text: string;
    version_number?: number;
  } | null;
  created_at: string;
}

/**
 * Assign colors to authors based on their first appearance in the document.
 * Authors are sorted by the timestamp of their first comment (earliest first).
 * Returns a map of userId -> color config.
 *
 * @param comments - Array of document comments
 * @returns Map of userId to color configuration
 *
 * @example
 * ```typescript
 * const comments = [
 *   { id: '1', user_id: 'alice', created_at: '2026-07-07T10:00:00Z', ... },
 *   { id: '2', user_id: 'bob', created_at: '2026-07-07T09:00:00Z', ... },
 *   { id: '3', user_id: 'alice', created_at: '2026-07-07T11:00:00Z', ... },
 * ];
 * const colorMap = assignColorsByAuthor(comments);
 * // bob gets color 0 (first to comment at 09:00)
 * // alice gets color 1 (second to comment at 10:00)
 * ```
 */
export function assignColorsByAuthor(
  comments: DocumentComment[]
): ColorMap {
  // Track the earliest timestamp for each author
  const authorFirstAppearance = new Map<string, number>();

  for (const comment of comments) {
    const timestamp = new Date(comment.created_at).getTime();
    const existingTimestamp = authorFirstAppearance.get(comment.user_id);

    if (existingTimestamp === undefined || timestamp < existingTimestamp) {
      authorFirstAppearance.set(comment.user_id, timestamp);
    }
  }

  // Sort authors by their first comment timestamp
  const uniqueAuthors = Array.from(authorFirstAppearance.entries())
    .sort((a, b) => a[1] - b[1])
    .map(([userId]) => userId);

  // Assign colors in order
  const colorMap: ColorMap = new Map();

  uniqueAuthors.forEach((userId, index) => {
    const colorIndex = index % COMMENT_COLORS.length;
    colorMap.set(userId, COMMENT_COLORS[colorIndex]);
  });

  return colorMap;
}

/**
 * Get the color for a specific comment based on its author.
 * Falls back to the first color if the author is not in the color map.
 *
 * @param comment - The comment to get the color for
 * @param colorMap - Map of userId to color (from assignColorsByAuthor)
 * @returns Color configuration for the comment's author
 */
export function getCommentColor(
  comment: DocumentComment,
  colorMap: ColorMap
): Color {
  return colorMap.get(comment.user_id) || COMMENT_COLORS[0];
}

/**
 * Get all comments that have text selections (for highlighting).
 * Filters out comments without text_selection or with null text_selection.
 *
 * @param comments - Array of document comments
 * @returns Comments that have valid text selections
 */
export function getHighlightableComments(
  comments: DocumentComment[]
): DocumentComment[] {
  return comments.filter(c => c.text_selection !== null && c.text_selection !== undefined);
}

/**
 * Convenience wrapper around assignColorsByAuthor.
 * Returns a map of userId -> color for all authors in the provided comments.
 *
 * @param comments - Array of document comments
 * @returns Map of userId to color configuration
 *
 * @example
 * ```typescript
 * const comments = await fetchComments(docId);
 * const authorColors = getAuthorColorMap(comments);
 * const aliceColor = authorColors.get('alice-user-id');
 * ```
 */
export function getAuthorColorMap(
  comments: DocumentComment[]
): ColorMap {
  return assignColorsByAuthor(comments);
}

/**
 * Filter comments by a specific author (user_id).
 * Useful for showing "my comments" or filtering by contributor.
 *
 * @param comments - Array of document comments
 * @param userId - The user_id to filter by
 * @returns All comments authored by the specified user
 *
 * @example
 * ```typescript
 * const allComments = await fetchComments(docId);
 * const myComments = getCommentsByAuthor(allComments, currentUserId);
 * const bobComments = getCommentsByAuthor(allComments, 'bob-user-id');
 * ```
 */
export function getCommentsByAuthor(
  comments: DocumentComment[],
  userId: string
): DocumentComment[] {
  return comments.filter(c => c.user_id === userId);
}
