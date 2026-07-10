# Comment Tooltip Feature

## Implemented Feature
Added a tooltip that appears when hovering over highlighted text selections in documents, showing all comments associated with that text.

## Changes Made

### New Component: `CommentTooltip.tsx`
- Displays comments in a floating popup
- Shows author name, color badge, timestamp, and comment content
- Auto-positions to stay within viewport bounds
- Arrow indicator pointing to highlighted text
- Supports hover on individual comments to emphasize their highlights

### Updated `CommentHighlighter.tsx`
- Added mouse move tracking to detect when hovering over highlighted text
- Calculates character offset at cursor position using `caretRangeFromPoint`
- Finds all comments that overlap with the hovered position
- Shows tooltip with matching comments
- Debounced tooltip hiding (100ms delay) for smoother UX

### Updated `DocumentEditor.tsx`
- Added same tooltip logic for Edit mode
- Mouse tracking specifically on preview panel (`.w-md-editor-preview`)
- Prevents tooltip from showing when hovering over textarea
- Passes `onCommentHover` callback to sync with sidebar hover state

### Updated Document Page
- Passes `onCommentHover` callback to both Preview and Edit modes
- Enables bi-directional hover synchronization (tooltip ↔ sidebar)

## Technical Implementation

### Hover Detection
Uses `document.caretRangeFromPoint(x, y)` to get the DOM node and offset at cursor position, then converts to absolute character offset relative to container's textContent.

### Comment Matching
```typescript
function findCommentsAtOffset(
  comments: DocumentComment[],
  startOffset: number,
  endOffset: number
): DocumentComment[] {
  return comments.filter((comment) => {
    if (!comment.text_selection) return false;
    const { start_offset, end_offset } = comment.text_selection;
    // Check if ranges overlap
    return !(end_offset <= startOffset || start_offset >= endOffset);
  });
}
```

### Performance Optimizations
- Debounced tooltip hiding (100ms delay)
- Tooltip only recalculates position when actually showing
- Event listeners added/removed based on comments presence
- Viewport boundary detection prevents tooltip overflow

## User Experience

1. **Hover over highlighted text** → Tooltip appears showing all comments
2. **Hover over comment in tooltip** → Corresponding highlight emphasizes (increased opacity)
3. **Move mouse away** → Tooltip disappears after 100ms delay
4. **Works in both Edit and Preview modes**

## Browser Support
Requires `document.caretRangeFromPoint()` (Chrome, Safari, Edge) or `document.caretPositionFromPoint()` (Firefox - not implemented yet).

Falls back gracefully: no tooltip on unsupported browsers, but highlights still work.

## Testing
Open a document with existing comments:
http://localhost:3003/projects/1aa1d7d2-60bc-45af-a617-5ab8252b95cf/documents/315d72a2-3538-46e8-b9e4-4c2de25681a4

1. Switch to Edit mode - hover over highlighted text
2. Switch to Preview mode - hover over highlighted text
3. Verify tooltip shows all comments at that position
4. Verify hovering over comment in tooltip emphasizes the highlight
5. Verify hovering over comment in sidebar emphasizes the highlight

## Future Enhancements
- Firefox support via `caretPositionFromPoint()`
- Click on comment in tooltip to scroll sidebar to that comment
- Show line/character numbers in tooltip
- Pagination for many comments at single position
