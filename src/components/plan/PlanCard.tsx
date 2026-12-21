import { Check, Crown } from "lucide-react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface PlanCardProps {
  id: string;
  name: string;
  description: string | null;
  price: number;
  durationDays: number;
  features: string[];
  isSelected?: boolean;
  isCurrentPlan?: boolean;
  onSelect: (planId: string) => void;
}

export function PlanCard({
  id,
  name,
  description,
  price,
  durationDays,
  features,
  isSelected,
  isCurrentPlan,
  onSelect,
}: PlanCardProps) {
  const formatDuration = (days: number) => {
    if (days === 30) return "Mensal";
    if (days === 90) return "Trimestral";
    if (days === 180) return "Semestral";
    if (days === 365) return "Anual";
    return `${days} dias`;
  };

  return (
    <Card 
      className={`relative transition-all duration-200 ${
        isSelected 
          ? 'ring-2 ring-empire-gold border-empire-gold shadow-lg' 
          : 'hover:border-empire-gold/50'
      } ${isCurrentPlan ? 'bg-empire-gold/5' : ''}`}
    >
      {isCurrentPlan && (
        <Badge className="absolute -top-2 left-1/2 -translate-x-1/2 bg-empire-gold text-empire-black">
          Plano Atual
        </Badge>
      )}
      
      <CardHeader className="text-center pb-2">
        <div className="mx-auto w-12 h-12 rounded-full bg-empire-gold/10 flex items-center justify-center mb-2">
          <Crown className="w-6 h-6 text-empire-gold" />
        </div>
        <CardTitle className="text-xl">{name}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      
      <CardContent className="text-center">
        <div className="mb-4">
          <span className="text-4xl font-bold text-empire-gold">
            {price.toLocaleString('pt-AO')}
          </span>
          <span className="text-muted-foreground ml-1">Kz</span>
          <p className="text-sm text-muted-foreground mt-1">
            {formatDuration(durationDays)}
          </p>
        </div>
        
        <ul className="space-y-2 text-left">
          {features.map((feature, index) => (
            <li key={index} className="flex items-center gap-2 text-sm">
              <Check className="w-4 h-4 text-empire-gold flex-shrink-0" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </CardContent>
      
      <CardFooter>
        <Button 
          className={`w-full ${
            isSelected 
              ? 'bg-empire-gold hover:bg-empire-gold-light text-empire-black' 
              : ''
          }`}
          variant={isSelected ? "default" : "outline"}
          onClick={() => onSelect(id)}
          disabled={isCurrentPlan}
        >
          {isCurrentPlan ? 'Plano Ativo' : isSelected ? 'Selecionado' : 'Selecionar'}
        </Button>
      </CardFooter>
    </Card>
  );
}
