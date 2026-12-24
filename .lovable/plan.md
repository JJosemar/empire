# Comprovativos públicos com IA e revisão manual

## Resultado pretendido

- Qualquer cliente, sem criar conta nem iniciar sessão, poderá enviar um comprovativo em imagem ou PDF nos dois formatos de checkout.
- Cada envio será registado imediatamente como pendente e aparecerá em Vendas, tanto para o vendedor como para o administrador, mesmo que a IA não consiga lê-lo ou encontre diferenças.
- A IA aprovará automaticamente apenas comprovativos com confirmação de pagamento, valor, referência e entidade compatíveis e confiança suficiente.
- Todos os restantes ficarão pendentes, com o parecer da IA e os botões Aprovar e Rejeitar. Nenhum comprovativo será rejeitado ou cancelado automaticamente pela análise.
- Os comprovativos continuarão privados; apenas o vendedor dono do checkout e os administradores poderão abri-los.

## Estado confirmado

- O armazenamento já permite envios anónimos apenas na pasta `receipts/`, mas os serviços atuais de validação ainda exigem sessão.
- Os checkouts enviam um endereço público do ficheiro para validação, apesar de o armazenamento ser privado.
- Os serviços atuais só criam o registo do comprovativo depois de uma validação favorável; falhas de leitura, divergências e baixa confiança podem não chegar a Vendas.
- As páginas de Vendas já possuem estados pendentes e ações manuais, mas o vendedor cancela pendentes após 24 horas e o administrador após 1 hora.
- A visualização atual depende do endereço público guardado no comprovativo.

## Implementação

### 1. Registar primeiro e analisar depois

- Criar um único fluxo de submissão para o checkout principal e o segundo tema.
- Validar no servidor o checkout, o método de pagamento, o tipo real do ficheiro e o limite de 10 MB; gerar um nome aleatório dentro de `receipts/`.
- Obter no servidor o valor esperado, entidade, referência e ofertas, evitando confiar nesses dados enviados pelo navegador.
- Guardar o ficheiro privado, calcular a sua impressão digital e criar imediatamente o comprovativo com estado pendente.
- Manter a proteção contra duplicados sem transformar uma tentativa repetida numa nova venda aprovada.
- Em caso de ficheiro ilegível, divergência ou indisponibilidade da IA, preservar o registo pendente e mostrar ao cliente “Comprovativo recebido; pagamento em análise”, em vez de apagar o envio ou apresentar uma falha genérica.

### 2. Análise real por IA

- Substituir a dependência de OCR.space e Adobe neste fluxo pela IA integrada do Lovable.
- Analisar imagens e PDFs a partir dos bytes recebidos no servidor, sem necessidade de um endereço público.
- Pedir um resultado estruturado com valor, referência, entidade, banco, confirmação de pagamento, sinais de inconsistência, confiança e explicação legível.
- Aprovar automaticamente somente quando todos os dados obrigatórios coincidirem e a confiança atingir o limite definido.
- Guardar o resultado e o motivo também quando a decisão for “necessita revisão”; uma falha da IA ficará pendente para análise manual, sem nova tentativa automática que possa duplicar cobranças ou integrações.

### 3. Aprovação manual e integrações

- Centralizar a aprovação e a rejeição numa operação de servidor que confirma que o utilizador é dono do checkout ou administrador.
- Registar se a decisão foi tomada pela IA ou manualmente, quem fez a revisão e quando.
- Executar notificações de venda, webhooks, Facebook, UTMify, ativação de plano e entrega apenas depois da aprovação, com proteção contra execução duplicada.
- Criar uma notificação de “comprovativo pendente de revisão” sem a contabilizar como venda aprovada.
- Manter o cliente numa estado de pagamento em análise quando não houver aprovação automática; não libertar conteúdo nem disparar evento de compra nesse estado.

### 4. Vendas completo para vendedor e administrador

- Mostrar todos os comprovativos recebidos, incluindo os que aguardam revisão por falha ou incerteza da IA.
- Apresentar etiquetas claras: Em análise, Aprovado por IA, Aprovado manualmente, Pendente de revisão e Rejeitado.
- Mostrar confiança, explicação e dados extraídos pela IA junto dos dados do cliente e do checkout.
- Manter Aprovar e Rejeitar disponíveis nos pendentes e atualizar a lista após cada decisão.
- Abrir imagens e PDFs através de ligações temporárias geradas após verificação de permissão, sem tornar os ficheiros públicos.
- Remover o cancelamento automático de comprovativos pendentes após 1 hora e 24 horas; pendentes só mudam de estado por decisão manual ou aprovação válida da IA.

## Alterações técnicas

- Migração aditiva em `receipts` para guardar o caminho privado do ficheiro, estado da análise, confiança, motivo, dados extraídos, origem da decisão e informação da revisão; manter os campos antigos durante a transição.
- Índices para pesquisa por checkout, estado e data e regras de acesso que limitem cada vendedor aos seus checkouts, mantendo acesso total ao administrador.
- Regra de leitura do armazenamento associada ao comprovativo e ao dono do checkout; clientes anónimos podem enviar, mas não listar, alterar, apagar ou ler comprovativos.
- Nova função de servidor pública para a submissão do checkout, com validação rigorosa de `FormData`; funções autenticadas separadas para revisão e ligação temporária do ficheiro.
- Utilizar `@lovable.dev/ai-gateway`, o modelo predefinido do espaço de trabalho para texto/visão e o contrato estruturado suportado pelo modelo; não expor chaves nem prompts no navegador.
- Reutilizar os estados já reconhecidos pelas páginas (`pending`, `validated`/`validado`, `rejected`/`rejeitado`) para não quebrar filtros e relatórios existentes.

## Verificação e limites deste pedido

- Não abrir a aplicação, não usar o navegador, não enviar comprovativos reais, não chamar a IA e não executar testes funcionais, conforme solicitado.
- Não executar testes automatizados neste trabalho; a confirmação do fluxo completo ficará para o utilizador.
- Apenas acompanhar as verificações automáticas da plataforma e corrigir eventuais erros de compilação introduzidos por esta alteração.
- Não alterar outras áreas do Empire que não sejam necessárias para o envio, análise, visualização e aprovação de comprovativos.
