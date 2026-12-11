"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, MessageCircle, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/use-toast";
import { useLocale } from "@/components/locale-provider";

export type PendingFriendRequest = {
  id: string;
  senderId: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED";
};

export type ProfileFriendshipState =
  | "own"
  | "friends"
  | "pending-sent"
  | "pending-received"
  | "none";

/**
 * Which action set a profile page shows. Pure so it is unit-testable:
 * only a PENDING request counts — a rejected/cancelled one means the
 * viewer may send a fresh request (the API revives it).
 */
export function profileFriendshipState(args: {
  viewerId: string | null;
  profileUserId: string;
  isFriend: boolean;
  pendingRequest: PendingFriendRequest | null;
}): ProfileFriendshipState {
  if (!args.viewerId || args.viewerId === args.profileUserId) return "own";
  if (args.isFriend) return "friends";
  if (args.pendingRequest?.status === "PENDING") {
    return args.pendingRequest.senderId === args.viewerId
      ? "pending-sent"
      : "pending-received";
  }
  return "none";
}

/**
 * Facebook-style actions on someone else's profile.
 * - Not friends: "Add Friend" + "Message".
 * - Request sent by me: "Request sent" + "Cancel request".
 * - Request received from them: "Accept" + "Decline".
 * - Friends: "Friends" (menu: Unfriend) + "Message".
 * "Message" opens (or creates) the 1:1 conversation and lands in the chat.
 * Own profile renders nothing — ProfileCard shows "Edit profile" there.
 */
export function ProfileActions({
  viewerId,
  profileUserId,
  isFriend,
  pendingRequest,
}: {
  viewerId: string;
  profileUserId: string;
  isFriend: boolean;
  pendingRequest: PendingFriendRequest | null;
}) {
  const router = useRouter();
  const { t } = useLocale();
  const { toast } = useToast();
  const [state, setState] = useState<ProfileFriendshipState>(() =>
    profileFriendshipState({ viewerId, profileUserId, isFriend, pendingRequest }),
  );
  const [requestId, setRequestId] = useState<string | null>(
    pendingRequest?.status === "PENDING" ? pendingRequest.id : null,
  );
  const [busy, setBusy] = useState(false);

  async function postJson(url: string, body: unknown) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      request?: { id: string };
      conversation?: { id: string };
    };
    if (!res.ok) throw new Error(data.error ?? t("profile.requestFailed"));
    return data;
  }

  function fail(title: string, e: unknown) {
    toast({
      title,
      description: e instanceof Error ? e.message : undefined,
      variant: "destructive",
    });
  }

  async function sendRequest() {
    setBusy(true);
    try {
      const data = await postJson("/api/friends/request", {
        receiverId: profileUserId,
      });
      setRequestId(data.request?.id ?? null);
      setState("pending-sent");
      router.refresh();
    } catch (e) {
      fail(t("profile.couldNotSendRequest"), e);
    } finally {
      setBusy(false);
    }
  }

  async function actOnRequest(action: "ACCEPT" | "REJECT" | "CANCEL") {
    if (!requestId) return;
    setBusy(true);
    try {
      await postJson(`/api/friends/request/${requestId}`, { action });
      setState(action === "ACCEPT" ? "friends" : "none");
      if (action !== "ACCEPT") setRequestId(null);
      router.refresh();
    } catch (e) {
      fail(t("common.somethingWrong"), e);
    } finally {
      setBusy(false);
    }
  }

  async function unfriend() {
    setBusy(true);
    try {
      const res = await fetch(`/api/friends/${profileUserId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(t("profile.couldNotRemoveFriend"));
      setState("none");
      router.refresh();
    } catch (e) {
      fail(t("profile.couldNotRemoveFriend"), e);
    } finally {
      setBusy(false);
    }
  }

  async function message() {
    setBusy(true);
    try {
      const data = await postJson("/api/conversations", {
        recipientId: profileUserId,
      });
      const id = data.conversation?.id;
      if (!id) throw new Error(t("profile.couldNotOpenConversation"));
      router.push(`/messages?conversationId=${encodeURIComponent(id)}`);
    } catch (e) {
      fail(t("profile.couldNotOpenConversation"), e);
    } finally {
      setBusy(false);
    }
  }

  if (state === "own") return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {state === "friends" && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary" size="sm" className="rounded-full" disabled={busy}>
              <Check /> {t("common.friends")} <ChevronDown className="size-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => {
                if (window.confirm(t("profile.removeFriendConfirm"))) void unfriend();
              }}
            >
              {t("profile.unfriend")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {state === "pending-sent" && (
        <>
          <Button variant="secondary" size="sm" className="rounded-full" disabled>
            <Check /> {t("profile.requestSent")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => void actOnRequest("CANCEL")}
            disabled={busy}
          >
            {t("profile.cancelRequest")}
          </Button>
        </>
      )}
      {state === "pending-received" && (
        <>
          <Button
            size="sm"
            className="rounded-full"
            onClick={() => void actOnRequest("ACCEPT")}
            disabled={busy}
          >
            <Check /> {t("profile.accept")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => void actOnRequest("REJECT")}
            disabled={busy}
          >
            <X /> {t("profile.decline")}
          </Button>
        </>
      )}
      {state === "none" && (
        <Button size="sm" className="rounded-full" onClick={() => void sendRequest()} disabled={busy}>
          <UserPlus /> {t("profile.addFriend")}
        </Button>
      )}
      <Button
        variant="outline"
        size="sm"
        className="rounded-full"
        onClick={() => void message()}
        disabled={busy}
      >
        <MessageCircle /> {t("profile.message")}
      </Button>
    </div>
  );
}
