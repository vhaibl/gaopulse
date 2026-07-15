'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/Button';
import { api } from '@/lib/api';
import CreateDocumentModal from '@/components/CreateDocumentModal';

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
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const handleCreateDocument = async (title: string) => {
    try {
      const response = await api.documents.create(projectId, { title });
      router.push(`/projects/${projectId}/documents/${response.document.id}`);
    } catch (err: any) {
      console.error('Failed to create document:', err);
      throw err;
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

  return (
    <div className="max-w-4xl mx-auto">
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

        <Button variant="primary" onClick={() => setIsModalOpen(true)}>
          New document
        </Button>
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

      <CreateDocumentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleCreateDocument}
      />
    </div>
  );
}
