"use client";

import { ChatIcon } from "./Icons";

export const OPEN_CHAT_EVENT = "assistant:open-chat";

// Opens the chat widget from anywhere on the page.
export default function OpenChatButton({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <button onClick={() => window.dispatchEvent(new Event(OPEN_CHAT_EVENT))} className={className}>
      <ChatIcon className="h-5 w-5" />
      {children}
    </button>
  );
}
