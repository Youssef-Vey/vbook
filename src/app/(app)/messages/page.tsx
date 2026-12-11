"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { io, type Socket } from "socket.io-client";
import { ArrowLeft } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ConversationList } from "@/components/conversation-list";
import { MessageThread } from "@/components/message-thread";
import { SOCKET_EVENTS } from "@/lib/socket-events";
import { cn } from "@/lib/utils";
import { initials, type PublicUser } from "@/components/feed-types";
import type { ConversationListItem, MessageItem } from "@/lib/messaging";
import { useLocale } from "@/components/locale-provider";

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

function MessagesPageInner() {
  const { t } = useLocale();
  // The socket effect below runs once; keep the translator in a ref so
  // its fallback strings follow locale switches.
  const tRef = useRef(t);
  tRef.current = t;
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
  const [myId, setMyId] = useState("");
  const [newQuery, setNewQuery] = useState("");
  const [newResults, setNewResults] = useState<PublicUser[]>([]);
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

  // Background polls must be silent: only the initial load of a
  // conversation shows "Loading messages…". A poll that flashed the
  // loading state every 5s made the whole thread visibly refresh.
  const refreshMessages = useCallback(
    async (conversationId: string, opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoadingMsgs(true);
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
        if (!opts?.silent) setLoadingMsgs(false);
      }
    },
    []
  );

  // Initial conversation list + my own id (to hide myself from new-message search).
  useEffect(() => {
    void refreshConversations();
    void fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { user?: { id?: string } } | null) => {
        if (d?.user?.id) {
          setMyId(d.user.id);
          // Same id drives bubble alignment in MessageThread (own messages
          // right + blue, theirs left + grey). It used to be derived from
          // the conversation members, which raced the conversation list
          // loading and left every bubble on the left.
          setCurrentUserId(d.user.id);
        }
      })
      .catch(() => undefined);
  }, [refreshConversations]);

  // "New message" search: find people to start a conversation with.
  useEffect(() => {
    if (!newQuery.trim()) {
      setNewResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/users?q=${encodeURIComponent(newQuery.trim())}&limit=8`,
        );
        const data = (await res.json()) as { users: PublicUser[] };
        setNewResults((data.users ?? []).filter((u) => u.id !== myId));
      } catch {
        setNewResults([]);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [newQuery, myId]);

  async function startConversation(user: PublicUser) {
    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientId: user.id }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { conversation: { id: string } };
      setNewQuery("");
      setNewResults([]);
      await refreshConversations();
      selectConversation(data.conversation.id);
    } catch {
      // Leave the list as-is; the user can retry.
    }
  }

  // Selected conversation: load its messages.
  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    void refreshMessages(selectedId);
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
          conv?.otherUser?.name ?? conv?.otherUser?.username ?? tRef.current("messages.someone");
        setTypingNames((prev) => (prev.includes(name) ? prev : [...prev, name]));
      }
    );
    socket.on(
      SOCKET_EVENTS.TYPING_STOP,
      (payload: { conversationId: string; userId: string }) => {
        if (payload.conversationId !== selectedIdRef.current) return;
        const conv = conversations.find((c) => c.id === payload.conversationId);
        const name =
          conv?.otherUser?.name ?? conv?.otherUser?.username ?? tRef.current("messages.someone");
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
  // The message poll is silent — it swaps the list in place with no
  // loading flash and no scroll jump.
  useEffect(() => {
    if (socketConnected) return;
    const timer = setInterval(() => {
      void refreshConversations();
      const id = selectedIdRef.current;
      if (id) void refreshMessages(id, { silent: true });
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
    const reason = window.prompt(t("messages.reportPrompt"));
    if (!reason) return;
    await fetch(`/api/messages/${messageId}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
  }

  const selected = conversations.find((c) => c.id === selectedId) ?? null;

  // Online ids = socket presence (when connected) UNION polling-based
  // presence from the conversation list (isOnline from lastSeenAt).
  // The socket alone left everyone "Offline" on Vercel, where it never
  // connects; the polling signal works with it disconnected.
  const effectiveOnlineIds = [
    ...new Set([
      ...onlineIds,
      ...conversations
        .filter((c) => c.isOnline && c.otherUser)
        .map((c) => c.otherUser!.id),
    ]),
  ];

  // Mobile shows ONE pane at a time (list OR thread) — stacking both in
  // a single-column grid pushed the chat below the fold and overflowed
  // the viewport height. Desktop keeps both side by side.
  return (
    <div className="grid h-[calc(100dvh-10.75rem)] gap-4 md:h-[calc(100dvh-8rem)] md:grid-cols-[320px_minmax(0,1fr)]">
      <Card
        className={cn(
          "flex flex-col overflow-hidden",
          selectedId ? "hidden md:flex" : "flex",
        )}
      >
        <div className="shrink-0 border-b border-border/60 px-5 py-4">
          <h1 className="text-xl font-extrabold tracking-tight">{t("common.messages")}</h1>
          {socketConnected && (
            <p className="text-xs text-muted-foreground">{t("messages.live")}</p>
          )}
        </div>
        <div className="shrink-0 border-b border-border/60 px-3 py-3">
          <Input
            placeholder={t("messages.newMessagePlaceholder")}
            value={newQuery}
            onChange={(e) => setNewQuery(e.target.value)}
          />
          {newResults.length > 0 && (
            <ul className="mt-2 space-y-1">
              {newResults.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center gap-2.5 rounded-2xl px-2.5 py-1.5 text-start transition-colors hover:bg-accent"
                    onClick={() => void startConversation(u)}
                  >
                    <Avatar className="h-9 w-9 ring-2 ring-primary/15">
                      <AvatarImage src={u.avatarUrl ?? undefined} />
                      <AvatarFallback>{initials(u)}</AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {u.name ?? u.username}
                    </span>
                    <span dir="ltr" className="truncate text-xs text-muted-foreground">
                      @{u.username}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <ConversationList
            conversations={conversations}
            selectedId={selectedId}
            onSelect={selectConversation}
            onlineUserIds={effectiveOnlineIds}
            loading={loadingConvs}
          />
        </div>
      </Card>

      <Card
        className={cn(
          "flex flex-col overflow-hidden",
          selectedId ? "flex" : "hidden md:flex",
        )}
      >
        {selected ? (
          <>
            <div className="flex items-center gap-3 border-b border-border/60 px-3 py-3 sm:px-5">
              <button
                type="button"
                aria-label={t("messages.backToConversations")}
                onClick={() => router.push("/messages")}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted/70 transition-colors hover:bg-accent md:hidden"
              >
                <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
              </button>
              {selected.otherUser && (
                <span className="relative shrink-0">
                  <Avatar className="h-11 w-11 ring-2 ring-primary/20">
                    <AvatarImage
                      src={selected.otherUser.avatarUrl ?? undefined}
                      alt={selected.otherUser.name ?? selected.otherUser.username}
                    />
                    <AvatarFallback>
                      {(selected.otherUser.name?.trim() ||
                        selected.otherUser.username)
                        .split(/\s+/)
                        .map((w) => w[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  {effectiveOnlineIds.includes(selected.otherUser.id) && (
                    <span
                      className="absolute bottom-0 end-0 h-3.5 w-3.5 rounded-full border-2 border-card bg-emerald-500"
                      title={t("common.online")}
                    />
                  )}
                </span>
              )}
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold">
                  {selected.otherUser?.name ?? selected.otherUser?.username ?? t("messages.chat")}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {selected.otherUser &&
                  effectiveOnlineIds.includes(selected.otherUser.id)
                    ? t("common.online")
                    : t("common.offline")}
                </p>
              </div>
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
            {t("messages.selectConversation")}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function MessagesPage() {
  const { t } = useLocale();
  return (
    <Suspense
      fallback={<p className="p-4 text-sm">{t("messages.loadingMessages")}</p>}
    >
      <MessagesPageInner />
    </Suspense>
  );
}
