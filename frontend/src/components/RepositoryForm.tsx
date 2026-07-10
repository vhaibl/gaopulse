'use client';

import React, { useState, useEffect } from 'react';
import { Input } from '@/components/Input';
import { Button } from '@/components/Button';
import {
  validateUrl,
  validateToken,
  validateDisplayName,
  extractRepoInfo,
} from '@/lib/repositoryValidation';
import { api } from '@/lib/api';
import type { ValidationStatus } from '@/types/repository';

interface RepositoryFormProps {
  projectId: string;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function RepositoryForm({
  projectId,
  onSuccess,
  onCancel,
}: RepositoryFormProps) {
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [description, setDescription] = useState('');

  const [errors, setErrors] = useState<{
    url?: string;
    token?: string;
    displayName?: string;
    general?: string;
  }>({});

  const [validationStatus, setValidationStatus] = useState<ValidationStatus>({
    status: 'idle',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (url) {
      const repoInfo = extractRepoInfo(url);
      if (repoInfo && !displayName) {
        setDisplayName(`${repoInfo.owner}/${repoInfo.repo}`);
      }
    }
  }, [url, displayName]);

  const handleValidate = async () => {
    const urlValidation = validateUrl(url);
    const tokenValidation = validateToken(token);

    if (!urlValidation.isValid || !tokenValidation.isValid) {
      setErrors({
        url: urlValidation.error,
        token: tokenValidation.error,
      });
      return;
    }

    const repoInfo = extractRepoInfo(url);
    if (!repoInfo) {
      setErrors({ url: 'Could not extract repository information from URL' });
      return;
    }

    setErrors({});
    setValidationStatus({ status: 'validating' });

    try {
      const result = await api.validation.validateToken(projectId, {
        provider: repoInfo.provider,
        url,
        token,
      });

      if (result.valid) {
        setValidationStatus({
          status: 'success',
          message: result.username
            ? `Token valid for ${result.username}`
            : 'Token is valid',
        });
      } else {
        setValidationStatus({
          status: 'error',
          message: result.error || 'Token validation failed',
        });
      }
    } catch (error: any) {
      setValidationStatus({
        status: 'error',
        message: error.message || 'Validation request failed',
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const urlValidation = validateUrl(url);
    const tokenValidation = validateToken(token);
    const displayNameValidation = validateDisplayName(displayName);

    if (
      !urlValidation.isValid ||
      !tokenValidation.isValid ||
      !displayNameValidation.isValid
    ) {
      setErrors({
        url: urlValidation.error,
        token: tokenValidation.error,
        displayName: displayNameValidation.error,
      });
      return;
    }

    const repoInfo = extractRepoInfo(url);
    if (!repoInfo) {
      setErrors({
        url: 'Could not extract repository information from URL',
      });
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      await api.repositories.create({
        project_id: projectId,
        provider: repoInfo.provider,
        url,
        display_name: displayName,
        token,
        owner_name: repoInfo.owner,
        repo_name: repoInfo.repo,
        description: description || undefined,
      });

      onSuccess?.();
    } catch (error: any) {
      setErrors({
        general: error.message || 'Failed to add repository',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errors.general && (
        <div
          className="p-4 rounded"
          style={{
            background: 'var(--diff-remove-bg)',
            border: '1px solid var(--diff-remove)',
          }}
        >
          <p style={{ color: 'var(--diff-remove)', fontSize: '0.875rem' }}>
            {errors.general}
          </p>
        </div>
      )}

      <Input
        id="url"
        type="text"
        label="Repository URL"
        placeholder="https://github.com/owner/repo"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        error={errors.url}
        disabled={isSubmitting}
      />

      <Input
        id="token"
        type="password"
        label="Access Token"
        placeholder="ghp_... or other token"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        error={errors.token}
        disabled={isSubmitting}
      />

      <div className="flex gap-2">
        <Button
          type="button"
          variant="secondary"
          onClick={handleValidate}
          disabled={isSubmitting || validationStatus.status === 'validating'}
        >
          {validationStatus.status === 'validating'
            ? 'Validating...'
            : 'Validate'}
        </Button>

        {validationStatus.status !== 'idle' && (
          <div
            className="flex items-center px-3 rounded"
            style={{
              background:
                validationStatus.status === 'success'
                  ? 'var(--diff-add-bg)'
                  : validationStatus.status === 'error'
                  ? 'var(--diff-remove-bg)'
                  : 'var(--surface-2)',
              color:
                validationStatus.status === 'success'
                  ? 'var(--diff-add)'
                  : validationStatus.status === 'error'
                  ? 'var(--diff-remove)'
                  : 'var(--text-secondary)',
              fontSize: '0.875rem',
            }}
          >
            {validationStatus.message}
          </div>
        )}
      </div>

      <Input
        id="displayName"
        type="text"
        label="Display Name"
        placeholder="My Repository"
        value={displayName}
        onChange={(e) => setDisplayName(e.target.value)}
        error={errors.displayName}
        disabled={isSubmitting}
      />

      <div className="w-full">
        <label
          htmlFor="description"
          className="block text-sm font-medium mb-2"
          style={{ color: 'var(--text-secondary)' }}
        >
          Description (optional)
        </label>
        <textarea
          id="description"
          className="w-full px-4 py-2 border transition-colors"
          style={{
            background: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--text-primary)',
            borderRadius: 'var(--radius-sm)',
            minHeight: '80px',
            resize: 'vertical',
          }}
          placeholder="Brief description of this repository"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={isSubmitting}
          onFocus={(e) => {
            e.currentTarget.style.outline = '2px solid var(--focus-ring)';
            e.currentTarget.style.outlineOffset = '2px';
          }}
          onBlur={(e) => {
            e.currentTarget.style.outline = 'none';
          }}
        />
      </div>

      <div className="flex gap-3 pt-4">
        <Button
          type="submit"
          variant="primary"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Adding...' : 'Add repository'}
        </Button>

        {onCancel && (
          <Button
            type="button"
            variant="secondary"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
