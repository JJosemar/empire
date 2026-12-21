import { Crown, Clock, AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useNavigate } from "@/lib/navigation";

interface ActivePlanBannerProps {
  planName: string;
  expiresAt: string;
  daysRemaining: number;
  status: 'pending' | 'active' | 'expired' | 'cancelled';
}

export function ActivePlanBanner({
  planName,
  expiresAt,
  daysRemaining,
  status,
}: ActivePlanBannerProps) {
  const navigate = useNavigate();
  
  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('pt-AO', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  };

  const getStatusBadge = () => {
    switch (status) {
      case 'active':
        return <Badge className="bg-green-500">Ativo</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-500">A Aguardar Validação</Badge>;
      case 'expired':
        return <Badge variant="destructive">Expirado</Badge>;
      case 'cancelled':
        return <Badge variant="secondary">Cancelado</Badge>;
      default:
        return null;
    }
  };

  const isExpiringSoon = status === 'active' && daysRemaining <= 7;

  return (
    <Card className={`border-empire-gold/30 ${isExpiringSoon ? 'bg-yellow-500/5' : 'bg-empire-gold/5'}`}>
      <CardContent className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 sm:p-6">
        <div className="flex items-center gap-4">
          <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
            status === 'active' ? 'bg-empire-gold/20' : 'bg-muted'
          }`}>
            <Crown className={`w-6 h-6 ${status === 'active' ? 'text-empire-gold' : 'text-muted-foreground'}`} />
          </div>
          
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold">{planName}</h3>
              {getStatusBadge()}
            </div>
            
            {status === 'active' && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="w-4 h-4" />
                <span>
                  {isExpiringSoon ? (
                    <span className="text-yellow-600 font-medium">
                      Expira em {daysRemaining} {daysRemaining === 1 ? 'dia' : 'dias'}
                    </span>
                  ) : (
                    <>Válido até {formatDate(expiresAt)}</>
                  )}
                </span>
              </div>
            )}
            
            {status === 'pending' && (
              <p className="text-sm text-muted-foreground">
                O seu pagamento está a ser validado. Receberá uma notificação em breve.
              </p>
            )}
          </div>
        </div>

        {(status === 'expired' || isExpiringSoon) && (
          <Button 
            onClick={() => navigate('/dashboard/plano')}
            className="bg-empire-gold hover:bg-empire-gold-light text-empire-black"
          >
            {status === 'expired' ? 'Renovar Plano' : 'Renovar Antecipadamente'}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
