import { AlertTriangle, Crown } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useNavigate } from "@/lib/navigation";

interface NoPlanAlertProps {
  hasActivePlan: boolean | null;
  isTrialActive: boolean;
  isAdmin: boolean;
}

export function NoPlanAlert({ hasActivePlan, isTrialActive, isAdmin }: NoPlanAlertProps) {
  const navigate = useNavigate();

  // Don't show if admin, has active plan, or is in trial
  if (isAdmin || hasActivePlan || isTrialActive) return null;

  return (
    <Alert className="border-destructive/50 bg-destructive/10 rounded-none border-x-0 border-t-0 animate-fade-in">
      <AlertTriangle className="h-4 w-4 text-destructive" />
      <AlertDescription className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 w-full">
        <div className="flex flex-col gap-1">
          <span className="font-semibold text-destructive">
            Ative o seu plano para continuar!
          </span>
          <span className="text-sm text-muted-foreground">
            Sem um plano ativo, todas as funcionalidades e checkouts ficarão restringidos.
          </span>
        </div>
        <Button 
          onClick={() => navigate('/dashboard/plano')}
          className="bg-empire-gold hover:bg-empire-gold-light text-empire-black shrink-0"
        >
          <Crown className="w-4 h-4 mr-2" />
          Ativar Plano
        </Button>
      </AlertDescription>
    </Alert>
  );
}
