import type { z } from 'zod'

// The one DeepSeek model that accepts images; it also answers the text-only
// specs lookup.
const MODEL = 'deepseek-flash'
const ENDPOINT = 'https://api.deepseek.com/chat/completions'

type ContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }

interface AskOptions<T extends z.ZodType> {
  system: string
  content: string | ContentPart[]
  schema: T
  timeoutMs: number
}

// DeepSeek's JSON mode guarantees valid JSON but not its shape, so the reply is
// always parsed through the caller's Zod schema. Throws on any failure; callers
// decide what the form sees.
export async function askDeepSeek<T extends z.ZodType>({
  system,
  content,
  schema,
  timeoutMs,
}: AskOptions<T>): Promise<z.output<T>> {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      // Thinking is on by default and would add latency and cost.
      thinking: { type: 'disabled' },
      response_format: { type: 'json_object' },
      max_tokens: 1024,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content },
      ],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  })

  if (!response.ok) {
    throw new Error(`DeepSeek returned ${response.status}: ${(await response.text()).slice(0, 300)}`)
  }

  const data = await response.json()
  return schema.parse(JSON.parse(data.choices[0].message.content))
}
