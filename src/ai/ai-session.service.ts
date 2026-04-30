import { Injectable } from '@nestjs/common';

export interface ConversationMessage {
  role: 'user' | 'model';
  text: string;
}

interface SessionEntry {
  messages: ConversationMessage[];
  lastAccessedAt: number;
}

@Injectable()
export class AiSessionService {
  private readonly sessions = new Map<string, SessionEntry>();
  private readonly maxMessages = 20;
  private readonly ttlMs = 30 * 60 * 1000; // 30 minutes

  getHistory(sessionId: string): ConversationMessage[] {
    const entry = this.sessions.get(sessionId);
    if (!entry || Date.now() - entry.lastAccessedAt > this.ttlMs) {
      return [];
    }
    return entry.messages;
  }

  appendMessage(sessionId: string, message: ConversationMessage): void {
    const now = Date.now();
    const entry = this.sessions.get(sessionId);
    const messages =
      entry && now - entry.lastAccessedAt <= this.ttlMs ? entry.messages : [];

    messages.push(message);

    // Keep last N messages to avoid token overflow
    const trimmed =
      messages.length > this.maxMessages
        ? messages.slice(messages.length - this.maxMessages)
        : messages;

    this.sessions.set(sessionId, { messages: trimmed, lastAccessedAt: now });
    this.cleanup(now);
  }

  private cleanup(now: number): void {
    if (this.sessions.size < 500) {
      return;
    }
    for (const [id, entry] of this.sessions.entries()) {
      if (now - entry.lastAccessedAt > this.ttlMs) {
        this.sessions.delete(id);
      }
    }
  }
}
