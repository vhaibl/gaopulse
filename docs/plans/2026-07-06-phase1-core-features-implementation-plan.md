# Phase 1 Core Features Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement the foundational project and repository management features so a logged-in demo user can create projects, view a project dashboard, and add/validate GitHub or GitCode repositories.

**Architecture:** Add a real token validation endpoint on the backend that uses the existing `TokenValidationService`, plus an endpoint to mark a repository as validated. Build a project detail page in Next.js and fix the repository form's fake validation to call the real API.

**Tech Stack:** Node.js + Express + TypeScript, Supabase, Next.js 14 + React + TypeScript, Tailwind CSS.

---

### Task 1: Add project access helper

**Files:**
- Modify: `backend/src/api/controllers/repositoryController.ts:1-10`
- Create: `backend/src/utils/projectAccess.ts`

**Step 1: Create project access helper**

```typescript
// backend/src/utils/projectAccess.ts
import { supabase } from '../config/supabase';

export type ProjectRole = 'owner' | 'editor' | 'viewer';

export async function getProjectRole(
  userId: string,
  projectId: string
): Promise<ProjectRole | null> {
  const { data: project } = await supabase
    .from('projects')
    .select('owner_id')
    .eq('id', projectId)
    .single();

  if (project?.owner_id === userId) return 'owner';

  const { data: member } = await supabase
    .from('project_members')
    .select('role')
    .eq('project_id', projectId)
    .eq('user_id', userId)
    .single();

  return (member?.role as ProjectRole) || null;
}

export async function canAccessProject(
  userId: string,
  projectId: string
): Promise<boolean> {
  const role = await getProjectRole(userId, projectId);
  return role !== null;
}

export async function canEditProject(
  userId: string,
  projectId: string
): Promise<boolean> {
  const role = await getProjectRole(userId, projectId);
  return role === 'owner' || role === 'editor';
}
```

**Step 2: Use helper in repositoryController for permission checks**

Replace inline project ownership checks in `create`, `listByProject`, and `delete` with `canEditProject` / `canAccessProject`.

Example for `create`:

```typescript
import { canEditProject } from '../../utils/projectAccess';

const canEdit = await canEditProject(userId, data.project_id);
if (!canEdit) {
  res.status(403).json({ error: 'Forbidden', message: 'You do not have permission to add repositories to this project' });
  return;
}
```

**Step 3: Run backend tests**

Run: `cd backend && npm test`
Expected: Existing tests still pass.

**Step 4: Commit**

```bash
git add backend/src/utils/projectAccess.ts backend/src/api/controllers/repositoryController.ts
git commit -m "feat: add project access helper and use it in repository controller"
```

---

### Task 2: Add token validation endpoint

**Files:**
- Create: `backend/src/api/controllers/validationController.ts`
- Modify: `backend/src/api/routes/repositoryRoutes.ts:1-50`

**Step 1: Write validation controller**

```typescript
// backend/src/api/controllers/validationController.ts
import { Request, Response } from 'express';
import { canEditProject } from '../../utils/projectAccess';
import { extractRepoInfo } from '../.../utils/repoExtractor'; // create if needed
import TokenValidationService from '../../services/tokenValidation.service';
import { logger } from '../../utils/logger';

export class ValidationController {
  async validateToken(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const projectId = req.params.projectId;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized', message: 'User authentication required' });
        return;
      }

      const canEdit = await canEditProject(userId, projectId);
      if (!canEdit) {
        res.status(403).json({ error: 'Forbidden', message: 'You do not have permission to validate tokens for this project' });
        return;
      }

      const { url, token, provider } = req.body;
      const repoInfo = extractRepoInfo(url);

      if (!repoInfo || repoInfo.provider !== provider) {
        res.status(400).json({ error: 'Bad request', message: 'Invalid repository URL or provider mismatch' });
        return;
      }

      const result = await TokenValidationService.validateToken({
        token,
        platform: provider,
        owner: repoInfo.owner,
        repo: repoInfo.repo,
      });

      res.status(200).json(result);
    } catch (error) {
      logger.error('Validate token error:', error);
      res.status(500).json({ error: 'Internal server error', message: 'Token validation failed' });
    }
  }
}

export const validationController = new ValidationController();
```

**Step 2: Create repoExtractor utility**

```typescript
// backend/src/utils/repoExtractor.ts
export function extractRepoInfo(url: string): {
  provider: 'github' | 'gitcode';
  owner: string;
  repo: string;
} | null {
  try {
    const urlObj = new URL(url);
    const pathParts = urlObj.pathname.split('/').filter(Boolean);
    if (pathParts.length < 2) return null;

    let provider: 'github' | 'gitcode' | null = null;
    if (urlObj.hostname === 'github.com' || urlObj.hostname.endsWith('.github.com')) {
      provider = 'github';
    } else if (urlObj.hostname === 'gitcode.com' || urlObj.hostname === 'gitcode.net' || urlObj.hostname.endsWith('.gitcode.com')) {
      provider = 'gitcode';
    }

    if (!provider) return null;

    return {
      provider,
      owner: pathParts[0],
      repo: pathParts[1].replace(/\.git$/, ''),
    };
  } catch {
    return null;
  }
}
```

**Step 3: Add route**

In `backend/src/api/routes/repositoryRoutes.ts` add:

```typescript
import { validationController } from '../controllers/validationController';

// POST /api/projects/:projectId/validate-token
router.post(
  '/projects/:projectId/validate-token',
  authenticateToken,
  validationController.validateToken.bind(validationController)
);
```

**Step 4: Run backend tests**

Run: `cd backend && npm test`
Expected: All tests pass.

**Step 5: Commit**

```bash
git add backend/src/api/controllers/validationController.ts backend/src/utils/repoExtractor.ts backend/src/api/routes/repositoryRoutes.ts
git commit -m "feat: add token validation endpoint"
```

---

### Task 3: Add repository mark-validated endpoint

**Files:**
- Modify: `backend/src/api/controllers/repositoryController.ts:200-280`
- Modify: `backend/src/api/routes/repositoryRoutes.ts`

**Step 1: Add validate method**

```typescript
async validate(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    const { id } = req.params;

    if (!userId) {
      res.status(401).json({ error: 'Unauthorized', message: 'User authentication required' });
      return;
    }

    if (!id) {
      res.status(400).json({ error: 'Bad request', message: 'Repository ID is required' });
      return;
    }

    const { data: repository, error: repoError } = await supabase
      .from('repositories')
      .select('id, project_id, provider, url, token_encrypted, owner_name, repo_name, projects(owner_id)')
      .eq('id', id)
      .single();

    if (repoError || !repository) {
      res.status(404).json({ error: 'Not found', message: 'Repository not found' });
      return;
    }

    const canEdit = await canEditProject(userId, repository.project_id);
    if (!canEdit) {
      res.status(403).json({ error: 'Forbidden', message: 'You do not have permission to validate this repository' });
      return;
    }

    // Decrypt token
    const decryptedToken = decryptToken(repository.token_encrypted);

    const validationResult = await TokenValidationService.validateToken({
      token: decryptedToken,
      platform: repository.provider,
      owner: repository.owner_name,
      repo: repository.repo_name,
    });

    if (!validationResult.valid) {
      res.status(200).json({
        valid: false,
        message: validationResult.error || 'Token validation failed',
        repository_id: id,
      });
      return;
    }

    const { data: updated, error: updateError } = await supabase
      .from('repositories')
      .update({ is_validated: true, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id, project_id, provider, url, display_name, owner_name, repo_name, description, is_validated, last_sync_at, created_at, updated_at')
      .single();

    if (updateError || !updated) {
      logger.error('Failed to update repository validation status:', updateError);
      res.status(500).json({ error: 'Internal server error', message: 'Failed to update validation status' });
      return;
    }

    res.status(200).json({
      valid: true,
      repository: updated,
    });
  } catch (error) {
    logger.error('Repository validate error:', error);
    res.status(500).json({ error: 'Internal server error', message: 'An unexpected error occurred' });
  }
}
```

**Step 2: Add route**

```typescript
router.patch(
  '/:id/validate',
  authenticateToken,
  repositoryController.validate.bind(repositoryController)
);
```

**Step 3: Run backend tests**

Run: `cd backend && npm test`
Expected: All tests pass.

**Step 4: Commit**

```bash
git add backend/src/api/controllers/repositoryController.ts backend/src/api/routes/repositoryRoutes.ts
git commit -m "feat: add repository validation endpoint"
```

---

### Task 4: Build project detail page

**Files:**
- Create: `frontend/src/app/projects/[id]/page.tsx`

**Step 1: Create page**

```tsx
'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/Button';

interface Project {
  id: string;
  name: string;
  description: string;
  created_at: string;
}

export default function ProjectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;

  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadProject();
  }, [projectId]);

  const loadProject = async () => {
    try {
      const { supabase } = await import('@/lib/supabase');
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        router.push('/login');
        return;
      }

      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .single();

      if (error || !data) {
        router.push('/projects');
        return;
      }

      setProject(data);
    } catch (error) {
      console.error('Failed to load project:', error);
      router.push('/projects');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-current border-r-transparent" />
          <p className="mt-4" style={{ color: 'var(--text-secondary)' }}>Loading...</p>
        </div>
      </div>
    );
  }

  if (!project) return null;

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <header className="border-b" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div>
              <Link href="/projects" className="text-sm hover:underline" style={{ color: 'var(--signal)' }}>
                ← Back to projects
              </Link>
              <h1 className="text-2xl font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                {project.name}
              </h1>
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {project.description || 'No description'}
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Link
            href={`/projects/${projectId}/repositories`}
            className="block p-6 rounded-lg border hover:shadow-lg transition-shadow"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <h2 className="text-xl font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
              Repositories
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Manage GitHub and GitCode repositories
            </p>
          </Link>

          <div
            className="block p-6 rounded-lg border opacity-60"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <h2 className="text-xl font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
              Issues
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Coming in Phase 2
            </p>
          </div>

          <div
            className="block p-6 rounded-lg border opacity-60"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <h2 className="text-xl font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
              Pull Requests
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Coming in Phase 2
            </p>
          </div>

          <div
            className="block p-6 rounded-lg border opacity-60"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <h2 className="text-xl font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
              Documents
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Coming in Phase 6
            </p>
          </div>

          <div
            className="block p-6 rounded-lg border opacity-60"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <h2 className="text-xl font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
              Members
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Coming in Phase 5
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
```

**Step 2: Run frontend lint**

Run: `cd frontend && npm run lint`
Expected: No errors.

**Step 3: Commit**

```bash
git add frontend/src/app/projects/[id]/page.tsx
git commit -m "feat: add project detail page"
```

---

### Task 5: Fix repository form validation

**Files:**
- Modify: `frontend/src/lib/api.ts:47-65`
- Modify: `frontend/src/components/RepositoryForm.tsx:53-90`

**Step 1: Add validateToken to api client**

```typescript
export const api = {
  repositories: {
    // ... existing methods
  },
  validation: {
    validateToken: async (projectId: string, data: { provider: string; url: string; token: string }) => {
      return fetchApi(`/api/projects/${projectId}/validate-token`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    markValidated: async (repositoryId: string) => {
      return fetchApi(`/api/repositories/${repositoryId}/validate`, {
        method: 'PATCH',
      });
    },
  },
};
```

**Step 2: Replace fake validation with real API call**

In `frontend/src/components/RepositoryForm.tsx` update `handleValidate`:

```typescript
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
```

**Step 3: Run frontend lint**

Run: `cd frontend && npm run lint`
Expected: No errors.

**Step 4: Commit**

```bash
git add frontend/src/lib/api.ts frontend/src/components/RepositoryForm.tsx
git commit -m "feat: wire repository form validation to real API"
```

---

### Task 6: Integration test end-to-end

**Files:**
- N/A

**Step 1: Start backend and frontend dev servers**

Terminal 1:
```bash
cd /home/vhaibl/gaopulse/backend
npm run dev
```

Terminal 2:
```bash
cd /home/vhaibl/gaopulse/frontend
npm run dev
```

**Step 2: Manual smoke tests**

1. Open `https://gao.vaso.lol/login`
2. Click "Continue as Demo User"
3. Create a new project
4. Click the project card → project detail page loads
5. Click "Repositories"
6. Add a GitHub repository URL + token
7. Click "Validate" → real validation result appears
8. Submit form → repository saved

**Step 3: Verify backend API directly**

```bash
curl -X POST https://gao.vaso.lol/api/projects/YOUR_PROJECT_ID/validate-token \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"provider":"github","url":"https://github.com/owner/repo","token":"ghp_..."}'
```

Expected: JSON with `valid` boolean and API details.

**Step 4: Commit any fixes**

---

### Task 7: Update documentation

**Files:**
- Modify: `docs/plans/2026-07-06-phase1-core-features-design.md`

**Step 1: Mark design doc as implemented**

Add a note at the top:

```markdown
> Status: Implemented (see commits from Phase 1)
```

**Step 2: Commit**

```bash
git add docs/plans/2026-07-06-phase1-core-features-design.md
git commit -m "docs: mark phase 1 design as implemented"
```

---

## Verification Checklist

- [ ] Backend tests pass: `cd backend && npm test`
- [ ] Frontend lint passes: `cd frontend && npm run lint`
- [ ] Demo user can create a project
- [ ] Demo user can open project detail page
- [ ] Demo user can navigate to repositories
- [ ] Demo user can validate a real GitHub/GitCode token
- [ ] Demo user can save a repository
- [ ] Invalid tokens show a clear error
- [ ] Repository list shows validation status

## Notes
- Keep all changes within Phase 1 scope.
- Do not implement Issues/PRs listing, documents, or member management.
- Reuse existing Button and Input components.
- Follow existing Tailwind + CSS variable styling.
