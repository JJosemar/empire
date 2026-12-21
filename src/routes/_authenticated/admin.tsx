import { createFileRoute, redirect } from '@tanstack/react-router';
import AdminLayout from '@/components/AdminLayout';
import { supabase } from '@/integrations/supabase/client';
export const Route = createFileRoute('/_authenticated/admin')({
 beforeLoad: async () => { const { data: { user } } = await supabase.auth.getUser(); if (!user) throw redirect({ to: '/admin/login' }); const { data: allowed } = await supabase.rpc('has_role', { _user_id: user.id, _role: 'admin' }); if (!allowed) throw redirect({ to: '/dashboard' }); },
 component: AdminLayout,
});
