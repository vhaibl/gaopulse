'use client';

import { useEffect, useRef, useState, useId } from 'react';
import type { OrchestrationTask } from '@gaopulse/shared';
import './WorkflowVisualizerPanel.css';

export interface WorkflowVisualizerPanelProps {
  taskId: string;
  taskTitle: string;
  taskStatus?: string;
  dependencies?: OrchestrationTask[];
  dependentTasks?: OrchestrationTask[];
  onTaskClick?: (taskId: string) => void;
  loading?: boolean;
  error?: Error | null;
}

const STATUS_COLORS: Record<string, string> = {
  pending: '#8A9089',
  ready: '#0E9C82',
  in_progress: '#B8770F',
  in_review: '#087A66',
  blocked: '#C1432E',
  approved: '#22E6B5',
  completed: '#0E9C82',
  failed: '#C1432E',
  cancelled: '#5B6560',
};

function mermaidStatusColor(status: string | undefined): string {
  return STATUS_COLORS[status || 'pending'] || '#8A9089';
}

function buildMermaidDefinition(
  _currentTaskId: string,
  currentTitle: string,
  currentStatus: string | undefined,
  dependencies: OrchestrationTask[],
  dependentTasks: OrchestrationTask[],
): string {
  const lines: string[] = ['flowchart LR'];

  // Current task node
  const currentColor = mermaidStatusColor(currentStatus);
  lines.push(
    `  curr["<b>${escapeMermaid(currentTitle)}</b><br/>(${currentStatus || 'pending'})"]`,
  );
  lines.push(`  style curr fill:${currentColor},stroke:${currentColor},color:#fff,stroke-width:2px`);

  // Dependency nodes (tasks this task depends on)
  for (const dep of dependencies) {
    const depColor = mermaidStatusColor(dep.status);
    const safeTitle = escapeMermaid(dep.title);
    const depId = `dep_${dep.id.replace(/-/g, '_')}`;
    lines.push(`  ${depId}["${safeTitle}<br/>(${dep.status})"]`);
    lines.push(`  ${depId} --> curr`);
    lines.push(`  style ${depId} fill:${depColor},stroke:${depColor},color:#fff`);
  }

  // Dependent task nodes (tasks that depend on this task)
  for (const child of dependentTasks) {
    const childColor = mermaidStatusColor(child.status);
    const safeTitle = escapeMermaid(child.title);
    const childId = `child_${child.id.replace(/-/g, '_')}`;
    lines.push(`  ${childId}["${safeTitle}<br/>(${child.status})"]`);
    lines.push(`  curr --> ${childId}`);
    lines.push(`  style ${childId} fill:${childColor},stroke:${childColor},color:#fff`);
  }

  // If no relationships at all
  if (dependencies.length === 0 && dependentTasks.length === 0) {
    lines.push(`  empty["No dependencies — standalone task"]`);
    lines.push(`  style empty fill:#5B6560,stroke:#5B6560,color:#fff,stroke-dasharray:4 4`);
  }

  return lines.join('\n');
}

function escapeMermaid(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '#quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\[/g, '&#91;')
    .replace(/\]/g, '&#93;')
    .slice(0, 100);
}

export function WorkflowVisualizerPanel({
  taskId,
  taskTitle,
  taskStatus,
  dependencies = [],
  dependentTasks = [],
  onTaskClick,
  loading = false,
  error = null,
}: WorkflowVisualizerPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [svg, setSvg] = useState<string | null>(null);
  const instanceId = useId();

  useEffect(() => {
    if (loading || error) return;

    const definition = buildMermaidDefinition(
      taskId,
      taskTitle,
      taskStatus,
      dependencies,
      dependentTasks,
    );

    let cancelled = false;

    const render = async () => {
      try {
        const mermaidModule = await import('mermaid');
        const mermaid = mermaidModule.default;

        mermaid.initialize({
          startOnLoad: false,
          theme: 'neutral',
          themeVariables: {
            background: 'transparent',
            primaryColor: '#0E9C82',
            primaryTextColor: '#fff',
            primaryBorderColor: '#0E9C82',
            lineColor: 'var(--border, #ccc)',
            secondaryColor: 'var(--surface, #f5f5f5)',
            tertiaryColor: 'var(--bg, #fff)',
            fontSize: '12px',
            fontFamily: 'Manrope, sans-serif',
          },
          flowchart: {
            useMaxWidth: true,
            htmlLabels: true,
            curve: 'basis',
          },
        });

        const { svg: renderedSvg } = await mermaid.render(
          `mermaid-${instanceId.replace(/[^a-zA-Z0-9]/g, '_')}`,
          definition,
        );

        if (!cancelled) {
          setSvg(renderedSvg);
          setRenderError(null);
        }
      } catch (err: any) {
        if (!cancelled) {
          setRenderError(err?.message || 'Failed to render diagram');
          setSvg(null);
        }
      }
    };

    render();

    return () => {
      cancelled = true;
    };
  }, [taskId, taskTitle, taskStatus, dependencies, dependentTasks, loading, error, instanceId]);

  // Loading state
  if (loading) {
    return (
      <div className="workflow-visualizer">
        <div className="workflow-visualizer__skeleton">
          <div className="workflow-visualizer__skeleton-node" />
          <div className="workflow-visualizer__skeleton-line" />
          <div className="workflow-visualizer__skeleton-node" />
        </div>
        <p className="workflow-visualizer__loading-text">Loading workflow diagram...</p>
      </div>
    );
  }

  // Error state
  if (error || renderError) {
    return (
      <div className="workflow-visualizer workflow-visualizer--error">
        <p className="workflow-visualizer__error-text">
          ⚠ {error?.message || renderError || 'Failed to load workflow'}
        </p>
        <p className="workflow-visualizer__error-hint">
          The dependency graph might contain cycles or invalid references.
        </p>
      </div>
    );
  }

  // Empty state
  if (dependencies.length === 0 && dependentTasks.length === 0 && !svg) {
    return (
      <div className="workflow-visualizer workflow-visualizer--empty">
        <div className="workflow-visualizer__empty-icon">⊞</div>
        <p className="workflow-visualizer__empty-text">This task has no dependencies nor dependents</p>
        <p className="workflow-visualizer__empty-hint">It is a standalone unit of work</p>
      </div>
    );
  }

  // Rendered state
  return (
    <div className="workflow-visualizer">
      <div
        ref={containerRef}
        className="workflow-visualizer__diagram"
        dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
        onClick={(e) => {
          // Click on mermaid node — could navigate to task
          const target = e.target as HTMLElement;
          if (target.closest('.node') && onTaskClick) {
            // Mermaid click interaction — add if needed
          }
        }}
      />
    </div>
  );
}

export default WorkflowVisualizerPanel;
