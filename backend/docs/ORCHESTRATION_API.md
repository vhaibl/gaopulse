# Orchestration Control Panel API

Complete REST API for managing agents, tasks, metrics, and events in the orchestration system.

**Base URL:** `/api/orchestration`

**Authentication:** All endpoints require Bearer token authentication via `Authorization: Bearer {token}` header.

---

## Agents

### List All Agents

```http
GET /api/orchestration/agents
```

**Query Parameters:**
- `role` (optional) - Filter by agent role (`researcher`, `architect`, `planner`, `implementor`, `reviewer`, `task_manager`, `account_manager`)
- `status` (optional) - Filter by status (`offline`, `idle`, `running`, `blocked`, `paused`, `completed`, `failed`)
- `page` (optional, default: 1) - Page number
- `limit` (optional, default: 20, max: 100) - Items per page

**Response:**
```json
{
  "data": [
    {
      "id": "uuid",
      "role": "researcher",
      "status": "idle",
      "tokens_consumed": 15000,
      "cost_usd": 0.015,
      "tasks_completed": 5,
      "tasks_failed": 0,
      "current_task_id": null,
      "started_at": "2026-07-09T10:00:00Z",
      "last_heartbeat": "2026-07-09T10:30:00Z",
      "last_activity_at": "2026-07-09T10:25:00Z",
      "model": "claude-sonnet-5-flash",
      "capabilities": ["file_access", "shell"],
      "metadata": {}
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 45,
    "totalPages": 3
  }
}
```

### Get Agent by ID

```http
GET /api/orchestration/agents/:id
```

**Response:** Single agent object (404 if not found)

### Spawn New Agent

```http
POST /api/orchestration/agents
```

**Request Body:**
```json
{
  "role": "researcher",
  "metadata": {
    "custom_field": "value"
  }
}
```

**Response:** Created agent object (201 status)

**Validation:**
- `role` is required and must be one of: `researcher`, `architect`, `planner`, `implementor`, `reviewer`, `task_manager`, `account_manager`

### Update Agent Heartbeat

```http
PUT /api/orchestration/agents/:id/heartbeat
```

Updates `last_heartbeat` and `last_activity_at` timestamps.

**Response:**
```json
{
  "message": "Heartbeat updated",
  "agentId": "uuid"
}
```

### Kill Agent

```http
DELETE /api/orchestration/agents/:id
```

Sets agent status to `offline` and clears `current_task_id`.

**Response:**
```json
{
  "message": "Agent killed",
  "agentId": "uuid"
}
```

### Execute Task (Simulation)

```http
POST /api/orchestration/agents/:id/execute/:taskId
```

Starts simulated task execution by the agent. The simulation runs asynchronously with realistic timing, token consumption, and potential failure based on role parameters.

**Response:**
```json
{
  "message": "Task execution started",
  "agentId": "uuid",
  "taskId": "uuid"
}
```

**Validation:**
- Both agent and task must exist (404 if not found)

---

## Tasks

### List All Tasks

```http
GET /api/orchestration/tasks
```

**Query Parameters:**
- `status` (optional) - Filter by status (`pending`, `ready`, `in_progress`, `in_review`, `blocked`, `approved`, `completed`, `failed`, `cancelled`)
- `kind` (optional) - Filter by kind (`task`, `epic`, `subtask`)
- `assigned_agent_id` (optional) - Filter by assigned agent UUID
- `search` (optional) - Full-text search on title and description (case-insensitive)
- `page` (optional, default: 1) - Page number
- `limit` (optional, default: 20, max: 100) - Items per page

**Response:**
```json
{
  "data": [
    {
      "id": "uuid",
      "parent_task_id": null,
      "title": "Implement authentication system",
      "description": "Build complete auth flow with JWT",
      "kind": "task",
      "status": "in_progress",
      "priority": 8,
      "progress_percent": 45,
      "deadline": "2026-07-15T23:59:59Z",
      "estimated_duration_minutes": 120,
      "actual_duration_minutes": null,
      "assigned_agent_id": "uuid",
      "dependencies": ["task-uuid-1", "task-uuid-2"],
      "blocks": ["task-uuid-3"],
      "metadata": {},
      "created_at": "2026-07-09T10:00:00Z",
      "started_at": "2026-07-09T11:00:00Z",
      "completed_at": null
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 150,
    "totalPages": 8
  }
}
```

### Get Task by ID

```http
GET /api/orchestration/tasks/:id
```

**Response:** Single task object (404 if not found)

### Create Task(s)

```http
POST /api/orchestration/tasks
```

Supports three modes: single task creation, batch generation, and hierarchical tree generation.

#### Single Task Mode

**Request Body:**
```json
{
  "mode": "single",
  "title": "Research authentication patterns",
  "description": "Analyze OAuth2, JWT, and session-based approaches",
  "kind": "task",
  "status": "pending",
  "priority": 7,
  "progress_percent": 0,
  "deadline": "2026-07-12T23:59:59Z",
  "estimated_duration_minutes": 90,
  "dependencies": ["parent-task-uuid"],
  "blocks": [],
  "metadata": {
    "tags": ["research", "security"]
  }
}
```

**Response:** Created task object (201 status)

#### Batch Generation Mode

Generates multiple independent tasks with realistic data.

**Request Body:**
```json
{
  "mode": "batch",
  "count": 25
}
```

**Validation:**
- `count` must be between 1 and 100

**Response:**
```json
{
  "message": "Generated 25 tasks",
  "tasks": [...]
}
```

#### Tree Generation Mode

Generates hierarchical task structure with parent-child relationships.

**Request Body:**
```json
{
  "mode": "tree",
  "depth": 3,
  "branchingFactor": 3
}
```

**Validation:**
- `depth` must be between 0 and 5
- `branchingFactor` must be between 1 and 5

**Response:**
```json
{
  "message": "Generated task tree with 40 tasks",
  "tasks": [...]
}
```

### Update Task

```http
PUT /api/orchestration/tasks/:id
```

**Request Body:** Any task fields to update (partial update)
```json
{
  "status": "completed",
  "progress_percent": 100,
  "completed_at": "2026-07-09T15:30:00Z"
}
```

**Response:** Updated task object

**Note:** Cannot update `id` or `created_at` fields.

### Delete Task

```http
DELETE /api/orchestration/tasks/:id
```

**Validation:**
- Task must not have subtasks (returns 400 error if it does)

**Response:**
```json
{
  "message": "Task deleted",
  "taskId": "uuid"
}
```

### Get Task Subtasks

```http
GET /api/orchestration/tasks/:id/subtasks
```

Returns all child tasks (where `parent_task_id` equals the given task ID).

**Response:** Array of task objects (empty array if no subtasks)

### Get Task Dependencies

```http
GET /api/orchestration/tasks/:id/dependencies
```

Returns full task details for all tasks in the dependencies array.

**Response:** Array of task objects (empty array if no dependencies)

---

## Metrics

### Query Metrics

```http
GET /api/orchestration/metrics
```

**Query Parameters:**
- `agent_id` (optional) - Filter by agent UUID
- `task_id` (optional) - Filter by task UUID
- `metric_type` (optional) - Filter by metric type (`agent_spawned`, `agent_killed`, `task_started`, `task_completed`, `task_failed`, `token_usage`, `duration`, `heartbeat`)
- `start_time` (optional) - ISO timestamp - filter metrics >= this time
- `end_time` (optional) - ISO timestamp - filter metrics <= this time
- `page` (optional, default: 1) - Page number
- `limit` (optional, default: 50, max: 100) - Items per page

**Response:**
```json
{
  "data": [
    {
      "id": "uuid",
      "agent_id": "uuid",
      "task_id": "uuid",
      "metric_type": "token_usage",
      "value": 1500,
      "unit": "tokens",
      "recorded_at": "2026-07-09T10:30:00Z",
      "metadata": {}
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 500,
    "totalPages": 10
  }
}
```

### Get Metrics Summary

```http
GET /api/orchestration/metrics/summary
```

Returns aggregated statistics across all agents and tasks.

**Query Parameters:**
- `agent_id` (optional) - Filter by specific agent
- `start_time` (optional) - ISO timestamp
- `end_time` (optional) - ISO timestamp

**Response:**
```json
{
  "totalTokens": 150000,
  "totalCost": 0.15,
  "totalTasksCompleted": 45,
  "totalTasksFailed": 3,
  "tasksByStatus": {
    "pending": 20,
    "ready": 5,
    "in_progress": 10,
    "completed": 45,
    "failed": 3
  }
}
```

---

## Events

### List Events

```http
GET /api/orchestration/events
```

**Query Parameters:**
- `event_type` (optional) - Filter by event type (`agent_spawned`, `agent_killed`, `task_started`, `task_completed`, `task_failed`, etc.)
- `agent_id` (optional) - Filter by agent UUID
- `task_id` (optional) - Filter by task UUID
- `category` (optional) - Filter by category (`good`, `bad`, `warn`, `info`)
- `start_time` (optional) - ISO timestamp - filter events >= this time
- `end_time` (optional) - ISO timestamp - filter events <= this time
- `page` (optional, default: 1) - Page number
- `limit` (optional, default: 50, max: 100) - Items per page

**Response:**
```json
{
  "data": [
    {
      "id": "uuid",
      "agent_id": "uuid",
      "task_id": "uuid",
      "event_type": "task_completed",
      "category": "good",
      "message": "Task completed successfully in 65s",
      "severity": "info",
      "actor": "agent",
      "event_time": "2026-07-09T10:30:00Z",
      "metadata": {
        "duration_seconds": 65,
        "tokens_consumed": 1500
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 300,
    "totalPages": 6
  }
}
```

---

## Error Responses

All endpoints return standardized error responses:

```json
{
  "error": "Error title",
  "message": "Detailed error message",
  "details": "Technical details (optional)"
}
```

**Common HTTP Status Codes:**
- `200 OK` - Successful GET/PUT request
- `201 Created` - Successful POST request creating resource
- `400 Bad Request` - Invalid request parameters or body
- `401 Unauthorized` - Missing or invalid authentication token
- `404 Not Found` - Resource not found
- `500 Internal Server Error` - Server error

---

## Example Usage

### Spawn Agent and Execute Task

```bash
# 1. Spawn a researcher agent
curl -X POST http://localhost:3001/api/orchestration/agents \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{"role": "researcher"}'

# Response: {"id": "agent-uuid-123", ...}

# 2. Create a task
curl -X POST http://localhost:3001/api/orchestration/tasks \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{
    "mode": "single",
    "title": "Research API patterns",
    "description": "Analyze REST vs GraphQL",
    "kind": "task"
  }'

# Response: {"id": "task-uuid-456", ...}

# 3. Execute task with agent
curl -X POST http://localhost:3001/api/orchestration/agents/agent-uuid-123/execute/task-uuid-456 \
  -H "Authorization: Bearer {token}"

# Response: {"message": "Task execution started", ...}

# 4. Monitor progress
curl http://localhost:3001/api/orchestration/tasks/task-uuid-456 \
  -H "Authorization: Bearer {token}"

# 5. Check events
curl "http://localhost:3001/api/orchestration/events?task_id=task-uuid-456" \
  -H "Authorization: Bearer {token}"
```

### Generate Test Data

```bash
# Generate 50 independent tasks
curl -X POST http://localhost:3001/api/orchestration/tasks \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{"mode": "batch", "count": 50}'

# Generate hierarchical task tree (depth 3, branching factor 3)
curl -X POST http://localhost:3001/api/orchestration/tasks \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{"mode": "tree", "depth": 3, "branchingFactor": 3}'
```

---

## Implementation Details

**File:** `/backend/src/api/routes/orchestrationRoutes.ts`

**Services Used:**
- `agentSimulator` - Agent lifecycle and task execution simulation
- `mockTaskGenerator` - Realistic task data generation
- `req.supabase` - Authenticated Supabase client (per-request)

**Middleware:**
- `authenticateToken` - JWT authentication from Supabase session
- `asyncHandler` - Error handling wrapper for async route handlers

**Database Tables:**
- `orchestration_agents` - Agent state and metrics
- `orchestration_tasks` - Task hierarchy and dependencies
- `orchestration_metrics` - Performance and usage metrics
- `orchestration_events` - Audit log and event stream
