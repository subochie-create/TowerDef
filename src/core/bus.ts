import { EventBus } from './EventBus';
import type { GameEventMap } from './types';

/** App-wide event bus. Systems emit; UI/progression listen. */
export const bus = new EventBus<GameEventMap>();
