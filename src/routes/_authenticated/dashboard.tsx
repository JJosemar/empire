import { createFileRoute } from '@tanstack/react-router';
import DashboardLayout from '@/components/DashboardLayout';
export const Route = createFileRoute('/_authenticated/dashboard')({ component: DashboardLayout });
