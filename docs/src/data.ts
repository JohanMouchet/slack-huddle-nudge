import { APP_NAME, nudgeText } from "../../src/nudge_logic";
import appIcon from "./assets/app_icon.png";

export type User = {
  name: string;
  color: string;
  app?: boolean;
  image?: string;
};
export type Reaction = { emoji: string; count: number; mine?: boolean };
export type Link = { label: string; href: string };
export type Message = {
  id: string;
  user: User;
  time: string;
  paragraphs: string[][];
  link?: Link;
  nudge?: boolean;
};

export const workspace = "Acme";

export const users = {
  sam: { name: "Sam", color: "from-emerald-500 to-teal-700" },
  riley: { name: "Riley", color: "from-sky-400 to-emerald-500" },
  kit: { name: "Kit", color: "from-cyan-500 to-blue-700" },
  me: { name: "Jamie Doe", color: "from-indigo-400 to-violet-600" },
  app: {
    name: APP_NAME,
    color: "from-plum to-plum",
    app: true,
    image: appIcon,
  },
} satisfies Record<string, User>;

export const channels = [
  { name: "general" },
  { name: "random" },
  { name: "design", active: true },
  { name: "engineering" },
];

export const activeChannel = {
  name: "design",
  description: "Design reviews, critiques and pixel debates",
};

export const directMessages: { user: User; note?: string }[] = [
  { user: users.sam },
  { user: users.riley },
  { user: users.kit },
  { user: users.me, note: "you" },
];

const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });

const emoji: Record<string, string> = { ":headphones:": "🎧" };

export function fromMrkdwn(text: string): { text: string; link?: Link } {
  const withEmoji = text.replace(/:[a-z_]+:/g, (code) => emoji[code] ?? code);
  const trailingLink = withEmoji.match(/^(.*)<([^|>]+)\|([^>]+)>$/s);
  if (!trailingLink) return { text: withEmoji };
  const [, before = "", href = "", label = ""] = trailingLink;
  return { text: before, link: { label, href } };
}

const { sam, riley, kit } = users;

const humanReplies: { user: User; text: string }[] = [
  { user: riley, text: "Blue. It matches the brand and the rest of the app." },
  {
    user: kit,
    text: "Green feels more like “go”. It's a start button after all.",
  },
  {
    user: sam,
    text: "Fair, but green is already our success colour. Won't that be confusing?",
  },
  { user: riley, text: "Exactly. So blue." },
  {
    user: kit,
    text: "Every link in the app is blue though. It won't stand out.",
  },
  { user: sam, text: "Ok so maybe green then?" },
  {
    user: riley,
    text: "If we go green we'll have to change the toast colours too.",
  },
  { user: kit, text: "What about purple? On brand and it stands out." },
  {
    user: sam,
    text: "Purple was the old brand colour, marketing asked us to move away from it.",
  },
  { user: riley, text: "Right, which is why I said blue 🙂" },
  { user: kit, text: "Can we A/B test it?" },
  { user: sam, text: "Not before Friday's release." },
  { user: riley, text: "Then let's ship blue and revisit later." },
  { user: kit, text: "“Revisit later” is how we ended up with three greys 😅" },
  { user: sam, text: "Ok, back to square one: blue or green?" },
];

const nudge = fromMrkdwn(nudgeText(humanReplies.length, "#"));

const script: (Omit<Message, "id" | "time" | "paragraphs"> & {
  text: string;
})[] = [
  ...humanReplies,
  { user: users.app, text: nudge.text, link: nudge.link, nudge: true },
];

const SCRIPTED_ID_PREFIX = "scripted-";

export const isScripted = (message: Pick<Message, "id">) =>
  message.id.startsWith(SCRIPTED_ID_PREFIX);

export const initialReplies: Message[] = script.map(({ text, ...rest }, i) => ({
  ...rest,
  id: `${SCRIPTED_ID_PREFIX}${i}`,
  time: minutesAgo(script.length - 1 - i),
  paragraphs: [[text]],
}));

export const rootMessage: Message = {
  id: "root",
  user: users.sam,
  time: minutesAgo(script.length),
  paragraphs: [["Should the “Get started” button be blue or green? 🎨"]],
};

export const initialReactions: Reaction[] = [
  { emoji: "👀", count: 3, mine: true },
  { emoji: "🔵", count: 3 },
  { emoji: "🟢", count: 4 },
  { emoji: "🍿", count: 6 },
  { emoji: "🔥", count: 3 },
];
