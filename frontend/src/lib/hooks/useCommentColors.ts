import { useMemo } from 'react';
import {
  assignColorsByAuthor,
  getCommentColor as getColorForComment,
  type DocumentComment,
  type Color as CommentColor,
  type ColorMap,
} from '../commentColors';

export type { CommentColor };

/**
 * React hook for managing comment color assignments.
 * Memoizes color map computation based on comments array.
 *
 * Colors are assigned to authors based on their first comment timestamp.
 * The hook re-computes only when the comments array changes.
 *
 * @param comments - Array of document comments
 * @returns Object with colorMap, getCommentColor, and getAuthorColor functions
 *
 * @example
 * ```typescript
 * function CommentList({ comments }: { comments: DocumentComment[] }) {
 *   const { getCommentColor, getAuthorColor } = useCommentColors(comments);
 *
 *   return (
 *     <div>
 *       {comments.map(comment => (
 *         <div
 *           key={comment.id}
 *           style={{ backgroundColor: getCommentColor(comment).bg }}
 *         >
 *           {comment.text}
 *         </div>
 *       ))}
 *     </div>
 *   );
 * }
 * ```
 */
export function useCommentColors(comments: DocumentComment[]): {
  colorMap: ColorMap;
  getCommentColor: (comment: DocumentComment) => CommentColor;
  getAuthorColor: (userId: string) => CommentColor | undefined;
} {
  // Memoize color map computation - only recompute when comments array changes
  const colorMap = useMemo(() => {
    if (!comments || comments.length === 0) {
      console.log('[useCommentColors] No comments, returning empty map');
      return new Map();
    }
    const map = assignColorsByAuthor(comments);
    console.log('[useCommentColors] Computed color map:', {
      commentsCount: comments.length,
      mapSize: map.size,
      colors: Array.from(map.entries()).map(([userId, color]) => ({
        user: userId.substring(0, 8),
        color: color.name,
      })),
    });
    return map;
  }, [comments]);

  // Memoize getter functions to avoid recreating on every render
  const getCommentColor = useMemo(
    () => (comment: DocumentComment) => getColorForComment(comment, colorMap),
    [colorMap]
  );

  const getAuthorColor = useMemo(
    () => (userId: string) => colorMap.get(userId),
    [colorMap]
  );

  return {
    colorMap,
    getCommentColor,
    getAuthorColor,
  };
}
