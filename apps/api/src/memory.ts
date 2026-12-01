// Short per-session memory so a follow-up like "and for kids?" can be rewritten into a
// standalone search. Kept in memory: it is lost on restart, and that is acceptable for a
// chat of a few turns.

export interface Turn {
  readonly question: string;
  readonly answer: string;
}

interface Session {
  turns: Turn[];
  touchedAt: number;
}

export class SessionMemory {
  private readonly sessions = new Map<string, Session>();

  constructor(
    private readonly maxTurns: number,
    private readonly ttlMs: number,
    private readonly maxSessions = 1000,
    private readonly now: () => number = Date.now,
  ) {}

  get(sessionId: string): readonly Turn[] {
    const session = this.sessions.get(sessionId);
    if (!session) return [];
    if (this.now() - session.touchedAt > this.ttlMs) {
      this.sessions.delete(sessionId);
      return [];
    }
    return session.turns;
  }

  append(sessionId: string, turn: Turn): void {
    const turns = [...this.get(sessionId), turn].slice(-this.maxTurns);
    // Delete then set moves the session to the end of the Map, so the first key is the oldest.
    this.sessions.delete(sessionId);
    this.sessions.set(sessionId, { turns, touchedAt: this.now() });
    if (this.sessions.size > this.maxSessions) {
      const oldest = this.sessions.keys().next().value;
      if (oldest !== undefined) this.sessions.delete(oldest);
    }
  }
}
