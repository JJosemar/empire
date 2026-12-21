import { createFileRoute } from "@tanstack/react-router";
import { useNavigate } from "@/lib/navigation";
import { ArrowLeft, Globe, ChevronRight, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import PageTransition from "@/components/PageTransition";

const IntegrationDocs = () => {
  const navigate = useNavigate();

  return (
    <PageTransition>
      <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/dashboard/integracoes")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex-1">
            <h1 className="text-xl font-bold">Documentação de Integração</h1>
            <p className="text-sm text-muted-foreground">Visão geral de como o Empire Checkout comunica com plataformas de pagamento</p>
          </div>
          <Badge variant="outline" className="hidden sm:flex gap-1.5">
            <Globe className="h-3 w-3" />
            Empire Checkout API
          </Badge>
        </div>

        {/* Alert */}
        <Card className="border-yellow-200 bg-yellow-50/50 dark:bg-yellow-950/20 dark:border-yellow-800">
          <CardContent className="flex gap-3 p-4">
            <AlertTriangle className="h-5 w-5 text-yellow-600 shrink-0 mt-0.5" />
            <div className="text-sm">
              <span className="font-semibold text-yellow-700 dark:text-yellow-500">Para equipas técnicas parceiras.</span>
              <span className="text-yellow-700/80 dark:text-yellow-500/80"> Este documento descreve como qualquer plataforma de pagamento angolana pode integrar com o Empire Checkout para confirmar pagamentos automaticamente.</span>
            </div>
          </CardContent>
        </Card>

        {/* Visão Geral content directly */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-primary" />
              Arquitectura da Integração
            </CardTitle>
            <CardDescription>Como o Empire Checkout comunica com plataformas de pagamento externas</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Flow diagram */}
            <div className="rounded-xl border bg-muted/30 p-6">
              <div className="flex flex-col items-center gap-2 text-sm">
                {[
                  { icon: "👤", label: "Cliente", desc: "Acede ao checkout" },
                  null,
                  { icon: "🏪", label: "Empire Checkout", desc: "Cria transação pendente" },
                  null,
                  { icon: "💳", label: "Plataforma de Pagamento", desc: "ClickPay · Kintu · Culonga" },
                  null,
                  { icon: "🔔", label: "Webhook de Confirmação", desc: "POST automático → Empire" },
                  null,
                  { icon: "✅", label: "Transação Aprovada", desc: "Vendedor notificado · Produto entregue" },
                ].map((step, i) =>
                  step === null ? (
                    <ChevronRight key={i} className="h-5 w-5 text-muted-foreground rotate-90" />
                  ) : (
                    <div key={i} className="flex flex-col items-center text-center max-w-xs">
                      <div className="text-2xl mb-1">{step.icon}</div>
                      <div className="font-semibold">{step.label}</div>
                      <div className="text-xs text-muted-foreground">{step.desc}</div>
                    </div>
                  )
                )}
              </div>
            </div>

            <Separator />

            {/* Two models */}
            <div className="grid sm:grid-cols-2 gap-4">
              <Card className="border-blue-200 bg-blue-50/30 dark:bg-blue-950/20">
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-blue-100 text-blue-700 border-blue-300">Modelo A</Badge>
                    <span className="font-semibold text-sm">Empire → Plataforma (Push)</span>
                  </div>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground space-y-2">
                  <p>O Empire envia dados de venda para a plataforma. Útil para sincronizar com o CRM ou painel analítico da plataforma.</p>
                  <Badge variant="secondary" className="text-xs">Já implementado via clickpay-integration</Badge>
                </CardContent>
              </Card>
              <Card className="border-green-200 bg-green-50/30 dark:bg-green-950/20">
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-green-100 text-green-700 border-green-300">Modelo B</Badge>
                    <span className="font-semibold text-sm">Plataforma → Empire (Webhook)</span>
                  </div>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground space-y-2">
                  <p>A plataforma envia uma confirmação de pagamento ao Empire via HTTP POST. O Empire atualiza a transação e notifica o vendedor.</p>
                  <Badge variant="secondary" className="text-xs text-green-700 bg-green-100">⭐ Modelo principal desta integração</Badge>
                </CardContent>
              </Card>
            </div>

            <Separator />

            {/* Step by step */}
            <div>
              <h3 className="font-semibold mb-4">Fluxo completo passo a passo</h3>
              <ol className="space-y-3">
                {[
                  "O vendedor configura a API Key, Webhook Secret da plataforma na página de Integrações do Empire",
                  "O vendedor copia a Webhook URL do Empire e regista-a no painel da plataforma parceira",
                  "Um cliente acede ao checkout do Empire e preenche os seus dados",
                  "O Empire cria uma transação na base de dados com status pendente",
                  "O cliente paga através da plataforma (referência bancária, express, QR code, etc.)",
                  "A plataforma deteta o pagamento e envia um HTTP POST para a Webhook URL do Empire",
                  "O Empire valida a assinatura HMAC-SHA256 do POST com o Webhook Secret guardado",
                  "O Empire atualiza o status da transação para aprovado",
                  "O Empire notifica o vendedor e entrega o produto ou link ao cliente",
                ].map((step, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">
                      {i + 1}
                    </span>
                    <span className="text-muted-foreground pt-0.5">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
};

export default IntegrationDocs;

export const Route = createFileRoute("/_authenticated/dashboard/integracoes_/docs")({
  ssr: false,
  head: () => ({ meta: [{ title: "Documentação | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Documentação | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: IntegrationDocs,
});
