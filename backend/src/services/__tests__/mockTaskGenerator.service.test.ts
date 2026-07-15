import { mockTaskGenerator } from '../mockTaskGenerator.service';

// These tests perform real inserts against the local Supabase database.
// Under the full suite, concurrent DB access from parallel workers can make
// individual tests exceed the default 5s timeout, so allow more headroom.
jest.setTimeout(30000);

describe('MockTaskGeneratorService', () => {
  describe('generateTaskTree', () => {
    it('should generate a task tree with correct depth', async () => {
      const depth = 2;
      const branchingFactor = 3;

      const tasks = await mockTaskGenerator.generateTaskTree(depth, branchingFactor);

      // Should have at least root task
      expect(tasks.length).toBeGreaterThan(0);

      // Root should be epic
      const rootTask = tasks[0];
      expect(rootTask.kind).toBe('epic');
      expect(rootTask.parent_task_id).toBeNull();

      // Should have child tasks
      const children = tasks.filter(t => t.parent_task_id === rootTask.id);
      expect(children.length).toBeGreaterThan(0);
    });

    it('should create realistic task properties', async () => {
      const tasks = await mockTaskGenerator.generateTaskTree(1, 2);

      tasks.forEach(task => {
        expect(task.id).toBeDefined();
        expect(task.title).toBeDefined();
        expect(task.description).toBeDefined();
        expect(['task', 'epic', 'subtask']).toContain(task.kind);
        expect(task.priority).toBeGreaterThanOrEqual(0);
        expect(task.priority).toBeLessThanOrEqual(10);
        if (task.estimated_duration_minutes) {
          expect(task.estimated_duration_minutes).toBeGreaterThanOrEqual(15);
          expect(task.estimated_duration_minutes).toBeLessThanOrEqual(180);
        }
      });
    });
  });

  describe('generateDependencies', () => {
    it('should create dependencies for 30-40% of tasks', async () => {
      const tasks = await mockTaskGenerator.generateTaskData(20);
      const tasksWithDeps = await mockTaskGenerator.generateDependencies(tasks);

      const numWithDeps = tasksWithDeps.filter(t => t.dependencies.length > 0).length;
      const depRate = numWithDeps / tasks.length;

      expect(depRate).toBeGreaterThanOrEqual(0.25); // Allow some variance
      expect(depRate).toBeLessThanOrEqual(0.45);
    });

    it('should not create circular dependencies', async () => {
      const tasks = await mockTaskGenerator.generateTaskData(10);
      const tasksWithDeps = await mockTaskGenerator.generateDependencies(tasks);

      // Check that no task depends on itself or creates a cycle
      tasksWithDeps.forEach((task, index) => {
        // Task should not depend on itself
        expect(task.dependencies).not.toContain(task.id);

        // Task should only depend on earlier tasks
        task.dependencies.forEach(depId => {
          const depIndex = tasksWithDeps.findIndex(t => t.id === depId);
          expect(depIndex).toBeLessThan(index);
        });
      });
    });

    it('should update blocks field on upstream tasks', async () => {
      const tasks = await mockTaskGenerator.generateTaskData(10);
      const tasksWithDeps = await mockTaskGenerator.generateDependencies(tasks);

      // For each task with dependencies, check upstream tasks have it in blocks
      tasksWithDeps.forEach(task => {
        if (task.dependencies.length > 0) {
          task.dependencies.forEach(depId => {
            const upstreamTask = tasksWithDeps.find(t => t.id === depId);
            expect(upstreamTask).toBeDefined();
            if (upstreamTask) {
              expect(upstreamTask.blocks).toContain(task.id);
            }
          });
        }
      });
    });
  });

  describe('generateTaskData', () => {
    it('should generate requested number of tasks', async () => {
      const count = 15;
      const tasks = await mockTaskGenerator.generateTaskData(count);

      expect(tasks).toHaveLength(count);
    });

    it('should follow status distribution', async () => {
      const count = 100;
      const tasks = await mockTaskGenerator.generateTaskData(count);

      const statusCounts = {
        pending: tasks.filter(t => t.status === 'pending').length,
        in_progress: tasks.filter(t => t.status === 'in_progress').length,
        completed: tasks.filter(t => t.status === 'completed').length,
        failed: tasks.filter(t => t.status === 'failed').length,
      };

      // Check approximate distributions (with some tolerance)
      expect(statusCounts.pending).toBeGreaterThan(40); // ~60%
      expect(statusCounts.in_progress).toBeGreaterThan(10); // ~20%
      expect(statusCounts.completed).toBeGreaterThan(5); // ~15%
      expect(statusCounts.failed).toBeGreaterThanOrEqual(0); // ~5%
    }, 30000);

    it('should follow kind distribution', async () => {
      const count = 100;
      const tasks = await mockTaskGenerator.generateTaskData(count);

      const kindCounts = {
        task: tasks.filter(t => t.kind === 'task').length,
        epic: tasks.filter(t => t.kind === 'epic').length,
        subtask: tasks.filter(t => t.kind === 'subtask').length,
      };

      // Check approximate distributions
      expect(kindCounts.task).toBeGreaterThan(50); // ~70%
      expect(kindCounts.epic).toBeGreaterThan(10); // ~20%
      expect(kindCounts.subtask).toBeGreaterThan(0); // ~10%
    }, 30000);

    it('should create tasks with no parent_task_id', async () => {
      const tasks = await mockTaskGenerator.generateTaskData(10);

      tasks.forEach(task => {
        expect(task.parent_task_id).toBeNull();
      });
    });

    it('should set deadlines for some tasks', async () => {
      const tasks = await mockTaskGenerator.generateTaskData(20);

      const tasksWithDeadlines = tasks.filter(t => t.deadline !== undefined);

      // ~70% should have deadlines
      expect(tasksWithDeadlines.length).toBeGreaterThan(10);
      expect(tasksWithDeadlines.length).toBeLessThan(21);
    });
  });
});
