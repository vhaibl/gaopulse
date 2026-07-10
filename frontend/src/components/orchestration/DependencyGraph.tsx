'use client';

import { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import type { OrchestrationTask } from '@gaopulse/shared';
import './DependencyGraph.css';

export interface DependencyGraphProps {
  tasks: OrchestrationTask[];
  loading?: boolean;
  onViewDetails?: (taskId: string) => void;
}

interface GraphNode extends d3.SimulationNodeDatum {
  id: string;
  title: string;
  status: string;
  progress: number;
  agent: string | null;
  radius: number;
}

interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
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

function getStatusColor(status: string): string {
  return STATUS_COLORS[status] || '#8A9089';
}

export function DependencyGraph({ tasks, loading, onViewDetails }: DependencyGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    title: string;
    status: string;
    agent: string | null;
  }>({ visible: false, x: 0, y: 0, title: '', status: '', agent: null });
  const [dimensions, setDimensions] = useState({ width: 800, height: 500 });

  useEffect(() => {
    if (!containerRef.current) return;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width } = entry.contentRect;
        setDimensions({ width: Math.max(320, width), height: 500 });
      }
    });

    resizeObserver.observe(containerRef.current);
    return () => resizeObserver.disconnect();
  }, []);

  useEffect(() => {
    if (!svgRef.current || tasks.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const { width, height } = dimensions;

    const nodes: GraphNode[] = tasks.map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      progress: t.progress_percent,
      agent: t.assigned_agent_id,
      radius: Math.max(6, Math.min(20, 6 + t.progress_percent / 7)),
    }));

    const links: GraphLink[] = tasks.flatMap((t) =>
      (t.dependencies || []).map((depId) => ({
        source: depId,
        target: t.id,
      }))
    );

    const simulation = d3
      .forceSimulation<GraphNode>(nodes)
      .force(
        'link',
        d3
          .forceLink<GraphNode, GraphLink>(links)
          .id((d) => d.id)
          .distance(120)
      )
      .force('charge', d3.forceManyBody().strength(-250))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collide', d3.forceCollide<GraphNode>().radius((d) => d.radius + 4));

    const defs = svg.append('defs');
    defs
      .append('marker')
      .attr('id', 'dependency-arrow')
      .attr('viewBox', '0 -5 10 10')
      .attr('refX', 22)
      .attr('refY', 0)
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .attr('orient', 'auto')
      .append('path')
      .attr('d', 'M0,-5L10,0L0,5')
      .attr('fill', 'var(--text-muted)');

    const g = svg.append('g');

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.3, 3])
      .on('zoom', (event) => {
        g.attr('transform', event.transform.toString());
      });

    svg.call(zoom);

    const link = g
      .append('g')
      .selectAll('line')
      .data(links)
      .join('line')
      .attr('class', 'dependency-graph-link');

    const node = g
      .append('g')
      .selectAll<SVGGElement, GraphNode>('g')
      .data(nodes)
      .join('g')
      .attr('class', 'dependency-graph-node')
      .call(
        d3
          .drag<SVGGElement, GraphNode>()
          .on('start', (event, d) => {
            if (!event.active) simulation.alphaTarget(0.3).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on('drag', (event, d) => {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on('end', (event, d) => {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null;
            d.fy = null;
          })
      );

    node
      .append('circle')
      .attr('r', (d) => d.radius)
      .attr('fill', (d) => getStatusColor(d.status))
      .attr('stroke', 'var(--surface)')
      .attr('stroke-width', 2);

    node
      .append('text')
      .text((d) => d.title.slice(0, 20))
      .attr('x', (d) => d.radius + 6)
      .attr('y', 4)
      .attr('font-size', '11px')
      .attr('fill', 'var(--text-primary)')
      .attr('pointer-events', 'none');

    node
      .on('click', (_event, d) => {
        onViewDetails?.(d.id);
      })
      .on('mouseenter', (event, d) => {
        setTooltip({
          visible: true,
          x: event.clientX + 12,
          y: event.clientY - 12,
          title: d.title,
          status: d.status,
          agent: d.agent,
        });
      })
      .on('mousemove', (event, d) => {
        setTooltip((prev) => ({
          ...prev,
          x: event.clientX + 12,
          y: event.clientY - 12,
          title: d.title,
          status: d.status,
          agent: d.agent,
        }));
      })
      .on('mouseleave', () => {
        setTooltip((prev) => ({ ...prev, visible: false }));
      });

    simulation.on('tick', () => {
      link
        .attr('x1', (d) => (d.source as GraphNode).x || 0)
        .attr('y1', (d) => (d.source as GraphNode).y || 0)
        .attr('x2', (d) => (d.target as GraphNode).x || 0)
        .attr('y2', (d) => (d.target as GraphNode).y || 0);

      node.attr('transform', (d) => `translate(${d.x || 0},${d.y || 0})`);
    });

    return () => {
      simulation.stop();
      svg.selectAll('*').remove();
    };
  }, [tasks, dimensions, onViewDetails]);

  if (loading) {
    return <div className="dependency-graph-container"><div className="dependency-graph-loading">Loading graph…</div></div>;
  }

  if (tasks.length === 0) {
    return (
      <div className="dependency-graph-container">
        <div className="dependency-graph-empty">No tasks to visualize</div>
      </div>
    );
  }

  const legendStatuses = ['pending', 'ready', 'in_progress', 'blocked', 'completed', 'failed'];

  return (
    <div ref={containerRef} className="dependency-graph-container">
      <svg
        ref={svgRef}
        className="dependency-graph-svg"
        viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}
        preserveAspectRatio="xMidYMid meet"
      />

      {tooltip.visible && (
        <div
          className="dependency-graph-tooltip dependency-graph-tooltip--visible"
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <p className="dependency-graph-tooltip-title">{tooltip.title}</p>
          <p className="dependency-graph-tooltip-row">Status: {tooltip.status}</p>
          {tooltip.agent && (
            <p className="dependency-graph-tooltip-row">Agent: {tooltip.agent.slice(0, 8)}</p>
          )}
        </div>
      )}

      <div className="dependency-graph-legend">
        {legendStatuses.map((status) => (
          <div key={status} className="dependency-graph-legend-item">
            <span
              className="dependency-graph-legend-dot"
              style={{ backgroundColor: getStatusColor(status) }}
            />
            <span>{status.replace(/_/g, ' ')}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default DependencyGraph;
