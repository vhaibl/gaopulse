# Documents System Architecture - 2026 Best Practices

**Date:** 2026-07-07  
**Project:** GaoPulse Documents System  
**Author:** Claude Code

## Executive Summary

Based on 2026 industry best practices and the GaoPulse project constraints, this document outlines the recommended architecture for the collaborative documents system.

---

## 1. Collaborative Editing Strategy

### Decision: **Version-Based Collaboration (No Real-Time CRDT/OT)**

**Rationale:**
- **Project Scope:** GaoPulse is a project management tool, not a real-time document editor like Google Docs
- **Complexity vs Value:** CRDT/OT add significant complexity (10-20x development time) for marginal benefit
- **User Expectations:** GitHub, GitLab, Confluence use version-based collaboration - proven pattern for technical teams
- **Infrastructure:** No WebSocket infrastructure exists; adding it would require significant DevOps overhead

**Chosen Pattern:** **"Edit → Save → New Version"** (GitHub Wiki / Confluence model)

### How It Works:
1. User opens document → loads latest version
2. User edits in markdown editor
3. Auto-save creates drafts (local storage or database)
4. Manual "Save" creates immutable new version
5. Concurrent edits → last-write-wins (with conflict detection UI)

**Conflict Detection:**
```typescript
// When saving, check if latest version changed
if (currentLatestVersion > versionUserStartedEditing) {
  // Show conflict UI: "Document was updated by X. View changes or overwrite?"
  showConflictDialog({
    theirVersion: currentLatestVersion,
    yourDraft: userContent
  });
}
```

---

## 2. Technology Stack (2026 Modern)

### Markdown Editor: **React Markdown Editor**

**Recommended Libraries:**
- **@uiw/react-md-editor** (v4.x, 2026) - Modern, lightweight, active maintenance
- **@uiw/react-markdown-preview** - Separate preview component
- **rehype/remark plugins** - Syntax highlighting, GitHub-flavored markdown

**Why not others:**
- ~~TipTap~~ - Too heavy (Prosemirror-based), overkill for markdown
- ~~CodeMirror 6~~ - Lower-level, requires more setup
- ~~Monaco Editor~~ - Designed for code, not markdown

**Alternative:** **react-simplemde-editor** - Simpler, if bundle size is critical

### Version Diff: **react-diff-view**

```bash
npm install react-diff-view diff
```

**Features:**
- Side-by-side and unified diff views
- Syntax highlighting for markdown
- Customizable themes
- Works with standard `diff` library

### Text Selection for Comments: **Custom Implementation**

**Pattern:**
```typescript
// On text selection in preview
const selection = window.getSelection();
const range = selection.getRangeAt(0);
const startOffset = getAbsoluteOffset(range.startContainer, range.startOffset);
const endOffset = getAbsoluteOffset(range.endContainer, range.endOffset);

// Store in database
{
  start_offset: startOffset,
  end_offset: endOffset,
  selected_text: selection.toString(),
  version_number: currentVersion
}
```

**Highlight comments:**
- Wrap comment ranges in `<mark>` elements during render
- Use CSS to style different comment states (active, resolved, hovered)

---

## 3. Database Schema (Already Implemented)

**✅ Existing tables are optimal:**

```sql
documents:
  - id, project_id, title, slug, created_by, created_at, updated_at

document_versions:
  - id, document_id, version_number, content, created_by, created_at
  - Versions are immutable (no updates)

document_comments:
  - id, document_id, version_id, user_id, text_selection (JSONB), content
  - Text selection: {start_offset, end_offset, selected_text, version_number}
```

**No changes needed** - schema follows industry best practices.

---

## 4. API Design

### RESTful Endpoints

**Documents:**
- `GET /api/projects/:projectId/documents` - List documents
- `POST /api/projects/:projectId/documents` - Create (generates first version)
- `GET /api/documents/:id` - Get document + latest version
- `PUT /api/documents/:id` - Update metadata (title, slug)
- `DELETE /api/documents/:id` - Delete document

**Versions:**
- `POST /api/documents/:id/versions` - Create new version (on save)
- `GET /api/documents/:id/versions` - List all versions
- `GET /api/documents/:id/versions/:versionNumber` - Get specific version
- `POST /api/documents/:id/restore/:versionNumber` - Restore (creates new version)

**Comments:**
- `GET /api/documents/:id/comments` - Get all comments (with user info)
- `POST /api/documents/:id/comments` - Create comment
- `PUT /api/comments/:id` - Update comment content
- `DELETE /api/comments/:id` - Delete comment

**Conflict Detection Endpoint:**
- `GET /api/documents/:id/latest-version` - Returns latest version number + updated_at

---

## 5. Frontend Architecture

### Component Structure

```
/frontend/src/app/projects/[id]/documents/
  ├── page.tsx                      # Documents list
  └── [documentId]/
      ├── page.tsx                  # Document editor/viewer
      ├── versions/
      │   └── page.tsx              # Version history
      └── diff/
          └── [fromVersion]/[toVersion]/
              └── page.tsx          # Diff viewer

/frontend/src/components/documents/
  ├── DocumentEditor.tsx            # Main editor component
  ├── DocumentPreview.tsx           # Markdown preview with comment highlights
  ├── DocumentToolbar.tsx           # Save, preview toggle, version info
  ├── VersionHistory.tsx            # Version list with restore
  ├── VersionDiff.tsx               # Diff viewer component
  ├── CommentSidebar.tsx            # Comments panel
  ├── CommentThread.tsx             # Single comment with replies
  ├── TextSelectionHandler.tsx     # Handle text selection for commenting
  └── ConflictDialog.tsx            # Conflict resolution UI
```

### State Management

**React Query** for server state:
```typescript
// Queries
useDocument(documentId)
useDocumentVersions(documentId)
useDocumentComments(documentId)

// Mutations
useCreateVersion()
useCreateComment()
useUpdateDocument()
```

**Local State** for editor:
```typescript
const [content, setContent] = useState('');
const [isDirty, setIsDirty] = useState(false);
const [lastSavedVersion, setLastSavedVersion] = useState(1);
```

**Auto-save to localStorage:**
```typescript
useEffect(() => {
  localStorage.setItem(`draft-${documentId}`, content);
}, [content, documentId]);
```

---

## 6. Real-Time Features (Lightweight)

### What to Include:

**1. Presence Indicators (Optional, Low Priority)**
- Show "User X is viewing this document" (via Supabase Realtime)
- No cursor tracking - too complex

**2. Comment Notifications (High Priority)**
- Real-time updates when new comment added
- Use Supabase Realtime subscriptions on `document_comments` table

**3. Version Updates (Medium Priority)**
- Notify users when someone saves a new version while they're editing
- Show banner: "New version available. Refresh to see changes or continue editing."

**Implementation:**
```typescript
// Subscribe to comments
useEffect(() => {
  const channel = supabase
    .channel(`document:${documentId}`)
    .on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'document_comments',
      filter: `document_id=eq.${documentId}`
    }, (payload) => {
      queryClient.invalidateQueries(['comments', documentId]);
    })
    .subscribe();

  return () => supabase.removeChannel(channel);
}, [documentId]);
```

---

## 7. Auto-Save Strategy

### Pattern: **Debounced Auto-Save to Database**

```typescript
const debouncedSave = useMemo(
  () => debounce(async (content: string) => {
    await fetch(`/api/documents/${documentId}/draft`, {
      method: 'PUT',
      body: JSON.stringify({ content })
    });
  }, 2000), // Save 2 seconds after user stops typing
  [documentId]
);

useEffect(() => {
  if (content !== lastSavedContent) {
    debouncedSave(content);
  }
}, [content]);
```

**Draft vs Version:**
- **Draft:** Temporary, auto-saved, one per user per document
- **Version:** Immutable, manually saved, visible to all

**Draft table (optional):**
```sql
document_drafts:
  - document_id, user_id, content, updated_at
  - UNIQUE(document_id, user_id)
```

---

## 8. Conflict Resolution UI

### Last-Write-Wins with User Notification

**Flow:**
1. User A and User B open document v3
2. User A saves → creates v4
3. User B tries to save → server detects conflict
4. Show dialog:
   ```
   ⚠️ Conflict Detected
   
   User A saved changes while you were editing.
   
   [View Their Changes] [Overwrite] [Merge Manually]
   ```
5. If user chooses "Overwrite" → creates v5 (their content)
6. If user chooses "View Changes" → show diff between v3 → v4
7. If user chooses "Merge Manually" → open diff editor

**Backend validation:**
```typescript
// On save, client sends: base_version (version they started editing from)
POST /api/documents/:id/versions
{
  content: "...",
  base_version: 3  // Version user started from
}

// Server checks
const latest = await getLatestVersion(documentId);
if (latest.version_number > base_version) {
  return { conflict: true, latest_version: latest };
}
```

---

## 9. Performance Optimizations

### 1. Lazy Load Version History
```typescript
// Only load when user opens version history panel
const { data: versions } = useDocumentVersions(documentId, { enabled: showHistory });
```

### 2. Paginate Large Documents
- If document > 10,000 lines, warn user
- Consider splitting into multiple documents

### 3. Optimize Comment Rendering
```typescript
// Only render comments for visible viewport
const visibleComments = comments.filter(c => 
  isInViewport(c.text_selection.start_offset, c.text_selection.end_offset)
);
```

### 4. Cache Markdown Rendering
```typescript
const renderedMarkdown = useMemo(
  () => markdownToHtml(content),
  [content]
);
```

---

## 10. Security Considerations

### 1. XSS Protection
- Sanitize markdown output with `DOMPurify`
- Disable HTML in markdown (use `allowDangerousHtml: false`)

### 2. Access Control
- All API endpoints validate project membership
- RLS policies enforce database-level access control

### 3. Content Length Limits
```typescript
// Validate document size
const MAX_DOCUMENT_SIZE = 1_000_000; // 1MB
if (content.length > MAX_DOCUMENT_SIZE) {
  return { error: 'Document too large' };
}
```

---

## 11. Testing Strategy

### Unit Tests
- Document version creation logic
- Conflict detection algorithm
- Text offset calculation for comments

### Integration Tests
- Create document → save version → add comment flow
- Concurrent edit conflict resolution
- Version restoration

### E2E Tests (Playwright)
- User creates document, edits, saves
- User adds comment on selected text
- User views version history and diffs

---

## 12. Migration from Existing Plan

### What Changes:

**❌ Removed:**
- Real-time collaborative editing (CRDT/OT)
- Live cursor tracking
- Operational transformation logic

**✅ Kept:**
- Version-based collaboration
- Text selection comments
- Markdown editor with preview
- Diff viewer
- Auto-save (to drafts)

**✅ Added:**
- Conflict detection UI
- Lightweight real-time notifications (Supabase)
- Draft system for auto-save

---

## 13. Implementation Phases

### Phase 1: Core Features (Week 1)
- [x] Database schema (already done)
- [ ] Backend API endpoints
- [ ] Document list page
- [ ] Basic markdown editor
- [ ] Save → create version

### Phase 2: Versioning (Week 1)
- [ ] Version history UI
- [ ] Diff viewer
- [ ] Restore previous version
- [ ] Conflict detection

### Phase 3: Comments (Week 2)
- [ ] Text selection handling
- [ ] Comment creation
- [ ] Comment sidebar
- [ ] Comment highlighting in preview

### Phase 4: Polish (Week 2)
- [ ] Auto-save drafts
- [ ] Real-time comment notifications
- [ ] UI/UX refinements
- [ ] Testing

---

## 14. Recommended Libraries (2026)

```json
{
  "dependencies": {
    "@uiw/react-md-editor": "^4.0.0",
    "@uiw/react-markdown-preview": "^5.0.0",
    "react-diff-view": "^3.2.0",
    "diff": "^5.2.0",
    "rehype-highlight": "^7.0.0",
    "remark-gfm": "^4.0.0",
    "dompurify": "^3.1.0",
    "lodash.debounce": "^4.0.8"
  }
}
```

---

## 15. Success Metrics

- ✅ Users can create and edit markdown documents
- ✅ Version history preserved for all changes
- ✅ Comments can be added to specific text
- ✅ No data loss from concurrent edits
- ✅ Auto-save prevents accidental loss
- ✅ Diff viewer helps understand changes

---

## Conclusion

**This architecture balances modern best practices with pragmatic implementation complexity.** 

By choosing version-based collaboration over real-time CRDT/OT, we achieve:
- **80% of the value** (collaborative editing, versioning, comments)
- **20% of the complexity** (no WebSockets, no conflict-free replicated data types)
- **Proven patterns** (GitHub Wiki, GitLab, Confluence model)
- **Fast implementation** (2 weeks vs 2-3 months for CRDT)

The system is **extensible** - if real-time editing is needed later, we can add it without breaking existing functionality.
