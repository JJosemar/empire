# Aprovar ou rejeitar todas as vendas pendentes, com eventos

## Resultado pretendido

- Toda a venda pendente em Vendas (vendedor e administrador) mostra os botões Aprovar e Rejeitar, tenha ou não comprovativo anexado.
- Toda a aprovação manual envia a compra para a Meta (Facebook Ads), para os webhooks e para a UTMify.
- A IA continua a aprovar sozinha os comprovativos válidos; os restantes ficam pendentes para decisão manual.

## Estado confirmado

- Em Vendas do vendedor, os botões só aparecem quando existe ficheiro de comprovativo e o estado é pendente.
- Em Vendas do administrador, os botões aparecem em qualquer comprovativo pendente, mas a lista só contém comprovativos, não vendas iniciadas sem comprovativo.
- A aprovação manual de um comprovativo já chama, no servidor, o envio para a Meta e o serviço de webhooks (que encaminha para a UTMify).
- A IA só aprova sozinha com valor, referência e entidade coincidentes, pagamento confirmado, sem suspeita e confiança de 85 ou mais.
- As vendas iniciadas sem comprovativo ficam noutra tabela (transações) e hoje não têm caminho de aprovação manual.

## Implementação

1. Vendas do vendedor: retirar a exigência de ficheiro nos botões; mostrá-los em qualquer linha pendente, seja comprovativo ou transação.
2. Vendas do administrador: incluir as transações pendentes sem comprovativo na lista, com os mesmos botões.
3. Nova ação de servidor "decidir venda sem comprovativo": verifica que quem decide é o dono do checkout ou administrador, cria o registo da venda a partir da transação (aprovado ou rejeitado, marcado como decisão manual) e fecha a transação, uma única vez.
4. Eventos: na aprovação manual, com ou sem comprovativo, disparar sempre Meta, webhooks e UTMify com o mesmo identificador de venda, para não haver envios repetidos; na rejeição, enviar apenas o aviso de compra falhada aos webhooks.
5. Vendas do vendedor: confirmar que os dois botões usam a ação de servidor central e remover qualquer caminho antigo que altere o estado diretamente a partir do ecrã.
6. Aprovação automática: rever a regra da IA para que um comprovativo válido não fique retido por diferenças de formato (espaços, pontos, prefixos na referência, separadores do valor).

## Alterações técnicas

- `src/lib/receipts.server.ts`: nova função `reviewTransactionDecision` (cria linha em `receipts` com `decision_source 'manual'`, `reviewed_by`, `reviewed_at`, `integrations_triggered_at`; atualiza/elimina a transação com condição de estado pendente para evitar duplicados); reutiliza `runApprovalIntegrations`.
- `src/lib/receipts.functions.ts`: `reviewTransaction` com `requireSupabaseAuth` e validação zod.
- `src/routes/_authenticated/dashboard.vendas.tsx` e `admin.vendas.tsx`: condições dos botões e chamada da ação conforme `type` da linha.
- `src/lib/receipt-ai.server.ts`: normalização mais tolerante em `referenceMatches`/`parseAmount`, mantendo o limite de confiança 85.
- Um teste pequeno para a regra de decisão automática e para a normalização, escrito mas não executado.
- Sem alterações à estrutura da base de dados.

## Verificação e limites

- Não abrir a aplicação nem executar testes, conforme pedido; só as verificações automáticas da plataforma.
- Os envios só chegam à Meta, webhooks e UTMify se os pixels, URLs e chaves estiverem preenchidos nas integrações de cada conta.
- Os erros de compilação antigos do código importado continuam fora deste trabalho.

## Ideias opcionais

- Desligar a aprovação automática da IA e deixar tudo para aprovação manual com o parecer ao lado.
