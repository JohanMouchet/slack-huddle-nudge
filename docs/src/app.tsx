import { useEffect, useState } from "react";
import { Channel } from "./components/channel";
import { Rail, TopBar } from "./components/chrome";
import { Footer } from "./components/footer";
import { GetStarted } from "./components/get_started";
import { PageHeader } from "./components/page_header";
import { Pitch } from "./components/pitch";
import { Sidebar } from "./components/sidebar";
import { Thread } from "./components/thread";
import { config } from "./config";
import {
  initialReactions,
  initialReplies,
  isScripted,
  type Message as MessageData,
  users,
} from "./data";
import { prefersReducedMotion, revealTimes } from "./reveal";

export default function App() {
  const [threadOpen, setThreadOpen] = useState(true);
  const [reactions, setReactions] = useState(initialReactions);
  const [replies, setReplies] = useState<MessageData[]>(() =>
    prefersReducedMotion() ? initialReplies : [],
  );

  useEffect(() => {
    if (prefersReducedMotion()) return;
    setReplies([]);
    const timers = revealTimes(initialReplies.length).map((at, i) =>
      setTimeout(
        () =>
          setReplies((rs) => [
            ...rs.filter(isScripted),
            initialReplies[i],
            ...rs.filter((reply) => !isScripted(reply)),
          ]),
        at,
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, []);

  const toggleReaction = (index: number) =>
    setReactions((rs) =>
      rs.map((r, i) =>
        i === index
          ? { ...r, mine: !r.mine, count: r.count + (r.mine ? -1 : 1) }
          : r,
      ),
    );

  const addReply = (text: string) =>
    setReplies((rs) => [
      ...rs,
      {
        id: `typed-${crypto.randomUUID()}`,
        user: users.me,
        time: "Just now",
        paragraphs: [[text]],
      },
    ]);

  return (
    <div className="overflow-x-clip bg-wash text-ink">
      <div className="flex flex-col md:h-[78dvh] bg-[linear-gradient(#fff_40%,var(--color-wash))]">
        <PageHeader />
        <section
          aria-label="Demo: a Slack thread getting a huddle nudge"
          inert={config.inert}
          aria-hidden={config.inert || undefined}
          className={`${config.inert ? "pointer-events-none select-none" : ""} grid min-h-0 flex-1 place-items-center px-10 pb-6 perspective-[2000px] md:px-16`}
        >
          <div className="flex aspect-[9/19] w-[calc(clamp(min(240px,80vw),(100dvh-16rem)*9/19,min(330px,80vw))/0.8)] flex-col [zoom:0.8] overflow-hidden rounded-[2.75rem] border-[10px] border-neutral-900 bg-frame shadow-2xl shadow-black/40 [transform:rotateX(4deg)_rotateY(-8deg)] md:aspect-auto md:h-[calc((78dvh-16rem)/0.7)] md:w-full md:max-w-[1600px] md:rounded-2xl md:border-0 md:ring-1 md:ring-black/20 md:[zoom:0.7]">
            <TopBar />
            <div className="flex min-h-0 flex-1">
              <Rail />
              <div className="flex min-w-0 flex-1 overflow-hidden md:mb-1 md:mr-1 md:rounded-lg md:rounded-br-[calc(var(--radius-2xl)-var(--spacing))]">
                <Sidebar />
                <Channel
                  className={threadOpen ? "hidden md:flex" : "flex"}
                  reactions={reactions}
                  replyCount={replies.length}
                  onToggleReaction={toggleReaction}
                  onOpenThread={() => setThreadOpen(true)}
                />
                {threadOpen && (
                  <Thread
                    reactions={reactions}
                    replies={replies}
                    onToggleReaction={toggleReaction}
                    onReply={addReply}
                    onClose={() => setThreadOpen(false)}
                  />
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      <Pitch />
      <GetStarted />
      <Footer />
    </div>
  );
}
