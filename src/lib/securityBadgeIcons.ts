import { Lock, ShieldCheck, Clock, CheckCircle, BadgeCheck, AlertTriangle, Fingerprint, Loader } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface BadgeIconOption {
  id: string;
  label: string;
  icon: LucideIcon;
}

export const SECURITY_BADGE_ICONS: BadgeIconOption[] = [
  { id: "lock", label: "Cadeado", icon: Lock },
  { id: "shieldCheck", label: "Escudo ✓", icon: ShieldCheck },
  { id: "shield", label: "Pendente", icon: Clock },
  { id: "checkCircle", label: "Círculo ✓", icon: CheckCircle },
  { id: "badgeCheck", label: "Badge ✓", icon: BadgeCheck },
  { id: "lockKeyhole", label: "Aviso", icon: AlertTriangle },
  { id: "fingerprint", label: "Digital", icon: Fingerprint },
  { id: "eye", label: "Processando", icon: Loader },
];

export const getSecurityBadgeIcon = (iconId: string | null | undefined): LucideIcon => {
  const found = SECURITY_BADGE_ICONS.find(i => i.id === iconId);
  return found?.icon || Lock;
};
