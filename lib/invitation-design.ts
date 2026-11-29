import { z } from "zod";

export const INVITATION_TEMPLATES = ["classic", "celebration", "garden"] as const;
export const INVITATION_BLOCKS = ["message", "schedule", "venue"] as const;

export const invitationDesignSchema = z.object({
  template: z.enum(INVITATION_TEMPLATES),
  accent: z.enum(INVITATION_TEMPLATES).optional(),
  subtitle: z.string().trim().max(120),
  message: z.string().trim().max(1200),
  blocks: z.array(z.enum(INVITATION_BLOCKS)).min(1).max(3).refine(
    (items) => new Set(items).size === items.length, { message: "Cada bloco pode aparecer uma vez." },
  ),
}).strict();

export type InvitationDesign = z.infer<typeof invitationDesignSchema>;
export const DEFAULT_INVITATION_DESIGN: InvitationDesign = {
  template: "classic", subtitle: "", message: "", blocks: ["message", "schedule", "venue"],
};

export function invitationDesignForClient(value: unknown): InvitationDesign | null {
  const parsed = invitationDesignSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
