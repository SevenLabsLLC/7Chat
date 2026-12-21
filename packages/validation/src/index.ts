import { permissionNames, type PermissionName } from "@7chat/permissions";
import { z } from "zod";

export const usernameSchema = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters")
  .max(32, "Username must be at most 32 characters")
  .regex(
    /^[a-zA-Z][a-zA-Z0-9_]*$/,
    "Username must start with a letter and use only letters, numbers, and underscores",
  )
  .transform((value) => value.toLowerCase());

export const emailSchema = z
  .string()
  .trim()
  .min(3)
  .max(254)
  .email("Enter a valid email address")
  .transform((value) => value.toLowerCase());

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password must be at most 128 characters")
  .refine((value) => /[a-zA-Z]/.test(value) && /[0-9]/.test(value), {
    message: "Password must include a letter and a number",
  });

export const displayNameSchema = z.string().trim().min(1).max(64);

export const registerSchema = z.object({
  email: emailSchema,
  username: usernameSchema,
  password: passwordSchema,
  displayName: displayNameSchema.optional(),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Email or username is required").max(254),
  password: z.string().min(1, "Password is required").max(128),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

const opaqueTokenSchema = z.string().trim().min(20).max(256);

export const passwordResetRequestSchema = z.object({
  email: emailSchema,
});

export const passwordResetConfirmSchema = z.object({
  token: opaqueTokenSchema,
  password: passwordSchema,
});

export const emailVerificationConfirmSchema = z.object({
  token: opaqueTokenSchema,
});

export type PasswordResetRequestInput = z.infer<typeof passwordResetRequestSchema>;
export type PasswordResetConfirmInput = z.infer<typeof passwordResetConfirmSchema>;
export type EmailVerificationConfirmInput = z.infer<typeof emailVerificationConfirmSchema>;

export const permissionNameSchema = z.enum(permissionNames as [PermissionName, ...PermissionName[]]);

export const presencePreferenceSchema = z.enum(["online", "idle", "dnd", "offline"]);

export const httpUrlSchema = z
  .string()
  .trim()
  .max(500)
  .url("Enter an http(s) URL")
  .refine((value) => /^https?:\/\//i.test(value), "Enter an http(s) URL");

export const optionalHttpUrlSchema = httpUrlSchema.nullable().optional();

export const accentColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a color like #c4a35a");

export const updateProfileSchema = z
  .object({
    displayName: displayNameSchema.optional(),
    bio: z.string().trim().max(280).optional(),
    status: presencePreferenceSchema.optional(),
    customStatus: z.string().trim().max(80).nullable().optional(),
    pronouns: z.string().trim().max(40).nullable().optional(),
    accentColor: accentColorSchema.optional(),
    avatarUrl: optionalHttpUrlSchema,
    bannerUrl: optionalHttpUrlSchema,
  })
  .refine((value) => Object.keys(value).length > 0, { message: "No profile fields to update" });

export const usernameParamSchema = z.object({
  username: usernameSchema,
});

export const idParamSchema = z.object({
  id: z.string().min(1).max(40),
});

export const friendRequestSchema = z.object({
  username: usernameSchema,
});

export const createCommunitySchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(400).optional(),
  visibility: z.enum(["public", "private"]).optional(),
  iconUrl: optionalHttpUrlSchema,
  bannerUrl: optionalHttpUrlSchema,
});

export const updateCommunitySchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(400).optional(),
    visibility: z.enum(["public", "private"]).optional(),
    iconUrl: optionalHttpUrlSchema,
    bannerUrl: optionalHttpUrlSchema,
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: "No community fields to update",
  });

export const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export const createChannelSchema = z.object({
  name: z.string().trim().min(1).max(80),
  topic: z.string().trim().max(200).optional(),
  categoryId: z.string().min(1).max(40).nullable().optional(),
  private: z.boolean().optional(),
  type: z.enum(["text", "forum", "voice"]).optional(),
});

export const updateChannelSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    topic: z.string().trim().max(200).optional(),
    categoryId: z.string().min(1).max(40).nullable().optional(),
    private: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: "No channel fields to update",
  });

export const createInviteSchema = z.object({
  maxUses: z.number().int().min(1).max(1000).nullable().optional(),
  expiresInSeconds: z.number().int().min(60).max(60 * 60 * 24 * 30).nullable().optional(),
});

export const roleBodySchema = z.object({
  name: z.string().trim().min(1).max(40),
  color: accentColorSchema.nullable().optional(),
  allow: z.array(permissionNameSchema).default([]),
  deny: z.array(permissionNameSchema).default([]),
});

export const updateRoleSchema = z
  .object({
    name: z.string().trim().min(1).max(40).optional(),
    color: accentColorSchema.nullable().optional(),
    allow: z.array(permissionNameSchema).optional(),
    deny: z.array(permissionNameSchema).optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: "No role fields to update",
  });

export const assignRolesSchema = z.object({
  roleIds: z.array(z.string().min(1).max(40)).max(50),
});

export const channelOverrideSchema = z.object({
  targetType: z.enum(["role", "member"]),
  targetId: z.string().min(1).max(40),
  allow: z.array(permissionNameSchema).default([]),
  deny: z.array(permissionNameSchema).default([]),
});

export const replaceOverridesSchema = z.object({
  overrides: z.array(channelOverrideSchema).max(100),
});

export const messageContentSchema = z.string().trim().min(1, "Message is empty").max(4000);

export const createMessageSchema = z
  .object({
    content: z.string().trim().max(4000).optional(),
    replyToId: z.string().min(1).max(40).nullable().optional(),
    attachmentIds: z.array(z.string().min(1).max(40)).max(4).optional(),
  })
  .refine((value) => (value.content ?? "").length > 0 || (value.attachmentIds?.length ?? 0) > 0, {
    message: "Write a message or attach a file",
  });

export const emojiSchema = z
  .string()
  .trim()
  .min(1, "Choose an emoji")
  .max(32)
  .refine(
    (value) => !/[A-Za-z0-9\s<>]/.test(value) && /\p{Extended_Pictographic}/u.test(value),
    "Use one emoji",
  );

export const reactionSchema = z.object({
  emoji: emojiSchema,
});

export const createThreadSchema = z.object({
  content: messageContentSchema,
});

export const muteSchema = z.object({
  muted: z.boolean(),
});

export const createPollSchema = z.object({
  question: messageContentSchema,
  options: z.array(z.string().trim().min(1).max(80)).min(2).max(8),
});

export const castVoteSchema = z.object({
  optionId: z.string().min(1).max(40),
});

export const bookmarkSchema = z.object({
  messageId: z.string().min(1).max(40),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  scope: z.preprocess(
    (value) => (value === "" || value === undefined ? undefined : value),
    z.enum(["community", "dm"]).optional(),
  ),
  communityId: z.preprocess(
    (value) => (value === "" || value === undefined ? undefined : value),
    z.string().min(1).max(40).optional(),
  ),
  limit: z.preprocess(
    (value) => (value === undefined || value === "" ? 20 : value),
    z.coerce.number().int().min(1).max(25),
  ),
});

export const createForumPostSchema = z.object({
  title: z.string().trim().min(1).max(120),
  content: messageContentSchema,
});

export const createForumReplySchema = z.object({
  content: messageContentSchema,
});

export const notificationPreferenceSchema = z
  .object({
    quietHoursStart: z.number().int().min(0).max(24 * 60).nullable().optional(),
    quietHoursEnd: z.number().int().min(0).max(24 * 60).nullable().optional(),
    quietHoursZone: z.string().trim().min(1).max(64).nullable().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: "No preference fields to update",
  });

export const editMessageSchema = z.object({
  content: messageContentSchema,
});

export const messageQuerySchema = z
  .object({
    cursor: z.preprocess(
      (value) => (value === "" || value === undefined ? undefined : value),
      z.string().min(1).max(40).optional(),
    ),
    around: z.preprocess(
      (value) => (value === "" || value === undefined ? undefined : value),
      z.string().min(1).max(40).optional(),
    ),
    newer: z.preprocess(
      (value) => (value === "" || value === undefined ? undefined : value),
      z.string().min(1).max(40).optional(),
    ),
    limit: z.preprocess(
      (value) => (value === undefined || value === "" ? 50 : value),
      z.coerce.number().int().min(1).max(100),
    ),
  })
  .refine((value) => [value.cursor, value.around, value.newer].filter(Boolean).length <= 1, {
    message: "Use only one of cursor, around, or newer",
  });

export const markReadSchema = z.object({
  messageId: z.string().min(1).max(40).optional(),
});

export const markUnreadSchema = z.object({
  messageId: z.string().min(1).max(40).optional(),
});

export const createDmSchema = z.object({
  kind: z.literal("dm"),
  username: usernameSchema,
});

export const createGroupSchema = z.object({
  kind: z.literal("group"),
  usernames: z.array(usernameSchema).min(2).max(9),
  name: z.string().trim().min(1).max(80).optional(),
});

export const createConversationSchema = z.discriminatedUnion("kind", [createDmSchema, createGroupSchema]);

export const socketConversationSchema = z.object({
  conversationId: z.string().min(1).max(40),
});

export const socketCommunitySchema = z.object({
  communityId: z.string().min(1).max(40),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type CreateCommunityInput = z.infer<typeof createCommunitySchema>;
export type UpdateCommunityInput = z.infer<typeof updateCommunitySchema>;
export type CreateChannelInput = z.infer<typeof createChannelSchema>;
export type UpdateChannelInput = z.infer<typeof updateChannelSchema>;
export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export type RoleBodyInput = z.infer<typeof roleBodySchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
export type AssignRolesInput = z.infer<typeof assignRolesSchema>;
export type ReplaceOverridesInput = z.infer<typeof replaceOverridesSchema>;
export type CreateMessageInput = z.infer<typeof createMessageSchema>;
export type EditMessageInput = z.infer<typeof editMessageSchema>;
export type ReactionInput = z.infer<typeof reactionSchema>;
export type CreateThreadInput = z.infer<typeof createThreadSchema>;
export type MuteInput = z.infer<typeof muteSchema>;
export type CreatePollInput = z.infer<typeof createPollSchema>;
export type CastVoteInput = z.infer<typeof castVoteSchema>;
export type BookmarkInput = z.infer<typeof bookmarkSchema>;
export type SearchQuery = z.infer<typeof searchQuerySchema>;
export type CreateForumPostInput = z.infer<typeof createForumPostSchema>;
export type CreateForumReplyInput = z.infer<typeof createForumReplySchema>;
export type NotificationPreferenceInput = z.infer<typeof notificationPreferenceSchema>;
export type MessageQuery = z.infer<typeof messageQuerySchema>;
export type MarkReadInput = z.infer<typeof markReadSchema>;
export type MarkUnreadInput = z.infer<typeof markUnreadSchema>;
export type CreateConversationInput = z.infer<typeof createConversationSchema>;

export const voiceStateSchema = z
  .object({
    microphone: z.boolean().optional(),
    deafened: z.boolean().optional(),
    camera: z.boolean().optional(),
    screen: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: "No voice state to update",
  });

export const channelIdParamSchema = z.object({
  channelId: z.string().min(1).max(40),
});

export type VoiceStateInput = z.infer<typeof voiceStateSchema>;

const reasonSchema = z.string().trim().min(1).max(500);

export const warnMemberSchema = z.object({
  userId: z.string().min(1).max(40),
  reason: reasonSchema,
});

export const timeoutMemberSchema = z.object({
  userId: z.string().min(1).max(40),
  until: z.string().datetime(),
  reason: reasonSchema,
});

export const kickMemberSchema = z.object({
  userId: z.string().min(1).max(40),
  reason: reasonSchema,
});

export const banMemberSchema = z.object({
  userId: z.string().min(1).max(40),
  reason: reasonSchema,
});

export const unbanMemberSchema = z.object({
  userId: z.string().min(1).max(40),
  reason: z.string().trim().min(1).max(500).optional(),
});

export const appealBodySchema = z.object({
  body: z.string().trim().min(1).max(1000),
});

export const slowModeSchema = z.object({
  seconds: z.number().int().min(0).max(21600),
});

export const keywordSchema = z.object({
  phrase: z.string().trim().min(2).max(40),
});

export const createReportSchema = z.discriminatedUnion("targetType", [
  z.object({
    targetType: z.literal("message"),
    messageId: z.string().min(1).max(40),
    reason: reasonSchema,
  }),
  z.object({
    targetType: z.literal("user"),
    userId: z.string().min(1).max(40),
    communityId: z.string().min(1).max(40).optional(),
    reason: reasonSchema,
  }),
]);

export type WarnMemberInput = z.infer<typeof warnMemberSchema>;
export type TimeoutMemberInput = z.infer<typeof timeoutMemberSchema>;
export type KickMemberInput = z.infer<typeof kickMemberSchema>;
export type BanMemberInput = z.infer<typeof banMemberSchema>;
export type UnbanMemberInput = z.infer<typeof unbanMemberSchema>;
export type AppealBodyInput = z.infer<typeof appealBodySchema>;
export type SlowModeInput = z.infer<typeof slowModeSchema>;
export type KeywordInput = z.infer<typeof keywordSchema>;
export type CreateReportInput = z.infer<typeof createReportSchema>;

export const botNameSchema = z.string().trim().min(1).max(64);

export const createBotSchema = z.object({
  name: botNameSchema,
  username: usernameSchema,
  description: z.string().trim().max(280).optional(),
});

export const updateBotSchema = z
  .object({
    name: botNameSchema.optional(),
    description: z.string().trim().max(280).optional(),
  })
  .refine((value) => value.name !== undefined || value.description !== undefined, {
    message: "No bot fields to update",
  });

export const createBotTokenSchema = z.object({
  label: z.string().trim().min(1).max(32).optional(),
});

export const commandNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, underscores, or hyphens")
  .transform((value) => value.toLowerCase());

export const createCommandSchema = z.object({
  name: commandNameSchema,
  description: z.string().trim().min(1).max(100),
});

export const installBotSchema = z.object({
  botId: z.string().min(1).max(40),
});

export const createWebhookSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export const webhookMessageSchema = z.object({
  content: z.string().trim().min(1).max(4000),
  displayName: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .refine((value) => !/[\r\n]/.test(value), "Keep the display name on one line")
    .optional(),
});

export const invokeCommandSchema = z.object({
  name: commandNameSchema,
  argument: z.string().trim().max(500).optional(),
  botId: z.string().min(1).max(40).optional(),
});

export const respondInteractionSchema = z.object({
  content: z.string().trim().min(1).max(4000),
});

export type CreateBotInput = z.infer<typeof createBotSchema>;
export type UpdateBotInput = z.infer<typeof updateBotSchema>;
export type CreateBotTokenInput = z.infer<typeof createBotTokenSchema>;
export type CreateCommandInput = z.infer<typeof createCommandSchema>;
export type InstallBotInput = z.infer<typeof installBotSchema>;
export type CreateWebhookInput = z.infer<typeof createWebhookSchema>;
export type WebhookMessageInput = z.infer<typeof webhookMessageSchema>;
export type InvokeCommandInput = z.infer<typeof invokeCommandSchema>;
export type RespondInteractionInput = z.infer<typeof respondInteractionSchema>;
