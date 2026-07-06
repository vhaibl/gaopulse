'use client';

import React, { useState } from 'react';
import { Button } from '@/components/Button';
import { api } from '@/lib/api';
import type { Repository } from '@/types/repository';

interface RepositoryListProps {
  repositories: Repository[];
  onDelete?: (id: string) => void;
}

export function RepositoryList({
  repositories,
  onDelete,
}: RepositoryListProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this repository?')) {
      return;
    }

    setDeletingId(id);
    try {
      await api.repositories.delete(id);
      onDelete?.(id);
    } catch (error) {
      console.error('Failed to delete repository:', error);
      alert('Failed to delete repository');
    } finally {
      setDeletingId(null);
    }
  };

  if (repositories.length === 0) {
    return (
      <div
        className="text-center py-12 rounded"
        style={{
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-md)',
        }}
      >
        <p
          style={{
            color: 'var(--text-secondary)',
            fontSize: '0.875rem',
          }}
        >
          No repositories yet — add one to get started
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {repositories.map((repo) => (
        <div
          key={repo.id}
          className="p-4 rounded"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div className="flex justify-between items-start">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <h3
                  className="font-bold"
                  style={{
                    color: 'var(--text-primary)',
                    fontSize: '1rem',
                  }}
                >
                  {repo.display_name}
                </h3>
                <span
                  className="px-2 py-1 rounded text-xs font-bold uppercase"
                  style={{
                    background:
                      repo.provider === 'github'
                        ? 'var(--surface-2)'
                        : 'var(--signal-tint)',
                    color:
                      repo.provider === 'github'
                        ? 'var(--text-secondary)'
                        : 'var(--signal-strong)',
                  }}
                >
                  {repo.provider}
                </span>
                {repo.is_validated && (
                  <span
                    className="px-2 py-1 rounded text-xs font-bold"
                    style={{
                      background: 'var(--diff-add-bg)',
                      color: 'var(--diff-add)',
                    }}
                  >
                    Validated
                  </span>
                )}
              </div>

              <p
                className="text-sm mb-2"
                style={{ color: 'var(--text-secondary)' }}
              >
                {repo.owner_name}/{repo.repo_name}
              </p>

              {repo.description && (
                <p
                  className="text-sm mb-2"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {repo.description}
                </p>
              )}

              <a
                href={repo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm hover:underline"
                style={{ color: 'var(--signal)' }}
              >
                {repo.url}
              </a>
            </div>

            <Button
              variant="secondary"
              onClick={() => handleDelete(repo.id)}
              disabled={deletingId === repo.id}
              style={{
                color: 'var(--diff-remove)',
                borderColor: 'var(--diff-remove)',
              }}
            >
              {deletingId === repo.id ? 'Deleting...' : 'Delete'}
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
