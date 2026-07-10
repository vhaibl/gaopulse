/**
 * Example usage of task hooks
 */

import {
  useTasks,
  useTask,
  useTaskDependencies,
  useTaskSubtasks,
  useCreateTask,
  useUpdateTask,
  useDeleteTask,
  useAssignTask,
} from '@/hooks';

// Example: List all tasks
export function TasksList() {
  const { data, isLoading, error } = useTasks();

  if (isLoading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
    <div>
      {data?.data.map((task) => (
        <div key={task.id}>{task.title}</div>
      ))}
    </div>
  );
}

// Example: Filter tasks by status
export function PendingTasks() {
  const { data } = useTasks({ status: 'pending' });

  return (
    <div>
      {data?.data.map((task) => (
        <div key={task.id}>{task.title}</div>
      ))}
    </div>
  );
}

// Example: Get single task with dependencies
export function TaskDetail({ taskId }: { taskId: string }) {
  const { data: task } = useTask(taskId);
  const { data: dependencies } = useTaskDependencies(taskId);
  const { data: subtasks } = useTaskSubtasks(taskId);

  return (
    <div>
      <h1>{task?.title}</h1>
      <p>{task?.description}</p>

      <h2>Dependencies ({dependencies?.length || 0})</h2>
      {dependencies?.map((dep) => (
        <div key={dep.id}>{dep.title}</div>
      ))}

      <h2>Subtasks ({subtasks?.length || 0})</h2>
      {subtasks?.map((sub) => (
        <div key={sub.id}>{sub.title}</div>
      ))}
    </div>
  );
}

// Example: Create new task
export function CreateTaskForm() {
  const createTask = useCreateTask();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createTask.mutate({
      title: 'New Task',
      description: 'Task description',
      kind: 'task',
      priority: 1,
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      <button type="submit" disabled={createTask.isPending}>
        {createTask.isPending ? 'Creating...' : 'Create Task'}
      </button>
      {createTask.isError && <div>Error: {createTask.error.message}</div>}
      {createTask.isSuccess && <div>Task created successfully!</div>}
    </form>
  );
}

// Example: Update task status
export function UpdateTaskStatus({ taskId }: { taskId: string }) {
  const updateTask = useUpdateTask();

  const handleStatusChange = (status: string) => {
    updateTask.mutate({
      id: taskId,
      data: { status: status as any },
    });
  };

  return (
    <div>
      <button onClick={() => handleStatusChange('in_progress')}>
        Start Task
      </button>
      <button onClick={() => handleStatusChange('completed')}>
        Complete Task
      </button>
    </div>
  );
}

// Example: Assign agent to task
export function AssignAgentButton({
  taskId,
  agentId,
}: {
  taskId: string;
  agentId: string;
}) {
  const assignTask = useAssignTask();

  const handleAssign = () => {
    assignTask.mutate({ taskId, agentId });
  };

  return (
    <button onClick={handleAssign} disabled={assignTask.isPending}>
      {assignTask.isPending ? 'Assigning...' : 'Assign Agent'}
    </button>
  );
}

// Example: Delete task
export function DeleteTaskButton({ taskId }: { taskId: string }) {
  const deleteTask = useDeleteTask();

  const handleDelete = () => {
    if (confirm('Are you sure you want to delete this task?')) {
      deleteTask.mutate(taskId);
    }
  };

  return (
    <button onClick={handleDelete} disabled={deleteTask.isPending}>
      {deleteTask.isPending ? 'Deleting...' : 'Delete Task'}
    </button>
  );
}
