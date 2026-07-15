import { z } from 'zod';

const MAX_CONTENT_LENGTH = 1_000_000;

/**
 * Slug format: lowercase letters, digits and hyphens only
 */
export const slugRegex = /^[a-z0-9-]+$/;

/**
 * Schema for creating a new document (with initial version content)
 */
export const createDocumentSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(255, 'Title must be less than 255 characters'),
  slug: z
    .string()
    .min(1, 'Slug cannot be empty')
    .max(255, 'Slug must be less than 255 characters')
    .regex(slugRegex, 'Slug may contain only lowercase letters, digits and hyphens')
    .optional(),
  content: z.preprocess(
    (val) => val === undefined ? '' : val,
    z.string().max(MAX_CONTENT_LENGTH, 'Content must be less than 1,000,000 characters')
  ),
});

/**
 * Schema for updating document metadata (title / slug only)
 */
export const updateDocumentSchema = z
  .object({
    title: z
      .string()
      .min(1, 'Title cannot be empty')
      .max(255, 'Title must be less than 255 characters')
      .optional(),
    slug: z
      .string()
      .min(1, 'Slug cannot be empty')
      .max(255, 'Slug must be less than 255 characters')
      .regex(slugRegex, 'Slug may contain only lowercase letters, digits and hyphens')
      .optional(),
  })
  .refine((data) => data.title !== undefined || data.slug !== undefined, {
    message: 'At least one of title or slug must be provided',
  });

/**
 * Schema for creating a new document version (optimistic concurrency via base_version)
 */
export const createVersionSchema = z.object({
  content: z
    .string()
    .max(MAX_CONTENT_LENGTH, 'Content must be less than 1,000,000 characters'),
  base_version: z
    .number()
    .int('base_version must be an integer')
    .nonnegative('base_version must be zero or positive'),
});

/**
 * Schema for the optional text selection attached to a comment
 */
export const textSelectionSchema = z.object({
  start_offset: z.number().int().nonnegative(),
  end_offset: z.number().int().nonnegative(),
  selected_text: z.string().max(10_000, 'Selected text is too long'),
  version_number: z.number().int().positive(),
});

/**
 * Schema for creating a document comment
 */
export const createCommentSchema = z.object({
  content: z
    .string()
    .min(1, 'Comment content is required')
    .max(10_000, 'Comment must be less than 10,000 characters'),
  version_id: z.string().uuid('Invalid version ID format'),
  text_selection: textSelectionSchema.optional(),
});

/**
 * Schema for updating a document comment
 */
export const updateCommentSchema = z.object({
  content: z
    .string()
    .min(1, 'Comment content is required')
    .max(10_000, 'Comment must be less than 10,000 characters'),
});

/**
 * Type exports for TypeScript
 */
export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;
export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>;
export type CreateVersionInput = z.infer<typeof createVersionSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type UpdateCommentInput = z.infer<typeof updateCommentSchema>;
export type TextSelection = z.infer<typeof textSelectionSchema>;
