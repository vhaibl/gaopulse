import { getServiceClient } from '../config/db';

interface TaskData {
  id: string;
  parent_task_id?: string;
  title: string;
  description: string;
  kind: 'task' | 'epic' | 'subtask';
  status: 'pending' | 'ready' | 'in_progress' | 'in_review' | 'blocked' | 'approved' | 'completed' | 'failed' | 'cancelled';
  priority: number;
  progress_percent: number;
  deadline?: string;
  estimated_duration_minutes?: number;
  dependencies: string[];
  blocks: string[];
  metadata: Record<string, any>;
}

/**
 * Mock Task Generator Service
 *
 * Generates realistic hierarchical task structures with dependencies
 * for testing and demonstration purposes.
 */
export class MockTaskGeneratorService {
  private supabase = getServiceClient();

  // Realistic task titles by level
  private epicTitles = [
    'Implement authentication system',
    'Build project management dashboard',
    'Develop API integration layer',
    'Create data synchronization engine',
    'Design user interface components',
    'Set up CI/CD pipeline',
    'Implement search functionality',
    'Build notification system',
    'Develop analytics module',
    'Create admin panel',
  ];

  private taskTitles = [
    'Research architecture patterns',
    'Design database schema',
    'Implement API endpoint',
    'Write unit tests',
    'Create UI component',
    'Set up authentication flow',
    'Integrate third-party service',
    'Optimize database queries',
    'Review code changes',
    'Update documentation',
    'Fix security vulnerabilities',
    'Refactor legacy code',
    'Configure deployment pipeline',
    'Add error handling',
    'Implement caching layer',
  ];

  private subtaskTitles = [
    'Write test cases',
    'Update API documentation',
    'Review pull request',
    'Fix linting errors',
    'Add type definitions',
    'Update dependencies',
    'Run performance benchmarks',
    'Create migration script',
    'Add logging statements',
    'Configure environment variables',
  ];

  /**
   * Generate a hierarchical task tree
   *
   * @param depth - Maximum depth of the tree (0 = root only)
   * @param branchingFactor - Number of children per parent
   * @returns Array of all created tasks with IDs
   */
  async generateTaskTree(depth: number, branchingFactor: number): Promise<TaskData[]> {
    const allTasks: TaskData[] = [];

    try {
      // Create root epic task
      const rootTask = await this.createTask({
        title: this.getRandomItem(this.epicTitles),
        description: 'Root epic task coordinating multiple subtasks',
        kind: 'epic',
        status: 'in_progress',
        priority: 10,
        estimated_duration_minutes: 180,
      });

      allTasks.push(rootTask);

      // Recursively create child tasks
      if (depth > 0) {
        await this.createChildTasks(rootTask.id, depth - 1, branchingFactor, allTasks);
      }

      return allTasks;
    } catch (error) {
      console.error('Error generating task tree:', error);
      throw new Error('Failed to generate task tree');
    }
  }

  /**
   * Recursively create child tasks
   */
  private async createChildTasks(
    parentId: string,
    remainingDepth: number,
    branchingFactor: number,
    allTasks: TaskData[]
  ): Promise<void> {
    const numChildren = Math.floor(Math.random() * branchingFactor) + 1;

    for (let i = 0; i < numChildren; i++) {
      const kind = remainingDepth === 0 ? 'subtask' : remainingDepth === 1 ? 'task' : 'epic';
      const titles = kind === 'epic' ? this.epicTitles : kind === 'task' ? this.taskTitles : this.subtaskTitles;

      const childTask = await this.createTask({
        parent_task_id: parentId,
        title: this.getRandomItem(titles),
        description: `Child task at depth ${remainingDepth}`,
        kind,
        status: this.getRandomStatus(),
        priority: Math.floor(Math.random() * 11),
        estimated_duration_minutes: Math.floor(Math.random() * 166) + 15, // 15-180 minutes
      });

      allTasks.push(childTask);

      // Recursively create children if not at leaf level
      if (remainingDepth > 0) {
        await this.createChildTasks(childTask.id, remainingDepth - 1, branchingFactor, allTasks);
      }
    }
  }

  /**
   * Generate realistic dependency graph
   *
   * Creates dependencies between 30-40% of tasks.
   * Each task can depend on 1-3 other tasks.
   *
   * @param tasks - Array of tasks to create dependencies for
   * @returns Updated tasks with dependencies
   */
  async generateDependencies(tasks: TaskData[]): Promise<TaskData[]> {
    try {
      const dependencyRate = 0.3 + Math.random() * 0.1; // 30-40%
      const numTasksWithDeps = Math.floor(tasks.length * dependencyRate);

      // Sort tasks by creation order (assume they're already in order)
      const taskIds = tasks.map(t => t.id);

      // Select random tasks to have dependencies
      const tasksToAddDeps = this.shuffleArray([...taskIds]).slice(0, numTasksWithDeps);

      for (const taskId of tasksToAddDeps) {
        const taskIndex = taskIds.indexOf(taskId);

        // Only depend on earlier tasks to avoid circular dependencies
        const possibleDeps = taskIds.slice(0, taskIndex);
        if (possibleDeps.length === 0) continue;

        // Pick 1-3 dependencies
        const numDeps = Math.min(
          Math.floor(Math.random() * 3) + 1,
          possibleDeps.length
        );

        const deps = this.shuffleArray([...possibleDeps]).slice(0, numDeps);

        // Update task with dependencies
        const { error: updateError } = await this.supabase
          .from('orchestration_tasks')
          .update({ dependencies: deps })
          .eq('id', taskId);

        if (updateError) {
          console.error(`Error updating dependencies for task ${taskId}:`, updateError);
          continue;
        }

      // Update upstream tasks' blocks field (local + database)
      for (const depId of deps) {
        const upstreamTask = tasks.find(t => t.id === depId);
        if (upstreamTask) {
          upstreamTask.blocks = [...(upstreamTask.blocks || []), taskId];
        }

        const { data: upstreamDbTask, error: fetchError } = await this.supabase
          .from('orchestration_tasks')
          .select('blocks')
          .eq('id', depId)
          .single();

        if (fetchError || !upstreamDbTask) {
          console.error(`Error fetching upstream task ${depId}:`, fetchError);
          continue;
        }

        const currentBlocks = (upstreamDbTask.blocks as string[]) || [];
        const updatedBlocks = [...currentBlocks, taskId];

        const { error: blockUpdateError } = await this.supabase
          .from('orchestration_tasks')
          .update({ blocks: updatedBlocks })
          .eq('id', depId);

        if (blockUpdateError) {
          console.error(`Error updating blocks for task ${depId}:`, blockUpdateError);
        }

        // Update local task object
        const task = tasks.find(t => t.id === taskId);
        if (task) {
          task.dependencies = deps;
        }
      }
      }

      return tasks;
    } catch (error) {
      console.error('Error generating dependencies:', error);
      throw new Error('Failed to generate dependencies');
    }
  }

  /**
   * Generate flat list of independent tasks
   *
   * @param count - Number of tasks to generate
   * @returns Array of created tasks
   */
  async generateTaskData(count: number): Promise<TaskData[]> {
    const tasks: TaskData[] = [];

    try {
      for (let i = 0; i < count; i++) {
        // Determine kind distribution: 70% task, 20% epic, 10% subtask
        const rand = Math.random();
        let kind: 'task' | 'epic' | 'subtask';
        let titles: string[];

        if (rand < 0.7) {
          kind = 'task';
          titles = this.taskTitles;
        } else if (rand < 0.9) {
          kind = 'epic';
          titles = this.epicTitles;
        } else {
          kind = 'subtask';
          titles = this.subtaskTitles;
        }

        // Status distribution: 60% pending, 20% in_progress, 15% completed, 5% failed
        const statusRand = Math.random();
        let status: TaskData['status'];
        if (statusRand < 0.6) {
          status = 'pending';
        } else if (statusRand < 0.8) {
          status = 'in_progress';
        } else if (statusRand < 0.95) {
          status = 'completed';
        } else {
          status = 'failed';
        }

        // Random deadline (some past, some future)
        const deadlineRand = Math.random();
        let deadline: string | undefined;
        if (deadlineRand > 0.3) { // 70% have deadlines
          const daysOffset = Math.floor(Math.random() * 60) - 30; // -30 to +30 days
          const deadlineDate = new Date();
          deadlineDate.setDate(deadlineDate.getDate() + daysOffset);
          deadline = deadlineDate.toISOString();
        }

        const task = await this.createTask({
          title: this.getRandomItem(titles),
          description: `Generated task ${i + 1} of ${count}`,
          kind,
          status,
          priority: Math.floor(Math.random() * 11), // 0-10
          estimated_duration_minutes: Math.floor(Math.random() * 166) + 15, // 15-180 minutes
          deadline,
          progress_percent: status === 'completed' ? 100 : Math.floor(Math.random() * 101),
        });

        tasks.push(task);
      }

      return tasks;
    } catch (error) {
      console.error('Error generating task data:', error);
      throw new Error('Failed to generate task data');
    }
  }

  /**
   * Create a single task in the database
   */
  private async createTask(data: Partial<TaskData>): Promise<TaskData> {
    const taskData = {
      parent_task_id: data.parent_task_id,
      title: data.title,
      description: data.description,
      kind: data.kind || 'task',
      status: data.status || 'pending',
      priority: data.priority ?? 0,
      progress_percent: data.progress_percent ?? 0,
      deadline: data.deadline,
      estimated_duration_minutes: data.estimated_duration_minutes,
      dependencies: data.dependencies || [],
      blocks: data.blocks || [],
      metadata: data.metadata || {},
    };

    const { data: createdTask, error } = await this.supabase
      .from('orchestration_tasks')
      .insert(taskData)
      .select()
      .single();

    if (error || !createdTask) {
      console.error('Error creating task:', error);
      throw new Error('Failed to create task');
    }

    return createdTask as TaskData;
  }

  /**
   * Get random status with realistic distribution
   */
  private getRandomStatus(): TaskData['status'] {
    const rand = Math.random();
    if (rand < 0.5) return 'pending';
    if (rand < 0.7) return 'ready';
    if (rand < 0.85) return 'in_progress';
    if (rand < 0.95) return 'completed';
    return 'failed';
  }

  /**
   * Get random item from array
   */
  private getRandomItem<T>(array: T[]): T {
    return array[Math.floor(Math.random() * array.length)];
  }

  /**
   * Shuffle array using Fisher-Yates algorithm
   */
  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }
}

// Export singleton instance
export const mockTaskGenerator = new MockTaskGeneratorService();
