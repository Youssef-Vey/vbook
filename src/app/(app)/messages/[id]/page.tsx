import { redirect } from "next/navigation";

/**
 * /messages/[id] is a convenience URL — the list page at /messages owns
 * the chat UI, so this route just redirects there with the conversation
 * pre-selected. Keeps one chat implementation instead of two.
 */
export default async function MessageConversationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/messages?conversationId=${encodeURIComponent(id)}`);
}
