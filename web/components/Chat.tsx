"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/demo";
import { Beacon } from "@/components/Beacon";
import { ceilingPer, EMPTY_BRIEF, type Brief } from "@/lib/brief";

/**
 * The brief, as a conversation.
 *
 * A form would be the obvious thing here and it is the wrong one. The fields
 * that matter - what a conversion is, what one is worth, who not to approach -
 * are exactly the fields a business gets wrong on a first pass, and the useful
 * response to "a signup is worth $8" is a question about whether they mean the
 * signup or the paid account, not a validation error.
 *
 * The composer has two homes. On an empty chat it sits in the middle of the
 * pane, because typing in it is the only thing worth doing on that screen. The
 * moment there is a conversation it drops to the bottom and stays there: from
 * then on the subject is what was said, and the composer is a tool.
 *
 * Nothing is uploaded. Files are held in the browser for this session only.
 */

export interface Attachment {
  name: string;
  size: string;
  kind: string;
}

function describe(file: File): Attachment {
  const dot = file.name.lastIndexOf(".");
  const kind = dot > 0 ? file.name.slice(dot + 1).toLowerCase().slice(0, 4) : "file";
  const kb = file.size / 1024;
  const size = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`;
  return { name: file.name, size, kind };
}

function FileChip({ file, onDrop }: { file: Attachment; onDrop?: () => void }) {
  return (
    <span className="file-chip">
      <span className="file-chip__kind">{file.kind}</span>
      <span className="file-chip__name" title={file.name}>
        {file.name}
      </span>
      <span className="file-chip__size">{file.size}</span>
      {onDrop && (
        <button type="button" className="file-chip__drop" onClick={onDrop} aria-label={`Remove ${file.name}`}>
          &times;
        </button>
      )}
    </span>
  );
}

import type { AgentEvent } from "@/lib/agents/types";
import { AgentRun } from "@/components/AgentRun";
import { getChat, newChatId, saveChat, type ChatRun } from "@/lib/chats";

/** In a running campaign, point at the tab that answers the question. */
function route(text: string): string {
  const t = text.toLowerCase();
  if (/quote|approve|price|deal/.test(t)) return "The quotes are in the Quotes tab - each one opens to the creator, the projection and the price.";
  if (/post|live|deliver/.test(t)) return "Delivered posts are in the Posts tab. Funds release only once a post is verified.";
  if (/budget|spend|ceiling|worth/.test(t)) return "That changes the ceilings, not the prices already agreed. The Brief tab has the figures.";
  return "Noted against this campaign.";
}

export function Chat({
  initial,
  placeholder,
  greeting,
  seeds = [],
  intake = false,
}: {
  initial: ChatMessage[];
  placeholder: string;
  /** Shown above the composer while the chat is empty. */
  greeting?: { title: string; sub: string };
  seeds?: string[];
  /** A new campaign: take the brief, then run the search. */
  intake?: boolean;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [over, setOver] = useState(false);
  const [thinking, setThinking] = useState<string | false>(false);
  const [brief, setBrief] = useState<Brief>(EMPTY_BRIEF);
  const [ready, setReady] = useState(false);
  // Each run of the agents is its own card in the conversation, placed after
  // the message it followed. A chat can hold as many runs as it needs.
  const [runs, setRuns] = useState<ChatRun[]>([]);
  const [running, setRunning] = useState(false);
  const lastLog = runs.length ? runs[runs.length - 1]!.log : null;
  const [chatId, setChatId] = useState<string | null>(null);

  // A saved chat named in the URL is loaded back, run and all.
  useEffect(() => {
    if (!intake) return;
    const id = new URLSearchParams(window.location.search).get("chat");
    const saved = id ? getChat(id) : undefined;
    if (!saved) return;
    setChatId(saved.id);
    setMessages(saved.messages);
    setBrief(saved.brief);
    setReady(saved.ready);
    setRuns(saved.runs ?? (saved.log ? [{ id: "r1", at: saved.runAt ?? saved.messages.length, log: saved.log }] : []));
  }, [intake]);

  // Every change is saved, so the sidebar can list this chat.
  useEffect(() => {
    if (!intake || !chatId || messages.length === 0) return;
    const first = messages.find((m) => m.role === "you")?.text ?? "New campaign";
    saveChat({
      id: chatId,
      title: (brief.product ?? first).slice(0, 48),
      updatedAt: Date.now(),
      messages,
      brief,
      ready,
      log: lastLog,
      runAt: runs.length ? runs[runs.length - 1]!.at : null,
      runs,
    });
  }, [intake, chatId, messages, brief, ready, runs, lastLog]);
  const logRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const empty = messages.length === 0;

  // Only the log scrolls, never the page: a reply arriving while someone reads
  // the creator list beside it should not yank them away from it.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, thinking, runs]);

  // The field grows with the text and stops at the CSS max, so a long brief is
  // visible as it is typed without the composer eating the conversation.
  const resize = useCallback(() => {
    const el = fieldRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(resize, [draft, resize]);

  const addFiles = useCallback((list: FileList | null) => {
    if (!list || list.length === 0) return;
    setFiles((current) => [...current, ...Array.from(list).map(describe)]);
  }, []);

  const send = useCallback(
    (override?: string) => {
      const text = (override ?? draft).trim();
      if (text === "" && files.length === 0) return;

      const now = new Date();
      const at = `${String(now.getDate()).padStart(2, "0")} ${now.toLocaleString("en-GB", {
        month: "short",
      })} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

      setMessages((current) => [
        ...current,
        {
          id: `you-${now.getTime()}`,
          role: "you",
          at,
          text: text || "(documents only)",
          attachments: files.length > 0 ? files : undefined,
        },
      ]);
      setDraft("");
      setFiles([]);
      if (intake && !chatId) {
        const id = newChatId();
        setChatId(id);
        window.history.replaceState(null, "", `/campaigns/new?chat=${id}`);
      }

      const say = (reply: string) =>
        setMessages((current) => [...current, { id: `scout-${Date.now()}`, role: "scout", at, text: reply }]);

      setThinking("reading");
      if (!intake) {
        setTimeout(() => {
          setThinking(false);
          say(route(text));
        }, 700);
        return;
      }
      if (lastLog !== null) {
        void fetch("/api/agents/ask", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ question: text, brief, log: lastLog }),
        })
          .then((r) => r.json() as Promise<{ reply: string; brief?: Brief; rerun?: boolean }>)
          .then((res) => {
            say(res.reply);
            const next = res.brief ?? brief;
            if (res.brief) setBrief(res.brief);
            if (res.rerun) setTimeout(() => void runRef.current(next), 400);
          })
          .catch(() => say("That did not reach me - try again."))
          .finally(() => setThinking(false));
        return;
      }
      void fetch("/api/brief", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ brief, text }),
      })
        .then((r) => r.json() as Promise<{ brief: Brief; reply: string; complete: boolean }>)
        .then((res) => {
          setBrief(res.brief);
          setReady(res.complete);
          say(res.reply);
        })
        .catch(() => say("That did not reach me - try again."))
        .finally(() => setThinking(false));
    },
    [draft, files, intake, brief, chatId, lastLog],
  );

  /** Hand the brief to the agents and stream their log in as it happens. */
  const search = useCallback(async (b: Brief = brief) => {
    if (running) return;
    setReady(false);
    const id = `r${runs.length + 1}`;
    const push = (events: AgentEvent[]) =>
      setRuns((cur) => cur.map((r) => (r.id === id ? { ...r, log: [...r.log, ...events] } : r)));
    setRuns((cur) => [...cur, { id, at: messages.length, log: [], brief: b }]);
    setRunning(true);
    try {
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ brief: b, chatId: chatId ? `${chatId}-${id}` : undefined }),
      });
      const reader = res.body!.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        const events = lines.filter(Boolean).map((l) => JSON.parse(l) as AgentEvent);
        if (events.length) push(events);
      }
    } catch {
      push([{ agent: "lead", kind: "error", text: "The run was interrupted. Ask me to try again." }]);
    } finally {
      setRunning(false);
    }
  }, [brief, messages.length, chatId, runs.length, running]);
  const runRef = useRef(search);
  runRef.current = search;

  const renderRun = (r: ChatRun, i: number) => (
    <div className="msg msg--scout" key={r.id}>
      <div className="msg__who">agents · run {runs.indexOf(r) + 1}</div>
      <AgentRun
        log={r.log}
        running={running && r.id === runs[runs.length - 1]?.id}
        chatId={chatId ? `${chatId}-${r.id}` : null}
        product={(r.brief ?? brief).product}
      />
      {void i}
    </div>
  );

  const renderMsg = (m: ChatMessage) => (
            <div key={m.id} className={`msg${m.role === "scout" ? " msg--scout" : ""}`}>
              <div className="msg__who">
                {m.role}
                <span className="msg__at">{m.at}</span>
              </div>
              <p className="msg__body">{m.text}</p>
              {m.attachments && m.attachments.length > 0 && (
                <div className="msg__files">
                  {m.attachments.map((f) => (
                    <FileChip key={f.name} file={f} />
                  ))}
                </div>
              )}
            </div>
          );

  const composer = (
    <div className="composer-wrap">
      <div>
        <div
          className={`composer${over ? " composer--over" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            addFiles(e.dataTransfer.files);
          }}
        >
          <textarea
            ref={fieldRef}
            className="composer__field"
            rows={1}
            value={draft}
            placeholder={lastLog !== null ? "Ask, or change the brief: \"raise the budget to 50\", \"try $5 a signup\"" : placeholder}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            aria-label="Message"
          />

          {files.length > 0 && (
            <div className="composer__files">
              {files.map((f, i) => (
                <FileChip
                  key={`${f.name}-${i}`}
                  file={f}
                  onDrop={() => setFiles((c) => c.filter((_, j) => j !== i))}
                />
              ))}
            </div>
          )}

          <div className="composer__bar">
            <input
              ref={inputRef}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="icon-btn"
              onClick={() => inputRef.current?.click()}
              aria-label="Attach documents"
              title="Attach a brand guide, a positioning note, a deck"
            >
              <Clip />
            </button>
            <span className="composer__spacer" />
            <button
              type="button"
              className="icon-btn icon-btn--send"
              onClick={() => send()}
              disabled={draft.trim() === "" && files.length === 0}
              aria-label="Send"
            >
              <Arrow />
            </button>
          </div>
        </div>

        {empty && seeds.length > 0 && (
          <div className="seeds">
            {seeds.map((s) => (
              <button key={s} type="button" className="seed" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}

        <span className="composer__hint">
          {over ? "drop to attach" : "attachments stay in this browser"}
        </span>
      </div>
    </div>
  );

  if (empty) {
    return (
      <div className="chat chat--empty">
        <div style={{ width: "min(48rem, 100%)" }}>
          {greeting && (
            <div className="chat__greet">
              <h1>{greeting.title}</h1>
              <p>{greeting.sub}</p>
            </div>
          )}
          {composer}
        </div>
      </div>
    );
  }

  return (
    <div className="chat">
      <div className="chat__log" ref={logRef}>
        <div className="chat__inner">
          {messages.map((m, i) => (
            <Fragment key={m.id}>
              {runs.filter((r) => r.at === i).map(renderRun)}
              {renderMsg(m)}
            </Fragment>
          ))}
          {runs.filter((r) => r.at >= messages.length).map(renderRun)}

          {ready && !running && (
            <div className="msg msg--scout">
              <div className="brief-card">
                <div className="brief-card__row"><span>Product</span><span>{brief.product}</span></div>
                <div className="brief-card__row"><span>Customer</span><span>{brief.conversion}</span></div>
                <div className="brief-card__row"><span>Worth</span><span className="mono">${brief.valueUsd}</span></div>
                <div className="brief-card__row"><span>Budget</span><span className="mono">${brief.budgetUsd?.toLocaleString()}</span></div>
                <div className="brief-card__row brief-card__row--hot"><span>Ceiling</span><span className="mono">${ceilingPer(brief).toFixed(2)} / {brief.conversion}</span></div>
                <button type="button" className="btn brief-card__go" onClick={() => void search()}>Run the agents</button>
              </div>
            </div>
          )}

          {thinking && (
            <div className="msg msg--scout">
              <div className="msg__who">scout</div>
              <Beacon label={thinking} />
            </div>
          )}
        </div>
      </div>
      {composer}
    </div>
  );
}

function Clip() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M10.5 5 5.9 9.6a1.7 1.7 0 0 0 2.4 2.4l5-5a3 3 0 0 0-4.3-4.3l-5 5a4.4 4.4 0 0 0 6.2 6.2L14 10.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Arrow() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
