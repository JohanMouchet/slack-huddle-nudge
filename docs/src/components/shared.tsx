import {
  AtSign,
  CaseSensitive,
  ChevronDown,
  Mic,
  Plus,
  SendHorizontal,
  Smile,
  SmilePlus,
  SquareSlash,
  Video,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Message as MessageData, Reaction, User } from "../data";

export function Avatar({
  user,
  className = "size-9 rounded-lg text-sm",
}: {
  user: User;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center bg-linear-to-br font-black text-white ${user.color} ${className}`}
    >
      {user.image ? (
        <img src={user.image} alt="" className="size-full rounded-[inherit]" />
      ) : (
        user.name[0]
      )}
    </span>
  );
}

export function Message({
  user,
  time,
  stacked = false,
  children,
}: {
  user: User;
  time: string;
  stacked?: boolean;
  children: ReactNode;
}) {
  return (
    <article className="flex gap-2">
      <div className={stacked ? "hidden md:block" : ""}>
        <Avatar user={user} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {stacked && (
            <div className="md:hidden">
              <Avatar user={user} />
            </div>
          )}
          <span className="font-black">{user.name}</span>
          {user.app && (
            <span className="rounded bg-neutral-200 px-1 text-[10px] font-bold uppercase leading-4 text-ink-muted">
              App
            </span>
          )}
          <time className="shrink-0 whitespace-nowrap text-xs text-ink-muted">
            {time}
          </time>
        </div>
        <div className={stacked ? "mt-2 md:mt-0" : ""}>{children}</div>
      </div>
    </article>
  );
}

export function MessageBody({ message }: { message: MessageData }) {
  return (
    <div className="space-y-2 leading-[1.47]">
      {message.paragraphs.map((lines, i) => (
        <p key={lines.join(" ")}>
          {lines.map((line, j) => (
            <span key={line} className="block">
              {line}
              {message.link &&
                i === message.paragraphs.length - 1 &&
                j === lines.length - 1 && (
                  <a
                    href={message.link.href}
                    onClick={(event) => event.preventDefault()}
                    className="text-link hover:underline"
                  >
                    {message.link.label}
                  </a>
                )}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}

export function Reactions({
  reactions,
  onToggle,
}: {
  reactions: Reaction[];
  onToggle: (index: number) => void;
}) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5 md:gap-1">
      {reactions.map((r, i) => (
        <button
          type="button"
          key={r.emoji}
          onClick={() => onToggle(i)}
          aria-pressed={!!r.mine}
          className={`flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-sm md:h-6 md:gap-1 md:px-2 md:text-xs ${
            r.mine
              ? "border-link bg-sky-50 font-bold text-link"
              : "border-transparent bg-neutral-100 hover:border-neutral-400"
          }`}
        >
          <span className="text-base md:text-sm">{r.emoji}</span>
          {r.count}
        </button>
      ))}
      <button
        type="button"
        aria-label="Add reaction"
        className="flex h-7 items-center rounded-full bg-neutral-100 px-2.5 text-ink-muted hover:bg-neutral-200 md:h-6 md:px-2"
      >
        <SmilePlus className="size-4.5 md:size-4" />
      </button>
    </div>
  );
}

export function Composer({
  placeholder,
  onSend,
  children,
  className = "",
}: {
  placeholder: string;
  onSend?: (text: string) => void;
  children?: ReactNode;
  className?: string;
}) {
  const [text, setText] = useState("");
  const canSend = text.trim().length > 0;
  const tool = "grid size-7 place-items-center rounded hover:bg-neutral-100";
  const divider = <span className="mx-1 h-5 w-px bg-neutral-200" />;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSend) return;
        onSend?.(text.trim());
        setText("");
      }}
      className={`rounded-lg border border-neutral-400 bg-white focus-within:border-neutral-600 ${className}`}
    >
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full bg-transparent px-3 pb-2 pt-3 outline-none placeholder:text-ink-muted"
      />
      {children}
      <div className="flex items-center px-1.5 pb-1.5 text-ink-muted">
        <button
          type="button"
          aria-label="Attach"
          className={`${tool} mr-1 rounded-full bg-neutral-100`}
        >
          <Plus className="size-4.5" />
        </button>
        <button type="button" aria-label="Formatting" className={tool}>
          <CaseSensitive className="size-5" />
        </button>
        <button type="button" aria-label="Emoji" className={tool}>
          <Smile className="size-4.5" />
        </button>
        <button type="button" aria-label="Mention" className={tool}>
          <AtSign className="size-4.5" />
        </button>
        {divider}
        <button type="button" aria-label="Record video" className={tool}>
          <Video className="size-4.5" />
        </button>
        <button type="button" aria-label="Record audio" className={tool}>
          <Mic className="size-4.5" />
        </button>
        {divider}
        <button type="button" aria-label="Shortcuts" className={tool}>
          <SquareSlash className="size-4.5" />
        </button>
        <button
          type="submit"
          aria-label="Send"
          disabled={!canSend}
          className={`ml-auto grid h-7 w-8 place-items-center rounded ${
            canSend ? "bg-emerald-700 text-white" : "text-neutral-400"
          }`}
        >
          <SendHorizontal className="size-4.5" />
        </button>
        {divider}
        <ChevronDown className="mr-1 size-4 text-neutral-400" />
      </div>
    </form>
  );
}
