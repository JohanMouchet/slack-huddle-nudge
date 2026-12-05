import {
  Bookmark,
  BookUser,
  ChevronDown,
  Hash,
  Headphones,
  LayoutGrid,
  ListFilter,
  type LucideIcon,
  MessageSquareText,
  MessagesSquare,
  Plus,
  SendHorizontal,
  Settings,
  SquarePen,
} from "lucide-react";
import type { ReactNode } from "react";
import { channels, directMessages, users, workspace } from "../data";
import { Avatar } from "./shared";

function Row({
  icon,
  active,
  children,
}: {
  icon: ReactNode;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`flex h-7 w-full items-center text-left gap-2 rounded-md px-2 ${
        active ? "bg-[#f9edff] text-plum" : "hover:bg-white/10"
      }`}
    >
      <span className="grid w-5 shrink-0 place-items-center">{icon}</span>
      <span className="truncate">{children}</span>
    </button>
  );
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-3">
      <div className="flex h-7 items-center gap-2 px-2">
        <span className="grid w-5 place-items-center">
          <Icon className="size-4" />
        </span>
        {title}
      </div>
      <div className="pl-4">{children}</div>
    </section>
  );
}

const addIcon = (
  <span className="grid size-5 place-items-center rounded bg-white/15">
    <Plus className="size-3.5" />
  </span>
);

const links: [LucideIcon, string][] = [
  [MessageSquareText, "Threads"],
  [Headphones, "Huddles"],
  [SendHorizontal, "Drafts & sent"],
  [Bookmark, "Saved"],
  [BookUser, "Directories"],
];

export function Sidebar() {
  return (
    <aside className="hidden w-[260px] shrink-0 flex-col bg-sidebar text-[15px] text-white/80 xl:flex">
      <div className="flex h-[50px] shrink-0 items-center gap-1 pl-4 pr-3 text-white">
        <button
          type="button"
          className="flex items-center gap-1 text-lg font-black"
        >
          {workspace}
          <ChevronDown className="size-4" />
        </button>
        <Settings className="ml-auto size-5 text-white/80" />
        <SquarePen className="ml-3 size-5 text-white/80" />
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4">
        <label className="mb-3 flex h-7 items-center gap-2 rounded-md border border-white/25 bg-white/10 px-2 text-[13px]">
          <ListFilter className="size-4" />
          <input
            placeholder="Find a conversation..."
            className="w-full bg-transparent text-white outline-none placeholder:text-white/80"
          />
        </label>

        {links.map(([Icon, label]) => (
          <Row key={label} icon={<Icon className="size-4" />}>
            {label}
          </Row>
        ))}

        <hr className="mx-2 mt-3 border-white/15" />

        <Section icon={Hash} title="Channels">
          {channels.map((c) => (
            <Row
              key={c.name}
              active={c.active}
              icon={<Hash className="size-4" />}
            >
              {c.name}
            </Row>
          ))}
          <Row icon={addIcon}>Add channels</Row>
        </Section>

        <Section icon={MessagesSquare} title="Direct messages">
          {directMessages.map(({ user, note }) => (
            <Row
              key={user.name}
              icon={
                <Avatar user={user} className="size-5 rounded text-[10px]" />
              }
            >
              {user.name}
              {note && <span className="ml-2 opacity-60">{note}</span>}
            </Row>
          ))}
          <Row icon={addIcon}>Invite people</Row>
        </Section>

        <Section icon={LayoutGrid} title="Apps">
          <Row icon={<Avatar user={users.app} className="size-5 rounded" />}>
            {users.app.name}
          </Row>
          <Row icon={addIcon}>Add apps</Row>
        </Section>
      </div>
    </aside>
  );
}
