"use client";

import type { AgentEvent } from "@/lib/agents/types";
import type { Brief } from "@/lib/brief";
import type { ChatMessage } from "@/lib/demo";

/**
 * The business's own chats, kept in this browser.
 *
 * Each new campaign chat is saved here as it changes, so the sidebar can list
 * it and a reload lands back on the same conversation and agent run.
 */

/** One run of the agents inside a chat, placed after message `at`. */
export interface ChatRun {
  id: string;
  at: number;
  log: AgentEvent[];
  brief?: Brief;
}

export interface SavedChat {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
  brief: Brief;
  ready: boolean;
  log: AgentEvent[] | null;
  /** Where the agent run sits in the conversation: after this many messages. */
  runAt: number | null;
  runs?: ChatRun[];
}

const KEY = "scoutbar.chats";
export const CHATS_EVENT = "scoutbar:chats";

export function listChats(): SavedChat[] {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "[]") as SavedChat[];
    return all.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function getChat(id: string): SavedChat | undefined {
  return listChats().find((c) => c.id === id);
}

export function saveChat(chat: SavedChat): void {
  const rest = listChats().filter((c) => c.id !== chat.id);
  localStorage.setItem(KEY, JSON.stringify([chat, ...rest].slice(0, 30)));
  window.dispatchEvent(new Event(CHATS_EVENT));
}

export function deleteChat(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(listChats().filter((c) => c.id !== id)));
  window.dispatchEvent(new Event(CHATS_EVENT));
}

export const newChatId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
