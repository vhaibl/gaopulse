import { getServiceClient } from '../config/db';
import { agentSimulator, AgentRole } from '../services/agentSimulator.service';
import { mockTaskGenerator } from '../services/mockTaskGenerator.service';

/**
 * Seed Orchestration Demo Data
 *
 * Creates realistic orchestration data for demonstration:
 * - 5 Agents with different roles and statuses
 * - 20 Tasks in hierarchical structure with dependencies
 * - 50 Events spread over time
 * - 100 Metrics for agents and tasks
 *
 * Usage:
 *   npm run seed:orchestration           # Seed data (adds to existing)
 *   npm run seed:orchestration -- --clean  # Clean existing data first
 */

const supabase = getServiceClient();

// Agent roles distribution
const AGENT_ROLES: AgentRole[] = ['researcher', 'architect', 'planner', 'implementor', 'reviewer'];

// Event types for variety (matching database constraints)
const EVENT_TYPES = [
  'agent_spawned',
  'task_started',
  'task_completed',
  'task_failed',
  'agent_idle',
  'agent_paused',
  'task_created',
  'task_blocked',
  'error',
  'warning',
  'info',
] as const;

const CATEGORIES = ['good', 'bad', 'info', 'warn'] as const;

/**
 * Main seed function
 */
async function seedOrchestrationData() {
  console.log('🌱 Starting orchestration data seeding...\n');

  try {
    // Optional: Clean existing data if --clean flag is passed
    if (process.argv.includes('--clean')) {
      console.log('🧹 Cleaning existing orchestration data...');
      await cleanOrchestrationData();
      console.log('✅ Cleanup complete\n');
    }

    // Step 1: Create 5 Agents
    console.log('📦 Creating agents...');
    const agentIds = await createAgents();
    console.log(`✅ Created ${agentIds.length} agents\n`);

    // Step 2: Create 20 Tasks with hierarchy
    console.log('📋 Generating task tree...');
    const tasks = await createTasks();
    console.log(`✅ Created ${tasks.length} tasks\n`);

    // Step 3: Assign tasks to agents (40% of tasks)
    console.log('🔗 Assigning tasks to agents...');
    await assignTasksToAgents(tasks, agentIds);
    console.log('✅ Task assignments complete\n');

    // Step 4: Generate 50 Events
    console.log('📝 Creating events...');
    await createEvents(agentIds, tasks);
    console.log('✅ Created 50 events\n');

    // Step 5: Generate 100 Metrics
    console.log('📊 Creating metrics...');
    await createMetrics(agentIds, tasks);
    console.log('✅ Created 100 metrics\n');

    console.log('🎉 Orchestration data seeding complete!');
    console.log('\n📊 Summary:');
    console.log(`  - Agents: ${agentIds.length}`);
    console.log(`  - Tasks: ${tasks.length}`);
    console.log(`  - Events: 50`);
    console.log(`  - Metrics: 100`);
  } catch (error) {
    console.error('❌ Error seeding orchestration data:', error);
    throw error;
  }
}

/**
 * Create 5 agents with different roles and statuses
 */
async function createAgents(): Promise<string[]> {
  const agentIds: string[] = [];
  const statuses = ['running', 'running', 'idle', 'idle', 'completed'];

  for (let i = 0; i < 5; i++) {
    const role = AGENT_ROLES[i];
    const status = statuses[i];

    // Spawn agent
    const agentId = await agentSimulator.spawnAgent(role, {
      seeded: true,
      seed_index: i,
    });

    if (!agentId) {
      throw new Error(`Failed to spawn agent ${i + 1}`);
    }

    // Update status if needed
    if (status !== 'idle') {
      await supabase
        .from('orchestration_agents')
        .update({ status })
        .eq('id', agentId);
    }

    agentIds.push(agentId);
    console.log(`  - Created ${role} agent (${status}): ${agentId}`);
  }

  return agentIds;
}

/**
 * Create at least 20 tasks with hierarchical structure and dependencies
 */
async function createTasks() {
  // Generate a deeper task tree to reach ~20 tasks
  let tasks = await mockTaskGenerator.generateTaskTree(3, 3);

  // If the random tree is small, add independent tasks until we have at least 20
  while (tasks.length < 20) {
    const additional = await mockTaskGenerator.generateTaskData(20 - tasks.length);
    tasks = tasks.concat(additional);
  }

  console.log(`  - Generated ${tasks.length} tasks in hierarchy`);

  // Add dependencies between ~40% of tasks
  await mockTaskGenerator.generateDependencies(tasks);

  console.log(`  - Added dependencies to task graph`);

  return tasks;
}

/**
 * Assign 40% of tasks to agents randomly
 */
async function assignTasksToAgents(tasks: any[], agentIds: string[]) {
  const numToAssign = Math.floor(tasks.length * 0.4);
  const shuffledTasks = shuffleArray([...tasks]);
  const tasksToAssign = shuffledTasks.slice(0, numToAssign);

  let assigned = 0;

  for (const task of tasksToAssign) {
    const agentId = agentIds[Math.floor(Math.random() * agentIds.length)];

    const { error } = await supabase
      .from('orchestration_tasks')
      .update({ assigned_agent_id: agentId })
      .eq('id', task.id);

    if (error) {
      console.warn(`  ⚠️  Failed to assign task ${task.id}: ${error.message}`);
      continue;
    }

    assigned++;
  }

  console.log(`  - Assigned ${assigned} tasks to agents`);
}

/**
 * Create 50 events spread over last 24 hours
 * Note: created_at is auto-generated, so we create events sequentially with small delays
 */
async function createEvents(agentIds: string[], tasks: any[]) {
  const events = [];

  for (let i = 0; i < 50; i++) {
    // Random agent
    const agentId = agentIds[Math.floor(Math.random() * agentIds.length)];

    // Random task (50% chance)
    const taskId = Math.random() > 0.5 ? tasks[Math.floor(Math.random() * tasks.length)].id : null;

    // Random event type and category
    const eventType = EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)];
    const category = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];

    const severity = category === 'bad' ? 'error' : category === 'warn' ? 'warning' : 'info';

    events.push({
      agent_id: agentId,
      task_id: taskId,
      event_type: eventType,
      category,
      message: `Simulated ${eventType} event`,
      severity,
      actor: Math.random() > 0.5 ? 'agent' : 'system',
    });
  }

  // Insert in batches of 10
  for (let i = 0; i < events.length; i += 10) {
    const batch = events.slice(i, i + 10);
    const { error } = await supabase.from('orchestration_events').insert(batch);

    if (error) {
      console.warn(`  ⚠️  Failed to insert event batch ${i / 10 + 1}: ${error.message}`);
    }
  }

  console.log(`  - Inserted ${events.length} events`);
}

/**
 * Create 100 metrics for agents and tasks
 * Note: created_at is auto-generated by database
 */
async function createMetrics(agentIds: string[], tasks: any[]) {
  const metrics = [];

  const METRIC_TYPES = [
    { type: 'token_usage', unit: 'tokens', min: 100, max: 5000 },
    { type: 'task_completed', unit: 'count', min: 1, max: 1 },
    { type: 'duration', unit: 'seconds', min: 10, max: 180 },
    { type: 'task_started', unit: 'count', min: 1, max: 1 },
    { type: 'task_failed', unit: 'count', min: 1, max: 1 },
  ];

  for (let i = 0; i < 100; i++) {
    // Random agent
    const agentId = agentIds[Math.floor(Math.random() * agentIds.length)];

    // Random task (60% chance)
    const taskId = Math.random() > 0.4 ? tasks[Math.floor(Math.random() * tasks.length)].id : null;

    // Random metric type
    const metricDef = METRIC_TYPES[Math.floor(Math.random() * METRIC_TYPES.length)];

    // Generate value based on metric type
    const value = Math.floor(Math.random() * (metricDef.max - metricDef.min + 1)) + metricDef.min;

    metrics.push({
      agent_id: agentId,
      task_id: taskId,
      metric_type: metricDef.type,
      value,
      unit: metricDef.unit,
    });
  }

  // Insert in batches of 20
  for (let i = 0; i < metrics.length; i += 20) {
    const batch = metrics.slice(i, i + 20);
    const { error } = await supabase.from('orchestration_metrics').insert(batch);

    if (error) {
      console.warn(`  ⚠️  Failed to insert metric batch ${i / 20 + 1}: ${error.message}`);
    }
  }

  console.log(`  - Inserted ${metrics.length} metrics`);
}

/**
 * Utility: Shuffle array using Fisher-Yates algorithm
 */
function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Clean all orchestration data (for re-seeding)
 */
async function cleanOrchestrationData() {
  try {
    // Delete in correct order (children first)
    await supabase.from('orchestration_metrics').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('orchestration_events').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('orchestration_tasks').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('orchestration_agents').delete().neq('id', '00000000-0000-0000-0000-000000000000');

    console.log('  - Deleted all orchestration data');
  } catch (error) {
    console.error('  ⚠️  Error cleaning orchestration data:', error);
  }
}

// Execute if run directly
if (require.main === module) {
  seedOrchestrationData()
    .then(() => {
      console.log('\n✨ Seeding completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n💥 Seeding failed:', error);
      process.exit(1);
    });
}

export { seedOrchestrationData };
