/**
 * Example usage of the comment color assignment system
 *
 * This file demonstrates how to use the commentColors module
 * in a real application context.
 */

import {
  COMMENT_COLORS,
  assignColorsByAuthor,
  getCommentColor,
  getHighlightableComments,
  getAuthorColorMap,
  getCommentsByAuthor,
  Color,
  ColorMap,
  DocumentComment,
} from './commentColors';

/**
 * Example 1: Basic color assignment workflow
 */
export function exampleBasicColorAssignment() {
  const comments: DocumentComment[] = [
    {
      id: '1',
      user_id: 'alice',
      created_at: '2026-07-07T10:00:00Z',
      text_selection: {
        start_offset: 0,
        end_offset: 10,
        selected_text: 'Hello',
        version_number: 1,
      },
    },
    {
      id: '2',
      user_id: 'bob',
      created_at: '2026-07-07T09:00:00Z',
      text_selection: null,
    },
    {
      id: '3',
      user_id: 'alice',
      created_at: '2026-07-07T11:00:00Z',
      text_selection: {
        start_offset: 20,
        end_offset: 30,
        selected_text: 'World',
        version_number: 1,
      },
    },
  ];

  // Assign colors to all authors
  const colorMap = assignColorsByAuthor(comments);

  // Bob commented first (09:00) → gets color 0 (blue)
  // Alice commented second (10:00) → gets color 1 (yellow)
  console.log('Bob color:', colorMap.get('bob')?.name); // 'blue'
  console.log('Alice color:', colorMap.get('alice')?.name); // 'yellow'

  // Get color for a specific comment
  const comment = comments[0];
  const commentColor = getCommentColor(comment, colorMap);
  console.log('Comment color:', commentColor.name); // 'yellow'

  return { colorMap, commentColor };
}

/**
 * Example 2: Filter and highlight workflow
 */
export function exampleFilterAndHighlight() {
  const comments: DocumentComment[] = [
    {
      id: '1',
      user_id: 'alice',
      created_at: '2026-07-07T10:00:00Z',
      text_selection: {
        start_offset: 0,
        end_offset: 10,
        selected_text: 'Hello',
        version_number: 1,
      },
    },
    {
      id: '2',
      user_id: 'bob',
      created_at: '2026-07-07T09:00:00Z',
      text_selection: null, // No text selection
    },
    {
      id: '3',
      user_id: 'charlie',
      created_at: '2026-07-07T11:00:00Z',
      text_selection: null,
    },
  ];

  // Get only comments that have text selections
  const highlightable = getHighlightableComments(comments);
  console.log('Highlightable comments:', highlightable.length); // 1

  // Get all comments by a specific author
  const aliceComments = getCommentsByAuthor(comments, 'alice');
  console.log('Alice comments:', aliceComments.length); // 1

  return { highlightable, aliceComments };
}

/**
 * Example 3: React component usage
 */
export function exampleReactComponent(
  comments: DocumentComment[],
  currentUserId: string
) {
  // 1. Assign colors to all authors
  const colorMap = getAuthorColorMap(comments);

  // 2. Get my color
  const myColor = colorMap.get(currentUserId);

  // 3. Filter my comments
  const myComments = getCommentsByAuthor(comments, currentUserId);

  // 4. Get highlightable comments for rendering
  const highlightable = getHighlightableComments(comments);

  // 5. Render each comment with its color
  const renderedComments = comments.map(comment => {
    const color = getCommentColor(comment, colorMap);
    return {
      id: comment.id,
      backgroundColor: color.bg,
      borderColor: color.solid,
      colorName: color.name,
    };
  });

  return {
    myColor,
    myComments,
    highlightable,
    renderedComments,
  };
}

/**
 * Example 4: Handling color overflow
 * When there are more authors than available colors, colors wrap around
 */
export function exampleColorOverflow() {
  // Create 10 authors (more than the 8 available colors)
  const comments: DocumentComment[] = Array.from({ length: 10 }, (_, i) => ({
    id: `${i}`,
    user_id: `user-${i}`,
    created_at: `2026-07-07T${String(i).padStart(2, '0')}:00:00Z`,
    text_selection: null,
  }));

  const colorMap = assignColorsByAuthor(comments);

  // user-0 and user-8 should have the same color (wraps at index 8)
  const user0Color = colorMap.get('user-0');
  const user8Color = colorMap.get('user-8');

  console.log('user-0 color:', user0Color?.name);
  console.log('user-8 color:', user8Color?.name);
  console.log('Colors match:', user0Color === user8Color); // true

  return { colorMap, user0Color, user8Color };
}

/**
 * Example 5: Edge cases
 */
export function exampleEdgeCases() {
  // Empty comments array
  const emptyColorMap = assignColorsByAuthor([]);
  console.log('Empty map size:', emptyColorMap.size); // 0

  // Single comment
  const singleComment: DocumentComment[] = [
    {
      id: '1',
      user_id: 'alice',
      created_at: '2026-07-07T10:00:00Z',
      text_selection: null,
    },
  ];
  const singleColorMap = assignColorsByAuthor(singleComment);
  console.log('Single comment color:', singleColorMap.get('alice')?.name); // 'blue'

  // Unknown author (fallback to first color)
  const unknownComment: DocumentComment = {
    id: '999',
    user_id: 'unknown',
    created_at: '2026-07-07T10:00:00Z',
    text_selection: null,
  };
  const fallbackColor = getCommentColor(unknownComment, singleColorMap);
  console.log('Fallback color:', fallbackColor.name); // 'blue'

  return { emptyColorMap, singleColorMap, fallbackColor };
}

/**
 * Example 6: Type safety demonstration
 */
export function exampleTypeSafety() {
  // Color type is inferred from COMMENT_COLORS
  const color: Color = COMMENT_COLORS[0];
  console.log(color.bg); // rgba string
  console.log(color.solid); // hex string
  console.log(color.name); // color name

  // ColorMap is a Map<string, Color>
  const colorMap: ColorMap = new Map();
  colorMap.set('alice', COMMENT_COLORS[0]);

  // DocumentComment has all required fields
  const comment: DocumentComment = {
    id: '1',
    user_id: 'alice',
    created_at: '2026-07-07T10:00:00Z',
    text_selection: null,
  };

  return { color, colorMap, comment };
}

/**
 * Example 7: Integration with CommentThread component
 */
export function exampleCommentThreadIntegration(
  documentComments: DocumentComment[]
) {
  // Assign colors for the entire document
  const colorMap = getAuthorColorMap(documentComments);

  // For each comment thread, get its color
  const threads = documentComments.map(comment => ({
    id: comment.id,
    userId: comment.user_id,
    color: getCommentColor(comment, colorMap),
    hasSelection: Boolean(comment.text_selection),
  }));

  // Apply color to highlights
  const highlights = getHighlightableComments(documentComments).map(
    comment => ({
      start: comment.text_selection!.start_offset,
      end: comment.text_selection!.end_offset,
      text: comment.text_selection!.selected_text,
      color: getCommentColor(comment, colorMap),
    })
  );

  return { threads, highlights };
}
