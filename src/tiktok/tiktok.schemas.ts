import { z } from 'zod';

export const connectTikTokSchema = z.object({
  username: z.string().trim().min(1).max(64).optional(),
});

export type ConnectTikTok = z.infer<typeof connectTikTokSchema>;
