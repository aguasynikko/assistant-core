"use client";

import { MessageSquare } from "lucide-react";

export const OPEN_CHAT_EVENT = "assistant:open-chat";
/** Element online banking provides for the docked In-app assistant (ChatWidget `docked`). */
export const ASSISTANT_DOCK_ID = "in-app-assistant";

/** Opens the chat widget; with `ask`, puts that question in the input for the customer to send. */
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
      {icon && <MessageSquare className="h-5 w-5" />}
      {children}
    </button>
  );
}
