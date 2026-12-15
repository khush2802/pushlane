import { z } from "zod";

export const configSchema = z.object({
  repo: z
    .string()
    .regex(/^[\w.-]+\/[\w.-]+$/, 'Repo must look like "owner/name"'),
  publicUrl: z
    .string()
    .regex(
      /^https?:\/\/[^\s/]+$/,
      'Public URL must look like "https://example.com" or "http://1.2.3.4:3000" (no path, no trailing slash)',
    ),
  port: z.number().int().min(1).max(65535),
  route: z.string().startsWith("/", 'Route must start with "/"'),
  branch: z.string().min(1).default("main"),
  preset: z.enum(["node", "python", "go", "docker"]),
  alerts: z.enum(["none", "discord", "email", "both"]).default("none"),
});

export const secretsSchema = z.object({
  githubToken: z.string().min(1).optional(),
  webhookSecret: z
    .string()
    .min(32, "Webhook secret must be at least 32 characters")
    .optional(),
});
