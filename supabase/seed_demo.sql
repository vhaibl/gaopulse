-- Seed script for GaoPulse demo data
-- Run this directly in PostgreSQL to bypass RLS

-- Get the demo user ID (created via Supabase Auth)
DO $$
DECLARE
    demo_user_id UUID;
    demo_project_id UUID;
    first_project_id UUID;
    demo_repo_id UUID;
    backend_repo_id UUID;
    gitcode_repo_id UUID;
BEGIN
    -- Get demo user ID from auth.users
    SELECT id INTO demo_user_id FROM auth.users WHERE email = 'demo@gaopulse.com';

    IF demo_user_id IS NULL THEN
        RAISE EXCEPTION 'Demo user not found. Please create via Supabase Auth first.';
    END IF;

    RAISE NOTICE 'Demo user ID: %', demo_user_id;

    -- Check if projects already exist
    IF EXISTS (SELECT 1 FROM projects WHERE owner_id = demo_user_id) THEN
        RAISE NOTICE 'Projects already exist for demo user. Skipping seed.';
        RETURN;
    END IF;

    -- Create projects
    INSERT INTO projects (name, description, owner_id)
    VALUES
        ('GaoPulse Demo Project', 'A demonstration project showcasing GaoPulse features', demo_user_id),
        ('My First Project', 'Getting started with GaoPulse', demo_user_id);

    -- Get project IDs
    SELECT id INTO demo_project_id FROM projects WHERE owner_id = demo_user_id ORDER BY created_at LIMIT 1;
    SELECT id INTO first_project_id FROM projects WHERE owner_id = demo_user_id ORDER BY created_at DESC LIMIT 1;

    RAISE NOTICE 'Created projects: %, %', demo_project_id, first_project_id;

    -- Insert repositories (with dummy encrypted tokens)
    INSERT INTO repositories (project_id, provider, url, display_name, token_encrypted, owner_name, repo_name, is_validated)
    VALUES
        (demo_project_id, 'github', 'https://github.com/gaopulse/demo-app', 'Demo App', 'dummy_encrypted_token', 'gaopulse', 'demo-app', true),
        (demo_project_id, 'github', 'https://github.com/gaopulse/demo-backend', 'Demo Backend API', 'dummy_encrypted_token', 'gaopulse', 'demo-backend', true),
        (first_project_id, 'gitcode', 'https://gitcode.com/example/my-repo', 'My GitCode Repo', 'dummy_encrypted_token', 'example', 'my-repo', true);

    -- Get repository IDs
    SELECT id INTO demo_repo_id FROM repositories WHERE owner_name = 'gaopulse' AND repo_name = 'demo-app';
    SELECT id INTO backend_repo_id FROM repositories WHERE owner_name = 'gaopulse' AND repo_name = 'demo-backend';
    SELECT id INTO gitcode_repo_id FROM repositories WHERE provider = 'gitcode';

    RAISE NOTICE 'Created repositories';

    -- Insert sample issues
    INSERT INTO issues (id, repository_id, provider_issue_id, title, body, state, author, labels, created_at_provider, updated_at_provider)
    VALUES
        (gen_random_uuid(), demo_repo_id, 1, 'Add user authentication', 'Implement JWT-based authentication for the API', 'open', 'demouser', '["feature", "high-priority"]', NOW() - INTERVAL '7 days', NOW() - INTERVAL '2 days'),
        (gen_random_uuid(), demo_repo_id, 2, 'Fix login form validation', 'Email validation is not working correctly', 'closed', 'alice', '["bug", "frontend"]', NOW() - INTERVAL '14 days', NOW() - INTERVAL '10 days'),
        (gen_random_uuid(), backend_repo_id, 3, 'Optimize database queries', 'Some API endpoints are slow due to N+1 queries', 'open', 'bob', '["performance", "backend"]', NOW() - INTERVAL '3 days', NOW() - INTERVAL '1 day'),
        (gen_random_uuid(), backend_repo_id, 4, 'Add API rate limiting', 'Implement rate limiting to prevent abuse', 'open', 'charlie', '["feature", "security"]', NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days'),
        (gen_random_uuid(), gitcode_repo_id, 5, 'Update dependencies', 'Several npm packages have security vulnerabilities', 'closed', 'demouser', '["maintenance"]', NOW() - INTERVAL '20 days', NOW() - INTERVAL '18 days');

    RAISE NOTICE 'Created issues';

    -- Insert sample pull requests
    INSERT INTO pull_requests (id, repository_id, provider_pr_id, title, body, state, author, source_branch, target_branch, created_at_provider, updated_at_provider)
    VALUES
        (gen_random_uuid(), demo_repo_id, 10, 'Implement user authentication', 'Closes #1. Added JWT authentication with refresh tokens', 'open', 'demouser', 'feature/auth', 'main', NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 day'),
        (gen_random_uuid(), demo_repo_id, 11, 'Fix email validation bug', 'Fixes #2. Updated email regex pattern', 'merged', 'alice', 'fix/email-validation', 'main', NOW() - INTERVAL '11 days', NOW() - INTERVAL '10 days'),
        (gen_random_uuid(), backend_repo_id, 12, 'Optimize database queries', 'Fixes #3. Added eager loading for related entities', 'open', 'bob', 'perf/optimize-queries', 'develop', NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day');

    RAISE NOTICE 'Created pull requests';

    -- Insert issue-PR relations
    INSERT INTO issue_pr_relations (issue_id, pr_id, relation_type)
    SELECT i.id, pr.id, 'fixes'::relation_type
    FROM issues i, pull_requests pr
    WHERE i.provider_issue_id = 1 AND pr.provider_pr_id = 10
    UNION ALL
    SELECT i.id, pr.id, 'fixes'::relation_type
    FROM issues i, pull_requests pr
    WHERE i.provider_issue_id = 2 AND pr.provider_pr_id = 11
    UNION ALL
    SELECT i.id, pr.id, 'fixes'::relation_type
    FROM issues i, pull_requests pr
    WHERE i.provider_issue_id = 3 AND pr.provider_pr_id = 12;

    RAISE NOTICE 'Created issue-PR relations';

    -- Note: Skipping comments as they require proper user_id references
    -- You can add comments manually through the application

    RAISE NOTICE '✓ Seed completed successfully!';
END $$;
