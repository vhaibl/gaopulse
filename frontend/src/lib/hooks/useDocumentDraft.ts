import { useEffect, useState, useCallback, useRef } from 'react';
import debounce from 'lodash.debounce';

interface DraftData {
  content: string;
  timestamp: number;
  version: number;
}

interface UseDocumentDraftOptions {
  documentId: string;
  initialContent: string;
  currentVersion: number;
  onRestore?: (content: string) => void;
}

interface UseDocumentDraftReturn {
  saveDraft: (content: string) => void;
  clearDraft: () => void;
  hasDraft: boolean;
  draftRestored: boolean;
  dismissDraftNotice: () => void;
}

const DRAFT_PREFIX = 'gaopulse-draft-';
const DEBOUNCE_MS = 2000;

export function useDocumentDraft({
  documentId,
  initialContent,
  currentVersion,
  onRestore,
}: UseDocumentDraftOptions): UseDocumentDraftReturn {
  const [hasDraft, setHasDraft] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const draftKey = `${DRAFT_PREFIX}${documentId}`;
  const isRestoringRef = useRef(false);

  // Check for existing draft on mount
  useEffect(() => {
    if (isRestoringRef.current) return;

    const stored = localStorage.getItem(draftKey);
    if (!stored) {
      setHasDraft(false);
      return;
    }

    try {
      const draft: DraftData = JSON.parse(stored);

      // Only restore if draft is newer than current content and version matches or is newer
      if (draft.content !== initialContent && draft.version >= currentVersion) {
        setHasDraft(true);
        isRestoringRef.current = true;
        onRestore?.(draft.content);
        setDraftRestored(true);
        isRestoringRef.current = false;
      } else {
        // Draft is stale, remove it
        localStorage.removeItem(draftKey);
        setHasDraft(false);
      }
    } catch (error) {
      console.error('Failed to restore draft:', error);
      localStorage.removeItem(draftKey);
      setHasDraft(false);
    }
  }, [documentId, initialContent, currentVersion, draftKey, onRestore]);

  // Debounced save to localStorage
  const debouncedSave = useCallback(
    debounce((content: string, version: number) => {
      if (isRestoringRef.current) return;

      const draft: DraftData = {
        content,
        timestamp: Date.now(),
        version,
      };
      localStorage.setItem(draftKey, JSON.stringify(draft));
      setHasDraft(true);
    }, DEBOUNCE_MS),
    [draftKey]
  );

  const saveDraft = useCallback((content: string) => {
    debouncedSave(content, currentVersion);
  }, [debouncedSave, currentVersion]);

  const clearDraft = useCallback(() => {
    localStorage.removeItem(draftKey);
    setHasDraft(false);
    setDraftRestored(false);
    debouncedSave.cancel();
  }, [draftKey, debouncedSave]);

  const dismissDraftNotice = useCallback(() => {
    setDraftRestored(false);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      debouncedSave.cancel();
    };
  }, [debouncedSave]);

  return {
    saveDraft,
    clearDraft,
    hasDraft,
    draftRestored,
    dismissDraftNotice,
  };
}
