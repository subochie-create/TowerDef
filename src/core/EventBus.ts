/**
 * Minimal typed event bus. Systems emit; UI/progression listen.
 * Keeps gameplay code free of scene/UI references.
 */
export class EventBus<M extends Record<string, unknown>> {
  private handlers = new Map<keyof M, Set<(payload: never) => void>>();

  /** Subscribe. Returns an unsubscribe function. */
  on<K extends keyof M>(type: K, fn: (payload: M[K]) => void): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(fn as (payload: never) => void);
    return () => this.off(type, fn);
  }

  off<K extends keyof M>(type: K, fn: (payload: M[K]) => void): void {
    this.handlers.get(type)?.delete(fn as (payload: never) => void);
  }

  emit<K extends keyof M>(type: K, payload: M[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const fn of set) {
      (fn as (payload: M[K]) => void)(payload);
    }
  }

  clear(): void {
    this.handlers.clear();
  }
}
