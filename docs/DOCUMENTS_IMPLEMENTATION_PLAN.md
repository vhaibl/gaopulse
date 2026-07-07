# Documents System Implementation Plan

**Project:** GaoPulse Documents System  
**Date:** 2026-07-07  
**Status:** In Progress (43% complete)

## Architecture Decisions

### ✅ Collaborative Strategy
- **Pattern:** Version-based collaboration (GitHub Wiki model)
- **No real-time editing:** CRDT/OT complexity not justified for project scope
- **Conflict resolution:** Last-write-wins with user notification UI
- **Auto-save:** Drafts to database, manual save creates versions

### ✅ Technology Stack
- **Editor:** @uiw/react-md-editor v4.x
- **Preview:** @uiw/react-markdown-preview v5.x
- **Diff viewer:** react-diff-view v3.2+
- **Markdown processing:** rehype-highlight, remark-gfm
- **XSS protection:** DOMPurify v3.1+
- **Real-time:** Supabase Realtime (notifications only)

### ✅ Database Schema
Already implemented (migrations 011-013):
- `documents`: Basic document metadata
- `document_versions`: Immutable version storage
- `document_comments`: Comments with text selection (JSONB)

---

## Implementation Progress

### ✅ Phase 1: Research & Architecture (43% complete)
- [x] Database schema review
- [x] Architecture research (2026 best practices)
- [x] Technology stack selection
- [x] Real-time scope definition

### 🔄 Phase 2: Backend API (In Progress)
- [x] Backend developer agent assigned
- [ ] Documents CRUD endpoints
- [ ] Versions endpoints
- [ ] Comments endpoints
- [ ] Conflict detection logic

### ⏳ Phase 3: Frontend Components (Pending)
Waiting for backend API completion, then parallel execution:

**Task 1: Markdown Editor Component** (t-f5gk)
- React markdown editor with preview
- Auto-save to drafts
- Manual save creates version
- Conflict detection UI

**Task 2: Text Selection & Commenting** (t-5zkw)
- Text selection handling
- Comment creation UI
- Comment sidebar
- Highlight comments in preview

**Task 3: Version History & Diff** (t-w7hn)
- Version list UI
- Diff viewer (side-by-side/unified)
- Restore previous version
- Version metadata display

---

## API Endpoints Design

### Documents CRUD
```
GET    /api/projects/:projectId/documents
POST   /api/projects/:projectId/documents
GET    /api/documents/:id
PUT    /api/documents/:id
DELETE /api/documents/:id
```

### Versions
```
POST   /api/documents/:id/versions
GET    /api/documents/:id/versions
GET    /api/documents/:id/versions/:versionNumber
POST   /api/documents/:id/restore/:versionNumber
GET    /api/documents/:id/latest-version
```

### Comments
```
GET    /api/documents/:id/comments
POST   /api/documents/:id/comments
PUT    /api/comments/:id
DELETE /api/comments/:id
```

---

## Frontend Component Structure

```
/frontend/src/app/projects/[id]/documents/
  ├── page.tsx                      # Documents list
  └── [documentId]/
      ├── page.tsx                  # Document editor/viewer
      ├── versions/page.tsx         # Version history
      └── diff/[from]/[to]/page.tsx # Diff viewer

/frontend/src/components/documents/
  ├── DocumentEditor.tsx            # Main editor (@uiw/react-md-editor)
  ├── DocumentPreview.tsx           # Markdown preview with comments
  ├── DocumentToolbar.tsx           # Save, preview toggle, version info
  ├── VersionHistory.tsx            # Version list
  ├── VersionDiff.tsx               # react-diff-view wrapper
  ├── CommentSidebar.tsx            # Comments panel
  ├── CommentThread.tsx             # Single comment
  ├── TextSelectionHandler.tsx     # Text selection logic
  └── ConflictDialog.tsx            # Conflict resolution UI
```

---

## Real-Time Features (Lightweight)

### Supabase Realtime Subscriptions

**Comment Notifications:**
```typescript
supabase
  .channel(`document:${documentId}`)
  .on('postgres_changes', {
    event: 'INSERT',
    schema: 'public',
    table: 'document_comments',
    filter: `document_id=eq.${documentId}`
  }, handleNewComment)
  .subscribe();
```

**Version Update Alerts:**
```typescript
// Show banner when someone saves while you're editing
supabase
  .channel(`document:${documentId}`)
  .on('postgres_changes', {
    event: 'INSERT',
    schema: 'public',
    table: 'document_versions',
    filter: `document_id=eq.${documentId}`
  }, showVersionUpdateBanner)
  .subscribe();
```

---

## Conflict Resolution Flow

### Scenario: Concurrent Edits

1. **User A** and **User B** open document v3
2. **User A** saves → creates v4
3. **User B** clicks Save:
   - Client sends: `{ content: "...", base_version: 3 }`
   - Server detects: `latest_version (4) > base_version (3)`
   - Server returns: `{ conflict: true, latest_version: 4 }`
4. **UI shows dialog:**
   ```
   ⚠️ Conflict Detected
   
   User A saved changes while you were editing.
   
   [View Their Changes] [Overwrite Anyway] [Cancel]
   ```
5. User chooses:
   - **View Changes:** Opens diff viewer (v3 → v4)
   - **Overwrite:** Creates v5 with their content
   - **Cancel:** Stays in editor, can merge manually

---

## Dependencies to Install

```bash
# Frontend
cd frontend
npm install @uiw/react-md-editor @uiw/react-markdown-preview
npm install react-diff-view diff
npm install rehype-highlight remark-gfm
npm install dompurify @types/dompurify
npm install lodash.debounce @types/lodash.debounce
```

---

## Next Steps

### Immediate (After Backend API Completes):

1. **Install dependencies** (listed above)
2. **Parallel frontend development:**
   - Agent 1: Markdown editor component
   - Agent 2: Text selection & commenting
   - Agent 3: Version history & diff viewer
3. **Integration testing**
4. **UI/UX refinements**

### Timeline Estimate:
- Backend API: ~4-6 hours (in progress)
- Frontend components: ~8-12 hours (parallel, 3 agents)
- Integration & testing: ~2-4 hours
- **Total:** ~2-3 days for complete Documents system

---

## Success Criteria

- ✅ Users can create/edit/delete documents
- ✅ Every save creates immutable version
- ✅ Version history shows all changes
- ✅ Diff viewer compares versions
- ✅ Comments can be added to selected text
- ✅ Comments highlighted in preview
- ✅ Conflict detection prevents data loss
- ✅ Auto-save prevents accidental loss
- ✅ Real-time notifications for comments

---

## Testing Strategy

### Unit Tests
- Version conflict detection logic
- Text offset calculation for comments
- Markdown sanitization (XSS prevention)

### Integration Tests
- Create document → save version → add comment flow
- Concurrent edit conflict resolution
- Version restoration workflow

### E2E Tests
- User creates document and edits
- User adds comment on selected text
- User views version history and diffs
- Conflict resolution UI flow

---

## Related Documents

- [Architecture Details](./DOCUMENTS_ARCHITECTURE_2026.md) - Full technical architecture
- [Database Schema](../supabase/migrations/011-013_*.sql) - DB migrations
- [API Documentation](../backend/docs/DOCUMENTS_API.md) - Will be created after API implementation

---

**Status:** Waiting for backend API completion to proceed with frontend development in parallel (ultracode mode).
