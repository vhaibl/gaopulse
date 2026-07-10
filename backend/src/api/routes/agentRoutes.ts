import { Router, Request, Response } from 'express';
import {
  getAgents,
  getAgentById,
  getAggregateMetrics,
  getBurndown,
} from '../../services/agentMonitor.service';

const router = Router();

// GET /api/agents — list agents with optional filters
router.get('/', (req: Request, res: Response) => {
  try {
    const { status, role, limit, offset } = req.query;
    const result = getAgents({
      statusFilter: status as string | undefined,
      roleFilter: role as string | undefined,
      limit: limit ? parseInt(limit as string, 10) : undefined,
      offset: offset ? parseInt(offset as string, 10) : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/agents/aggregate — aggregate metrics
router.get('/aggregate', (_req: Request, res: Response) => {
  try {
    res.json(getAggregateMetrics());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/agents/burndown — burndown chart data
router.get('/burndown', (req: Request, res: Response) => {
  try {
    const days = req.query.days ? parseInt(req.query.days as string, 10) : 30;
    res.json(getBurndown(days));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/agents/:id — single agent detail
router.get('/:id', (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const agent = getAgentById(id);
    if (!agent) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }
    res.json(agent);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
