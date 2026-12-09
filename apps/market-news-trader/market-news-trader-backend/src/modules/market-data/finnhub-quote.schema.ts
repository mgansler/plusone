import { z } from 'zod'

export const FinnhubQuoteSchema = z
  .object({
    c: z.number().finite(),
    t: z.number().int().positive(),
  })
  .passthrough()
