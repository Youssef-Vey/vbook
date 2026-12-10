import { z } from "zod";

export const sendFriendRequestSchema = z.object({
  receiverId: z.string().cuid("receiverId must be a valid user id"),
});
export type SendFriendRequestInput = z.infer<typeof sendFriendRequestSchema>;

export const friendRequestActionSchema = z.object({
  action: z.enum(["ACCEPT", "REJECT", "CANCEL"]),
});
export type FriendRequestActionInput = z.infer<typeof friendRequestActionSchema>;
