import { SupabaseClient } from '@supabase/supabase-js';

export type ProjectRole = 'owner' | 'editor' | 'viewer';

export async function getProjectRole(
  supabase: SupabaseClient,
  userId: string,
  projectId: string
): Promise<ProjectRole | null> {
  const { data: project } = await supabase
    .from('projects')
    .select('owner_id')
    .eq('id', projectId)
    .single();

  if (project?.owner_id === userId) return 'owner';

  const { data: member } = await supabase
    .from('project_members')
    .select('role')
    .eq('project_id', projectId)
    .eq('user_id', userId)
    .single();

  return (member?.role as ProjectRole) || null;
}

export async function canAccessProject(
  supabase: SupabaseClient,
  userId: string,
  projectId: string
): Promise<boolean> {
  const role = await getProjectRole(supabase, userId, projectId);
  return role !== null;
}

export async function canEditProject(
  supabase: SupabaseClient,
  userId: string,
  projectId: string
): Promise<boolean> {
  const role = await getProjectRole(supabase, userId, projectId);
  return role === 'owner' || role === 'editor';
}
