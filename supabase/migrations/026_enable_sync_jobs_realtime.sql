-- Enable Realtime for sync_jobs table
-- This allows the frontend to subscribe to sync_job status changes (pending -> running -> completed/failed)
-- for live sync-progress indicators.

ALTER PUBLICATION supabase_realtime ADD TABLE public.sync_jobs;
