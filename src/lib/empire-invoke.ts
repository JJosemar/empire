import type { SupabaseClient } from '@supabase/supabase-js';
import { invokeEmpireFunction } from './empire.functions';
export const invokeEmpire: SupabaseClient['functions']['invoke'] = async (name, options) => {
  try {
    const envelope = await invokeEmpireFunction({ data: { name, body: JSON.stringify(options?.body ?? {}) } });
    return { data: JSON.parse(envelope.body), error: envelope.ok ? null : new Error(envelope.message) };
  } catch (error) {
    return { data: null, error: error instanceof Error ? error : new Error('Não foi possível contactar o serviço.') };
  }
};
