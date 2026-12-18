/**
 * Stub Phaser scene for headless simulation (Stage A).
 *
 * The real Enemy/Tower/Projectile classes only need a handful of scene
 * services (image/graphics factories, texture existence checks). This mock
 * satisfies them with chainable no-ops so the combat logic can run outside
 * a browser — see src/sim/BattleSim.ts.
 */

/** Chainable no-op game object: known methods are direct no-ops (fast),
 *  unknown props fall back to the proxy; property sets stick.
 *
 *  The unknown-prop fallback is deliberate (review n9): entities are
 *  greybox and only need factories/no-ops, and throwing on unknown methods
 *  would break the sim on benign property reads. If an entity ever starts
 *  depending on a real scene service, add it to MockScene/NOOP_METHODS
 *  explicitly instead of leaning on the fallback. */
const NOOP_METHODS = [
  'setScale', 'setDepth', 'setTint', 'setPosition', 'setRotation', 'setVisible',
  'setAlpha', 'setInteractive', 'setTexture', 'setOrigin', 'setText', 'destroy',
  'clear', 'fillStyle', 'fillCircle', 'fillRect', 'fillEllipse', 'fillTriangle',
  'fillRoundedRect', 'lineStyle', 'lineBetween', 'strokeCircle', 'strokeRect',
  'strokeRoundedRect', 'beginPath', 'moveTo', 'lineTo', 'strokePath', 'closePath',
  'arc', 'fadeIn',
] as const;

export function chainMock(scene: unknown): Record<string, unknown> {
  const state: Record<string, unknown> = {
    x: 0,
    y: 0,
    rotation: 0,
    scale: 1,
    alpha: 1,
    active: true,
    scene,
  };
  for (const name of NOOP_METHODS) state[name] = () => proxy;
  const proxy: Record<string, unknown> = new Proxy(state, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      return () => proxy;
    },
    set(target, prop: string, value) {
      target[prop] = value;
      return true;
    },
  }) as Record<string, unknown>;
  return proxy;
}

export interface MockScene {
  add: {
    image(...args: unknown[]): Record<string, unknown>;
    graphics(...args: unknown[]): Record<string, unknown>;
    rectangle(...args: unknown[]): Record<string, unknown>;
    text(...args: unknown[]): Record<string, unknown>;
    renderTexture(...args: unknown[]): Record<string, unknown>;
  };
  textures: {
    exists(key: string): boolean;
    get(key: string): { getSourceImage(): { width: number } };
  };
  tweens: { add(...args: unknown[]): void; killTweensOf(...args: unknown[]): void };
  time: { addEvent(...args: unknown[]): void; delayedCall(...args: unknown[]): void };
}

/**
 * @param withArt when true, texture existence checks pass (exercises the
 *  full-color art paths); when false, procedural fallbacks are used.
 */
export function mockScene(withArt = false): MockScene {
  const scene: Partial<MockScene> = {};
  const self = scene as MockScene;
  const make = (): Record<string, unknown> => chainMock(self);
  scene.add = {
    image: make,
    graphics: make,
    rectangle: make,
    text: make,
    renderTexture: make,
  };
  scene.textures = {
    exists: (key: string) =>
      withArt &&
      (key.startsWith('tower-') ||
        key.startsWith('unit-') ||
        key.startsWith('tile_') ||
        key.startsWith('portrait_') ||
        key.startsWith('ground_')),
    get: () => ({ getSourceImage: () => ({ width: 80 }) }),
  };
  scene.tweens = { add: () => {}, killTweensOf: () => {} };
  scene.time = { addEvent: () => {}, delayedCall: () => {} };
  return self;
}