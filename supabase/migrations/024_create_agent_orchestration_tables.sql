-- Create agent orchestration tables for Control Panel
-- Migration: 024_create_agent_orchestration_tables.sql
-- Purpose: Support AI agent monitoring and orchestration dashboard

-- =============================================================================
-- Table: orchestration_tasks
-- Purpose: Track hierarchical task structure with dependencies
-- =============================================================================

CREATE TABLE orchestration_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_task_id UUID REFERENCES orchestration_tasks(id) ON DELETE CASCADE,

    -- Task metadata
    title TEXT NOT NULL,
    description TEXT,
    kind TEXT NOT NULL DEFAULT 'task' CHECK (kind IN ('task', 'epic', 'subtask')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
        'pending', 'ready', 'in_progress', 'in_review', 'blocked',
        'approved', 'completed', 'failed', 'cancelled'
    )),

    -- Assignment
    assigned_agent_id UUID,  -- FK will be added after orchestration_agents is created
    claimed_at TIMESTAMP WITH TIME ZONE,
    claimed_by_worker TEXT,  -- Worker ID for distributed claiming

    -- Progress tracking
    priority INTEGER DEFAULT 0,
    progress_percent INTEGER DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
    review_cycles INTEGER DEFAULT 0,
    attempt_count INTEGER DEFAULT 0,

    -- Timing
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    deadline TIMESTAMP WITH TIME ZONE,
    estimated_duration_minutes INTEGER,
    actual_duration_minutes INTEGER,

    -- Dependencies (array of task UUIDs)
    dependencies JSONB DEFAULT '[]'::jsonb,
    blocks JSONB DEFAULT '[]'::jsonb,  -- Tasks this task blocks

    -- Deliverables and notes
    deliverable_path TEXT,  -- Path to merged code/artifacts
    workdir_path TEXT,  -- Path to working directory

    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for orchestration_tasks
CREATE INDEX idx_tasks_parent ON orchestration_tasks(parent_task_id);
CREATE INDEX idx_tasks_status ON orchestration_tasks(status);
CREATE INDEX idx_tasks_assigned_agent ON orchestration_tasks(assigned_agent_id);
CREATE INDEX idx_tasks_kind ON orchestration_tasks(kind);
CREATE INDEX idx_tasks_priority ON orchestration_tasks(priority DESC);
CREATE INDEX idx_tasks_created_at ON orchestration_tasks(created_at DESC);

-- Composite index for finding ready tasks
CREATE INDEX idx_tasks_ready ON orchestration_tasks(status, priority DESC)
    WHERE status = 'ready' AND assigned_agent_id IS NULL;

-- Full-text search index on title and description
CREATE INDEX idx_tasks_search ON orchestration_tasks
    USING GIN(to_tsvector('english', title || ' ' || COALESCE(description, '')));

-- =============================================================================
-- Table: orchestration_agents
-- Purpose: Track AI agents (Researcher, Architect, Implementor, Reviewer, etc.)
-- =============================================================================

CREATE TABLE orchestration_agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role TEXT NOT NULL CHECK (role IN (
        'researcher', 'architect', 'planner', 'task_manager',
        'implementor', 'reviewer', 'account_manager', 'explorer',
        'verifier', 'integrator', 'manager'
    )),
    status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN (
        'offline', 'idle', 'running', 'blocked', 'paused', 'completed', 'failed'
    )),
    current_task_id UUID REFERENCES orchestration_tasks(id) ON DELETE SET NULL,

    -- Metrics
    tokens_consumed INTEGER DEFAULT 0,
    tokens_per_minute FLOAT,
    cost_usd DECIMAL(10, 4) DEFAULT 0.0000,
    tasks_completed INTEGER DEFAULT 0,
    tasks_failed INTEGER DEFAULT 0,

    -- Timing
    started_at TIMESTAMP WITH TIME ZONE,
    last_heartbeat TIMESTAMP WITH TIME ZONE,
    last_activity_at TIMESTAMP WITH TIME ZONE,

    -- Agent metadata
    model TEXT,  -- e.g., 'deepseek-flash', 'deepseek-pro'
    capabilities JSONB DEFAULT '[]'::jsonb,  -- ['file_access', 'git', 'shell']
    output_preview TEXT,  -- Last action or log entry

    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for orchestration_agents
CREATE INDEX idx_agents_role ON orchestration_agents(role);
CREATE INDEX idx_agents_status ON orchestration_agents(status);
CREATE INDEX idx_agents_current_task ON orchestration_agents(current_task_id);
CREATE INDEX idx_agents_heartbeat ON orchestration_agents(last_heartbeat DESC);

-- Computed column: is_active (heartbeat within last 30 seconds)
CREATE OR REPLACE FUNCTION agent_is_active(agent orchestration_agents)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN agent.last_heartbeat IS NOT NULL
           AND agent.last_heartbeat > NOW() - INTERVAL '30 seconds';
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Add FK constraint for assigned_agent_id now that orchestration_agents exists
ALTER TABLE orchestration_tasks
    ADD CONSTRAINT fk_tasks_assigned_agent
    FOREIGN KEY (assigned_agent_id) REFERENCES orchestration_agents(id) ON DELETE SET NULL;

-- =============================================================================
-- Table: orchestration_metrics
-- Purpose: Time-series metrics for agents and tasks
-- =============================================================================

CREATE TABLE orchestration_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_id UUID REFERENCES orchestration_agents(id) ON DELETE CASCADE,
    task_id UUID REFERENCES orchestration_tasks(id) ON DELETE CASCADE,

    metric_type TEXT NOT NULL CHECK (metric_type IN (
        'token_usage', 'task_started', 'task_completed', 'task_failed',
        'agent_spawned', 'agent_killed', 'cost_incurred', 'duration',
        'heartbeat', 'error'
    )),

    value FLOAT NOT NULL,
    unit TEXT,  -- 'tokens', 'usd', 'seconds', 'count'

    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes for orchestration_metrics
CREATE INDEX idx_metrics_agent ON orchestration_metrics(agent_id, timestamp DESC);
CREATE INDEX idx_metrics_task ON orchestration_metrics(task_id, timestamp DESC);
CREATE INDEX idx_metrics_type ON orchestration_metrics(metric_type, timestamp DESC);
CREATE INDEX idx_metrics_timestamp ON orchestration_metrics(timestamp DESC);

-- Partitioning hint: Consider partitioning by timestamp for large datasets
-- Example: PARTITION BY RANGE (timestamp);

-- =============================================================================
-- Table: orchestration_events
-- Purpose: Event log for audit trail and real-time updates
-- =============================================================================

CREATE TABLE orchestration_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_id UUID REFERENCES orchestration_agents(id) ON DELETE SET NULL,
    task_id UUID REFERENCES orchestration_tasks(id) ON DELETE SET NULL,

    event_type TEXT NOT NULL CHECK (event_type IN (
        'agent_spawned', 'agent_killed', 'agent_idle', 'agent_paused',
        'task_created', 'task_started', 'task_completed', 'task_failed',
        'task_blocked', 'task_resumed', 'task_cancelled',
        'review_started', 'review_completed', 'review_rejected',
        'permission_requested', 'permission_granted', 'permission_denied',
        'error', 'warning', 'info'
    )),

    category TEXT NOT NULL DEFAULT 'info' CHECK (category IN (
        'good', 'bad', 'warn', 'info', 'attention'
    )),

    message TEXT NOT NULL,
    severity TEXT DEFAULT 'info' CHECK (severity IN (
        'debug', 'info', 'warning', 'error', 'critical'
    )),

    actor TEXT,  -- Who triggered the event (agent, user, system)
    worker_id TEXT,  -- For distributed tracing

    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes for orchestration_events
CREATE INDEX idx_events_agent ON orchestration_events(agent_id, timestamp DESC);
CREATE INDEX idx_events_task ON orchestration_events(task_id, timestamp DESC);
CREATE INDEX idx_events_type ON orchestration_events(event_type, timestamp DESC);
CREATE INDEX idx_events_category ON orchestration_events(category, timestamp DESC);
CREATE INDEX idx_events_timestamp ON orchestration_events(timestamp DESC);
CREATE INDEX idx_events_severity ON orchestration_events(severity);

-- Full-text search on event messages
CREATE INDEX idx_events_search ON orchestration_events
    USING GIN(to_tsvector('english', message));

-- =============================================================================
-- Table: orchestration_runs
-- Purpose: Track individual agent execution runs (for history and logs)
-- =============================================================================

CREATE TABLE orchestration_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_id UUID NOT NULL REFERENCES orchestration_agents(id) ON DELETE CASCADE,
    task_id UUID REFERENCES orchestration_tasks(id) ON DELETE SET NULL,

    status TEXT NOT NULL DEFAULT 'running' CHECK (status IN (
        'running', 'completed', 'failed', 'cancelled'
    )),

    -- Execution metadata
    started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE,
    duration_seconds INTEGER,

    -- Resource usage
    tokens_consumed INTEGER DEFAULT 0,
    cost_usd DECIMAL(10, 4) DEFAULT 0.0000,

    -- Output
    exit_code INTEGER,
    stdout TEXT,  -- Full output
    stderr TEXT,  -- Errors
    output_summary TEXT,  -- Brief summary for UI

    -- Input
    prompt TEXT,  -- What was sent to the agent

    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for orchestration_runs
CREATE INDEX idx_runs_agent ON orchestration_runs(agent_id, started_at DESC);
CREATE INDEX idx_runs_task ON orchestration_runs(task_id);
CREATE INDEX idx_runs_status ON orchestration_runs(status);
CREATE INDEX idx_runs_started ON orchestration_runs(started_at DESC);

-- =============================================================================
-- Triggers for updated_at timestamps
-- =============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_agents_updated_at
    BEFORE UPDATE ON orchestration_agents
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_tasks_updated_at
    BEFORE UPDATE ON orchestration_tasks
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- Row Level Security (RLS) - Currently DISABLED for Control Panel
-- TODO: Add RLS policies when multi-tenancy is required
-- =============================================================================

ALTER TABLE orchestration_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE orchestration_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE orchestration_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE orchestration_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE orchestration_runs ENABLE ROW LEVEL SECURITY;

-- Temporary: Allow all authenticated users (single-tenant for now)
CREATE POLICY "Allow all for authenticated users" ON orchestration_agents
    FOR ALL USING (auth.role() = 'authenticated');

CREATE POLICY "Allow all for authenticated users" ON orchestration_tasks
    FOR ALL USING (auth.role() = 'authenticated');

CREATE POLICY "Allow all for authenticated users" ON orchestration_metrics
    FOR ALL USING (auth.role() = 'authenticated');

CREATE POLICY "Allow all for authenticated users" ON orchestration_events
    FOR ALL USING (auth.role() = 'authenticated');

CREATE POLICY "Allow all for authenticated users" ON orchestration_runs
    FOR ALL USING (auth.role() = 'authenticated');

-- Grant service role full access (for backend operations)
GRANT ALL ON orchestration_agents TO service_role;
GRANT ALL ON orchestration_tasks TO service_role;
GRANT ALL ON orchestration_metrics TO service_role;
GRANT ALL ON orchestration_events TO service_role;
GRANT ALL ON orchestration_runs TO service_role;
