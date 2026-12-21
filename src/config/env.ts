import { z } from 'zod';

export const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  TIKTOK_USERNAME: z.string().trim().default(''),
  SIGN_API_KEY: z.string().trim().default(''),
  FRONTEND_ORIGIN: z.string().trim().default('http://localhost:5173'),
});

export type Env = z.infer<typeof envSchema>;
