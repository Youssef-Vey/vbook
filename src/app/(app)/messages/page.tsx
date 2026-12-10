"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { io, type Socket } from "socket.io-client";
import { Card } from "@/components/ui/card";
import { ConversationList } from "@/components/conversation-list";
import { MessageThread } from "@/components/message-thread";
import { SOCKET_EVENTS } from "@/lib/socket-events";
import type { ConversationListItem, MessageItem } from "@/lib/messaging";

/**
 * /messages — conversation list + chat window.
 *
 * Realtime: connects to the Socket.IO server (custom server,
 * `npx tsx socket-server.ts`) and listens for message:new, message:read,
 * typing:start/stop and user:online/offline. When the socket is
 * disconnected (plain `next dev`, Vercel, or the custom server is down),
 * the page polls the REST API every 5s instead — messages still arrive,
 * just with a delay. Sending always goes through REST, so it works with
 * or without a socket.
 */

type ConversationDetail = {
  members: { user: { id: string } }[];
};

function MessagesPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("conversationId");

  const [conversations, setConversations] = useState<ConversationListItem[]>([]);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [onlineIds, setOnlineIds] = useState<string[]>([]);
  const [typingNames, setTypingNames] = useState<string[]>([]);
  const [socketConnected, setSocketConnected] = useState(false);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedIdRef = useRef<string | null>(selectedId);
  selectedIdRef.current = selectedId;

  const refreshConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/conversations");
      if (!res.ok) return;
      const data: { conversations: ConversationListItem[] } = await res.json();
      setConversations(data.conversations ?? []);
    } finally {
      setLoadingConvs(false);
    }
  }, []);

  const refreshMessages = useCallback(async (conversationId: string) => {
    setLoadingMsgs(true);
    try {
      const res = await fetch(
        `/api/conversations/${conversationId}/messages?limit=50`
      );
      if (!res.ok) return;
      const data: { messages: MessageItem[] } = await res.json();
      setMessages(data.messages ?? []);
      // Viewing the thread marks it read (read receipts).
      await fetch(`/api/conversations/${conversationId}/messages`, {
        method: "PATCH",
      });
    } finally {
      setLoadingMsgs(false);
    }
  }, []);

  // Initial conversation list.
  useEffect(() => {
    void refreshConversations();
  }, [refreshConversations]);

  // Selected conversation: load its messages + resolve my own user id
  // (the member who isn't the other participant) for bubble alignment.
  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      setCurrentUserId("");
      return;
    }
    void refreshMessages(selectedId);
    void (async () => {
      const conv = conversations.find((c) => c.id === selectedId);
      if (!conv?.otherUser) return;
      try {
        const res = await fetch(`/api/conversations/${selectedId}`);
        if (!res.ok) return;
        const data: { conversation: ConversationDetail } = await res.json();
        const me = data.conversation.members.find(
          (m) => m.user.id !== conv.otherUser?.id
        );
        if (me) setCurrentUserId(me.user.id);
      } catch {
        // Non-critical: bubbles just won't align until a message arrives.
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // Socket connection (once). Falls back to polling when disconnected.
  useEffect(() => {
    const socket = io({
      path: "/socket.io",
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
      autoConnect: true,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setSocketConnected(true);
      const id = selectedIdRef.current;
      if (id) socket.emit(SOCKET_EVENTS.CONVERSATION_JOIN, { conversationId: id });
    });
    socket.on("disconnect", () => setSocketConnected(false));
    socket.on("connect_error", () => setSocketConnected(false));

    socket.on(SOCKET_EVENTS.MESSAGE_NEW, (msg: MessageItem) => {
      if (msg.conversationId === selectedIdRef.current) {
        setMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
        );
        void fetch(`/api/conversations/${msg.conversationId}/messages`, {
          method: "PATCH",
        });
      }
      void refreshConversations();
    });
    socket.on(
      SOCKET_EVENTS.MESSAGE_READ,
      (payload: { conversationId: string; readerId: string }) => {
        if (payload.conversationId !== selectedIdRef.current) return;
        // The reader just read the other party's messages: every message
        // NOT sent by the reader is now READ.
        setMessages((prev) =>
          prev.map((m) =>
            m.senderId !== payload.readerId
              ? { ...m, status: "READ" }
              : m
          )
        );
      }
    );
    socket.on(
      SOCKET_EVENTS.MESSAGE_DELETED,
      (payload: { conversationId: string; messageId: string }) => {
        if (payload.conversationId !== selectedIdRef.current) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === payload.messageId
              ? { ...m, content: null, imageUrl: null, deletedAt: new Date().toISOString() }
              : m
          )
        );
      }
    );
    socket.on(
      SOCKET_EVENTS.TYPING_START,
      (payload: { conversationId: string; userId: string }) => {
        if (payload.conversationId !== selectedIdRef.current) return;
        const conv = conversations.find((c) => c.id === payload.conversationId);
        const name =
          conv?.otherUser?.name ?? conv?.otherUser?.username ?? "Someone";
        setTypingNames((prev) => (prev.includes(name) ? prev : [...prev, name]));
      }
    );
    socket.on(
      SOCKET_EVENTS.TYPING_STOP,
      (payload: { conversationId: string; userId: string }) => {
        if (payload.conversationId !== selectedIdRef.current) return;
        const conv = conversations.find((c) => c.id === payload.conversationId);
        const name =
          conv?.otherUser?.name ?? conv?.otherUser?.username ?? "Someone";
        setTypingNames((prev) => prev.filter((n) => n !== name));
      }
    );
    socket.on(SOCKET_EVENTS.USER_ONLINE, (payload: { userId: string }) => {
      setOnlineIds((prev) =>
        prev.includes(payload.userId) ? prev : [...prev, payload.userId]
      );
    });
    socket.on(SOCKET_EVENTS.USER_OFFLINE, (payload: { userId: string }) => {
      setOnlineIds((prev) => prev.filter((id) => id !== payload.userId));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Join/leave the conversation room when the selection changes.
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !socketConnected) return;
    if (selectedId) {
      socket.emit(SOCKET_EVENTS.CONVERSATION_JOIN, { conversationId: selectedId });
    }
    return () => {
      if (selectedId) {
        socket.emit(SOCKET_EVENTS.CONVERSATION_LEAVE, {
          conversationId: selectedId,
        });
      }
    };
  }, [selectedId, socketConnected]);

  // Polling fallback: every 5s while the socket is disconnected.
  useEffect(() => {
    if (socketConnected) return;
    const timer = setInterval(() => {
      void refreshConversations();
      const id = selectedIdRef.current;
      if (id) void refreshMessages(id);
    }, 5000);
    return () => clearInterval(timer);
  }, [socketConnected, refreshConversations, refreshMessages]);

  function selectConversation(id: string) {
    setTypingNames([]);
    router.push(`/messages?conversationId=${encodeURIComponent(id)}`);
  }

  async function sendMessage(content: string, imageUrl?: string) {
    if (!selectedId) return;
    const socket = socketRef.current;
    const res = await fetch(`/api/conversations/${selectedId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, imageUrl }),
    });
    if (!res.ok) return;
    const data: { message: MessageItem } = await res.json();
    setMessages((prev) =>
      prev.some((m) => m.id === data.message.id)
        ? prev
        : [...prev, data.message]
    );
    socket?.emit(SOCKET_EVENTS.TYPING_STOP, { conversationId: selectedId });
    void refreshConversations();
  }

  function handleTyping() {
    const socket = socketRef.current;
    if (!socket || !socketConnected || !selectedId) return;
    socket.emit(SOCKET_EVENTS.TYPING_START, { conversationId: selectedId });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit(SOCKET_EVENTS.TYPING_STOP, { conversationId: selectedId });
    }, 2000);
  }

  async function deleteMessage(messageId: string) {
    const res = await fetch(`/api/messages/${messageId}`, {
      method: "DELETE",
    });
    if (!res.ok) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? { ...m, content: null, imageUrl: null, deletedAt: new Date().toISOString() }
          : m
      )
    );
  }

  async function reportMessage(messageId: string) {
    const reason = window.prompt("Why are you reporting this message?");
    if (!reason) return;
    await fetch(`/api/messages/${messageId}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
  }

  const selected = conversations.find((c) => c.id === selectedId) ?? null;

  return (
    <div className="grid h-[calc(100vh-7rem)] gap-4 md:grid-cols-[320px_1fr]">
      <Card className="overflow-hidden">
        <div className="border-b px-4 py-3">
          <h1 className="text-lg font-semibold">Messages</h1>
          <p className="text-xs text-muted-foreground">
            {socketConnected ? "● Live" : "○ Polling every 5s"}
          </p>
        </div>
        <div className="h-[calc(100%-3.5rem)] overflow-y-auto">
          <ConversationList
            conversations={conversations}
            selectedId={selectedId}
            onSelect={selectConversation}
            onlineUserIds={onlineIds}
            loading={loadingConvs}
          />
        </div>
      </Card>

      <Card className="flex flex-col overflow-hidden">
        {selected ? (
          <>
            <div className="border-b px-4 py-3">
              <h2 className="font-medium">
                {selected.otherUser?.name ?? selected.otherUser?.username ?? "Chat"}
              </h2>
              <p className="text-xs text-muted-foreground">
                {selected.otherUser &&
                onlineIds.includes(selected.otherUser.id)
                  ? "Online"
                  : "Offline"}
              </p>
            </div>
            <div
              className="min-h-0 flex-1"
              onKeyDown={handleTyping}
              onChange={handleTyping}
            >
              <MessageThread
                messages={messages}
                currentUserId={currentUserId}
                typingUserNames={typingNames}
                socketConnected={socketConnected}
                onSend={sendMessage}
                onDelete={deleteMessage}
                onReport={reportMessage}
                loading={loadingMsgs}
              />
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-muted-foreground">
            Select a conversation to start chatting.
          </div>
        )}
      </Card>
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<p className="p-4 text-sm">Loading messages…</p>}>
      <MessagesPageInner />
    </Suspense>
  );
}
