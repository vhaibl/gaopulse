'use client';

import { useState, FormEvent, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { OrchestrationTask, CreateTaskRequest, TaskKind } from '@gaopulse/shared';
import { orchestrationApi } from '@/lib/orchestration-api';
import './CreateTaskModal.css';

export interface CreateTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (task: OrchestrationTask) => void;
  defaultParentId?: string;
}

interface TaskOption {
  id: string;
  title: string;
  status: string;
  kind: TaskKind;
}

const TASK_KINDS: Array<{ value: TaskKind; label: string; description: string }> = [
  { value: 'task', label: 'Task', description: 'Standard work unit' },
  { value: 'epic', label: 'Epic', description: 'Contains subtasks' },
  { value: 'subtask', label: 'Subtask', description: 'Part of parent task' },
];

const PRIORITY_LABELS = {
  low: { min: 0, max: 3, color: '#10b981' },
  medium: { min: 4, max: 6, color: '#f59e0b' },
  high: { min: 7, max: 10, color: '#ef4444' },
};

function getPriorityLabel(priority: number): string {
  if (priority <= PRIORITY_LABELS.low.max) return 'Low';
  if (priority <= PRIORITY_LABELS.medium.max) return 'Medium';
  return 'High';
}

function getPriorityColor(priority: number): string {
  if (priority <= PRIORITY_LABELS.low.max) return PRIORITY_LABELS.low.color;
  if (priority <= PRIORITY_LABELS.medium.max) return PRIORITY_LABELS.medium.color;
  return PRIORITY_LABELS.high.color;
}

function formatDuration(minutes: number | null): string {
  if (!minutes) return '';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
}

export default function CreateTaskModal({
  isOpen,
  onClose,
  onSuccess,
  defaultParentId,
}: CreateTaskModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<TaskKind>('task');
  const [parentTaskId, setParentTaskId] = useState(defaultParentId || '');
  const [priority, setPriority] = useState(5);
  const [estimatedMinutes, setEstimatedMinutes] = useState<string>('');
  const [selectedDependencies, setSelectedDependencies] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [validationError, setValidationError] = useState<string>('');
  const queryClient = useQueryClient();

  // Reset form when modal opens/closes or defaultParentId changes
  useEffect(() => {
    if (isOpen) {
      setParentTaskId(defaultParentId || '');
      if (defaultParentId) {
        setKind('subtask');
      }
    }
  }, [isOpen, defaultParentId]);

  // Fetch available tasks for parent/dependencies
  const { data: tasksData } = useQuery({
    queryKey: ['orchestration-tasks', searchQuery],
    queryFn: async () => {
      const response = await orchestrationApi.tasks.list({
        search: searchQuery || undefined,
        limit: 50,
      });
      return { data: response.tasks || [] };
    },
    enabled: isOpen,
  });

  const createTaskMutation = useMutation({
    mutationFn: async (data: CreateTaskRequest) => {
      const response = await orchestrationApi.tasks.create(data);
      return response.task;
    },
    onSuccess: (task) => {
      queryClient.invalidateQueries({ queryKey: ['orchestration-tasks'] });
      resetForm();
      onSuccess?.(task);
      onClose();
    },
  });

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setKind('task');
    setParentTaskId('');
    setPriority(5);
    setEstimatedMinutes('');
    setSelectedDependencies([]);
    setSearchQuery('');
    setValidationError('');
    createTaskMutation.reset();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setValidationError('');

    // Validation
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setValidationError('Title is required');
      return;
    }
    if (trimmedTitle.length > 200) {
      setValidationError('Title must be 200 characters or less');
      return;
    }

    const trimmedDescription = description.trim();
    if (!trimmedDescription) {
      setValidationError('Description is required');
      return;
    }
    if (trimmedDescription.length > 2000) {
      setValidationError('Description must be 2000 characters or less');
      return;
    }

    if (kind === 'subtask' && !parentTaskId) {
      setValidationError('Parent task is required for subtasks');
      return;
    }

    // Prevent circular dependency (cannot depend on self - checked after creation)
    // Backend should handle this validation

    const requestData: CreateTaskRequest = {
      title: trimmedTitle,
      description: trimmedDescription,
      kind,
      priority,
      parent_task_id: kind === 'subtask' ? parentTaskId || undefined : undefined,
      dependencies: selectedDependencies.length > 0 ? selectedDependencies : undefined,
      estimated_duration_minutes: estimatedMinutes ? parseInt(estimatedMinutes, 10) : undefined,
    };

    createTaskMutation.mutate(requestData);
  };

  const handleClose = () => {
    if (!createTaskMutation.isPending) {
      resetForm();
      onClose();
    }
  };

  const handleDependencyToggle = (taskId: string) => {
    setSelectedDependencies((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  if (!isOpen) return null;

  const tasks: TaskOption[] = tasksData?.data || [];

  // Filter tasks for parent selection: only epic or task kind
  const parentOptions = tasks.filter(
    (t) => (t.kind === 'epic' || t.kind === 'task') && t.id !== parentTaskId
  );

  // Filter tasks for dependencies: exclude self (we don't have task ID yet, so just show all)
  const dependencyOptions = tasks.filter((t) => t.id !== parentTaskId);

  const estimatedMinutesNum = estimatedMinutes ? parseInt(estimatedMinutes, 10) : null;

  return (
    <motion.div
      className="modal-backdrop"
      onClick={handleClose}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
    >
      <motion.div
        className="modal-container create-task-modal"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
      >
        <div className="modal-header">
          <h2 className="modal-title">Create New Task</h2>
          <button
            className="modal-close-button"
            onClick={handleClose}
            disabled={createTaskMutation.isPending}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          {/* Title */}
          <div className="form-group">
            <label htmlFor="title" className="form-label">
              Title <span className="required">*</span>
            </label>
            <input
              id="title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setValidationError('');
              }}
              className="form-input"
              placeholder="Task title..."
              maxLength={200}
              disabled={createTaskMutation.isPending}
              required
            />
            <span className="form-help">{title.length}/200 characters</span>
          </div>

          {/* Description */}
          <div className="form-group">
            <label htmlFor="description" className="form-label">
              Description <span className="required">*</span>
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setValidationError('');
              }}
              className="form-textarea"
              placeholder="Describe what needs to be done..."
              rows={4}
              maxLength={2000}
              disabled={createTaskMutation.isPending}
              required
            />
            <span className="form-help">{description.length}/2000 characters</span>
          </div>

          {/* Kind */}
          <div className="form-group">
            <label htmlFor="kind" className="form-label">
              Kind <span className="required">*</span>
            </label>
            <select
              id="kind"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as TaskKind);
                setValidationError('');
                if (e.target.value !== 'subtask') {
                  setParentTaskId('');
                }
              }}
              className="form-select"
              disabled={createTaskMutation.isPending}
              required
            >
              {TASK_KINDS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <span className="form-help">
              {TASK_KINDS.find((k) => k.value === kind)?.description}
            </span>
          </div>

          {/* Parent Task (only for subtasks) */}
          {kind === 'subtask' && (
            <div className="form-group">
              <label htmlFor="parent" className="form-label">
                Parent Task <span className="required">*</span>
              </label>
              <input
                type="text"
                placeholder="Search parent tasks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="form-input"
                disabled={createTaskMutation.isPending}
              />
              <select
                id="parent"
                value={parentTaskId}
                onChange={(e) => {
                  setParentTaskId(e.target.value);
                  setValidationError('');
                }}
                className="form-select"
                disabled={createTaskMutation.isPending}
                required
              >
                <option value="">-- Select Parent --</option>
                {parentOptions.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title} ({task.status})
                  </option>
                ))}
              </select>
              <span className="form-help">Only Epic or Task types can be parents</span>
            </div>
          )}

          {/* Priority */}
          <div className="form-group">
            <label htmlFor="priority" className="form-label">
              Priority: {priority} ({getPriorityLabel(priority)})
            </label>
            <input
              id="priority"
              type="range"
              min="0"
              max="10"
              value={priority}
              onChange={(e) => setPriority(parseInt(e.target.value, 10))}
              className="form-range"
              style={{
                background: `linear-gradient(to right, ${getPriorityColor(priority)} 0%, ${getPriorityColor(priority)} ${priority * 10}%, var(--border) ${priority * 10}%, var(--border) 100%)`,
              }}
              disabled={createTaskMutation.isPending}
            />
            <div className="priority-labels">
              <span style={{ color: PRIORITY_LABELS.low.color }}>Low (0-3)</span>
              <span style={{ color: PRIORITY_LABELS.medium.color }}>Medium (4-6)</span>
              <span style={{ color: PRIORITY_LABELS.high.color }}>High (7-10)</span>
            </div>
          </div>

          {/* Estimated Duration */}
          <div className="form-group">
            <label htmlFor="estimated-duration" className="form-label">
              Estimated Duration <span className="optional">(optional)</span>
            </label>
            <input
              id="estimated-duration"
              type="number"
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(e.target.value)}
              className="form-input"
              placeholder="60"
              min="1"
              disabled={createTaskMutation.isPending}
            />
            <span className="form-help">
              {estimatedMinutesNum
                ? `${estimatedMinutes} minutes = ${formatDuration(estimatedMinutesNum)}`
                : 'Duration in minutes'}
            </span>
          </div>

          {/* Dependencies */}
          <div className="form-group">
            <label htmlFor="dependencies" className="form-label">
              Dependencies <span className="optional">(optional)</span>
            </label>
            <input
              type="text"
              placeholder="Search tasks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              disabled={createTaskMutation.isPending}
            />
            {dependencyOptions.length > 0 && (
              <div className="dependency-list">
                {dependencyOptions.slice(0, 10).map((task) => (
                  <label key={task.id} className="dependency-item">
                    <input
                      type="checkbox"
                      checked={selectedDependencies.includes(task.id)}
                      onChange={() => handleDependencyToggle(task.id)}
                      disabled={createTaskMutation.isPending}
                    />
                    <span className="dependency-title">{task.title}</span>
                    <span className="dependency-status">{task.status}</span>
                  </label>
                ))}
              </div>
            )}
            <span className="form-help">Tasks that must complete before this one can start</span>
          </div>

          {validationError && (
            <div className="error-message">
              <span className="error-icon">⚠️</span>
              <span>{validationError}</span>
            </div>
          )}

          {createTaskMutation.isError && (
            <div className="error-message">
              <span className="error-icon">⚠️</span>
              <span>
                {createTaskMutation.error instanceof Error
                  ? createTaskMutation.error.message
                  : 'Failed to create task'}
              </span>
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              onClick={handleClose}
              className="button button-secondary"
              disabled={createTaskMutation.isPending}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="button button-primary"
              disabled={createTaskMutation.isPending || !title.trim() || !description.trim()}
            >
              {createTaskMutation.isPending ? (
                <>
                  <span className="spinner" />
                  Creating...
                </>
              ) : (
                'Create Task'
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
