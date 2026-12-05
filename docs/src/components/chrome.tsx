import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CircleCheck,
  CircleHelp,
  Clock,
  Ellipsis,
  House,
  Layers,
  MessagesSquare,
  Moon,
  Plus,
  Search,
  Triangle,
} from "lucide-react";
import { users, workspace } from "../data";
import { Avatar } from "./shared";

export function TopBar() {
  return (
    <header className="hidden h-10 shrink-0 items-center text-white/80 md:flex">
      <div className="flex w-[160px] shrink-0 items-center justify-end gap-4 pr-3 xl:w-[332px]">
        <ArrowLeft className="size-5" />
        <ArrowRight className="size-5 opacity-50" />
        <Clock className="size-5" />
      </div>
      <label className="flex h-7 max-w-[935px] flex-1 items-center gap-2 rounded-md bg-white/20 px-2.5 text-[13px]">
        <Search className="size-4" />
        <input
          placeholder={`Search ${workspace}`}
          className="w-full bg-transparent text-white outline-none placeholder:text-white/90"
        />
      </label>
      <CircleHelp className="ml-auto mr-4 size-5" />
    </header>
  );
}

const railItems = [
  { icon: House, label: "Home", active: true },
  { icon: MessagesSquare, label: "DMs" },
  { icon: Bell, label: "Activity" },
  { icon: Layers, label: "Files" },
  { icon: CircleCheck, label: "To-dos" },
  { icon: Ellipsis, label: "More" },
];

export function Rail() {
  return (
    <nav className="hidden w-[72px] shrink-0 flex-col items-center gap-3 pb-4 pt-1 text-white md:flex">
      <span className="mb-1 grid size-9 place-items-center rounded-lg bg-sky-400">
        <Triangle className="size-5 text-frame" strokeWidth={3} />
      </span>
      {railItems.map(({ icon: Icon, label, active }) => (
        <button
          type="button"
          key={label}
          className="group flex flex-col items-center gap-1 text-[11px] font-bold"
        >
          <span
            className={`grid size-9 place-items-center rounded-lg transition group-hover:bg-white/20 ${
              active ? "bg-white/25" : ""
            }`}
          >
            <Icon className="size-5" fill={active ? "currentColor" : "none"} />
          </span>
          {label}
        </button>
      ))}
      <button
        type="button"
        aria-label="Create new"
        className="mt-auto grid size-9 place-items-center rounded-full bg-white/20"
      >
        <Plus className="size-5" />
      </button>
      <Moon className="size-5 text-white/80" />
      <span className="relative">
        <Avatar user={users.me} />
        <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-frame bg-emerald-400" />
      </span>
    </nav>
  );
}
