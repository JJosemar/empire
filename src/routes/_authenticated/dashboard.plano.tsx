import { createFileRoute } from "@tanstack/react-router";
import { Check, Crown, ExternalLink, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useSubscription } from "@/hooks/useSubscription";
import { ActivePlanBanner } from "@/components/plan/ActivePlanBanner";
import { BorderTrail } from "@/components/ui/border-trail";
import { motion } from "framer-motion";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";

const PLAN_BENEFITS: Record<string, { text: string; tooltip?: string }[]> = {
  semanal: [
    { text: "Checkouts ilimitados", tooltip: "Crie quantos checkouts precisar sem limites" },
    { text: "Validação automática de pagamentos", tooltip: "Comprovantes validados automaticamente por IA" },
    { text: "Teste A/B avançado", tooltip: "Teste diferentes versões do seu checkout" },
    { text: "Relatórios detalhados", tooltip: "Métricas completas de vendas e conversões" },
    { text: "Integração com Plataformas externas", tooltip: "ClickPay, Kintu, Culonga e mais" },
    { text: "Suporte prioritário", tooltip: "Atendimento 24/7 via chat" },
    { text: "Funil de vendas completo", tooltip: "Order bumps, upsells e mais" },
  ],
  mensal: [
    { text: "Checkouts ilimitados", tooltip: "Crie quantos checkouts precisar sem limites" },
    { text: "Validação automática de pagamentos", tooltip: "Comprovantes validados automaticamente por IA" },
    { text: "Teste A/B avançado", tooltip: "Teste diferentes versões do seu checkout" },
    { text: "Relatórios detalhados", tooltip: "Métricas completas de vendas e conversões" },
    { text: "Integração com Plataformas externas", tooltip: "ClickPay, Kintu, Culonga e mais" },
    { text: "Acesso aos Aplicativos da Empire" },
    { text: "   • AntiClone (em breve)", tooltip: "Proteção contra clonagem de páginas" },
    { text: "   • Recuperação de Vendas (em breve)", tooltip: "Recupere carrinhos abandonados" },
    { text: "Suporte prioritário", tooltip: "Atendimento 24/7 via chat" },
    { text: "Funil de vendas completo", tooltip: "Order bumps, upsells e mais" },
  ],
};

const CHECKOUT_URLS: Record<number, string> = {
  7: "https://empire-checkout.lovable.app/checkout/empire-semanal",
  30: "https://empire-checkout.lovable.app/checkout/empire-pro",
};

const formatDuration = (days: number) => {
  if (days === 7) return "por semana";
  if (days === 30) return "por mês";
  if (days === 90) return "por trimestre";
  if (days === 365) return "por ano";
  return `por ${days} dias`;
};

const Plan = () => {
  const { subscription, plans, hasActivePlan, daysRemaining, loading } = useSubscription();
  const isPending = subscription?.status === 'pending';

  const handleActivatePlan = (durationDays: number) => {
    const url = CHECKOUT_URLS[durationDays] || CHECKOUT_URLS[30];
    window.open(url, '_blank');
  };

  // Sort plans by price ascending
  const sortedPlans = [...plans].sort((a, b) => a.price - b.price);

  const isWeekly = (plan: typeof plans[0]) => plan.duration_days <= 7;
  const isPopular = (plan: typeof plans[0]) => plan.duration_days === 30;

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl">
        {/* Active Plan Banner */}
        {subscription && (hasActivePlan || isPending) && (
          <motion.div
            className="mb-6"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <ActivePlanBanner
              planName={subscription.plan?.name || "Empire Pro"}
              expiresAt={subscription.expires_at || ''}
              daysRemaining={daysRemaining || 0}
              status={subscription.status}
            />
          </motion.div>
        )}

        {/* Plans Grid */}
        {!hasActivePlan && !isPending && (
          <div>
            <motion.div
              className="text-center mb-8"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
            >
              <h1 className="text-2xl font-bold mb-2">Escolha o seu plano</h1>
              <p className="text-muted-foreground">
                Acesso completo a todas as funcionalidades do Empire Checkout
              </p>
            </motion.div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Skeleton className="h-[500px] rounded-xl" />
                <Skeleton className="h-[500px] rounded-xl" />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {sortedPlans.map((plan, index) => {
                  const popular = isPopular(plan);
                  const weekly = isWeekly(plan);
                  const benefits = weekly ? PLAN_BENEFITS["semanal"] : PLAN_BENEFITS["mensal"];

                  // Calculate savings for monthly vs weekly
                  const weeklyPlan = sortedPlans.find(p => p.duration_days <= 7);
                  const savingsPercent = popular && weeklyPlan
                    ? Math.round((1 - plan.price / (weeklyPlan.price * (plan.duration_days / weeklyPlan.duration_days))) * 100)
                    : 0;

                  return (
                    <motion.div
                      key={plan.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.5, delay: index * 0.15 }}
                    >
                      <Card
                        className={`relative overflow-hidden bg-card/80 backdrop-blur-sm h-full flex flex-col ${
                          popular
                            ? 'border-empire-gold/50 shadow-xl shadow-empire-gold/10'
                            : 'border-border'
                        }`}
                      >
                        {popular && (
                          <>
                            <BorderTrail
                              className="bg-gradient-to-l from-empire-gold via-empire-gold-light to-transparent"
                              size={80}
                              transition={{
                                repeat: Infinity,
                                duration: 4,
                                ease: "linear",
                              }}
                            />
                            <Badge className="absolute top-4 right-4 bg-empire-gold text-empire-black font-semibold z-10">
                              Mais Popular
                            </Badge>
                            {savingsPercent > 0 && (
                              <Badge className="absolute top-4 left-4 bg-green-500 text-white font-semibold z-10">
                                Poupe {savingsPercent}%
                              </Badge>
                            )}
                          </>
                        )}

                        <CardHeader className="text-center pb-4 pt-8 relative z-10">
                          <motion.div
                            className={`mx-auto w-14 h-14 rounded-full flex items-center justify-center mb-4 border ${
                              popular
                                ? 'bg-empire-gold/10 border-empire-gold/30'
                                : 'bg-muted border-border'
                            }`}
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{
                              type: "spring",
                              stiffness: 260,
                              damping: 20,
                              delay: 0.2 + index * 0.15,
                            }}
                          >
                            {weekly ? (
                              <Zap className={`w-7 h-7 ${popular ? 'text-empire-gold' : 'text-muted-foreground'}`} />
                            ) : (
                              <Crown className="w-7 h-7 text-empire-gold" />
                            )}
                          </motion.div>

                          <h2 className="text-xl font-bold">{plan.name}</h2>
                          {plan.description && (
                            <p className="text-sm text-muted-foreground mt-1">{plan.description}</p>
                          )}

                          <motion.div
                            className="mt-4"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.3 + index * 0.15, duration: 0.4 }}
                          >
                            <span className={`text-4xl font-bold ${popular ? 'text-empire-gold' : 'text-foreground'}`}>
                              {plan.price.toLocaleString('pt-AO')}
                            </span>
                            <span className="text-lg text-muted-foreground ml-2">Kz</span>
                            <p className="text-sm text-muted-foreground mt-1">
                              {formatDuration(plan.duration_days)}
                            </p>
                          </motion.div>
                        </CardHeader>

                        <CardContent className="pb-8 relative z-10 flex-1 flex flex-col">
                          <TooltipProvider delayDuration={200}>
                            <div className="space-y-3 mb-8 flex-1">
                              {benefits.map((benefit, bIndex) => (
                                <motion.div
                                  key={bIndex}
                                  className="flex items-center gap-3"
                                  initial={{ opacity: 0, x: -15 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  transition={{ delay: 0.05 * bIndex + 0.4 + index * 0.15, duration: 0.25 }}
                                >
                                  <div className="w-5 h-5 rounded-full bg-green-500/10 flex items-center justify-center flex-shrink-0">
                                    <Check className="w-3.5 h-3.5 text-green-500" />
                                  </div>
                                  {benefit.tooltip ? (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <span className="text-sm cursor-help hover:text-empire-gold transition-colors">
                                          {benefit.text}
                                        </span>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>{benefit.tooltip}</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  ) : (
                                    <span className="text-sm">{benefit.text}</span>
                                  )}
                                </motion.div>
                              ))}
                            </div>
                          </TooltipProvider>

                          <motion.div
                            initial={{ opacity: 0, y: 15 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 1 + index * 0.15, duration: 0.4 }}
                          >
                            <Button
                              onClick={() => handleActivatePlan(plan.duration_days)}
                              className={`w-full h-12 text-base font-semibold transition-all duration-300 hover:scale-[1.02] hover:shadow-lg ${
                                popular
                                  ? 'bg-empire-gold hover:bg-empire-gold-light text-empire-black hover:shadow-empire-gold/20'
                                  : 'bg-foreground text-background hover:bg-foreground/90'
                              }`}
                            >
                              Ativar Plano
                              <ExternalLink className="w-4 h-4 ml-2" />
                            </Button>

                            <p className="text-xs text-center text-muted-foreground mt-3">
                              Pagamento seguro via Multicaixa Express
                            </p>
                          </motion.div>
                        </CardContent>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Already has active plan */}
        {hasActivePlan && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          >
            <Card className="relative border-green-500/30 overflow-hidden">
              <BorderTrail
                className="bg-gradient-to-l from-green-500 via-green-400 to-transparent"
                size={60}
                transition={{
                  repeat: Infinity,
                  duration: 5,
                  ease: "linear",
                }}
              />
              <CardContent className="pt-8 pb-8 text-center relative z-10">
                <motion.div
                  className="mx-auto w-16 h-16 rounded-full bg-green-500/10 flex items-center justify-center mb-4"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{
                    type: "spring",
                    stiffness: 260,
                    damping: 20,
                    delay: 0.2,
                  }}
                >
                  <Check className="w-8 h-8 text-green-500" />
                </motion.div>
                <h2 className="text-xl font-bold mb-2">Plano Ativo</h2>
                <p className="text-muted-foreground">
                  Você tem acesso a todas as funcionalidades do Empire Checkout.
                </p>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default Plan;

export const Route = createFileRoute("/_authenticated/dashboard/plano")({
  ssr: false,
  head: () => ({ meta: [{ title: "Plano | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Plano | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Plan,
});
