import NumberFlow from "@number-flow/react";
import {
  Bell,
  ChevronDown,
  EllipsisVertical,
  FileText,
  Headphones,
  Layers,
  MessageCircle,
  Pin,
  Plus,
  Search,
  Star,
} from "lucide-react";
import { activeChannel, type Reaction, rootMessage, users } from "../data";
import { Avatar, Composer, Message, MessageBody, Reactions } from "./shared";

function DatePill({ children }: { children: string }) {
  return (
    <button
      type="button"
      className="relative flex h-7 items-center gap-1 rounded-full border border-neutral-300 bg-white px-4 text-[13px] font-bold shadow-xs"
    >
      {children}
      <ChevronDown className="size-3" />
    </button>
  );
}

function RepliesLink({
  user,
  count,
  onClick,
}: {
  user: (typeof users)[keyof typeof users];
  count: number;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-2 flex items-center gap-2 text-[13px] font-bold text-link hover:underline"
    >
      <Avatar user={user} className="size-6 rounded text-[11px]" />
      <NumberFlow value={count} /> {count === 1 ? "reply" : "replies"}
    </button>
  );
}

const tabs = [
  { icon: MessageCircle, label: "Messages", active: true },
  { icon: Layers, label: "Files & links" },
  { icon: Pin, label: "Pins" },
  { icon: FileText, label: "Untitled" },
];

export function Channel({
  className = "",
  reactions,
  replyCount,
  onToggleReaction,
  onOpenThread,
}: {
  className?: string;
  reactions: Reaction[];
  replyCount: number;
  onToggleReaction: (index: number) => void;
  onOpenThread: () => void;
}) {
  return (
    <section
      className={`min-w-0 flex-1 flex-col bg-white text-[15px] ${className}`}
    >
      <header className="flex h-[50px] shrink-0 items-center gap-2 px-4 lg:px-5">
        <Star className="size-[18px] shrink-0 text-ink-muted" />
        <div className="whitespace-nowrap text-lg font-black">
          # {activeChannel.name}
        </div>
        <p className="ml-4 hidden truncate text-[13px] text-ink-muted 2xl:block">
          {activeChannel.description}
        </p>
        <div className="ml-auto flex shrink-0 items-center gap-4 text-ink-muted">
          <button
            type="button"
            className="hidden items-center rounded-md border border-neutral-300 p-0.5 pr-2 text-[13px] font-bold sm:max-md:flex lg:flex"
          >
            <span className="flex -space-x-1.5">
              {[users.sam, users.riley, users.kit].map((u) => (
                <Avatar
                  key={u.name}
                  user={u}
                  className="size-5 rounded text-[10px] ring-2 ring-white"
                />
              ))}
            </span>
            <span className="ml-2">40</span>
          </button>
          <button
            type="button"
            aria-label="Huddle"
            className="flex items-center gap-1.5"
          >
            <Headphones className="size-5" />
            <ChevronDown className="size-3.5" />
          </button>
          <Bell className="size-5" />
          <Search className="size-5" />
          <EllipsisVertical className="size-5" />
        </div>
      </header>

      <nav className="flex shrink-0 items-center gap-5 overflow-x-auto border-b border-neutral-200 px-4 text-[13px] text-ink-muted lg:px-5">
        {tabs.map(({ icon: Icon, label, active }) => (
          <button
            type="button"
            key={label}
            className={`flex h-9 shrink-0 items-center gap-1.5 border-b-2 ${
              active
                ? "border-plum font-bold text-ink"
                : "border-transparent hover:text-ink"
            }`}
          >
            <Icon className="size-4" fill={active ? "currentColor" : "none"} />
            {label}
          </button>
        ))}
        <Plus className="size-4 shrink-0" />
      </nav>

      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-1 flex-col-reverse overflow-y-auto">
          <div>
            <div className="relative my-3 flex items-center justify-center">
              <hr className="absolute inset-x-0 border-neutral-200" />
              <DatePill>Today</DatePill>
            </div>

            <div className="bg-highlight px-4 py-2 lg:px-5">
              <Message user={rootMessage.user} time={rootMessage.time}>
                <MessageBody message={rootMessage} />
                <Reactions reactions={reactions} onToggle={onToggleReaction} />
                {replyCount > 0 && (
                  <RepliesLink
                    user={users.riley}
                    count={replyCount}
                    onClick={onOpenThread}
                  />
                )}
              </Message>
            </div>
          </div>
        </div>
      </div>

      <Composer
        placeholder={`Message #${activeChannel.name}`}
        className="mx-4 mb-5 mt-4 shrink-0 lg:mx-5"
      />
    </section>
  );
}
