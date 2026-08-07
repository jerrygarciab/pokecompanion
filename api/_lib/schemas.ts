/**
 * Shared Zod schemas for request validation.
 * Includes: signInSchema, teamSchema, pokemonBuildSchema,
 * chatMessageSchema, battleEventSchema.
 */
import { z } from 'zod';

// Auth schemas
export const signInSchema = z.object({
  email: z.string().email().max(254),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/, 'Must contain uppercase')
    .regex(/[a-z]/, 'Must contain lowercase')
    .regex(/\d/, 'Must contain digit'),
});

// Team schemas
export const pokemonBuildSchema = z.object({
  pokemonId: z.number().int().positive().max(1025),
  name: z.string().min(1).max(30),
  moves: z.array(z.string().min(1).max(30)).max(4),
  item: z.string().max(50),
  ability: z.string().max(50),
  evs: z
    .object({
      hp: z.number().int().min(0).max(252),
      atk: z.number().int().min(0).max(252),
      def: z.number().int().min(0).max(252),
      spa: z.number().int().min(0).max(252),
      spd: z.number().int().min(0).max(252),
      spe: z.number().int().min(0).max(252),
    })
    .refine(
      (evs) => Object.values(evs).reduce((a, b) => a + b, 0) <= 510,
      'Total EVs must not exceed 510',
    ),
  nature: z.string().min(1).max(20),
});

export const teamSchema = z.object({
  name: z.string().min(1).max(50),
  format: z.enum(['vgc', 'smogon_ou', 'battle_stadium', 'casual']),
  pokemon: z.array(pokemonBuildSchema).min(1).max(6),
});

// AI chat message schema
export const chatMessageSchema = z.object({
  message: z.string().min(1).max(2000),
  conversationId: z.string().uuid().optional(),
});

// Battle event schema
export const battleEventSchema = z.object({
  message: z.string().min(1).max(500),
  sessionId: z.string().uuid(),
});
