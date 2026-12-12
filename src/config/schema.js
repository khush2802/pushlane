import { z } from "zod";

export const configSchema = z.object({
  repo: z
    .string()
    .regex(/^[\w.-]+\/[\w.-]+$/, 'Repo must look like "owner/name"'),
  host: z.string().min(1, "Server host is required"),
  port: z.number().int().min(1).max(65535),
  route: z.string().startsWith("/", 'Route must start with "/"'),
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


