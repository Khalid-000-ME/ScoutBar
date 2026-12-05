"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/demo";
import { Beacon } from "@/components/Beacon";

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

/** What the agent says back, so the demo answers rather than sitting there. */
const CANNED = [
  "Noted. That goes into this campaign's rubric rather than into my own instructions, so it is checkable afterwards rather than something you have to trust me about.",
  "Taken. Worth saying plainly: that changes the ceilings, not the prices. I negotiate under whatever the arithmetic allows and the contract refuses anything above it.",
  "Understood. I will re-run discovery and come back with a fresh slate. Creators already quoted keep their quotes.",
];

export function Chat({
  initial,
  placeholder,
  greeting,
  seeds = [],
}: {
  initial: ChatMessage[];
  placeholder: string;
  /** Shown above the composer while the chat is empty. */
  greeting?: { title: string; sub: string };
  seeds?: string[];
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [over, setOver] = useState(false);
  const [replies, setReplies] = useState(0);
  const [thinking, setThinking] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const empty = messages.length === 0;

  // Only the log scrolls, never the page: a reply arriving while someone reads
  // the creator list beside it should not yank them away from it.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, thinking]);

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

      // The wait is shown, not hidden. An agent that reads a brief, scores a
      // few thousand accounts and negotiates is not instant, and a UI that
      // pretends otherwise sets the wrong expectation for the real thing.
      const reply = CANNED[replies % CANNED.length] as string;
      setReplies((n) => n + 1);
      setThinking(true);
      setTimeout(() => {
        setThinking(false);
        setMessages((current) => [
          ...current,
          { id: `scout-${Date.now()}`, role: "scout", at, text: reply },
        ]);
      }, 1800);
    },
    [draft, files, replies],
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
            placeholder={placeholder}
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
          {messages.map((m) => (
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
          ))}

          {thinking && (
            <div className="msg msg--scout">
              <div className="msg__who">scout</div>
              <Beacon label="searching" />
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
