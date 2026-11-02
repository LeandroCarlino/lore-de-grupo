import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export async function ensureAnonymousSession() {
  if (!supabase) return null;

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (sessionData.session) return sessionData.session.user;

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return data.user;
}

export async function fetchGroups() {
  const { data, error } = await supabase
    .from('groups')
    .select('id, name, invite_token, created_at')
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data;
}

export async function fetchGroupContents(groupId) {
  const [memoriesResult, membersResult, reactionsResult] = await Promise.all([
    supabase
      .from('memories')
      .select('id, group_id, content, category, author_id, created_at')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false }),
    supabase
      .from('group_members')
      .select('group_id, user_id, display_name, created_at')
      .eq('group_id', groupId)
      .order('created_at', { ascending: true }),
    supabase
      .from('memory_reactions')
      .select('memory_id, user_id, emoji')
      .eq('group_id', groupId),
  ]);

  for (const result of [memoriesResult, membersResult, reactionsResult]) {
    if (result.error) throw result.error;
  }

  const memberNames = Object.fromEntries(
    membersResult.data.map((member) => [member.user_id, member.display_name]),
  );
  const reactionsByMemory = {};
  for (const reaction of reactionsResult.data) {
    reactionsByMemory[reaction.memory_id] ??= [];
    reactionsByMemory[reaction.memory_id].push(reaction);
  }

  return {
    members: membersResult.data,
    memories: memoriesResult.data.map((memory) => ({
      ...memory,
      author: memberNames[memory.author_id] ?? 'alguien del grupo',
      reactions: reactionsByMemory[memory.id] ?? [],
    })),
  };
}

export async function createSharedGroup(name, displayName) {
  const { data, error } = await supabase.rpc('create_group', {
    p_name: name,
    p_display_name: displayName,
  });
  if (error) throw error;
  return data;
}

export async function joinSharedGroup(inviteToken, displayName) {
  const { data, error } = await supabase.rpc('join_group', {
    p_invite_token: inviteToken,
    p_display_name: displayName,
  });
  if (error) throw error;
  return data;
}

export async function createMemory(groupId, userId, content, category) {
  const { data, error } = await supabase
    .from('memories')
    .insert({
      group_id: groupId,
      author_id: userId,
      content,
      category,
    })
    .select('id, group_id, content, category, author_id, created_at')
    .single();

  if (error) throw error;
  return data;
}

export async function toggleReaction(groupId, memoryId, userId, emoji, active) {
  if (active) {
    const { error } = await supabase
      .from('memory_reactions')
      .delete()
      .eq('memory_id', memoryId)
      .eq('user_id', userId)
      .eq('emoji', emoji);
    if (error) throw error;
    return;
  }

  const { error } = await supabase.from('memory_reactions').insert({
    group_id: groupId,
    memory_id: memoryId,
    user_id: userId,
    emoji,
  });
  if (error) throw error;
}
