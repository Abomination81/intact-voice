/** Parse the final assistant message only; commentary can contain drafts and non-JSON text. */
export function structuredOutput(data) {
  if (data.status !== 'completed') throw new Error('Model response was incomplete or refused; candidate was not accepted.');
  const messages = (data.output ?? []).filter(item => item.type === 'message' && (!item.role || item.role === 'assistant'));
  const finals = messages.filter(item => item.phase === 'final_answer');
  // Older responses omit phase. Explicit commentary is never a substitute for a missing final answer.
  const message = (finals.length ? finals : messages.filter(item => !item.phase)).at(-1);
  if (!message || (message.status && message.status !== 'completed') || message.content?.some(item => item.type === 'refusal')) {
    throw new Error('Model returned no usable final answer.');
  }
  const text = (message.content ?? []).filter(item => item.type === 'output_text').map(item => item.text).join('');
  try { return JSON.parse(text); }
  catch { throw new Error('Model returned invalid structured output.'); }
}
