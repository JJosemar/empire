import { AlertTriangle, Clock, Crown } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useNavigate } from "@/lib/navigation";

interface TrialBannerProps {
  trialDaysRemaining: number | null;
  hasActivePlan: boolean | null;
  isAdmin: boolean;
}

export function TrialBanner({ trialDaysRemaining, hasActivePlan, isAdmin }: TrialBannerProps) {
  const navigate = useNavigate();

  // Admins don't see trial banner
  if (isAdmin) return null;

  // User has active plan - no need for trial banner
  if (hasActivePlan) return null;

  // No trial info available
  if (trialDaysRemaining === null) return null;

  const isTrialExpired = trialDaysRemaining <= 0;
  const isTrialExpiringSoon = trialDaysRemaining <= 2 && trialDaysRemaining > 0;

  // Calculate progress (7 days total)
  const totalTrialDays = 7;
  const daysUsed = totalTrialDays - Math.max(0, trialDaysRemaining);
  const progressPercentage = Math.min(100, (daysUsed / totalTrialDays) * 100);

  if (isTrialExpired) {
    return (
      <Alert className="border-destructive bg-destructive/10 rounded-none border-x-0 border-t-0">
        <AlertTriangle className="h-4 w-4 text-destructive" />
        <AlertDescription className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 w-full">
          <div className="flex flex-col gap-1">
            <span className="font-semibold text-destructive">
              O seu período de teste expirou!
            </span>
            <span className="text-sm text-muted-foreground">
              Ative o plano Empire Pro para continuar a usar todas as funcionalidades.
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

  return (
    <Alert className={`rounded-none border-x-0 border-t-0 ${
      isTrialExpiringSoon 
        ? 'border-yellow-500/50 bg-yellow-500/10' 
        : 'border-empire-gold/30 bg-empire-gold/5'
    }`}>
      <Clock className={`h-4 w-4 ${isTrialExpiringSoon ? 'text-yellow-600' : 'text-empire-gold'}`} />
      <AlertDescription className="flex flex-col gap-2 w-full">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className={`font-semibold ${isTrialExpiringSoon ? 'text-yellow-600' : 'text-empire-gold'}`}>
              {isTrialExpiringSoon 
                ? `⚠️ Período de teste a expirar em ${trialDaysRemaining} ${trialDaysRemaining === 1 ? 'dia' : 'dias'}!`
                : `Período de teste: ${trialDaysRemaining} ${trialDaysRemaining === 1 ? 'dia' : 'dias'} restantes`
              }
            </span>
            <span className="text-sm text-muted-foreground">
              Aproveite todas as funcionalidades gratuitamente durante o período de teste.
            </span>
          </div>
          <Button 
            onClick={() => navigate('/dashboard/plano')}
            variant={isTrialExpiringSoon ? "default" : "outline"}
            className={isTrialExpiringSoon 
              ? "bg-empire-gold hover:bg-empire-gold-light text-empire-black shrink-0"
              : "border-empire-gold/50 text-empire-gold hover:bg-empire-gold/10 shrink-0"
            }
          >
            <Crown className="w-4 h-4 mr-2" />
            Ver Planos
          </Button>
        </div>
        <Progress value={progressPercentage} className="h-1.5" />
      </AlertDescription>
    </Alert>
  );
}
