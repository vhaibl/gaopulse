import { z } from 'zod';

/**
 * Schema for creating a new repository
 */
export const createRepositorySchema = z.object({
  project_id: z.string().uuid('Invalid project ID format'),
  provider: z.enum(['github', 'gitcode'], {
    errorMap: () => ({ message: 'Provider must be either "github" or "gitcode"' })
  }),
  url: z.string().url('Invalid repository URL').min(1, 'Repository URL is required'),
  display_name: z.string().min(1, 'Display name is required').max(255, 'Display name must be less than 255 characters'),
  token: z.string().min(1, 'Access token is required'),
  owner_name: z.string().min(1, 'Owner name is required').max(255),
  repo_name: z.string().min(1, 'Repository name is required').max(255),
  description: z.string().optional(),
});

/**
 * Schema for updating a repository
 */
export const updateRepositorySchema = z.object({
  display_name: z.string().min(1).max(255).optional(),
  token: z.string().min(1).optional(),
  description: z.string().optional(),
  is_validated: z.boolean().optional(),
});

/**
 * Type exports for TypeScript
 */
export type CreateRepositoryInput = z.infer<typeof createRepositorySchema>;
export type UpdateRepositoryInput = z.infer<typeof updateRepositorySchema>;
