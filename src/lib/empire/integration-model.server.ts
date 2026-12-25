import { generateChatCompletion, GatewayError, type RequestFor } from '@lovable.dev/ai-gateway';
type ModelRequest = Extract<RequestFor<'chat-completions'>, { model: 'google/gemini-3.8-flash' }>;
interface IntegrationPrompt {
 systemPrompt: string;
 userMessage: ModelRequest['messages'][number]['content'];
 tools: ModelRequest['tools'];
 toolChoice: ModelRequest['tool_choice'];
}
export async function callIntegrationModel(input: IntegrationPrompt) {
 try {
  return await generateChatCompletion({ model: 'google/gemini-3.8-flash', messages: [{ role: 'system', content: input.systemPrompt }, { role: 'user', content: input.userMessage }], ...(input.tools ? { tools: input.tools } : {}), ...(input.toolChoice ? { tool_choice: input.toolChoice } : {}) });
 } catch (error) {
  if (error instanceof GatewayError) throw new Error('Não foi possível contactar o assistente de integrações.');
  throw error;
 }
}
