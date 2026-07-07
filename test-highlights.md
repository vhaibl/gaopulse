# Test Comment Highlights Fix

## Issue
Comment highlights were not showing in Edit mode - they were only visible in Preview mode.

## Root Cause
`CommentHighlighter` was wrapping the entire `DocumentEditor` component. In Edit mode, MDEditor renders a split-view (textarea + preview), and CommentHighlighter was applying to the wrong DOM container, causing offset calculation issues.

## Solution
1. Moved CommentHighlighter logic directly into `DocumentEditor.tsx`
2. Added logic to find the preview panel (`.w-md-editor-preview`) inside MDEditor
3. Apply CSS Custom Highlight API directly to the preview panel
4. Works in both Edit and Preview modes now

## Changes Made
- **frontend/src/app/projects/[id]/documents/[documentId]/page.tsx**
  - Changed component structure for Edit mode
  - Pass comments/colorMap/hoveredCommentId props to DocumentEditor
  
- **frontend/src/components/documents/DocumentEditor.tsx**
  - Added props: comments, colorMap, hoveredCommentId
  - Added useEffect to apply highlights to preview panel
  - Reused helper functions from CommentHighlighter

## Testing Steps
1. Open: http://localhost:3003/projects/1aa1d7d2-60bc-45af-a617-5ab8252b95cf/documents/315d72a2-3538-46e8-b9e4-4c2de25681a4
2. Login as: demo@gaopulse.com / demo123
3. Switch to **Edit mode** - highlights should be visible in preview panel (right side)
4. Switch to **Preview mode** - highlights should be visible
5. Hover over comments in sidebar - corresponding highlights should emphasize (opacity increase)

## Technical Details
- Uses CSS Custom Highlight API (`CSS.highlights.set()`)
- Finds preview panel via querySelector: `.w-md-editor-preview, .wmde-markdown`
- Creates Range objects from text_selection offsets
- Applies dynamic CSS styles with hover emphasis
- Cleanup on unmount removes all highlight styles

## Browser Support
- Requires CSS Custom Highlight API support (Chrome 105+, Safari 17.2+, Firefox 128+)
- Falls back gracefully on unsupported browsers (no highlights shown)
