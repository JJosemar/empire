import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Crown } from "lucide-react";
import { useNavigate } from "@/lib/navigation";

const NotFound = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <Card className="empire-card max-w-md w-full">
        <CardContent className="flex flex-col items-center justify-center py-12 space-y-6">
          <Crown className="w-24 h-24 text-empire-gold" />
          <div className="text-center space-y-2">
            <h1 className="text-4xl font-bold text-empire-gold">404</h1>
            <h2 className="text-2xl font-semibold">Página não encontrada</h2>
            <p className="text-muted-foreground">
              A página que você está procurando não existe ou foi removida.
            </p>
          </div>
          <Button 
            onClick={() => navigate("/")}
            className="empire-button"
          >
            Voltar para o Início
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default NotFound;
