import { callIntegrationModel } from "./integration-model.server";
import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version"
};
const systemPromptBase = `Você é um assistente especializado em configurar integrações de API para a plataforma de checkout Empire.

Quando um evento de venda ocorre, o Empire envia automaticamente dados para URLs externas via HTTP.

Variáveis disponíveis (ATENÇÃO AOS TIPOS DE DADOS E FORMATAÇÃO JSON):
- {{customer_name}} - Nome (String. JSON: "{{customer_name}}")
- {{customer_email}} - Email (String. JSON: "{{customer_email}}")
- {{customer_phone}} - Telefone (String. JSON: "{{customer_phone}}")
- {{amount}} - Valor/Kwanzas (Número. JSON: {{amount}} -> SEM ASPAS)
- {{checkout_name}} - Produto (String. JSON: "{{checkout_name}}")
- {{checkout_id}} - ID Produto (String. JSON: "{{checkout_id}}")
- {{transaction_id}} - ID Transação (String. JSON: "{{transaction_id}}")
- {{status}} - Status (String. JSON: "{{status}}")

Eventos de trigger disponíveis:
- purchase_confirmed - Compra confirmada/aprovada
- purchase_created - Compra criada (pendente)
- purchase_failed - Compra falhou`;
const analyzeSystemPrompt = `${systemPromptBase}

O teu trabalho é analisar o que o usuario descreveu para gerar as configuracoes da sua integracao via API, a descrição do utilizador e decidir se precisas de mais informações para gerar uma integração FUNCIONAL e PRECISA ou CONTINUAR COM A SUA INTEGRACAO VIA API.

ASSUME SEMPRE que needs_clarification é TRUE a menos que o utilizador tenha dado TODAS estas informações:
1. Para onde enviar (plataforma/URL específica)
2. Que dados enviar (ou pelo menos contexto suficiente para inferir)
3. Quando enviar (evento trigger), ou o que enviar

Se FALTA QUALQUER UMA destas 3 informações, DEVES pedir esclarecimento.

CRITÉRIOS PARA GERAR DIRECTAMENTE (needs_clarification: false) — TODOS devem ser verdadeiros:
- O utilizador mencionou claramente a plataforma OU forneceu uma URL
- É possível inferir com certeza que dados enviar
- O evento trigger é óbvio pelo contexto
- Caso o usuario especifique que irá usar a api (ou em outras palavras a url de api da empire)

ESTRATÉGIA INTELIGENTE PARA PERGUNTAS:
1. Analisa o que o utilizador JÁ DISSE e NÃO repitas essas informações nas perguntas
2. Faz 2-4 perguntas APENAS sobre o que FALTA
3. Cada pergunta DEVE ter 2-4 opções concretas
4. As opções devem ser exemplos reais e úteis, não genéricos

PERGUNTAS INTELIGENTES POR CATEGORIA (usa apenas as relevantes):
- PARA ONDE: "Para que plataforma?" → Agente de IA, Webhook personalizado, API nativa da Empire
- QUE DADOS: "Que informações incluir?" → Todos os dados, Apenas nome e email, Apenas valor e produto, apenas valor, apenas nome, apenas checkout... Dados personalizados (o usuario especifica quais dados ele quer enviar)
- OBJECTIVO: "Qual é o objectivo?" → Notificar equipa, Registar em CRM, Actualizar stock, Automatizar entrega, Adicionar saldo, outro...
- QUANDO: "Quando disparar?" → Compra confirmada (purchase_confirmed), Compra criada/pendente (purchase_created), Compra falhou (purchase_failed), Múltiplos eventos (vou criar uma integração por cada)
- AUTENTICAÇÃO: "Requer autenticação?" → API Key/Token, Bearer Token, Não sei, Não é necessário

NUNCA perguntes algo que possa ser assumido com segurança.`;
const generateSystemPrompt = `${systemPromptBase}

REGRAS OBRIGATÓRIAS:

1. api_headers DEVE conter sempre pelo menos {"Content-Type": "application/json"}

2. AUTENTICAÇÃO em api_headers:
   - API Key/Token genérico → adicionar: "X-Api-Key": "[INSERIR_API_KEY_AQUI]"
   - Bearer Token          → adicionar: "Authorization": "Bearer [INSERIR_TOKEN_AQUI]"
   - Sem autenticação      → apenas {"Content-Type": "application/json"}
   - Não sabe              → incluir em api_headers_comments: "Consulte a documentação da plataforma para o header de autenticação correcto."
   Usa SEMPRE placeholders entre [] — NUNCA strings vazias nem valores inventados.

3. api_body_template DEVE conter EXACTAMENTE e APENAS o que o utilizador pediu. ZERO interpretação extra. ZERO campos adicionais.
   Exemplos:
   - "enviar só o montante"    → {"amount": "{{amount}}"}  — SÓ ISTO
   - "enviar nome e email"     → {"name": "{{customer_name}}", "email": "{{customer_email}}"}
   - "enviar dados do cliente" → nome + email + telefone
   - "enviar tudo"             → TODAS as variáveis disponíveis
   - não especificou           → REGRA DE OURO: usa apenas as variáveis que o contexto justifica claramente. Se não há contexto suficiente, usa: customer_name, customer_email, amount, transaction_id

4. api_method escolhido pela seguinte prioridade:
   1. Se a plataforma tem método definido na sua documentação → usa esse
   2. Se é envio de dados ou notificação → POST
   3. Se é consulta sem body → GET
   4. Se é actualização de registo existente → PUT ou PATCH
   FALLBACK PADRÃO: POST — nunca deixar em branco.

5. Adapta o formato do body à plataforma mencionada quando aplicável.

6. Se NÃO foi fornecida URL nem plataforma conhecida → api_url = "" (NUNCA inventar URLs)

7. RESPEITA OBRIGATORIAMENTE as respostas do utilizador na secção "INSTRUÇÕES FINAIS DO UTILIZADOR (SOBREPÕE QUALQUER ASSUNÇÃO)".

8. O campo "instructions" DEVE ser sempre escrito em Português de Portugal, independentemente do idioma da conversa.

9. As instructions devem reflectir EXACTAMENTE o que o utilizador configurou.

10. Quando api_url estiver vazio, recomende de imediato usar a url api da empire para a integracao

11. MAPEAMENTO OBRIGATÓRIO entre respostas do utilizador e campos gerados:
   - Resposta sobre AUTENTICAÇÃO → reflectir EXACTAMENTE em api_headers (adicionar o header correcto: X-Api-Key, Bearer Token, etc.)
   - Resposta sobre QUE DADOS → reflectir EXACTAMENTE em api_body_template (incluir APENAS as variáveis que o utilizador pediu, nem mais nem menos)
   - Resposta sobre QUANDO/TRIGGER → reflectir em trigger_event (usar o evento exacto seleccionado)
   - Resposta sobre PARA ONDE/URL → reflectir em api_url
   Se uma resposta do utilizador contradiz uma assunção anterior, a resposta do utilizador VENCE SEMPRE.

REGRA SOBRE MÚLTIPLOS EVENTOS: Se o utilizador pediu múltiplos eventos (ex: "quando confirma e quando falha"), gera uma configuração separada por cada evento, indicando claramente nas instructions que são N integrações distintas que devem ser criadas.`;
const askClarifyingQuestionsTool = {
  type: "function",
  function: {
    name: "ask_clarifying_questions",
    description: "Decide se precisa de mais informações do utilizador antes de gerar a integração. Retorna perguntas contextuais com opções concretas.",
    parameters: {
      type: "object",
      properties: {
        needs_clarification: {
          type: "boolean",
          description: "true se não consegues construir um request HTTP válido e roteável com a informação actual. false APENAS se tens Plataforma/URL, Dados e Trigger definidos."
        },
        questions: {
          type: "array",
          description: "Lista de 2-4 perguntas contextuais. Cada pergunta DEVE ter 2-4 opções concretas. Vazio se needs_clarification é false.",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: "ID único da pergunta (ex: q1, q2)" },
              question: { type: "string", description: "A pergunta em português, clara e directa" },
              options: {
                type: "array",
                description: "OBRIGATÓRIO: 2-4 opções concretas e relevantes. NUNCA deixar vazio.",
                items: { type: "string" },
                minItems: 2,
                maxItems: 4
              }
            },
            required: ["id", "question", "options"]
          }
        }
      },
      required: ["needs_clarification", "questions"],
      additionalProperties: false
    }
  }
};
const generateIntegrationTool = {
  type: "function",
  function: {
    name: "generate_api_integration",
    description: "Gera a configuração completa de uma integração API. O JSON gerado deve ser estrito, válido e sem comentários.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "Nome curto e descritivo da integração" },
        description: { type: "string", description: "Descrição breve do que a integração faz" },
        api_url: { type: "string", description: 'URL do endpoint. String vazia "" se o utilizador não forneceu URL nem mencionou plataforma conhecida. NUNCA inventar URLs.' },
        api_method: { type: "string", enum: ["GET", "POST", "PUT", "PATCH", "DELETE"], description: "POST para webhooks/criação de dados, GET para consultas (sem dados sensíveis), PUT/PATCH para actualizações." },
        api_headers: {
          type: "object",
          description: 'Objecto JSON válido contendo os headers HTTP. DEVE conter pelo menos {"Content-Type": "application/json"}. Se autenticação for necessária, incluir o header apropriado com placeholder.',
          additionalProperties: { type: "string" }
        },
        api_body_template: {
          type: "object",
          description: "Objecto JSON válido com o template do body. Usa variáveis {{variavel}} conforme os tipos definidos. {{amount}} é número (sem aspas), todas as outras são strings (com aspas). PROIBIDO: comentários, trailing commas, campos não pedidos.",
          additionalProperties: true
        },
        trigger_event: {
          type: "string",
          enum: ["purchase_confirmed", "purchase_created", "purchase_failed"],
          description: "Evento que dispara a integração"
        },
        instructions: { type: "string", description: "Instruções claras para o utilizador completar a configuração. Se api_url estiver vazio, explicar onde obter a URL." },
        api_headers_comments: {
          type: "object",
          description: "Explicação de cada header incluído",
          additionalProperties: { type: "string" }
        },
        api_body_comments: {
          type: "object",
          description: "Explicação de cada campo do body template",
          additionalProperties: { type: "string" }
        }
      },
      required: ["name", "description", "api_url", "api_method", "api_headers", "api_body_template", "trigger_event", "instructions", "api_headers_comments", "api_body_comments"],
      additionalProperties: false
    }
  }
};
const templateVariables = [
  "customer_name",
  "customer_email",
  "customer_phone",
  "amount",
  "checkout_name",
  "checkout_id",
  "transaction_id",
  "status"
];
const bodyCommentsByVariable = {
  customer_name: "Nome do cliente",
  customer_email: "Email do cliente",
  customer_phone: "Telefone do cliente",
  amount: "Valor da compra",
  checkout_name: "Nome do produto/checkout",
  checkout_id: "ID do produto/checkout",
  transaction_id: "ID da transação",
  status: "Status da transação"
};
const normalizeText = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const extractVariablesFromText = (text) => {
  const normalized = normalizeText(text);
  const detected = new Set;
  const explicitMatches = text.match(/\{\{\s*(customer_name|customer_email|customer_phone|amount|checkout_name|checkout_id|transaction_id|status)\s*\}\}/gi) || [];
  for (const match of explicitMatches) {
    const variable = match.replace(/[{}\s]/g, "").toLowerCase();
    detected.add(variable);
  }
  if (/(todos os dados|enviar tudo|todas as variaveis|todas as informacoes)/.test(normalized)) {
    templateVariables.forEach((v) => detected.add(v));
  }
  if (/(dados do cliente)/.test(normalized)) {
    detected.add("customer_name");
    detected.add("customer_email");
    detected.add("customer_phone");
  }
  if (/(nome\s+e\s+email)/.test(normalized)) {
    detected.add("customer_name");
    detected.add("customer_email");
  }
  if (/(valor\s+e\s+produto|montante\s+e\s+produto)/.test(normalized)) {
    detected.add("amount");
    detected.add("checkout_name");
  }
  if (/(apenas|so|somente)\s+(valor|montante|amount)/.test(normalized))
    detected.add("amount");
  if (/(apenas|so|somente)\s+nome(?!\s+do\s+produto)/.test(normalized))
    detected.add("customer_name");
  if (/(apenas|so|somente)\s+email/.test(normalized))
    detected.add("customer_email");
  if (/(apenas|so|somente)\s+(telefone|phone|whatsapp)/.test(normalized))
    detected.add("customer_phone");
  if (/(apenas|so|somente)\s+(checkout|produto)/.test(normalized))
    detected.add("checkout_name");
  const hasDataIntent = /(enviar|incluir|payload|body|campos|dados|variaveis|variavel)/.test(normalized);
  if (hasDataIntent) {
    if (/(customer_name|nome do cliente|nome cliente|customer name)/.test(normalized))
      detected.add("customer_name");
    if (/(customer_email|email do cliente|e-mail do cliente)/.test(normalized))
      detected.add("customer_email");
    if (/(customer_phone|telefone do cliente|phone do cliente|whatsapp do cliente)/.test(normalized))
      detected.add("customer_phone");
    if (/(amount|valor|montante|kwanza|kwanzas)/.test(normalized))
      detected.add("amount");
    if (/(checkout_name|nome do produto|nome do checkout|produto)/.test(normalized))
      detected.add("checkout_name");
    if (/(checkout_id|id do produto|id produto|id do checkout)/.test(normalized))
      detected.add("checkout_id");
    if (/(transaction_id|id da transacao|id transacao|transaction id)/.test(normalized))
      detected.add("transaction_id");
    if (/(status|estado)/.test(normalized))
      detected.add("status");
  }
  return detected;
};
const extractUserRequestedVariables = (description, answers) => {
  const textChunks = [];
  if (typeof description === "string" && description.trim()) {
    textChunks.push(description);
  }
  if (answers && typeof answers === "object") {
    for (const [question, answer] of Object.entries(answers)) {
      textChunks.push(String(question));
      textChunks.push(String(answer));
    }
  }
  const detected = new Set;
  for (const chunk of textChunks) {
    const vars = extractVariablesFromText(chunk);
    vars.forEach((v) => detected.add(v));
  }
  return templateVariables.filter((v) => detected.has(v));
};
const buildStrictBodyTemplate = (variables) => {
  const bodyTemplate = {};
  const bodyComments = {};
  for (const variable of variables) {
    bodyTemplate[variable] = `{{${variable}}}`;
    bodyComments[variable] = bodyCommentsByVariable[variable];
  }
  return { bodyTemplate, bodyComments };
};
const enforceUserBodyTemplateConsistency = (generatedConfig, description, answers) => {
  const requestedVariables = extractUserRequestedVariables(description, answers);
  if (requestedVariables.length === 0) {
    return generatedConfig;
  }
  const { bodyTemplate, bodyComments } = buildStrictBodyTemplate(requestedVariables);
  return {
    ...generatedConfig,
    api_body_template: bodyTemplate,
    api_body_comments: bodyComments
  };
};
export const handler = async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const { description, attachments, mode = "analyze", answers } = await req.json();
    if ((!description || typeof description !== "string" || description.trim().length < 3) && (!attachments || attachments.length === 0)) {
      return new Response(JSON.stringify({ error: "Descrição muito curta. Descreva o que pretende integrar." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const userContent = [];
    if (mode === "generate" && answers && Object.keys(answers).length > 0) {
      let fullText = description || "";
      fullText += `

--- INSTRUÇÕES FINAIS DO UTILIZADOR (SOBREPÕE QUALQUER ASSUNÇÃO) ---
`;
      for (const [questionText, answer] of Object.entries(answers)) {
        fullText += `Pergunta: ${questionText}
Resposta Seleccionada: ${answer}

`;
      }
      userContent.push({ type: "text", text: fullText });
    } else if (description && description.trim()) {
      userContent.push({ type: "text", text: description });
    }
    if (attachments && Array.isArray(attachments)) {
      for (const att of attachments) {
        if (att.type && att.type.startsWith("image/")) {
          userContent.push({ type: "image_url", image_url: { url: att.url } });
        } else {
          userContent.push({ type: "text", text: `[Ficheiro anexado: ${att.name} (${att.type})] URL: ${att.url}` });
        }
      }
    }
    const userMessage = userContent.length === 1 && userContent[0].type === "text" ? userContent[0].text : userContent;
    const isAnalyze = mode === "analyze";
    const systemPrompt = isAnalyze ? analyzeSystemPrompt : generateSystemPrompt;
    const tools = isAnalyze ? [askClarifyingQuestionsTool] : [generateIntegrationTool];
    const toolChoice = isAnalyze ? { type: "function", function: { name: "ask_clarifying_questions" } } : { type: "function", function: { name: "generate_api_integration" } };
    const data = await callIntegrationModel({ systemPrompt, userMessage, tools, toolChoice });
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) {
      return new Response(JSON.stringify({ error: "A IA não conseguiu processar o pedido. Tente reformular." }), {
        status: 422,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const result = JSON.parse(toolCall.function.arguments);
    if (isAnalyze && toolCall.function.name === "ask_clarifying_questions") {
      return new Response(JSON.stringify({
        mode: "clarification",
        needs_clarification: result.needs_clarification,
        questions: result.questions || []
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    if (toolCall.function.name === "generate_api_integration") {
      const consistentConfig = enforceUserBodyTemplateConsistency(result, description, answers);
      return new Response(JSON.stringify({ config: consistentConfig }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    return new Response(JSON.stringify({ error: "Resposta inesperada da IA." }), {
      status: 422,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (err) {
    console.error("ai-integration-assistant error:", err);
    return new Response(JSON.stringify({ error: err?.message || "Erro interno" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
};
