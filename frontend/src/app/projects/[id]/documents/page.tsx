'use client';

import { useState, useEffect, FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/Button';
import { api } from '@/lib/api';

interface DocumentListItem {
  id: string;
  project_id: string;
  title: string;
  slug: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  latest_version: number;
}

export default function DocumentsPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;

  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const loadDocuments = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.documents.listByProject(projectId);
      setDocuments(response.documents || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load documents');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, [projectId]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) {
      setFormError('Title is required');
      return;
    }

    setIsCreating(true);
    setFormError(null);
    try {
      const response = await api.documents.create(projectId, { title });
      router.push(`/projects/${projectId}/documents/${response.document.id}`);
    } catch (err: any) {
      setFormError(err.message || 'Failed to create document');
      setIsCreating(false);
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

  return (
    <div className="min-h-screen p-8" style={{ background: 'var(--bg)' }}>
      <div className="max-w-4xl mx-auto">
        <div className="mb-4">
          <Link
            href={`/projects/${projectId}`}
            className="text-sm hover:underline"
            style={{ color: 'var(--signal)' }}
          >
            ← Back to project
          </Link>
        </div>

        <div className="flex justify-between items-center mb-8">
          <div>
            <h1
              className="text-3xl font-bold mb-2"
              style={{ color: 'var(--text-primary)' }}
            >
              Documents
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
              Collaborative markdown documentation with version history
            </p>
          </div>

          {!showForm && (
            <Button variant="primary" onClick={() => setShowForm(true)}>
              New document
            </Button>
          )}
        </div>

        {error && (
          <div
            className="p-4 rounded mb-6"
            style={{
              background: 'var(--diff-remove-bg)',
              border: '1px solid var(--diff-remove)',
            }}
          >
            <p style={{ color: 'var(--diff-remove)', fontSize: '0.875rem' }}>
              {error}
            </p>
          </div>
        )}

        {showForm && (
          <div
            className="p-6 mb-6"
            style={{
              background: 'var(--surface)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)',
              boxShadow: 'var(--shadow)',
            }}
          >
            <h2
              className="text-xl font-bold mb-4"
              style={{ color: 'var(--text-primary)' }}
            >
              New document
            </h2>
            <form onSubmit={handleCreate}>
              <label
                htmlFor="document-title"
                className="block text-sm font-medium mb-2"
                style={{ color: 'var(--text-primary)' }}
              >
                Title
              </label>
              <input
                id="document-title"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Architecture overview"
                autoFocus
                maxLength={255}
                className="w-full px-3 py-2 mb-4"
                style={{
                  background: 'var(--bg)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm)',
                }}
              />

              {formError && (
                <p
                  className="mb-4"
                  style={{ color: 'var(--diff-remove)', fontSize: '0.875rem' }}
                >
                  {formError}
                </p>
              )}

              <div className="flex gap-3">
                <Button type="submit" variant="primary" disabled={isCreating}>
                  {isCreating ? 'Creating...' : 'Create document'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setShowForm(false);
                    setNewTitle('');
                    setFormError(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        )}

        {isLoading ? (
          <div className="text-center py-12">
            <p style={{ color: 'var(--text-secondary)' }}>
              Loading documents...
            </p>
          </div>
        ) : documents.length === 0 ? (
          <div
            className="text-center py-12"
            style={{
              background: 'var(--surface)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)',
            }}
          >
            <p style={{ color: 'var(--text-secondary)' }}>
              No documents yet. Create your first document to get started.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {documents.map((doc) => (
              <Link
                key={doc.id}
                href={`/projects/${projectId}/documents/${doc.id}`}
                className="block p-5 hover:shadow-lg transition-shadow"
                style={{
                  background: 'var(--surface)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border)',
                  boxShadow: 'var(--shadow)',
                }}
              >
                <div className="flex justify-between items-center">
                  <div>
                    <h3
                      className="text-lg font-semibold mb-1"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {doc.title}
                    </h3>
                    <p
                      style={{
                        color: 'var(--text-secondary)',
                        fontSize: '0.8125rem',
                      }}
                    >
                      Updated {formatDate(doc.updated_at)}
                    </p>
                  </div>
                  <span
                    className="px-2 py-1 text-xs font-medium"
                    style={{
                      background: 'var(--surface-2)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    v{doc.latest_version}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
