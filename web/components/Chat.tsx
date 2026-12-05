"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/demo";

/**
 * The brief, as a conversation.
 *
 * A form would be the obvious thing here and it is the wrong one. The fields
 * that matter - what a conversion is, what one is worth, who not to approach -
 * are exactly the fields a business gets wrong on a first pass, and the useful
 * response to "a signup is worth $8" is a question about whether they mean the
 * signup or the paid account, not a validation error. A conversation can ask
 * that. A form can only reject.
 *
 * Documents are attached rather than pasted because the brand guide and the
 * positioning note are the two things that tell the agent what tone to hold
 * creators to and who the product is *not* for, and nobody retypes those.
 *
 * Nothing is uploaded. Files are held in the browser for this session only,
 * and the composer says so rather than implying a server that is not there
 * yet.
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
  "Noted. I will hold creators to that and it goes into the assessment rubric for this campaign, not into my own instructions - so it is checkable afterwards rather than something you have to trust me about.",
  "Taken. One thing worth saying plainly: that changes the ceilings, not the prices. I negotiate under whatever the arithmetic allows and the contract refuses anything above it, so this makes the deals I can do larger or smaller but never makes one possible that the margin does not support.",
  "Understood. I will re-run discovery against that and come back with a fresh slate. The creators already quoted keep their quotes - a brief that changes mid-campaign does not retroactively move a price somebody already agreed to.",
];

export function Chat({
  initial,
  placeholder,
  onFirstMessage,
}: {
  initial: ChatMessage[];
  placeholder: string;
  /** Fired the first time the business sends something, for the empty-campaign flow. */
  onFirstMessage?: (text: string) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [over, setOver] = useState(false);
  const [replies, setReplies] = useState(0);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sent = useRef(false);

  // Only scroll the log itself, never the page: a reply arriving while someone
  // is reading the creator list beside it should not yank them away from it.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages]);

  const addFiles = useCallback((list: FileList | null) => {
    if (!list || list.length === 0) return;
    setFiles((current) => [...current, ...Array.from(list).map(describe)]);
  }, []);

  const send = useCallback(() => {
    const text = draft.trim();
    if (text === "" && files.length === 0) return;

    const now = new Date();
    const at = `${String(now.getDate()).padStart(2, "0")} ${now.toLocaleString("en-GB", {
      month: "short",
    })} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    const mine: ChatMessage = {
      id: `you-${now.getTime()}`,
      role: "you",
      at,
      text: text || "(documents only)",
      attachments: files.length > 0 ? files : undefined,
    };

    setMessages((current) => [...current, mine]);
    setDraft("");
    setFiles([]);
    if (!sent.current) {
      sent.current = true;
      onFirstMessage?.(text);
    }

    const reply = CANNED[replies % CANNED.length] as string;
    setReplies((n) => n + 1);
    const timer = setTimeout(() => {
      setMessages((current) => [
        ...current,
        { id: `scout-${Date.now()}`, role: "scout", at, text: reply },
      ]);
    }, 700);
    return () => clearTimeout(timer);
  }, [draft, files, onFirstMessage, replies]);

  return (
    <div className="chat">
      <div className="chat__log" ref={logRef}>
        {messages.length === 0 ? (
          <div className="msg">
            <span className="msg__who">scout</span>
            <p className="msg__body">
              Tell me what you sell, who should see it, what counts as a conversion and what one is
              worth to you. Attach anything that says how you talk about the product &mdash; a brand
              guide, a positioning note, a deck. The last two numbers are the ones that set the
              ceiling, so they are the ones I will push back on.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`msg${m.role === "scout" ? " msg--scout" : ""}`}>
              <span className="msg__who">
                {m.role}
                <span className="msg__at mono">{m.at}</span>
              </span>
              <div>
                <p className="msg__body">{m.text}</p>
                {m.attachments && m.attachments.length > 0 && (
                  <div className="msg__files">
                    {m.attachments.map((f) => (
                      <FileChip key={f.name} file={f} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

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
          className="composer__field"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends, shift-enter breaks the line. These messages are a
            // paragraph or two, not an essay, and reaching for a button after
            // every one of them is the slowest part of the interaction.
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
          <span className="composer__hint">
            {over ? "drop to attach" : "enter sends · shift+enter for a line · files stay in this browser"}
          </span>
          <div style={{ display: "flex", gap: "var(--s-2)" }}>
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
            <button type="button" className="btn btn--ghost" onClick={() => inputRef.current?.click()}>
              Attach
            </button>
            <button type="button" className="btn" onClick={send}>
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
