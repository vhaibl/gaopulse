'use client';

import { useState, FormEvent } from 'react';
import { motion } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { orchestrationApi } from '@/lib/orchestration-api';
import './SpawnAgentModal.css';

export interface SpawnAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

interface TaskOption {
  id: string;
  title: string;
}

export default function SpawnAgentModal({
  isOpen,
  onClose,
  onSuccess,
}: SpawnAgentModalProps) {
  const [selectedRole, setSelectedRole] = useState<string>('');
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [validationError, setValidationError] = useState<string>('');
  const queryClient = useQueryClient();

  const roles = [
    { value: 'researcher', label: 'Researcher' },
    { value: 'architect', label: 'Architect' },
    { value: 'planner', label: 'Planner' },
    { value: 'implementor', label: 'Implementor' },
    { value: 'reviewer', label: 'Reviewer' },
  ];

  // Fetch available tasks for assignment (optional)
  const { data: tasksData } = useQuery({
    queryKey: ['orchestration', 'tasks', 'ready', searchQuery],
    queryFn: async () => {
      return orchestrationApi.tasks.list({
        status: 'ready',
        search: searchQuery || undefined,
        limit: 20,
      });
    },
    enabled: isOpen,
  });

  const spawnAgentMutation = useMutation({
    mutationFn: async (data: { role: string; task_id?: string }) => {
      return orchestrationApi.agents.spawn({
        role: data.role as any,
        metadata: data.task_id ? { initial_task_id: data.task_id } : {},
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orchestration', 'agents'] });
      setSelectedRole('');
      setSelectedTaskId('');
      setSearchQuery('');
      setValidationError('');
      onSuccess?.();
      onClose();
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    // Clear previous validation errors
    setValidationError('');

    // Validate role selection
    if (!selectedRole) {
      setValidationError('Please select an agent role');
      return;
    }

    spawnAgentMutation.mutate({
      role: selectedRole,
      task_id: selectedTaskId || undefined,
    });
  };

  const handleClose = () => {
    if (!spawnAgentMutation.isPending) {
      setSelectedRole('');
      setSelectedTaskId('');
      setSearchQuery('');
      setValidationError('');
      spawnAgentMutation.reset();
      onClose();
    }
  };

  if (!isOpen) return null;

  const tasks: TaskOption[] = tasksData?.tasks || [];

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
        className="modal-container"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
      >
        <div className="modal-header">
          <h2 className="modal-title">Spawn New Agent</h2>
          <button
            className="modal-close-button"
            onClick={handleClose}
            disabled={spawnAgentMutation.isPending}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-group">
            <label htmlFor="role" className="form-label">
              Agent Role <span className="required">*</span>
            </label>
            <select
              id="role"
              value={selectedRole}
              onChange={(e) => {
                setSelectedRole(e.target.value);
                setValidationError('');
              }}
              className="form-select"
              disabled={spawnAgentMutation.isPending}
              required
            >
              <option value="">-- Select Role --</option>
              {roles.map((role) => (
                <option key={role.value} value={role.value}>
                  {role.label}
                </option>
              ))}
            </select>
            <span className="form-help">
              Select the functional role for this agent
            </span>
          </div>

          <div className="form-group">
            <label htmlFor="task" className="form-label">
              Assign to Task <span className="optional">(optional)</span>
            </label>
            <input
              type="text"
              placeholder="Search tasks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              disabled={spawnAgentMutation.isPending}
            />
            {tasks.length > 0 && (
              <select
                id="task"
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                className="form-select"
                disabled={spawnAgentMutation.isPending}
              >
                <option value="">None - Agent will idle</option>
                {tasks.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title}
                  </option>
                ))}
              </select>
            )}
            <span className="form-help">
              Optionally assign the agent to a ready task immediately
            </span>
          </div>

          {validationError && (
            <div className="error-message">
              <span className="error-icon">⚠️</span>
              <span>{validationError}</span>
            </div>
          )}

          {spawnAgentMutation.isError && (
            <div className="error-message">
              <span className="error-icon">⚠️</span>
              <span>
                {spawnAgentMutation.error instanceof Error
                  ? spawnAgentMutation.error.message
                  : 'Failed to spawn agent'}
              </span>
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              onClick={handleClose}
              className="button button-secondary"
              disabled={spawnAgentMutation.isPending}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="button button-primary"
              disabled={spawnAgentMutation.isPending || !selectedRole}
            >
              {spawnAgentMutation.isPending ? (
                <>
                  <span className="spinner" />
                  Spawning...
                </>
              ) : (
                'Spawn Agent'
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
