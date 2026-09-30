"use client";

import { ChatIcon } from "./Icons";

export const OPEN_CHAT_EVENT = "assistant:open-chat";

/** Opens the chat widget; with `ask`, also sends that question. */
export function openChat(ask?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT, { detail: ask ? { question: ask } : {} }));
}

export default function OpenChatButton({ className, children, ask, icon = true }: {
  className?: string;
  children: React.ReactNode;
  ask?: string;
  icon?: boolean;
}) {
  return (
    <button onClick={() => openChat(ask)} className={className}>
      {icon && <ChatIcon className="h-5 w-5" />}
      {children}
    </button>
  );
}
