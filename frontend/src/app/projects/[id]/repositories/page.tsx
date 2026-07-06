'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { RepositoryForm } from '@/components/RepositoryForm';
import { RepositoryList } from '@/components/RepositoryList';
import { Button } from '@/components/Button';
import { api } from '@/lib/api';
import type { Repository } from '@/types/repository';

export default function RepositoriesPage() {
  const params = useParams();
  const projectId = params.id as string;

  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRepositories = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.repositories.listByProject(projectId);
      setRepositories(response.repositories || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load repositories');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadRepositories();
  }, [projectId]);

  const handleSuccess = () => {
    setShowForm(false);
    loadRepositories();
  };

  const handleDelete = (id: string) => {
    setRepositories((prev) => prev.filter((repo) => repo.id !== id));
  };

  return (
    <div
      className="min-h-screen p-8"
      style={{ background: 'var(--bg)' }}
    >
      <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1
              className="text-3xl font-bold mb-2"
              style={{ color: 'var(--text-primary)' }}
            >
              Repositories
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
              Manage GitHub and GitCode repositories for this project
            </p>
          </div>

          {!showForm && (
            <Button variant="primary" onClick={() => setShowForm(true)}>
              Add repository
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
              Add new repository
            </h2>
            <RepositoryForm
              projectId={projectId}
              onSuccess={handleSuccess}
              onCancel={() => setShowForm(false)}
            />
          </div>
        )}

        {isLoading ? (
          <div className="text-center py-12">
            <p style={{ color: 'var(--text-secondary)' }}>
              Loading repositories...
            </p>
          </div>
        ) : (
          <RepositoryList
            repositories={repositories}
            onDelete={handleDelete}
          />
        )}
      </div>
    </div>
  );
}
