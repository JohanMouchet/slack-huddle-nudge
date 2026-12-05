import NumberFlow from "@number-flow/react";
import {
  ArrowLeft,
  EllipsisVertical,
  Forward,
  Headphones,
  Mic,
  Plus,
  X,
} from "lucide-react";
import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import {
  activeChannel,
  initialReplies,
  isScripted,
  type Message as MessageData,
  type Reaction,
  rootMessage,
} from "../data";
import { enterDuration, motionBlur, prefersReducedMotion } from "../reveal";
import { Composer, Message, MessageBody, Reactions } from "./shared";

export function Thread({
  reactions,
  replies,
  onToggleReaction,
  onReply,
  onClose,
}: {
  reactions: Reaction[];
  replies: MessageData[];
  onToggleReaction: (index: number) => void;
  onReply: (text: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  const scroller = useRef<HTMLDivElement>(null);

  const replyCount = replies.length;
  useLayoutEffect(() => {
    if (replyCount === 0) return;
    scroller.current?.scrollTo({
      top: scroller.current.scrollHeight,
      behavior: prefersReducedMotion() ? "instant" : "smooth",
    });
  }, [replyCount]);

  return (
    <aside className="flex min-w-0 flex-1 flex-col bg-white md:w-[380px] md:flex-none md:border-l md:border-neutral-200">
      <header className="flex h-[72px] shrink-0 items-center gap-10 border-b border-neutral-200 px-4 md:hidden">
        <button type="button" onClick={onClose} aria-label="Back to channel">
          <ArrowLeft className="size-6" />
        </button>
        <div className="leading-tight">
          <div className="text-lg font-black">Thread</div>
          <p className="text-[15px] text-ink-muted">
            Message in <span className="text-link">#{activeChannel.name}</span>
          </p>
        </div>
        <Headphones className="ml-auto size-6" />
      </header>

      <header className="hidden h-[50px] shrink-0 items-center gap-4 px-4 text-ink-muted md:flex">
        <div className="text-lg font-black text-ink">Thread</div>
        <EllipsisVertical className="ml-auto size-5" />
        <button type="button" onClick={onClose} aria-label="Close thread">
          <X className="size-5" />
        </button>
      </header>

      <div
        ref={scroller}
        className="flex-1 overflow-y-auto text-[17px] md:text-[15px]"
      >
        <div className="px-4 py-3">
          <Message stacked user={rootMessage.user} time={rootMessage.time}>
            <MessageBody message={rootMessage} />
            <Reactions reactions={reactions} onToggle={onToggleReaction} />
          </Message>
        </div>

        <div className="flex items-center gap-3 border-y border-neutral-200 px-4 py-3 text-ink-muted md:border-0 md:py-1">
          <span className="text-base font-black md:text-[13px] md:font-normal">
            <NumberFlow value={replies.length} />{" "}
            {replies.length === 1 ? "reply" : "replies"}
          </span>
          <hr className="hidden flex-1 border-neutral-200 md:block" />
          <Forward className="ml-auto size-6 md:hidden" />
          <EllipsisVertical className="size-6 md:hidden" />
        </div>

        <div className="space-y-4 px-4 py-3">
          {replies.map((reply, i) => {
            const prev = replies[i - 1];
            const scripted = isScripted(reply);
            const style = scripted
              ? ({
                  "--blur": `${motionBlur(i, initialReplies.length)}px`,
                  animationDuration: `${enterDuration(i, initialReplies.length)}ms`,
                } as CSSProperties)
              : undefined;
            const className = scripted ? "motion-safe:animate-message-in" : "";
            return prev?.user === reply.user && prev.time === reply.time ? (
              <div
                key={reply.id}
                className={`-mt-2 pl-11 ${className}`}
                style={style}
              >
                <MessageBody message={reply} />
              </div>
            ) : (
              <div key={reply.id} className={className} style={style}>
                <div
                  className={
                    reply.nudge
                      ? "-mx-4 -my-2 px-4 py-2 motion-safe:animate-flash"
                      : ""
                  }
                >
                  <Message user={reply.user} time={reply.time}>
                    <MessageBody message={reply} />
                  </Message>
                </div>
              </div>
            );
          })}
        </div>

        <Composer
          placeholder="Reply..."
          onSend={onReply}
          className="mx-4 mb-4 mt-1 hidden md:block"
        >
          <label className="flex items-center gap-2 px-3 pb-2 text-[13px] text-ink-muted">
            <input type="checkbox" className="size-3.5" />
            Also send to{" "}
            <span className="text-ink"># {activeChannel.name}</span>
          </label>
        </Composer>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          onReply(draft.trim());
          setDraft("");
        }}
        className="flex shrink-0 items-center gap-3 rounded-t-2xl border border-b-0 border-neutral-300 px-3 py-3 md:hidden"
      >
        <button
          type="button"
          aria-label="Attach"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-neutral-100"
        >
          <Plus className="size-5" />
        </button>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a reply"
          aria-label="Add a reply"
          enterKeyHint="send"
          className="min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-ink-muted"
        />
        <Mic className="size-5 shrink-0 text-ink-muted" />
      </form>
    </aside>
  );
}
