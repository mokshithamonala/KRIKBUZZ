import { createFileRoute } from "@tanstack/react-router";
import {
  Ban,
  Flag,
  Flame,
  Hand,
  Heart,
  MessageSquare,
  Reply,
  Send,
  ShieldCheck,
  Users,
  VolumeX,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { DemoBadge, Reveal, SectionHeading } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { chatRooms } from "@/data/platform-data";
import { ApiError, communityApi, hackathonApi, isBackendConfigured } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types/cricket";

export const Route = createFileRoute("/community")({
  component: CommunityPage,
});

const REPORT_REASONS = [
  "Spam / repeated message",
  "Harassment / abusive tone",
  "Off-topic promotion",
  "Spoiler without warning",
] as const;

const PAGE_SIZE = 10;

function CommunityPage() {
  const {
    user,
    chatMessages,
    postChatMessage,
    reactChatMessage,
    reportChatMessage,
    mutedUserIds,
    blockedUserIds,
    toggleMuteUser,
    toggleBlockUser,
  } = useKrikbuzz();

  const [activeRoomId, setActiveRoomId] = useState(chatRooms[0]?.id ?? "match-m1");
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage["replyTo"] | null>(null);
  const [reportTarget, setReportTarget] = useState<ChatMessage | null>(null);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const activeRoom = chatRooms.find((r) => r.id === activeRoomId) ?? chatRooms[0]!;

  const roomMessages = useMemo(
    () =>
      chatMessages
        .filter((m) => m.roomId === activeRoomId && !blockedUserIds.includes(m.authorId))
        .slice(-visibleLimit),
    [activeRoomId, blockedUserIds, chatMessages, visibleLimit],
  );

  const totalRoomCount = useMemo(
    () =>
      chatMessages.filter((m) => m.roomId === activeRoomId && !blockedUserIds.includes(m.authorId))
        .length,
    [activeRoomId, blockedUserIds, chatMessages],
  );

  const backendReady = isBackendConfigured();

  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (backendReady) {
      try {
        await hackathonApi.sendChat("demo", trimmed);
        const res = postChatMessage(activeRoomId, trimmed, replyTo ?? undefined);
        if (res.ok) {
          setDraft("");
          setReplyTo(null);
        }
        toast.success("Message sent to live match room");
        return;
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.status === 422) {
            toast.error(`Moderation blocked: ${err.message}`);
            return;
          }
          if (err.status === 429) {
            toast.error("Rate limit reached (max 5 messages per 10s). Please wait.");
            return;
          }
          if (err.status === 401) {
            toast.error("Sign in first to post in live moderated chat.");
            return;
          }
        }
      }
    }
    const res = postChatMessage(activeRoomId, draft, replyTo ?? undefined);
    if (!res.ok) {
      toast.error(res.reason ?? "Could not send message");
      return;
    }
    setDraft("");
    setReplyTo(null);
    toast.success("Message posted to demo room");
  };

  const confirmReport = async () => {
    if (!reportTarget) return;
    if (backendReady) {
      try {
        await communityApi.report(reportTarget.id, reportReason);
      } catch {
        // Fallback to local moderation queue when UUID/auth not active
      }
    }
    reportChatMessage(reportTarget.id, reportReason);
    toast.success("Report queued in Admin Moderation");
    setReportTarget(null);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="Community rooms"
        title="Fan Chat"
        text="Switch between match, team, player, and general cricket lounges. Automated moderation checks (HTTP 422) and 5 msg/10s rate limits (HTTP 429) are enforced on the backend."
        action={
          <DemoBadge
            label={backendReady ? "Backend moderated chat" : "Local demo chat · No backend"}
          />
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <aside className="space-y-3 lg:col-span-4">
          <div className="glass rounded-3xl p-4">
            <p className="mb-3 px-2 text-[0.65rem] font-semibold uppercase tracking-widest text-muted-foreground">
              Chat Rooms
            </p>
            <div className="space-y-1.5">
              {chatRooms.map((room) => {
                const active = room.id === activeRoomId;
                const count = chatMessages.filter((m) => m.roomId === room.id).length;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => {
                      setActiveRoomId(room.id);
                      setVisibleLimit(PAGE_SIZE);
                      setReplyTo(null);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors",
                      active
                        ? "border-primary/50 bg-primary/15 text-foreground"
                        : "border-transparent bg-background/40 text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{room.name}</p>
                      <p className="truncate text-xs opacity-75">{room.topic}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums">
                        <Users className="size-3" />
                        {room.members}
                      </span>
                      <p className="text-[0.65rem] opacity-70">{count} msgs</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="glass rounded-2xl p-4 text-xs text-muted-foreground">
            <p className="mb-2 flex items-center gap-1.5 font-semibold text-foreground">
              <ShieldCheck className="size-4 text-pitch" />
              Safety Controls Active
            </p>
            <p>
              Muted users: <strong className="text-foreground">{mutedUserIds.length}</strong> ·
              Blocked users: <strong className="text-foreground">{blockedUserIds.length}</strong>
            </p>
            {mutedUserIds.length > 0 || blockedUserIds.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {mutedUserIds.map((id) => (
                  <button
                    key={`mute-${id}`}
                    type="button"
                    onClick={() => toggleMuteUser(id)}
                    className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-[0.65rem] font-semibold text-gold"
                  >
                    Unmute {id}
                  </button>
                ))}
                {blockedUserIds.map((id) => (
                  <button
                    key={`block-${id}`}
                    type="button"
                    onClick={() => toggleBlockUser(id)}
                    className="rounded-full border border-live/40 bg-live/10 px-2.5 py-0.5 text-[0.65rem] font-semibold text-live"
                  >
                    Unblock {id}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </aside>

        <Reveal className="glass flex min-h-[540px] flex-col rounded-3xl lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-5 py-4">
            <div>
              <h3 className="font-display text-2xl font-bold uppercase">{activeRoom.name}</h3>
              <p className="text-xs text-muted-foreground">{activeRoom.topic}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold">
              <MessageSquare className="size-3.5 text-primary-glow" />
              {totalRoomCount} visible
            </span>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-5">
            {totalRoomCount > visibleLimit ? (
              <div className="text-center">
                <Button
                  variant="glass"
                  size="sm"
                  onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
                >
                  Load earlier messages ({totalRoomCount - visibleLimit} more)
                </Button>
              </div>
            ) : null}

            {roomMessages.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-border text-center text-sm text-muted-foreground">
                <MessageSquare className="mb-2 size-6 opacity-50" />
                No messages yet in this room. Start the cricket conversation!
              </div>
            ) : (
              roomMessages.map((msg) => {
                const isSelf = msg.authorId === user.id;
                const isMuted = mutedUserIds.includes(msg.authorId);
                return (
                  <article
                    key={msg.id}
                    className={cn(
                      "rounded-2xl border p-4 transition-colors",
                      msg.flagged
                        ? "border-gold/40 bg-gold/5"
                        : isSelf
                          ? "border-primary/30 bg-primary/10"
                          : "border-border/60 bg-background/40",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold">
                          {msg.initials}
                        </span>
                        <div>
                          <p className="flex items-center gap-2 text-sm font-semibold">
                            <span>{msg.authorName}</span>
                            {isSelf ? (
                              <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[0.6rem] uppercase tracking-wider text-primary-glow">
                                You
                              </span>
                            ) : null}
                            {msg.flagged ? (
                              <span className="rounded bg-gold/20 px-1.5 py-0.5 text-[0.6rem] uppercase tracking-wider text-gold">
                                Auto-flagged
                              </span>
                            ) : null}
                          </p>
                          <p className="text-[0.65rem] text-muted-foreground">{msg.timestamp}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          aria-label={`Reply to ${msg.authorName}`}
                          onClick={() =>
                            setReplyTo({
                              id: msg.id,
                              authorName: msg.authorName,
                              text: msg.text.slice(0, 80),
                            })
                          }
                        >
                          <Reply className="size-3.5" />
                        </Button>
                        {!isSelf ? (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              aria-label={isMuted ? "Unmute user" : "Mute user"}
                              onClick={() => {
                                toggleMuteUser(msg.authorId);
                                toast.success(
                                  isMuted ? `Unmuted ${msg.authorName}` : `Muted ${msg.authorName}`,
                                );
                              }}
                            >
                              <VolumeX className={cn("size-3.5", isMuted && "text-gold")} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              aria-label="Block user"
                              onClick={() => {
                                toggleBlockUser(msg.authorId);
                                toast.success(`Blocked ${msg.authorName}`);
                              }}
                            >
                              <Ban className="size-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              aria-label="Report message"
                              onClick={() => setReportTarget(msg)}
                            >
                              <Flag className="size-3.5 text-muted-foreground hover:text-live" />
                            </Button>
                          </>
                        ) : null}
                      </div>
                    </div>

                    {msg.replyTo ? (
                      <div className="mt-2 rounded-lg border-l-2 border-primary/50 bg-background/50 px-3 py-1.5 text-xs text-muted-foreground">
                        Replying to{" "}
                        <strong className="text-foreground">{msg.replyTo.authorName}</strong>:{" "}
                        {msg.replyTo.text}
                      </div>
                    ) : null}

                    {isMuted ? (
                      <p className="mt-2 text-xs italic text-muted-foreground">
                        Message hidden because you muted {msg.authorName}.
                      </p>
                    ) : (
                      <p className="mt-2 text-sm leading-relaxed text-foreground/95">{msg.text}</p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => reactChatMessage(msg.id, "fire")}
                        className="inline-flex items-center gap-1 rounded-full bg-secondary/80 px-2.5 py-1 text-xs font-medium hover:bg-accent"
                      >
                        <Flame className="size-3 text-gold" />
                        {msg.reactions["fire"] ?? 0}
                      </button>
                      <button
                        type="button"
                        onClick={() => reactChatMessage(msg.id, "clap")}
                        className="inline-flex items-center gap-1 rounded-full bg-secondary/80 px-2.5 py-1 text-xs font-medium hover:bg-accent"
                      >
                        <Hand className="size-3 text-pitch" />
                        {msg.reactions["clap"] ?? 0}
                      </button>
                      <button
                        type="button"
                        onClick={() => reactChatMessage(msg.id, "love")}
                        className="inline-flex items-center gap-1 rounded-full bg-secondary/80 px-2.5 py-1 text-xs font-medium hover:bg-accent"
                      >
                        <Heart className="size-3 text-live" />
                        {msg.reactions["love"] ?? 0}
                      </button>
                      {msg.flagReason ? (
                        <span className="ml-auto text-[0.65rem] text-gold">{msg.flagReason}</span>
                      ) : null}
                    </div>
                  </article>
                );
              })
            )}
          </div>

          <div className="border-t border-border/70 p-4">
            {replyTo ? (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs">
                <span className="truncate">
                  Replying to <strong>{replyTo.authorName}</strong>: {replyTo.text}
                </span>
                <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
                  <X className="size-3.5" />
                </button>
              </div>
            ) : null}
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
            >
              <Input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Share your take in ${activeRoom.name}...`}
                maxLength={280}
                className="flex-1"
              />
              <Button type="submit">
                <Send className="size-4" />
                Send
              </Button>
            </form>
            <p className="mt-1.5 text-[0.65rem] text-muted-foreground">
              Demo tip: try posting a message containing &quot;spam&quot; to test automatic flagging
              in Admin Moderation.
            </p>
          </div>
        </Reveal>
      </div>

      <Dialog open={Boolean(reportTarget)} onOpenChange={(o) => !o && setReportTarget(null)}>
        <DialogContent className="glass-strong border-border">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl uppercase">Report Message</DialogTitle>
            <DialogDescription>
              Flagged posts go straight to the Demo Admin Moderation queue.
            </DialogDescription>
          </DialogHeader>
          {reportTarget ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-background/60 p-3 text-sm">
                <p className="font-semibold">{reportTarget.authorName}</p>
                <p className="mt-1 text-muted-foreground">{reportTarget.text}</p>
              </div>
              <div className="space-y-2">
                {REPORT_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setReportReason(reason)}
                    className={cn(
                      "w-full rounded-xl border px-3 py-2 text-left text-sm transition-colors",
                      reportReason === reason
                        ? "border-primary bg-primary/15 text-foreground"
                        : "border-border bg-background/40 text-muted-foreground hover:bg-secondary/60",
                    )}
                  >
                    {reason}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReportTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmReport}>
              Submit Report
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
