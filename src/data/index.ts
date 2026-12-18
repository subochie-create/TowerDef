/**
 * Typed access to all game data. Content lives in JSON; this module is the
 * single typed entry point systems use.
 */
import type {
  AchievementDef,
  CodexEntry,
  EnemyDef,
  MapDef,
  PerkDef,
  SkillNodeDef,
  SpellDef,
  StoryBeat,
  TowerDef,
} from '../core/types';

import towersJson from './towers.json';
import enemiesJson from './enemies.json';
import spellsJson from './spells.json';
import perksJson from './perks.json';
import skilltreeJson from './skilltree.json';
import whistleworksJson from './maps/01-whistleworks.json';
import foundryJson from './maps/02-foundry-floor.json';
import aqueductJson from './maps/03-aqueduct.json';
import skybridgeJson from './maps/04-skybridge.json';
import foundrykingsJson from './maps/05-foundrykings.json';
import bastionJson from './maps/06-bastion.json';
import riversideJson from './maps/07-riverside.json';
import spireJson from './maps/08-spire.json';
import story1Json from './story/act1.json';
import story2Json from './story/act2.json';
import story3Json from './story/act3.json';
import story4Json from './story/act4.json';
import story5Json from './story/act5.json';
import codexJson from './codex.json';
import achievementsJson from './achievements.json';

export const TOWERS = towersJson as TowerDef[];
export const ENEMIES = enemiesJson as EnemyDef[];
export const SPELLS = spellsJson as SpellDef[];
export const PERKS = perksJson as PerkDef[];
export const SKILL_NODES = skilltreeJson as SkillNodeDef[];
export const CODEX = codexJson as CodexEntry[];
export const ACHIEVEMENTS = achievementsJson as AchievementDef[];

export const MAPS: MapDef[] = (
  [
    whistleworksJson,
    foundryJson,
    aqueductJson,
    skybridgeJson,
    foundrykingsJson,
    bastionJson,
    riversideJson,
    spireJson,
  ] as MapDef[]
).sort((a, b) => a.order - b.order);

/** storyKey → beats (intro/mid/outro in playback order) */
export const STORY = {
  ...(story1Json as Record<string, StoryBeat[]>),
  ...(story2Json as Record<string, StoryBeat[]>),
  ...(story3Json as Record<string, StoryBeat[]>),
  ...(story4Json as Record<string, StoryBeat[]>),
  ...(story5Json as Record<string, StoryBeat[]>),
};

export const towerById = new Map(TOWERS.map((t) => [t.id, t]));
export const enemyById = new Map(ENEMIES.map((e) => [e.id, e]));
export const spellById = new Map(SPELLS.map((s) => [s.id, s]));
export const nodeById = new Map(SKILL_NODES.map((n) => [n.id, n]));
export const mapById = new Map(MAPS.map((m) => [m.id, m]));
export const codexById = new Map(CODEX.map((c) => [c.id, c]));

export function beatsFor(storyKey: string | undefined): StoryBeat[] {
  if (!storyKey) return [];
  return STORY[storyKey] ?? [];
}

/** Look up a single beat by id across all story files. */
export function beatById(id: string): StoryBeat | undefined {
  for (const beats of Object.values(STORY)) {
    const found = beats.find((b) => b.id === id);
    if (found) return found;
  }
  return undefined;
}

const SPEAKER_CODEX: Record<string, string> = {
  'Wren Halloway': 'char-wren',
  'Gideon Marlowe': 'char-marlowe',
  Kestrel: 'char-kestrel',
  'Baron Aldric Thorne': 'char-thorne',
  Cogsworth: 'char-cogsworth',
};

/** Codex entry unlocked when a speaker appears in dialogue. */
export function codexIdForSpeaker(speaker: string): string | undefined {
  return SPEAKER_CODEX[speaker];
}
