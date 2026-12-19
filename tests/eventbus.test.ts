import { describe, expect, it } from 'vitest';
import { EventBus } from '../src/core/EventBus';

interface TestMap {
  ping: { n: number };
  boom: undefined;
}

/**
 * R6: the bus is the app-wide integration seam and emit() runs from inside
 * the game loop — one throwing handler must not abort the remaining
 * handlers or propagate into the emitter.
 */
describe('EventBus handler isolation', () => {
  it('a throwing handler neither skips the remaining handlers nor propagates', () => {
    const bus = new EventBus<TestMap>();
    const seen: number[] = [];
    bus.on('ping', () => {
      throw new Error('bad handler');
    });
    bus.on('ping', () => seen.push(1));
    bus.on('ping', () => seen.push(2));
    expect(() => bus.emit('ping', { n: 1 })).not.toThrow();
    expect(seen).toEqual([1, 2]);
  });

  it('subscribers added during an emit do not receive the in-flight event', () => {
    const bus = new EventBus<TestMap>();
    const late: number[] = [];
    bus.on('ping', () => {
      bus.on('ping', () => late.push(1));
    });
    bus.emit('ping', { n: 1 });
    expect(late).toEqual([]); // snapshot iteration: late subscriber waits for the next emit
    bus.emit('ping', { n: 2 });
    expect(late).toEqual([1]);
  });

  it('unsubscribing a handler during an emit is safe', () => {
    const bus = new EventBus<TestMap>();
    let other = 0;
    const off = bus.on('ping', () => {
      off();
      throw new Error('self-removing handler');
    });
    bus.on('ping', () => other++);
    expect(() => bus.emit('ping', { n: 1 })).not.toThrow();
    expect(other).toBe(1);
    // the removed handler stays removed for subsequent emits
    expect(() => bus.emit('ping', { n: 2 })).not.toThrow();
    expect(other).toBe(2);
  });

  it('errors are logged at most once per event type (no per-frame spam)', () => {
    const bus = new EventBus<TestMap>();
    bus.on('ping', () => {
      throw new Error('always throws');
    });
    const errors: unknown[] = [];
    const spy = (msg: string): void => {
      errors.push(msg);
    };
    const origError = console.error;
    console.error = spy as typeof console.error;
    try {
      bus.emit('ping', { n: 1 });
      bus.emit('ping', { n: 2 });
      bus.emit('ping', { n: 3 });
    } finally {
      console.error = origError;
    }
    expect(errors.length).toBe(1);
  });
});
