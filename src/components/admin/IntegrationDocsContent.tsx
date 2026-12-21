import { useState } from "react";
import { Copy, Check, Shield, Webhook, FileCode, ClipboardList, Mail, Key, Link, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/use-toast";

const WEBHOOK_BASE = "https://dksateditljqurkwvvyg.supabase.co/functions/v1/webhook-receiver";

const PLATFORM_WEBHOOKS = [
  { platform: "clickpay", label: "ClickPay", color: "bg-blue-500/10 text-blue-600 border-blue-200" },
  { platform: "kintu", label: "Kintu", color: "bg-green-500/10 text-green-600 border-green-200" },
  { platform: "culonga", label: "Culonga", color: "bg-orange-500/10 text-orange-600 border-orange-200" },
];

const CLICKPAY_PAYLOAD = `{
  "data": {
    "transaction_id": "uuid-da-transacao-no-empire",
    "payment": {
      "status": "paid",
      "amount": 5000
    }
  }
}`;

const KINTU_PAYLOAD = `{
  "reference": "uuid-da-transacao-no-empire",
  "status": "PAID",
  "amount": 5000,
  "timestamp": "2026-02-18T15:30:00Z"
}`;

const CULONGA_PAYLOAD = `{
  "transaction_id": "uuid-da-transacao-no-empire",
  "status": "paid",
  "amount": 5000,
  "timestamp": "2026-02-18T15:30:00Z"
}`;

const HMAC_PSEUDOCODE = `// Exemplo em Node.js
const crypto = require('crypto');

const payload = JSON.stringify(webhookBody);
const secret  = process.env.WEBHOOK_SECRET;

const signature = crypto
  .createHmac('sha256', secret)
  .update(payload, 'utf8')
  .digest('hex');

// Enviar no header HTTP:
headers['x-signature'] = signature;

// O Empire aceita qualquer um destes headers:
// x-signature
// x-clickpay-signature
// x-kintu-signature
// x-culonga-signature
// x-webhook-signature
// x-hub-signature-256`;

const EMAIL_TEMPLATE = `Assunto: Parceria de Integração — Empire Checkout

Olá equipa da [NOME DA PLATAFORMA],

O meu nome é [SEU NOME] e represento a Empire Checkout (https://empire-checkout.lovable.app), uma plataforma angolana de checkout que processa pagamentos online para vendedores locais.

Gostaríamos de integrar o [NOME DA PLATAFORMA] como método de pagamento no nosso checkout. Para isso, precisamos da vossa colaboração técnica.

---

O QUE PRECISAMOS DA VOSSA PARTE

1. Acesso ao vosso portal de developer / parceiro para gerarmos credenciais de API
2. API Key e Secret Key — para autenticar as chamadas que fazemos à vossa API
3. Webhook Secret — chave secreta para validarmos os webhooks que nos enviam
4. Documentação do webhook de saída — o formato JSON exacto que enviam quando um pagamento é confirmado
5. Registo da nossa Webhook URL no vosso sistema (detalhes abaixo)
6. Acesso a ambiente de testes (sandbox) para validarmos a integração antes de ir a produção

---

O QUE FORNECEMOS DA NOSSA PARTE

A nossa Webhook URL (onde devem enviar as confirmações de pagamento):

https://dksateditljqurkwvvyg.supabase.co/functions/v1/webhook-receiver?platform=[IDENTIFICADOR]

Substituam [IDENTIFICADOR] pelo identificador da vossa plataforma (ex: clickpay, kintu, culonga).

---

DETALHES TÉCNICOS

O nosso endpoint aceita HTTP POST em JSON e valida assinaturas HMAC-SHA256 no header x-signature.

O payload mínimo que o nosso sistema precisa de receber:
{
  "transaction_id": "uuid-interno",   // ID da transação no Empire
  "status": "paid"                     // paid | confirmed | success | failed | cancelled
}

O nosso sistema responde:
- HTTP 200: { "success": true, "normalized_status": "approved" }
- HTTP 401: { "error": "Invalid signature" }
- HTTP 422: { "error": "No transaction reference found in payload" }

---

Estamos disponíveis para agendar uma chamada técnica para clarificar qualquer detalhe.

Aguardamos o vosso contacto.

Com os melhores cumprimentos,
[SEU NOME]
[SEU CONTACTO]
Empire Checkout`;

const CHECKLIST_ITEMS = [
  { id: "c1", section: "Conta & Credenciais", label: "Criar conta de developer / parceiro na plataforma" },
  { id: "c2", section: "Conta & Credenciais", label: "Obter API Key / Secret Key da plataforma" },
  { id: "c3", section: "Conta & Credenciais", label: "Obter Webhook Secret da plataforma" },
  { id: "c4", section: "Conta & Credenciais", label: "Solicitar acesso ao ambiente de testes (sandbox)" },
  { id: "c5", section: "Configuração Empire", label: "Inserir API Key na página de Integrações do Empire" },
  { id: "c6", section: "Configuração Empire", label: "Inserir Webhook Secret na página de Integrações do Empire" },
  { id: "c7", section: "Configuração Plataforma", label: "Registar a Webhook URL do Empire no painel da plataforma" },
  { id: "c8", section: "Configuração Plataforma", label: "Confirmar que a plataforma envia o transaction_id no payload" },
  { id: "c9", section: "Configuração Plataforma", label: "Confirmar que a plataforma envia o header x-signature (HMAC-SHA256)" },
  { id: "c10", section: "Testes", label: "Realizar teste com pagamento no ambiente sandbox" },
  { id: "c11", section: "Testes", label: "Verificar que a transação atualiza para 'aprovado' no Empire" },
  { id: "c12", section: "Testes", label: "Verificar que o vendedor recebe a notificação de venda" },
  { id: "c13", section: "Produção", label: "Substituir credenciais de sandbox pelas de produção" },
  { id: "c14", section: "Produção", label: "Realizar primeiro pagamento real de teste" },
  { id: "c15", section: "Produção", label: "Confirmar fluxo completo em ambiente de produção" },
];

const CodeBlock = ({ code, label }: { code: string; label?: string }) => {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    toast({ title: "Copiado!", description: label ? `${label} copiado para a área de transferência` : "Copiado" });
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative rounded-lg border bg-muted/50 font-mono text-sm">
      <div className="flex items-center justify-between px-4 py-2 border-b bg-muted/80 rounded-t-lg">
        <span className="text-xs text-muted-foreground">{label || "code"}</span>
        <Button variant="ghost" size="sm" className="h-6 px-2 gap-1 text-xs" onClick={handleCopy}>
          {copied ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copiado" : "Copiar"}
        </Button>
      </div>
      <pre className="p-4 overflow-x-auto text-foreground whitespace-pre-wrap break-all">{code}</pre>
    </div>
  );
};

const WebhookUrlRow = ({ platform, label, color }: { platform: string; label: string; color: string }) => {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const url = `${WEBHOOK_BASE}?platform=${platform}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(url);
    setCopied(true);
    toast({ title: "URL copiada!", description: `Webhook URL da ${label} copiada` });
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 rounded-lg border bg-muted/30">
      <Badge variant="outline" className={`shrink-0 ${color}`}>{label}</Badge>
      <code className="flex-1 text-xs break-all text-muted-foreground">{url}</code>
      <Button variant="ghost" size="sm" className="shrink-0 h-7 px-2 gap-1 text-xs" onClick={handleCopy}>
        {copied ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
        {copied ? "Copiada" : "Copiar"}
      </Button>
    </div>
  );
};

const IntegrationDocsContent = () => {
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [emailText, setEmailText] = useState(EMAIL_TEMPLATE);
  const { toast } = useToast();

  const toggleCheck = (id: string) => {
    setCheckedItems(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const checkedCount = Object.values(checkedItems).filter(Boolean).length;
  const totalCount = CHECKLIST_ITEMS.length;
  const sections = [...new Set(CHECKLIST_ITEMS.map(i => i.section))];

  const copyEmail = () => {
    navigator.clipboard.writeText(emailText);
    toast({ title: "Email copiado!", description: "Template de email copiado para a área de transferência" });
  };

  return (
    <Tabs defaultValue="platforms" className="space-y-4">
      <TabsList className="flex flex-wrap h-auto gap-1 p-1">
        <TabsTrigger value="platforms" className="gap-1.5 text-xs sm:text-sm">
          <Key className="h-3.5 w-3.5" />Para Plataformas
        </TabsTrigger>
        <TabsTrigger value="reference" className="gap-1.5 text-xs sm:text-sm">
          <FileCode className="h-3.5 w-3.5" />Referência Técnica
        </TabsTrigger>
        <TabsTrigger value="checklist" className="gap-1.5 text-xs sm:text-sm">
          <ClipboardList className="h-3.5 w-3.5" />Checklist
        </TabsTrigger>
        <TabsTrigger value="email" className="gap-1.5 text-xs sm:text-sm">
          <Mail className="h-3.5 w-3.5" />Template de Email
        </TabsTrigger>
      </TabsList>

      {/* Para Plataformas */}
      <TabsContent value="platforms" className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Key className="h-5 w-5 text-primary" />
              O que a plataforma precisa de fornecer ao Empire
            </CardTitle>
            <CardDescription>Credenciais e informações necessárias para configurar a integração</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-52">Credencial</TableHead>
                  <TableHead>Para que serve</TableHead>
                  <TableHead className="w-28 text-center">Obrigatório</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-mono text-sm font-semibold">API Key / Secret Key</TableCell>
                  <TableCell className="text-sm text-muted-foreground">Autenticar as chamadas do Empire para a API da plataforma (criar referências, consultar pagamentos)</TableCell>
                  <TableCell className="text-center"><Badge className="bg-red-100 text-red-700 border-red-200 hover:bg-red-100">Sim</Badge></TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-mono text-sm font-semibold">Webhook Secret</TableCell>
                  <TableCell className="text-sm text-muted-foreground">Chave secreta usada para assinar cada webhook enviado — o Empire valida que é mesmo a plataforma a enviar (HMAC-SHA256)</TableCell>
                  <TableCell className="text-center"><Badge className="bg-red-100 text-red-700 border-red-200 hover:bg-red-100">Sim</Badge></TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-mono text-sm font-semibold">Public Key</TableCell>
                  <TableCell className="text-sm text-muted-foreground">Para verificar assinaturas digitais de webhooks recebidos (alternativa ao HMAC). Apenas necessária se a plataforma usar RSA em vez de HMAC.</TableCell>
                  <TableCell className="text-center"><Badge variant="outline">Opcional</Badge></TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-mono text-sm font-semibold">URL base da API</TableCell>
                  <TableCell className="text-sm text-muted-foreground">Endpoint da plataforma para onde o Empire envia dados (ex: https://api.clickpay.ao/v1)</TableCell>
                  <TableCell className="text-center"><Badge className="bg-red-100 text-red-700 border-red-200 hover:bg-red-100">Sim</Badge></TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-mono text-sm font-semibold">Documentação de payload</TableCell>
                  <TableCell className="text-sm text-muted-foreground">Formato exacto do JSON enviado nos webhooks de saída da plataforma quando um pagamento é confirmado</TableCell>
                  <TableCell className="text-center"><Badge className="bg-red-100 text-red-700 border-red-200 hover:bg-red-100">Sim</Badge></TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Webhook className="h-5 w-5 text-primary" />
              O que o Empire fornece à plataforma
            </CardTitle>
            <CardDescription>URLs de webhook únicas por plataforma — devem ser registadas no painel da plataforma parceira</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              O Empire disponibiliza um endpoint único de recepção de webhooks. A plataforma deve registar o URL correspondente ao seu identificador e enviar um HTTP POST para ele sempre que um pagamento for processado.
            </p>
            <div className="space-y-2">
              {PLATFORM_WEBHOOKS.map(p => (
                <WebhookUrlRow key={p.platform} {...p} />
              ))}
            </div>
            <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">Nota: </span>
              O parâmetro <code className="bg-muted px-1 rounded text-xs">?platform=</code> identifica de qual plataforma vem o webhook. Novas plataformas podem usar qualquer identificador acordado com o Empire.
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-primary" />
              O que pedir à plataforma quando a contactares
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="space-y-3">
              {[
                { title: "Acesso ao portal developer / parceiro", desc: "Para gerar as credenciais de API" },
                { title: "API Key e Secret Key", desc: "Para autenticar chamadas da nossa parte para a plataforma" },
                { title: "Webhook Secret", desc: "Chave para assinar os webhooks enviados ao Empire" },
                { title: "Documentação do webhook de saída", desc: "O formato exacto do JSON enviado quando um pagamento é confirmado" },
                { title: "Registo da Webhook URL do Empire", desc: "Para que o sistema da plataforma envie confirmações ao Empire automaticamente" },
                { title: "Ambiente de testes (sandbox)", desc: "Para validar a integração com dados de teste antes de ir a produção" },
              ].map((item, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                    {i + 1}
                  </span>
                  <div>
                    <div className="font-semibold text-sm">{item.title}</div>
                    <div className="text-xs text-muted-foreground">{item.desc}</div>
                  </div>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </TabsContent>

      {/* Referência Técnica */}
      <TabsContent value="reference" className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Link className="h-5 w-5 text-primary" />
              Endpoint de Recepção de Webhooks
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <CodeBlock
              code={`POST https://dksateditljqurkwvvyg.supabase.co/functions/v1/webhook-receiver?platform={platform}`}
              label="URL do endpoint"
            />
            <div>
              <p className="text-sm font-medium mb-2">Parâmetro <code className="bg-muted px-1 rounded text-xs">platform</code></p>
              <div className="flex flex-wrap gap-2">
                {["clickpay", "kintu", "culonga"].map(p => (
                  <Badge key={p} variant="outline" className="font-mono text-xs">{p}</Badge>
                ))}
                <Badge variant="outline" className="text-xs text-muted-foreground">+ qualquer identificador acordado</Badge>
              </div>
            </div>

            <Separator />

            <div>
              <p className="text-sm font-medium mb-3">Respostas possíveis</p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-24">HTTP</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead>Corpo da Resposta</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell><Badge className="bg-green-100 text-green-700 hover:bg-green-100">200</Badge></TableCell>
                    <TableCell className="text-sm">Webhook processado com sucesso</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{"{ \"success\": true, \"normalized_status\": \"approved\" }"}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell><Badge className="bg-red-100 text-red-700 hover:bg-red-100">401</Badge></TableCell>
                    <TableCell className="text-sm">Assinatura HMAC inválida</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{"{ \"error\": \"Invalid signature\" }"}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell><Badge className="bg-orange-100 text-orange-700 hover:bg-orange-100">422</Badge></TableCell>
                    <TableCell className="text-sm">Referência de transação não encontrada no payload</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{"{ \"error\": \"No transaction reference found in payload\" }"}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileCode className="h-5 w-5 text-primary" />
              Formato do Webhook por Plataforma
            </CardTitle>
            <CardDescription>O Empire aceita os seguintes formatos de payload para cada plataforma</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
              <p className="text-sm font-semibold">Campos obrigatórios no payload</p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Campo</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead className="w-28 text-center">Obrigatório</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-mono text-xs">transaction_id / reference</TableCell>
                    <TableCell className="text-sm">UUID da transação criada pelo Empire.</TableCell>
                    <TableCell className="text-center"><Badge className="bg-red-100 text-red-700 border-red-200 hover:bg-red-100">Sim</Badge></TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-mono text-xs">status</TableCell>
                    <TableCell className="text-sm">Estado do pagamento.</TableCell>
                    <TableCell className="text-center"><Badge className="bg-red-100 text-red-700 border-red-200 hover:bg-red-100">Sim</Badge></TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-mono text-xs">amount</TableCell>
                    <TableCell className="text-sm">Valor pago em Kwanzas.</TableCell>
                    <TableCell className="text-center"><Badge variant="outline">Recomendado</Badge></TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-mono text-xs">timestamp</TableCell>
                    <TableCell className="text-sm">Data e hora do pagamento em ISO 8601.</TableCell>
                    <TableCell className="text-center"><Badge variant="outline">Recomendado</Badge></TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant="outline" className="bg-blue-100 text-blue-700 border-blue-300">ClickPay</Badge>
                  <span className="text-sm text-muted-foreground">Referência: <code className="text-xs bg-muted px-1 rounded">data.transaction_id</code></span>
                </div>
                <CodeBlock code={CLICKPAY_PAYLOAD} label="clickpay-payload.json" />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant="outline" className="bg-green-100 text-green-700 border-green-300">Kintu</Badge>
                  <span className="text-sm text-muted-foreground">Referência: <code className="text-xs bg-muted px-1 rounded">reference</code></span>
                </div>
                <CodeBlock code={KINTU_PAYLOAD} label="kintu-payload.json" />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant="outline" className="bg-orange-100 text-orange-700 border-orange-300">Culonga</Badge>
                  <span className="text-sm text-muted-foreground">Referência: <code className="text-xs bg-muted px-1 rounded">transaction_id</code></span>
                </div>
                <CodeBlock code={CULONGA_PAYLOAD} label="culonga-payload.json" />
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold mb-3">Campos de referência aceites por plataforma</p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Plataforma</TableHead>
                    <TableHead>Campos aceites (por ordem de prioridade)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell><Badge variant="outline" className="bg-blue-100 text-blue-700 border-blue-300">ClickPay</Badge></TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">data.transaction_id · data.receipt_id · data.external_reference · transaction_id · external_id</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell><Badge variant="outline" className="bg-green-100 text-green-700 border-green-300">Kintu</Badge></TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">reference · order_id · data.reference</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell><Badge variant="outline" className="bg-orange-100 text-orange-700 border-orange-300">Culonga</Badge></TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">transaction_id · reference_id · data.id</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Autenticação via HMAC-SHA256
            </CardTitle>
            <CardDescription>Como a plataforma deve assinar os webhooks que envia ao Empire</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border bg-muted/30 p-4 text-sm space-y-2">
              <p className="font-semibold">Como funciona</p>
              <ol className="space-y-1 text-muted-foreground list-decimal list-inside">
                <li>A plataforma serializa o corpo do webhook em JSON</li>
                <li>Calcula um HMAC-SHA256 do JSON usando o <strong className="text-foreground">Webhook Secret</strong> partilhado</li>
                <li>Envia o resultado em hexadecimal no header HTTP <code className="bg-muted px-1 rounded">x-signature</code></li>
                <li>O Empire recalcula o HMAC com o secret guardado e compara — se diferir, rejeita com HTTP 401</li>
              </ol>
            </div>

            <div>
              <p className="text-sm font-medium mb-2">Headers HTTP aceites pelo Empire</p>
              <div className="flex flex-wrap gap-2">
                {["x-signature", "x-clickpay-signature", "x-kintu-signature", "x-culonga-signature", "x-webhook-signature", "x-hub-signature-256"].map(h => (
                  <Badge key={h} variant="outline" className="font-mono text-xs">{h}</Badge>
                ))}
              </div>
            </div>

            <CodeBlock code={HMAC_PSEUDOCODE} label="hmac-signature.js" />

            <div className="rounded-lg border border-yellow-200 bg-yellow-50/50 dark:bg-yellow-950/20 p-3 text-sm text-yellow-700 dark:text-yellow-500">
              <span className="font-semibold">Importante: </span>
              O Webhook Secret é partilhado entre a plataforma e o Empire. Nunca o exponhas publicamente.
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Check className="h-5 w-5 text-primary" />
              Mapeamento de Status
            </CardTitle>
            <CardDescription>Como o Empire normaliza os status de cada plataforma</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Status da Plataforma</TableHead>
                  <TableHead>Empire Interno</TableHead>
                  <TableHead>Significado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-mono text-xs">paid · confirmed · success · completed · PAID · CONFIRMED</TableCell>
                  <TableCell><Badge className="bg-green-100 text-green-700 hover:bg-green-100">approved</Badge></TableCell>
                  <TableCell className="text-sm text-muted-foreground">Pagamento confirmado.</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-mono text-xs">failed · cancelled · expired · FAILED · CANCELLED</TableCell>
                  <TableCell><Badge className="bg-red-100 text-red-700 hover:bg-red-100">rejected</Badge></TableCell>
                  <TableCell className="text-sm text-muted-foreground">Pagamento falhado ou cancelado.</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-mono text-xs">pending · PENDING · processing</TableCell>
                  <TableCell><Badge variant="outline">pending</Badge></TableCell>
                  <TableCell className="text-sm text-muted-foreground">Pagamento em processamento.</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </TabsContent>

      {/* Checklist */}
      <TabsContent value="checklist" className="space-y-4">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ClipboardList className="h-5 w-5 text-primary" />
                  Checklist de Integração
                </CardTitle>
                <CardDescription>Marca cada passo à medida que o completas</CardDescription>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-primary">{checkedCount}/{totalCount}</div>
                <div className="text-xs text-muted-foreground">concluídos</div>
              </div>
            </div>
            <div className="w-full bg-muted rounded-full h-2 mt-2">
              <div
                className="bg-primary h-2 rounded-full transition-all duration-300"
                style={{ width: `${(checkedCount / totalCount) * 100}%` }}
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {sections.map(section => (
              <div key={section}>
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">{section}</h3>
                <div className="space-y-2">
                  {CHECKLIST_ITEMS.filter(i => i.section === section).map(item => (
                    <div
                      key={item.id}
                      className={`flex items-start gap-3 p-3 rounded-lg border transition-colors cursor-pointer hover:bg-muted/50 ${checkedItems[item.id] ? "bg-green-50/50 border-green-200 dark:bg-green-950/20 dark:border-green-800" : "bg-background"}`}
                      onClick={() => toggleCheck(item.id)}
                    >
                      <Checkbox
                        id={`admin-${item.id}`}
                        checked={!!checkedItems[item.id]}
                        onCheckedChange={() => toggleCheck(item.id)}
                        className="mt-0.5"
                      />
                      <label
                        htmlFor={`admin-${item.id}`}
                        className={`text-sm cursor-pointer select-none ${checkedItems[item.id] ? "line-through text-muted-foreground" : ""}`}
                      >
                        {item.label}
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {checkedCount === totalCount && (
              <div className="rounded-xl border border-green-300 bg-green-50/50 dark:bg-green-950/20 p-6 text-center space-y-2">
                <div className="text-3xl">🎉</div>
                <p className="font-semibold text-green-700 dark:text-green-400">Integração concluída!</p>
                <p className="text-sm text-muted-foreground">Todos os passos foram completados.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      {/* Template de Email */}
      <TabsContent value="email" className="space-y-4">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="h-5 w-5 text-primary" />
                  Template de Email para Plataformas
                </CardTitle>
                <CardDescription>Email técnico pronto a enviar à ClickPay, Kintu, Culonga ou qualquer outra plataforma</CardDescription>
              </div>
              <Button onClick={copyEmail} className="shrink-0 gap-2">
                <Copy className="h-4 w-4" />
                Copiar email
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-yellow-200 bg-yellow-50/50 dark:bg-yellow-950/20 p-3 text-sm text-yellow-700 dark:text-yellow-500 flex gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>Substitui os campos entre <strong>[PARÊNTESES RECTOS]</strong> com a informação correcta antes de enviar.</span>
            </div>
            <Textarea
              value={emailText}
              onChange={e => setEmailText(e.target.value)}
              className="min-h-[500px] font-mono text-sm resize-y"
              placeholder="Template de email..."
            />
            <div className="flex gap-3">
              <Button onClick={copyEmail} className="gap-2 flex-1 sm:flex-none">
                <Copy className="h-4 w-4" />
                Copiar para área de transferência
              </Button>
              <Button
                variant="outline"
                className="gap-2 flex-1 sm:flex-none"
                onClick={() => setEmailText(EMAIL_TEMPLATE)}
              >
                Repor template original
              </Button>
            </div>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
};

export default IntegrationDocsContent;
