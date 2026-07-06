import { createClient } from '@supabase/supabase-js';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';

// Load .env from project root
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing Supabase credentials. Ensure SUPABASE_URL and SUPABASE_SERVICE_KEY are set.');
}

// Use service key to bypass RLS for seeding
const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

// Encryption helper for repository tokens
function encryptToken(token: string): string {
  const encryptionKey = process.env.ENCRYPTION_KEY;
  if (!encryptionKey || encryptionKey.length !== 32) {
    throw new Error('ENCRYPTION_KEY must be exactly 32 characters');
  }

  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(encryptionKey), iv);
  let encrypted = cipher.update(token, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return `${iv.toString('hex')}:${encrypted}`;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
interface SeedData {
  user: any;
  projects: any[];
  repositories: any[];
  issues: any[];
  pullRequests: any[];
}

async function seed(): Promise<void> {
  console.log('Starting database seed...');

  try {
    // 1. Create demo user via Supabase Auth
    console.log('Creating demo user...');

    // First check if user exists in auth.users
    const { data: existingAuthUser } = await supabase.auth.admin.listUsers();
    const demoExists = existingAuthUser?.users?.find(u => u.email === 'demo@gaopulse.com');

    let userId: string;

    if (demoExists) {
      console.log('Demo user already exists in auth. Using existing user.');
      userId = demoExists.id;
    } else {
      // Create user via Supabase Auth Admin API
      const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
        email: 'demo@gaopulse.com',
        password: 'demo123456',
        email_confirm: true,
        user_metadata: {
          username: 'demouser',
          is_demo_user: true
        }
      });

      if (authError || !authUser.user) {
        throw new Error(`Failed to create auth user: ${authError?.message}`);
      }

      userId = authUser.user.id;
      console.log(`✓ Created demo user: demo@gaopulse.com (ID: ${userId})`);
    }

    // 2. Check if projects already exist for this user
    const { data: existingProjects } = await supabase
      .from('projects')
      .select('id')
      .eq('owner_id', userId);

    if (existingProjects && existingProjects.length > 0) {
      console.log('Projects already exist for demo user. Skipping seed.');
      return;
    }

    // 3. Create sample projects
    console.log('\nCreating sample projects...');
    const projects = [
      {
        name: 'GaoPulse Demo Project',
        description: 'A demonstration project showcasing GaoPulse features with sample issues and pull requests',
        owner_id: userId
      },
      {
        name: 'My First Project',
        description: 'Getting started with GaoPulse - tracking issues and PRs made easy',
        owner_id: userId
      }
    ];

    const { data: createdProjects, error: projectsError } = await supabase
      .from('projects')
      .insert(projects)
      .select();

    if (projectsError || !createdProjects || createdProjects.length === 0) {
      throw new Error(`Failed to create projects: ${projectsError?.message}`);
    }

    for (const project of createdProjects) {
      console.log(`✓ Created project: ${project.name} (ID: ${project.id})`);
    }

    const demoProject = createdProjects[0];
    const firstProject = createdProjects[1];

    // 4. Create sample repositories
    console.log('\nCreating sample repositories...');

    // Use a dummy encrypted token for demo purposes
    const demoToken = encryptToken('ghp_demotoken123456789abcdefghijklmnopqrs');

    const repositories = [
      {
        project_id: demoProject.id,
        provider: 'github',
        url: 'https://github.com/gaopulse/demo-app',
        display_name: 'Demo App',
        token_encrypted: demoToken,
        owner_name: 'gaopulse',
        repo_name: 'demo-app',
        is_validated: true,
        last_sync_at: new Date().toISOString()
      },
      {
        project_id: demoProject.id,
        provider: 'github',
        url: 'https://github.com/gaopulse/demo-backend',
        display_name: 'Demo Backend API',
        token_encrypted: demoToken,
        owner_name: 'gaopulse',
        repo_name: 'demo-backend',
        is_validated: true,
        last_sync_at: new Date().toISOString()
      },
      {
        project_id: firstProject.id,
        provider: 'gitcode',
        url: 'https://gitcode.com/mycompany/first-repo',
        display_name: 'First Repository',
        token_encrypted: demoToken,
        owner_name: 'mycompany',
        repo_name: 'first-repo',
        is_validated: true
      }
    ];

    const { data: createdRepos, error: reposError } = await supabase
      .from('repositories')
      .insert(repositories)
      .select();

    if (reposError || !createdRepos || createdRepos.length === 0) {
      throw new Error(`Failed to create repositories: ${reposError?.message}`);
    }

    for (const repo of createdRepos) {
      console.log(`✓ Created repository: ${repo.display_name} (${repo.provider})`);
    }

    const demoRepo = createdRepos[0];

    // 5. Create sample issues
    console.log('\nCreating sample issues...');
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const issues = [
      {
        repository_id: demoRepo.id,
        provider_issue_id: 1,
        title: 'Add user authentication',
        body: 'Implement JWT-based authentication for the API\n\n**Requirements:**\n- Login endpoint\n- Token validation middleware\n- Refresh token support',
        state: 'closed',
        author: 'demouser',
        labels: ['enhancement', 'security'],
        assignees: ['demouser'],
        created_at_provider: monthAgo.toISOString(),
        updated_at_provider: weekAgo.toISOString(),
        closed_at_provider: weekAgo.toISOString()
      },
      {
        repository_id: demoRepo.id,
        provider_issue_id: 2,
        title: 'Fix memory leak in cache service',
        body: 'Cache service is consuming too much memory after extended runtime\n\nSteps to reproduce:\n1. Start the application\n2. Run for 24+ hours\n3. Memory usage grows unbounded',
        state: 'open',
        author: 'contributor1',
        labels: ['bug', 'high-priority'],
        assignees: ['demouser'],
        created_at_provider: weekAgo.toISOString(),
        updated_at_provider: now.toISOString()
      },
      {
        repository_id: demoRepo.id,
        provider_issue_id: 3,
        title: 'Improve API documentation',
        body: 'Add comprehensive OpenAPI/Swagger documentation for all endpoints',
        state: 'open',
        author: 'demouser',
        labels: ['documentation'],
        assignees: [],
        created_at_provider: weekAgo.toISOString(),
        updated_at_provider: weekAgo.toISOString()
      },
      {
        repository_id: demoRepo.id,
        provider_issue_id: 4,
        title: 'Add rate limiting',
        body: 'Implement rate limiting for API endpoints to prevent abuse\n\nSuggested approach: Redis-backed rate limiter',
        state: 'open',
        author: 'contributor2',
        labels: ['enhancement', 'security'],
        assignees: [],
        created_at_provider: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString(),
        updated_at_provider: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString()
      },
      {
        repository_id: demoRepo.id,
        provider_issue_id: 5,
        title: 'Database query optimization',
        body: 'Some queries are slow on large datasets. Need to add proper indexes.',
        state: 'closed',
        author: 'demouser',
        labels: ['performance'],
        assignees: ['contributor1'],
        created_at_provider: monthAgo.toISOString(),
        updated_at_provider: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString(),
        closed_at_provider: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString()
      }
    ];

    const { data: createdIssues, error: issuesError } = await supabase
      .from('issues')
      .insert(issues)
      .select();

    if (issuesError || !createdIssues || createdIssues.length === 0) {
      throw new Error(`Failed to create issues: ${issuesError?.message}`);
    }

    for (const issue of createdIssues) {
      console.log(`✓ Created issue #${issue.provider_issue_id}: ${issue.title}`);
    }

    // 6. Create sample pull requests
    console.log('\nCreating sample pull requests...');
    const pullRequests = [
      {
        repository_id: demoRepo.id,
        provider_pr_id: 101,
        title: 'feat: implement JWT authentication',
        body: 'Implements JWT-based authentication as described in #1\n\nChanges:\n- Added auth middleware\n- Created login/logout endpoints\n- Added refresh token support\n\nFixes #1',
        state: 'merged',
        author: 'demouser',
        source_branch: 'feature/auth',
        target_branch: 'main',
        labels: ['enhancement'],
        assignees: [],
        created_at_provider: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString(),
        updated_at_provider: weekAgo.toISOString(),
        merged_at_provider: weekAgo.toISOString()
      },
      {
        repository_id: demoRepo.id,
        provider_pr_id: 102,
        title: 'fix: resolve memory leak in cache service',
        body: 'Fixes the memory leak by properly cleaning up cache entries\n\nChanges:\n- Added TTL-based eviction\n- Implemented max size limit\n- Added memory monitoring\n\nFixes #2',
        state: 'open',
        author: 'demouser',
        source_branch: 'fix/cache-memory-leak',
        target_branch: 'main',
        labels: ['bug'],
        assignees: ['demouser'],
        created_at_provider: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
        updated_at_provider: now.toISOString()
      },
      {
        repository_id: demoRepo.id,
        provider_pr_id: 103,
        title: 'perf: optimize database queries',
        body: 'Added indexes and optimized slow queries\n\nPerformance improvements:\n- 80% faster user lookups\n- 60% faster issue queries\n\nFixes #5',
        state: 'merged',
        author: 'contributor1',
        source_branch: 'perf/db-optimization',
        target_branch: 'main',
        labels: ['performance'],
        assignees: [],
        created_at_provider: new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000).toISOString(),
        updated_at_provider: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString(),
        merged_at_provider: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString()
      }
    ];

    const { data: createdPRs, error: prsError } = await supabase
      .from('pull_requests')
      .insert(pullRequests)
      .select();

    if (prsError || !createdPRs || createdPRs.length === 0) {
      throw new Error(`Failed to create pull requests: ${prsError?.message}`);
    }

    for (const pr of createdPRs) {
      console.log(`✓ Created PR #${pr.provider_pr_id}: ${pr.title}`);
    }

    // 7. Create issue-PR relations
    console.log('\nCreating issue-PR relations...');
    const relations = [
      {
        issue_id: createdIssues[0].id, // Auth issue
        pull_request_id: createdPRs[0].id, // Auth PR
        relation_type: 'fixes'
      },
      {
        issue_id: createdIssues[1].id, // Memory leak issue
        pull_request_id: createdPRs[1].id, // Memory leak PR
        relation_type: 'fixes'
      },
      {
        issue_id: createdIssues[4].id, // DB optimization issue
        pull_request_id: createdPRs[2].id, // DB optimization PR
        relation_type: 'fixes'
      }
    ];

    const { error: relationsError } = await supabase
      .from('issue_pr_relations')
      .insert(relations);

    if (relationsError) {
      throw new Error(`Failed to create relations: ${relationsError.message}`);
    }
    console.log(`✓ Created ${relations.length} issue-PR relations`);

    // 8. Create sample issue comments
    console.log('\nCreating sample issue comments...');
    const issueComments = [
      {
        issue_id: createdIssues[1].id, // Memory leak issue
        provider_comment_id: 1001,
        author: 'demouser',
        body: 'I\'m investigating this. Initial profiling shows the cache is not evicting old entries.',
        created_at_provider: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
        updated_at_provider: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString()
      },
      {
        issue_id: createdIssues[1].id,
        provider_comment_id: 1002,
        author: 'contributor1',
        body: 'Good find! We should also check if there are any event listeners not being cleaned up.',
        created_at_provider: new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString(),
        updated_at_provider: new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString()
      }
    ];

    const { error: commentsError } = await supabase
      .from('issue_comments')
      .insert(issueComments);

    if (commentsError) {
      throw new Error(`Failed to create issue comments: ${commentsError.message}`);
    }
    console.log(`✓ Created ${issueComments.length} issue comments`);

    // Summary
    console.log('\n' + '='.repeat(60));
    console.log('✓ Database seed completed successfully!');
    console.log('='.repeat(60));
    console.log('\nSeed Summary:');
    console.log(`  - User: demo@gaopulse.com (password: demo123456)`);
    console.log(`  - Projects: ${createdProjects.length}`);
    console.log(`  - Repositories: ${createdRepos.length}`);
    console.log(`  - Issues: ${createdIssues.length}`);
    console.log(`  - Pull Requests: ${createdPRs.length}`);
    console.log(`  - Issue-PR Relations: ${relations.length}`);
    console.log(`  - Issue Comments: ${issueComments.length}`);
    console.log('\nYou can now login with:');
    console.log('  Email: demo@gaopulse.com');
    console.log('  Password: demo123456');
    console.log('='.repeat(60));

  } catch (error) {
    console.error('\n❌ Seed failed:', error);
    throw error;
  }
}

// Run seed if executed directly
if (require.main === module) {
  seed()
    .then(() => {
      console.log('\nSeed script finished.');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\nSeed script failed:', error);
      process.exit(1);
    });
}

export default seed;
