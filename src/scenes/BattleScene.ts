import Phaser from 'phaser';
import { audio, MUSIC_KEYS } from '../core/AudioManager';
import { bus } from '../core/bus';
import { saveManager } from '../core/SaveManager';
import { feelFlags } from '../core/flags';
import { showAchievementToast } from '../ui/toast';
import type { ChallengeMods } from '../core/Daily';
import { DIFFICULTIES, type DifficultyId, type DifficultyMods } from '../core/Difficulty';
import { spellCooldown, starsForRun, towerCost, waveReward, PREP_GOLD, ZERO_MODIFIERS } from '../core/Balance';
import { Rng } from '../core/Rng';
import {
  GAME_W,
  GAME_H,
  PLAY_BOTTOM,
  PLAY_TOP,
  type MapAtmosphere,
  type MapDef,
  type PerkDef,
  type Point,
  type SpellDef,
  type TreeModifiers,
} from '../core/types';
import { CODEX, enemyById, mapById, towerById, PERKS, SPELLS, TOWERS } from '../data';
import { Enemy } from '../entities/Enemy';
import { Projectile, type ProjectileSpec } from '../entities/Projectile';
import { Tower, TARGETING_MODES, type TowerPerkMults } from '../entities/Tower';
import { bestAura } from '../entities/Auras';
import { SpellBar, type SpellSlotState } from '../ui/SpellBar';
import { makeButton } from '../ui/Button';
import { BRASS, drawBrassFrame } from '../ui/panel';
import { GROUND_KEYS, MAP_TILES, GRADING_ALPHA, GRADING_COLOR, GRADING_SCALE, DARKNESS_SCALE, AMBIENT_LIFT_ALPHA, GROUND_CALM_ALPHA, PATH_STYLES, DEFAULT_PATH_STYLE } from '../art/config';
import {
  cellCenter,
  cellIndex,
  createGridState,
  isPlacementValid,
  nearestOpenCell,
  routeFor,
  worldToCell,
  type GridState,
} from '../pathing/GridPath';
import { WaypointPath } from '../pathing/WaypointPath';
import { WaveDirector } from '../waves/WaveDirector';
import { generateEndlessWaves } from '../waves/endless';
import { Hud } from '../ui/Hud';
import { SelectionPanel, isOverSelectionPanel } from '../ui/SelectionPanel';
import { TowerPanel } from '../ui/TowerPanel';

interface Effect {
  ttl: number;
  max: number;
  render: (g: Phaser.GameObjects.Graphics, alpha: number) => void;
  /** draw on the additive glow layer instead of the plain fx layer */
  additive?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  color: number;
  kind: 'steam' | 'dust' | 'debris' | 'shard' | 'spark' | 'ember' | 'flash' | 'rain' | 'shimmer';
  grow?: number;
  grav?: number;
  alpha?: number;
}

const DEFAULT_ATMOS: MapAtmosphere = {
  gradingColor: GRADING_COLOR,
  gradingAlpha: GRADING_ALPHA,
  particles: 'soot',
  lightPools: 2,
  darkness: 0.2,
};

export interface RunStats {
  wave: number;
  totalWaves: number;
  gold: number;
  goldEarned: number;
  integrity: number;
  maxIntegrity: number;
  leaks: number;
  towers: number;
}

export interface BattleData {
  mapId: string;
  difficulty: DifficultyId;
  mods?: TreeModifiers;
  unlockedSpells?: string[];
  /** mid-battle story beat shown once at the halfway wave */
  midBeatId?: string;
  /** live snapshot for the pause overlay (not used when starting a battle) */
  stats?: RunStats;
  /** endless/survival mode: generated scaling waves instead of the campaign list */
  endless?: boolean;
  /** daily challenge: enemy/economy modifiers layered on top of difficulty */
  challenge?: ChallengeMods;
  /** daily challenge date key (forwarded to ResultScene to record the best) */
  dailyKey?: string;
}

const INTERMISSION = 4;

export class BattleScene extends Phaser.Scene {
  private map!: MapDef;
  private diff!: DifficultyMods;
  /** endless/survival mode flag (generated waves, no campaign story beats) */
  private endless = false;
  /** daily-challenge date key, forwarded to the results screen */
  private dailyKey: string | undefined;
  /** the payload this battle was started with, for faithful pause/restart */
  private startData: BattleData | null = null;
  /** pointer that armed placement/spell targeting, for drag-release only */
  private dragPointerId: number | null = null;
  /** pointers whose press was consumed (reveal-skip, modal) — their release must not act */
  private consumedPointers = new Set<number>();
  private mods: TreeModifiers = ZERO_MODIFIERS;

  private tracks: WaypointPath[] = [];
  private grid: GridState | null = null;
  private director!: WaveDirector;

  private enemies: Enemy[] = [];
  private towers: Tower[] = [];
  private projectiles: Projectile[] = [];
  private effects: Effect[] = [];
  private fx!: Phaser.GameObjects.Graphics;

  /** particle system: steam, dust, debris, shards, sparks, embers */
  private particles: Particle[] = [];
  private decals: { x: number; y: number; r: number; life: number; max: number }[] = [];
  private vents: Point[] = [];
  private pools: { x: number; y: number }[] = [];
  private atmoKind: 'soot' | 'embers' | 'wisps' = 'soot';
  private ventTimer = 1;
  private atmoTimer = 0;
  private hitstopTimer = 0;
  private slowmoTimer = 0;
  private decalG!: Phaser.GameObjects.Graphics;
  private shadowG!: Phaser.GameObjects.Graphics;
  private glow!: Phaser.GameObjects.Graphics;
  private vignette!: Phaser.GameObjects.Graphics;
  private bannerText?: Phaser.GameObjects.Text;
  private bannerSub?: Phaser.GameObjects.Text;
  private bossG!: Phaser.GameObjects.Graphics;
  private bossName?: Phaser.GameObjects.Text;
  private bossNameLast = '';

  // --- environment & decor (Tier 2) ---
  private envG!: Phaser.GameObjects.Graphics;
  private envGearAngle = 0;
  private gears: { x: number; y: number; r: number; teeth: number; speed: number; offset: number }[] = [];
  private lamps: Point[] = [];
  /** spinning ventilation fans (blades animate on the env layer) */
  private fans: { x: number; y: number; angle: number; speed: number; img?: Phaser.GameObjects.Image }[] = [];
  /** gate-side warning beacons (painted props, flicker on the glow layer) */
  private beacons: Point[] = [];
  private clouds: { x: number; y: number; v: number }[] = [];
  private weldPoint: Point | null = null;
  private weldTimer = 2;

  // --- Tier 3: route preview, smog parallax, skybridge lightning ---
  private pathPreview = false;
  private pathG!: Phaser.GameObjects.Graphics;
  private smogTop!: Phaser.GameObjects.Graphics;
  private smog: { x: number; y: number; v: number; a: number }[] = [];
  private lightningTimer = 8;
  /** aqueduct easter egg: a steam locomotive crosses between waves */
  private trainX = -1;
  private trainTimer = 12;
  /** spawn portals: swirling gear rings that charge before each spawn */
  private portals: Point[] = [];
  private portalGlow = 0;

  // --- Tier 2b: lighting pass & weather ---
  private lightRT!: Phaser.GameObjects.RenderTexture;
  private flashLights: { x: number; y: number; size: 'light_s' | 'light_m' | 'light_l'; ttl: number; max: number }[] = [];
  /** expanding rings at leak points (salience: integrity loss) */
  private leakPulses: { x: number; y: number; ttl: number; max: number }[] = [];
  /** boss nameplates that follow their enemy for a few seconds */
  private bossPlates: { text: Phaser.GameObjects.Text; enemy: Enemy; ttl: number }[] = [];
  private darknessAlpha = 0.2;
  private weatherKind: 'rain' | 'fog' | 'shimmer' | null = null;
  private weatherTimer = 0;
  private floatsActive = 0;
  /** per-tower damage for the results breakdown */
  private towerDamage = new Map<Tower, number>();
  private goldEarned = 0;
  /** first-run coach marks: -1 = done/skipped */
  private coachStep = -1;
  private coachText?: Phaser.GameObjects.Text;
  /** battlefield-reveal camera pan before the first wave */
  private revealing = false;
  private revealTween?: Phaser.Tweens.Tween;
  /** particle density from settings (0.3 / 0.6 / 1) */
  private qualityFactor = 1;
  /** temporary gear spin-up on victory */
  private envGearBoost = 1;
  private victoryFxTimer = 0;

  private gold = 0;
  private integrity = 0;
  private maxIntegrity = 0;
  private leaks = 0;
  /** gold/integrity as of the last HUD refresh; the sweepEnemies tail emits
   *  only when these drift (review R4: no unconditional per-frame bus emits) */
  private hudGold = 0;
  private hudIntegrity = 0;
  /** cell → isPlacementValid cache, cleared wholesale whenever the tower set
   *  changes (placing a tower can change OTHER cells' validity — review R12).
   *  Caches isPlacementValid only, never the whole canPlaceAt result: the
   *  enemy-on-cell scan must stay live. Valid only for the no-extraBlocked
   *  call shape — the sole call site (canPlaceAt) passes none. */
  private placementMemo = new Map<number, boolean>();

  private speed = 1;
  private gameOver = false;
  private waveRewardMult = 1;

  private placingId: string | null = null;
  private ghost!: Phaser.GameObjects.Graphics;
  /** translucent tower render shown at the snapped placement point */
  private ghostImg!: Phaser.GameObjects.Image;
  private selected: Tower | null = null;

  private hud!: Hud;
  private towerPanel!: TowerPanel;
  private selectionPanel!: SelectionPanel;
  private debugText!: Phaser.GameObjects.Text;
  private debugOpen = false;
  private unsubs: (() => void)[] = [];

  private perkMults: TowerPerkMults = { damage: 1, fireRate: 1, range: 1 };

  // --- spells & perks (Phase 3) ---
  private rng = new Rng();
  private unlockedSpells: string[] = [];
  private spellDefs: SpellDef[] = [];
  private spellCdLeft = new Map<string, number>();
  private spellCdTotal = new Map<string, number>();
  private targetingSpell: SpellDef | null = null;
  private spellBar: SpellBar | null = null;
  private blasts: { timer: number; x: number; y: number; radius: number; damage: number }[] = [];
  private perkOffer: { onDone: () => void } | null = null;
  private perkObjects: Phaser.GameObjects.GameObject[] = [];
  private goldPerSec = 0;
  private repairPerWave = 0;
  private perkSpellCd = 1;

  // --- story (Phase 4) ---
  private midBeatId: string | undefined;
  private midWave = 0;
  private midShown = false;
  private lastRewardedWave = -1;

  constructor() {
    super('BattleScene');
  }

  init(data: BattleData): void {
    const map = mapById.get(data.mapId);
    if (!map) throw new Error(`Unknown map: ${data.mapId}`);
    this.map = map;
    this.diff = DIFFICULTIES[data.difficulty] ?? DIFFICULTIES.engineer;
    this.mods = data.mods ?? ZERO_MODIFIERS;
    this.unlockedSpells = data.unlockedSpells ?? [];
    this.midBeatId = data.midBeatId;
    this.endless = !!data.endless;
    this.dailyKey = data.dailyKey;
    this.startData = data;
    // daily challenge: layer the modifier stack on top of the base difficulty
    if (data.challenge) {
      const c = data.challenge;
      const base = this.diff;
      this.diff = {
        ...base,
        hp: base.hp * (c.hp ?? 1),
        speed: base.speed * (c.speed ?? 1),
        gold: base.gold * (c.gold ?? 1),
        integrity: Math.max(1, base.integrity + (c.integrity ?? 0)),
      };
    }
  }

  create(): void {
    this.enemies = [];
    this.towers = [];
    this.projectiles = [];
    this.effects = [];
    this.gameOver = false;
    this.speed = 1;
    this.placingId = null;
    this.selected = null;
    this.leaks = 0;
    // scene instances are reused across restarts: reset run-scoped state too
    // (goldEarned/floatsActive otherwise accumulate or ratchet between runs)
    this.goldEarned = 0;
    this.floatsActive = 0;
    this.towerDamage.clear();
    this.debugOpen = false;
    this.hitstopTimer = 0;
    this.slowmoTimer = 0;
    this.dragPointerId = null;
    this.consumedPointers.clear();
    this.waveRewardMult = 1;
    this.placementMemo.clear();
    this.targetingSpell = null;
    this.blasts = [];
    this.goldPerSec = 0;
    this.repairPerWave = 0;
    this.perkSpellCd = 1;
    this.perkOffer = null;
    this.perkMults = { damage: 1, fireRate: 1, range: 1 };
    this.midShown = false;
    this.lastRewardedWave = -1;
    this.midWave = Math.ceil(this.map.waves.length / 2);
    // scene instances are reused across restarts: drop stale display refs
    this.bannerText = undefined;
    this.bannerSub = undefined;
    this.bossName = undefined;
    this.bossNameLast = '';

    // --- routes -----------------------------------------------------------
    if (this.map.type === 'fixed') {
      this.tracks = this.map.paths.map((p) => new WaypointPath(p));
    } else {
      const g = this.map.grid!;
      this.grid = createGridState(g.blocked, g.entries, g.goals);
    }
    const entryCount =
      this.map.type === 'fixed' ? this.tracks.length : this.grid!.entries.length;
    const waves = this.endless ? generateEndlessWaves(this.map) : this.map.waves;
    this.director = new WaveDirector(waves, entryCount);

    // --- economy ----------------------------------------------------------
    this.gold = Math.round(PREP_GOLD * this.diff.gold) + this.mods.startGold;
    this.maxIntegrity = this.diff.integrity + this.mods.integrity;
    this.integrity = this.maxIntegrity;
    this.hudGold = this.gold;
    this.hudIntegrity = this.integrity;

    // --- world visuals ----------------------------------------------------
    this.drawGround();
    if (this.map.type === 'fixed') this.drawFixedMap();
    else this.drawOpenMap();
    this.drawComposition();
    this.drawFraming();

    // per-map atmosphere: soot grading + ambient field + light pools
    const atmo = this.map.atmosphere ?? DEFAULT_ATMOS;
    const act = Math.min(MUSIC_KEYS.length, Math.max(1, this.map.act ?? 1));
    audio.playMusic(`music_act${act}`);
    // readability pass: the authored grading/darkness alphas crush mid-tones
    // under the screen-blend lift; scale both down so gameplay objects keep
    // value separation against the ground (see art/config.ts)
    this.add
      .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, atmo.gradingColor, atmo.gradingAlpha * GRADING_SCALE)
      .setDepth(16);
    // tonal lift: one screen-blend pass raises the blacks toward cool smog
    // blue — cool ambient against the warm practicals (lamps, pools, ember
    // particles) — instead of the stacked-dimming look grading + darkness
    // alone produced
    this.add
      .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x2a3550, AMBIENT_LIFT_ALPHA)
      .setBlendMode(Phaser.BlendModes.SCREEN)
      .setDepth(16);

    // steam vents (ambient puffs)
    const ventRng = new Rng(this.map.order * 7919 + 101);
    this.vents = Array.from({ length: 6 }, () => ({
      x: ventRng.float(60, GAME_W - 60),
      y: ventRng.float(PLAY_TOP + 40, PLAY_BOTTOM - 40),
    }));
    this.pools = Array.from({ length: atmo.lightPools }, () => ({
      x: ventRng.float(80, GAME_W - 80),
      y: ventRng.float(PLAY_TOP + 50, PLAY_BOTTOM - 50),
    }));
    this.atmoKind = atmo.particles;
    this.darknessAlpha = (atmo.darkness ?? 0.2) * DARKNESS_SCALE;
    this.weatherKind = atmo.weather ?? null;
    this.weatherTimer = 0;
    this.flashLights = [];
    this.leakPulses = [];
    this.bossPlates = [];
    const settings = saveManager.load().settings;
    this.qualityFactor =
      settings.quality === 'low' ? 0.3 : settings.quality === 'medium' ? 0.6 : 1;
    feelFlags.shake = settings.shake;
    feelFlags.flash = settings.flash;
    feelFlags.floaters = settings.floaters;
    feelFlags.colorblind = settings.colorblind;
    this.envGearBoost = 1;
    this.victoryFxTimer = 0;
    this.particles = [];
    this.decals = [];
    this.ventTimer = 0.5;
    this.clouds = [];
    this.gears = [];
    this.lamps = [];
    this.fans = [];
    this.beacons = [];
    this.envGearAngle = 0;
    this.weldTimer = 2;
    this.pathPreview = false;
    this.smog =
      this.map.type === 'open'
        ? Array.from({ length: 2 }, (_, i) => ({
            x: ventRng.float(0, GAME_W),
            y: PLAY_TOP + 120 + i * 260,
            v: 3 + i * 2,
            a: 0.05 - i * 0.015,
          }))
        : [];
    this.lightningTimer = 6 + Math.random() * 8;
    this.trainX = -1;
    this.trainTimer = 8 + Math.random() * 8;

    // spawn portals (fixed: track heads; open: entry cells)
    this.portals = [];
    if (this.map.type === 'fixed') {
      for (const track of this.tracks) {
        const s = track.points[0];
        this.portals.push({ x: Phaser.Math.Clamp(s.x, 16, GAME_W - 16), y: s.y });
      }
    } else if (this.grid) {
      for (const e of this.grid.entries) {
        const p = cellCenter(cellIndex(e.col, e.row, this.grid.cols), this.grid);
        this.portals.push({ x: p.x, y: p.y });
      }
    }
    this.portalGlow = 0;
    // painted spawn-portal ring beneath the additive glow pulse
    if (this.textures.exists('fx_spawn_portal')) {
      for (const pt of this.portals) {
        this.add.image(pt.x, pt.y, 'fx_spawn_portal').setScale(76 / 256).setDepth(8);
      }
    }

    this.decalG = this.add.graphics().setDepth(1);
    this.shadowG = this.add.graphics().setDepth(2);
    this.envG = this.add.graphics().setDepth(3);
    this.fx = this.add.graphics().setDepth(20);
    this.glow = this.add.graphics().setDepth(19).setBlendMode(Phaser.BlendModes.ADD);
    this.vignette = this.add.graphics().setDepth(17);
    this.ghost = this.add.graphics().setDepth(30);
    this.ghostImg = this.add.image(0, 0, 'square').setDepth(29).setVisible(false);
    this.bossG = this.add.graphics().setDepth(55);
    this.pathG = this.add.graphics().setDepth(2);
    this.smogTop = this.add.graphics().setDepth(16);
    // darkness mask over the world; light sources erase holes into it.
    // RenderTexture inherits Image's 0.5 origin — pin it to the top-left so
    // texture coords match world coords.
    this.lightRT = this.add
      .renderTexture(0, 0, GAME_W, GAME_H)
      .setOrigin(0, 0)
      .setDepth(16);

    if (this.map.type === 'open') {
      this.clouds = Array.from({ length: 3 }, (_, i) => ({
        x: ventRng.float(0, GAME_W),
        y: PLAY_TOP + 60 + i * 180,
        v: 6 + i * 3,
      }));
    }
    this.drawDecor();

    // --- UI ---------------------------------------------------------------
    this.hud = new Hud(this, {
      onToggleSpeed: () => this.toggleSpeed(),
      onPause: () => this.pauseGame(),
      onNextWave: () => this.onWaveButton(),
    });
    // Spell defs resolve BEFORE the tower panel: the panel reserves the left
    // strip for the spell bar from the unlocked count — reading the empty
    // initial field here used to slip card 1 underneath the spell slots
    this.spellDefs = SPELLS.filter((s) => this.unlockedSpells.includes(s.id));
    this.spellCdLeft.clear();
    this.spellCdTotal.clear();
    const costOf = (id: string) => towerCost(towerById.get(id)!.buildCost, this.mods);
    this.towerPanel = new TowerPanel(this, TOWERS, { onSelect: (id, pointerId) => this.startPlacement(id, pointerId), onCancel: () => this.cancelPlacement() }, costOf, this.spellDefs.length);
    this.selectionPanel = new SelectionPanel(this, {
      onUpgrade: () => this.upgradeSelected(),
      onSell: () => this.sellSelected(),
      onCycleTargeting: () => this.cycleTargeting(),
    });
    this.debugText = this.add
      .text(GAME_W - 12, PLAY_TOP + 8, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#8292b0',
      })
      .setOrigin(1, 0)
      .setDepth(70)
      .setVisible(false);
    this.add
      .text(12, PLAY_BOTTOM - 8, 'P — route preview', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#4a5878',
      })
      .setOrigin(0, 1)
      .setDepth(61);

    // --- spells -------------------------------------------------------------
    for (const s of this.spellDefs) {
      const total = spellCooldown(s.cooldown, this.mods) * this.perkSpellCd;
      this.spellCdLeft.set(s.id, 0);
      this.spellCdTotal.set(s.id, total);
    }
    if (this.spellDefs.length > 0) {
      this.spellBar = new SpellBar(this, this.spellDefs, (id, pointerId) => this.pickSpell(id, pointerId));
    }

    this.bindEvents();
    this.bindInput();
    this.refreshHud();
    this.battlefieldReveal();
    this.initCoach();
  }

  /** Pre-wave camera work: a brief pan from the spawn side to the base. */
  private battlefieldReveal(): void {
    const cam = this.cameras.main;
    this.revealing = true;

    // from: portal centroid → to: goal centroid
    const from: Point = { x: GAME_W / 2, y: GAME_H / 2 };
    const to: Point = { x: GAME_W / 2, y: GAME_H / 2 };
    if (this.portals.length > 0) {
      let sx = 0;
      let sy = 0;
      for (const p of this.portals) {
        sx += p.x;
        sy += p.y;
      }
      from.x = sx / this.portals.length;
      from.y = sy / this.portals.length;
    }
    const goals: Point[] = [];
    if (this.map.type === 'fixed') {
      for (const track of this.tracks) {
        const e = track.points[track.points.length - 1];
        goals.push({ x: Phaser.Math.Clamp(e.x, 16, GAME_W - 16), y: e.y });
      }
    } else if (this.grid) {
      for (const goal of this.grid.goals) {
        goals.push(cellCenter(cellIndex(goal.col, goal.row, this.grid.cols), this.grid));
      }
    }
    if (goals.length > 0) {
      let sx = 0;
      let sy = 0;
      for (const p of goals) {
        sx += p.x;
        sy += p.y;
      }
      to.x = sx / goals.length;
      to.y = sy / goals.length;
    }

    cam.setZoom(1.16);
    cam.centerOn(from.x, from.y);
    const proxy = { t: 0 };
    this.revealTween = this.tweens.add({
      targets: proxy,
      t: 1,
      duration: 1300,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        if (!this.revealing) return;
        cam.centerOn(
          from.x + (to.x - from.x) * proxy.t,
          from.y + (to.y - from.y) * proxy.t,
        );
      },
      onComplete: () => this.endReveal(),
    });
  }

  /** Snap the camera back to the default framing (also ends the reveal). */
  private endReveal(): void {
    if (!this.revealing) return;
    this.revealing = false;
    this.revealTween?.stop();
    this.revealTween = undefined;
    this.cameras.main.setZoom(1);
    this.cameras.main.centerOn(GAME_W / 2, GAME_H / 2);
  }

  // ---------------------------------------------------------------- visuals

  /** Ground layer: per-map biome tile (generated packs), hash-varied
   *  Kenney tiles as fallback. */
  private drawGround(): void {
    const tileKey = MAP_TILES[this.map.id];
    if (tileKey && this.textures.exists(tileKey)) {
      const tile = 128;
      for (let cy = PLAY_TOP; cy < PLAY_BOTTOM; cy += tile) {
        for (let cx = 0; cx < GAME_W; cx += tile) {
          this.add.image(cx + tile / 2, cy + tile / 2, tileKey).setDepth(0);
        }
      }
    } else if (this.textures.exists(GROUND_KEYS[0])) {
      const tile = 64;
      for (let cy = PLAY_TOP; cy < PLAY_BOTTOM; cy += tile) {
        for (let cx = 0; cx < GAME_W; cx += tile) {
          const h = ((cx * 73856093) ^ (cy * 19349663)) >>> 0;
          this.add
            .image(cx + tile / 2, cy + tile / 2, GROUND_KEYS[h % GROUND_KEYS.length])
            .setDepth(0);
        }
      }
    } else {
      return;
    }
    // calm the tile wallpaper: painted biome tiles carry strong repeating
    // features (rail bands, ember seams) that compete with the enemy path at
    // a glance. A flat low-alpha wash (added before the path graphics) drops
    // ground contrast so paths, towers and enemies own the value hierarchy.
    this.add
      .rectangle(GAME_W / 2, (PLAY_TOP + PLAY_BOTTOM) / 2, GAME_W, PLAY_BOTTOM - PLAY_TOP, 0x14100c, GROUND_CALM_ALPHA)
      .setDepth(0);
  }

  /**
   * Composition pass (P6 slice 2): seeded ground decals break the tile
   * wallpaper and a few landmark anchors give each map a focal point. All
   * procedural here; the painted decal and landmark sheets (ART_PROMPTS §18)
   * take over automatically via exists() once they land.
   */
  private drawComposition(): void {
    const rng = new Rng(this.map.order * 104729 + 7);
    const decals = this.add.graphics().setDepth(1);
    const marks = this.add.graphics().setDepth(2);

    // muted, low-sat palettes: these sit under units and grading
    const sets: Record<string, string[]> = {
      whistleworks: ['oil', 'soot', 'scrape'],
      foundry: ['soot', 'rust', 'grease'],
      aqueduct: ['oil', 'coolant', 'scrape'],
      skybridge: ['scrape', 'grease', 'oil'],
      foundrykings: ['soot', 'rust', 'oil'],
      bastion: ['oil', 'soot', 'scrape'],
      riverside: ['oil', 'coolant', 'grease'],
      spire: ['scrape', 'grease', 'coolant'],
    };
    const colors: Record<string, number> = {
      oil: 0x120d08,
      soot: 0x17110b,
      rust: 0x6e4f2f,
      grease: 0x241a12,
      scrape: 0x9aa4b8,
      coolant: 0x4f7a6a,
    };
    const alphas: Record<string, number> = {
      oil: 0.22,
      soot: 0.2,
      rust: 0.16,
      grease: 0.18,
      scrape: 0.1,
      coolant: 0.12,
    };

    // anchors: track points on fixed maps, free cells on open fields
    const anchors: { x: number; y: number }[] = [];
    if (this.map.type === 'fixed') {
      for (const path of this.map.paths) {
        for (let i = 0; i < path.length; i += 2) anchors.push(path[i]);
      }
    } else if (this.grid) {
      for (let idx = 0; idx < this.grid.cols * this.grid.rows; idx++) {
        if (!this.grid.terrain.has(idx) && !this.grid.towers.has(idx)) {
          anchors.push(cellCenter(idx, this.grid));
        }
      }
    }

    const kinds = sets[this.map.id] ?? sets.whistleworks;
    for (let i = 0; i < 14; i++) {
      const type = kinds[rng.int(0, kinds.length - 1)];
      let x: number;
      let y: number;
      if (anchors.length > 0 && rng.float(0, 1) < 0.6) {
        const a = anchors[rng.int(0, anchors.length - 1)];
        x = a.x + rng.float(-46, 46);
        y = a.y + rng.float(-40, 40);
      } else {
        x = rng.float(50, GAME_W - 50);
        y = rng.float(PLAY_TOP + 40, PLAY_BOTTOM - 40);
      }
      const r = rng.float(24, 64);
      const painted = `decal_${type}`;
      if (this.textures.exists(painted)) {
        // painted sheets carry their own alpha; the brief's instance range is
        // 0.5–0.8, plus seeded rotation/scale for natural variety
        this.add
          .image(x, y, painted)
          .setScale(((r * 2) / 256) * rng.float(0.85, 1.2))
          .setAlpha(rng.float(0.5, 0.8))
          .setRotation(rng.float(0, Math.PI * 2))
          .setDepth(1);
      } else {
        this.blob(decals, x, y, r, rng, colors[type], alphas[type]);
      }
    }

    // landmark anchors: rejection-sampled clear of track and each other
    const landmarkKinds = ['tank', 'crane', 'gears', 'pipes', 'hopper', 'vents'];
    const placed: { x: number; y: number }[] = [];
    const count = 2 + (rng.float(0, 1) < 0.5 ? 1 : 0);
    for (let n = 0; n < count; n++) {
      let x = 0;
      let y = 0;
      let ok = false;
      for (let attempt = 0; attempt < 60 && !ok; attempt++) {
        if (n === 0 && attempt === 0) {
          // first anchor pins a corner quadrant: a compositional anchor
          const corner = rng.int(0, 3);
          x = corner % 2 === 0 ? rng.float(80, 210) : rng.float(GAME_W - 210, GAME_W - 80);
          y = corner < 2
            ? rng.float(PLAY_TOP + 70, PLAY_TOP + 190)
            : rng.float(PLAY_BOTTOM - 190, PLAY_BOTTOM - 70);
        } else {
          x = rng.float(80, GAME_W - 80);
          y = rng.float(PLAY_TOP + 70, PLAY_BOTTOM - 70);
        }
        ok = true;
        for (const a of anchors) {
          if (Math.hypot(a.x - x, a.y - y) < 120) {
            ok = false;
            break;
          }
        }
        if (ok) {
          for (const p of placed) {
            if (Math.hypot(p.x - x, p.y - y) < 150) {
              ok = false;
              break;
            }
          }
        }
      }
      if (!ok) continue;
      placed.push({ x, y });
      const kind = landmarkKinds[rng.int(0, landmarkKinds.length - 1)];
      const painted = `landmark_${kind}`;
      if (this.textures.exists(painted)) {
        this.add.image(x, y, painted).setScale(120 / 256).setDepth(2);
        continue;
      }
      this.landmark(marks, kind, x, y, rng);
    }
  }

  /** irregular ground stain: squashed polygon with a noisy radius */
  private blob(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    r: number,
    rng: Rng,
    color: number,
    alpha: number,
  ): void {
    g.fillStyle(color, alpha);
    g.beginPath();
    const pts = 10;
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const rr = r * (0.6 + rng.float(0, 0.4));
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr * 0.8;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fillPath();
  }

  /** procedural scenery props; painted sheets override in drawComposition */
  private landmark(
    g: Phaser.GameObjects.Graphics,
    kind: string,
    x: number,
    y: number,
    rng: Rng,
  ): void {
    switch (kind) {
      case 'tank': {
        g.fillStyle(0x39415a, 0.95).fillCircle(x, y, 30);
        g.lineStyle(2, 0x8a6a3f, 0.9).strokeCircle(x, y, 30);
        g.lineStyle(1, 0xd9a441, 0.7).strokeCircle(x, y, 22);
        g.fillStyle(0x6a7484, 0.9).fillCircle(x, y, 6);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.4;
          g.lineStyle(2, 0x6a7484, 0.8).lineBetween(
            x + Math.cos(a) * 6,
            y + Math.sin(a) * 6,
            x + Math.cos(a) * 20,
            y + Math.sin(a) * 20,
          );
        }
        g.lineStyle(3, 0x000000, 0.25).strokeCircle(x, y, 31);
        break;
      }
      case 'gears': {
        const teeth = 8;
        const specs: [number, number, number, number][] = [
          [0, 0, 16, 0xd9a441],
          [22, 10, 11, 0x6a7484],
          [-18, 16, 9, 0x8a6a3f],
        ];
        for (const [ox, oy, r, col] of specs) {
          const cx = x + ox;
          const cy = y + oy;
          for (let i = 0; i < teeth; i++) {
            const a = (i / teeth) * Math.PI * 2;
            g.lineStyle(3, col, 0.9).lineBetween(
              cx + Math.cos(a) * r,
              cy + Math.sin(a) * r,
              cx + Math.cos(a) * (r + 4),
              cy + Math.sin(a) * (r + 4),
            );
          }
          g.fillStyle(col, 0.9).fillCircle(cx, cy, r);
          g.fillStyle(0x17110b, 0.9).fillCircle(cx, cy, r * 0.35);
        }
        break;
      }
      case 'crane': {
        // gantry crane: base plate, diagonal boom, counterweight block
        g.fillStyle(0x39415a, 0.95).fillRect(x - 14, y - 14, 28, 28);
        g.lineStyle(2, 0x6a7484, 0.8).strokeRect(x - 14, y - 14, 28, 28);
        g.lineStyle(6, 0x8a6a3f, 0.9).lineBetween(x - 6, y - 6, x + 28, y + 20);
        g.lineStyle(2, 0xd9a441, 0.8).lineBetween(x - 6, y - 8, x + 28, y + 18);
        g.fillStyle(0x6e4f2f, 0.95).fillCircle(x - 16, y - 16, 7);
        g.fillStyle(0x6a7484, 0.9).fillRect(x + 24, y + 16, 9, 9);
        break;
      }
      case 'pipes': {
        const dx = 34;
        const dy = 20;
        const specs: [number, number, number][] = [
          [-10, -6, 9],
          [6, 4, 7],
          [18, 10, 5],
        ];
        for (const [ox, oy, w] of specs) {
          g.lineStyle(w, 0x39415a, 0.95).lineBetween(x - dx + ox, y - dy + oy, x + dx + ox, y + dy + oy);
          g.lineStyle(2, 0x8a6a3f, 0.8).lineBetween(
            x - dx + ox,
            y - dy + oy - w / 2,
            x + dx + ox,
            y + dy + oy - w / 2,
          );
        }
        g.fillStyle(0xd9a441, 0.9).fillCircle(x - 6, y - 2, 5);
        g.fillStyle(0x6a7484, 0.9).fillCircle(x + 14, y + 8, 4);
        break;
      }
      case 'hopper': {
        g.fillStyle(0x39415a, 0.95).fillRect(x - 22, y - 22, 44, 44);
        g.fillStyle(0x241a12, 0.9).fillRect(x - 16, y - 16, 32, 32);
        g.lineStyle(2, 0x6a7484, 0.8).strokeRect(x - 22, y - 22, 44, 44);
        g.fillStyle(0x17110b, 0.9);
        for (let i = 0; i < 6; i++) {
          g.fillCircle(x + 20 + rng.float(-6, 10), y + 20 + rng.float(-4, 10), rng.float(2, 4));
        }
        break;
      }
      default: {
        // vents: row of capped stacks with side outlets
        for (let i = 0; i < 3; i++) {
          const vx = x - 26 + i * 26;
          g.fillStyle(0x8a6a3f, 0.95).fillCircle(vx, y, 10);
          g.fillStyle(0x17110b, 0.9).fillCircle(vx, y, 5);
          g.lineStyle(3, 0x6a7484, 0.8).lineBetween(vx + 8, y, vx + 16, y);
          g.lineStyle(2, 0x000000, 0.22).strokeCircle(vx, y, 11);
        }
      }
    }
  }

  /**
   * Level framing & density pass (P7): the composition layer that makes a
   * map read as designed instead of tiled — edge wall with gate openings
   * where the track enters/leaves, macro tint patches breaking tile
   * repetition, roadside clutter along the track, one light shaft and an
   * ambient edge vignette. All procedural and seeded; nothing blocks.
   */
  private drawFraming(): void {
    const rng = new Rng(this.map.order * 31337 + 11);
    const top = PLAY_TOP;
    const bot = PLAY_BOTTOM;
    const INSET = 16;
    const BAND = 12;
    const GATE = 26;

    const g = this.add.graphics().setDepth(2);

    // gate openings: where track heads/exits cross the edge, the wall stops
    const gaps = { left: [] as number[], right: [] as number[], top: [] as number[], bottom: [] as number[] };
    const ends: { x: number; y: number }[] = [];
    if (this.map.type === 'fixed') {
      for (const path of this.map.paths) ends.push(path[0], path[path.length - 1]);
    }
    for (const e of ends) {
      if (e.x < 48) gaps.left.push(e.y);
      if (e.x > GAME_W - 48) gaps.right.push(e.y);
      if (e.y < top + 48) gaps.top.push(e.x);
      if (e.y > bot - 48) gaps.bottom.push(e.x);
    }
    const segs = (a: number, b: number, gs: number[]): [number, number][] => {
      const out: [number, number][] = [];
      let cur = a;
      for (const gv of [...gs].sort((x, y) => x - y)) {
        if (gv + GATE <= cur) continue;
        if (gv - GATE > cur) out.push([cur, Math.min(gv - GATE, b)]);
        cur = Math.max(cur, gv + GATE);
      }
      if (cur < b) out.push([cur, b]);
      return out;
    };
    const rivet = (x: number, y: number): void => {
      g.fillStyle(0xd9a441, 0.4).fillCircle(x, y, 2);
    };
    // vertical sides
    for (const [s, e] of segs(top, bot, gaps.left)) {
      g.fillStyle(0x0c1017, 0.92).fillRect(0, s, INSET, e - s);
      g.fillStyle(0x232c40, 0.95).fillRect(INSET, s, BAND, e - s);
      g.lineStyle(1, 0x39415a, 0.6).lineBetween(INSET + 1, s, INSET + 1, e);
      for (let y = s + 20; y < e - 8; y += 56) rivet(INSET + BAND / 2, y);
    }
    for (const [s, e] of segs(top, bot, gaps.right)) {
      g.fillStyle(0x0c1017, 0.92).fillRect(GAME_W - INSET, s, INSET, e - s);
      g.fillStyle(0x232c40, 0.95).fillRect(GAME_W - INSET - BAND, s, BAND, e - s);
      g.lineStyle(1, 0x39415a, 0.6).lineBetween(GAME_W - INSET - 1, s, GAME_W - INSET - 1, e);
      for (let y = s + 20; y < e - 8; y += 56) rivet(GAME_W - INSET - BAND / 2, y);
    }
    // horizontal sides
    for (const [s, e] of segs(0, GAME_W, gaps.top)) {
      g.fillStyle(0x0c1017, 0.92).fillRect(s, top, e - s, INSET);
      g.fillStyle(0x232c40, 0.95).fillRect(s, top + INSET, e - s, BAND);
      g.lineStyle(1, 0x39415a, 0.6).lineBetween(s, top + INSET + 1, e, top + INSET + 1);
      for (let x = s + 20; x < e - 8; x += 56) rivet(x, top + INSET + BAND / 2);
    }
    for (const [s, e] of segs(0, GAME_W, gaps.bottom)) {
      g.fillStyle(0x0c1017, 0.92).fillRect(s, bot - INSET, e - s, INSET);
      g.fillStyle(0x232c40, 0.95).fillRect(s, bot - INSET - BAND, e - s, BAND);
      g.lineStyle(1, 0x39415a, 0.6).lineBetween(s, bot - INSET - 1, e, bot - INSET - 1);
      for (let x = s + 20; x < e - 8; x += 56) rivet(x, bot - INSET - BAND / 2);
    }
    // corner plates with bolts anchor the four frame corners
    for (const [cx, cy] of [
      [0, top],
      [GAME_W - 24, top],
      [0, bot - 24],
      [GAME_W - 24, bot - 24],
    ]) {
      g.fillStyle(0x2a3550, 0.95).fillRect(cx, cy, 24, 24);
      g.lineStyle(1, 0x6a7484, 0.5).strokeRect(cx + 0.5, cy + 0.5, 23, 23);
      for (const [bx, by] of [
        [cx + 6, cy + 6],
        [cx + 18, cy + 6],
        [cx + 6, cy + 18],
        [cx + 18, cy + 18],
      ]) {
        g.fillStyle(0xd9a441, 0.5).fillCircle(bx, by, 1.6);
      }
    }

    // macro tint patches: zone-scale hue drift over the tile repetition
    const tints: Record<string, number> = {
      foundry: 0xff7a3c,
      foundrykings: 0xff7a3c,
      aqueduct: 0x4f7a6a,
      riverside: 0x4f7a6a,
      skybridge: 0x8292b0,
      spire: 0x8292b0,
      whistleworks: 0x6e4f2f,
      bastion: 0x6e4f2f,
    };
    const tint = tints[this.map.id] ?? 0x6e4f2f;
    for (let i = 0; i < 4; i++) {
      this.add
        .image(rng.float(120, GAME_W - 120), rng.float(top + 80, bot - 80), 'patch_soft')
        .setScale(rng.float(2.5, 4.5))
        .setTint(tint)
        .setAlpha(0.06)
        .setDepth(1);
    }

    // roadside clutter: crates, barrels, pipe stubs, rubble, signals
    if (this.map.type === 'fixed') {
      const w = this.map.pathWidth;
      for (const path of this.map.paths) {
        let side = rng.float(0, 1) < 0.5 ? 1 : -1;
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1];
          const b = path[i];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy);
          if (len === 0) continue;
          const px = -dy / len;
          const py = dx / len;
          for (let d = 60; d < len; d += rng.float(120, 190)) {
            const t = d / len;
            const ox = a.x + dx * t + px * side * (w / 2 + 13);
            const oy = a.y + dy * t + py * side * (w / 2 + 13);
            if (ox < 34 || ox > GAME_W - 34 || oy < top + 34 || oy > bot - 34) continue;
            const kind = rng.int(0, 4);
            if (kind === 0) {
              g.fillStyle(0x39415a, 0.9).fillRect(ox - 5, oy - 4, 10, 8);
              g.lineStyle(1, 0x6a7484, 0.7).lineBetween(ox - 5, oy - 1, ox + 5, oy - 1);
            } else if (kind === 1) {
              g.fillStyle(0x6e4f2f, 0.9).fillCircle(ox, oy, 5);
              g.lineStyle(1, 0x8a6a3f, 0.8).strokeCircle(ox, oy, 5);
            } else if (kind === 2) {
              g.lineStyle(3, 0x39415a, 0.9).lineBetween(ox - 6, oy, ox + 6, oy);
              g.fillStyle(0x6a7484, 0.9).fillCircle(ox - 6, oy, 2);
            } else if (kind === 3) {
              g.fillStyle(0x241a12, 0.8);
              g.fillCircle(ox, oy, 2.5);
              g.fillCircle(ox + 5, oy + 2, 1.8);
              g.fillCircle(ox - 4, oy + 3, 1.5);
            } else {
              g.lineStyle(2, 0x39415a, 0.9).lineBetween(ox, oy + 5, ox, oy - 4);
              g.fillStyle(rng.float(0, 1) < 0.5 ? 0x6ab04c : 0xeb4d5b, 0.9).fillCircle(ox, oy - 6, 2.5);
            }
            side = -side;
          }
        }
      }
    }

    // one light shaft + ambient vignette: light drama and eye focus
    this.add
      .image(rng.float(GAME_W * 0.3, GAME_W * 0.7), rng.float(top + 120, bot - 120), 'patch_soft')
      .setScale(5, 1.4)
      .setRotation(rng.float(-0.5, 0.5))
      .setTint(0xffd369)
      .setAlpha(0.05)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(18);
    this.add
      .image(GAME_W / 2, (top + bot) / 2, 'vignette')
      .setScale(GAME_W / 256, (bot - top) / 256)
      .setAlpha(0.8)
      .setDepth(17);
  }

  private drawFixedMap(): void {
    const g = this.add.graphics().setDepth(0);
    const w = this.map.pathWidth;
    const style = PATH_STYLES[this.map.id] ?? DEFAULT_PATH_STYLE;

    for (const path of this.map.paths) {
      // worn, embedded trail: soft sunken edge → trail body → lighter wear
      // centre → faint metallic rail accent. Rounded at the waypoints so the
      // corners blend instead of showing hard miter joints.
      // stronger sunken border + brighter wear centre: at grading alpha the
      // old 0.5/0.4 alphas collapsed into one flat ribbon on screen
      g.lineStyle(w + 12, style.edge, 0.85);
      for (let i = 1; i < path.length; i++) {
        g.lineBetween(path[i - 1].x, path[i - 1].y, path[i].x, path[i].y);
      }
      g.fillStyle(style.edge, 0.85);
      for (const p of path) g.fillCircle(p.x, p.y, (w + 12) / 2);

      g.lineStyle(w, style.body, 1);
      for (let i = 1; i < path.length; i++) {
        g.lineBetween(path[i - 1].x, path[i - 1].y, path[i].x, path[i].y);
      }
      g.fillStyle(style.body, 1);
      for (const p of path) g.fillCircle(p.x, p.y, w / 2);

      g.lineStyle(w * 0.46, style.wear, 0.7);
      for (let i = 1; i < path.length; i++) {
        g.lineBetween(path[i - 1].x, path[i - 1].y, path[i].x, path[i].y);
      }

      const off = w * 0.24;
      g.lineStyle(2, style.rail, 0.75);
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1];
        const b = path[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len === 0) continue;
        const px = -dy / len;
        const py = dx / len;
        g.lineBetween(a.x + px * off, a.y + py * off, b.x + px * off, b.y + py * off);
        g.lineBetween(a.x - px * off, a.y - py * off, b.x - px * off, b.y - py * off);
      }

      // sleepers/ties across the body: the railway reads at a glance
      g.lineStyle(3, 0x1b1410, 0.5);
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1];
        const b = path[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len === 0) continue;
        const px = -dy / len;
        const py = dx / len;
        const hl = (w * 0.86) / 2;
        for (let d = 12; d < len; d += 26) {
          const t = d / len;
          const cx = a.x + dx * t;
          const cy = a.y + dy * t;
          g.lineBetween(cx - px * hl, cy - py * hl, cx + px * hl, cy + py * hl);
        }
      }

      // riveted border studs: bevelled metal edge plates holding the trail
      // down, spaced along both sides (seeded by segment index for variety)
      let stud = 0;
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1];
        const b = path[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len === 0) continue;
        const px = -dy / len;
        const py = dx / len;
        const eo = (w + 8) / 2;
        for (let d = 20 + ((i * 13) % 14); d < len - 8; d += 44) {
          const t = d / len;
          const cx = a.x + dx * t;
          const cy = a.y + dy * t;
          for (const s of [-1, 1]) {
            g.fillStyle(0x11151d, 0.55).fillCircle(cx + px * eo * s + 0.8, cy + py * eo * s + 0.8, 2);
            g.fillStyle(0x8a6a3f, 0.75).fillCircle(cx + px * eo * s, cy + py * eo * s, 1.8);
          }
          stud++;
        }
      }
    }

    // spawn & exit markers: mechanical gates + dot + halo ring + label (the
    // plain 7px dots were near-invisible at a glance against the graded ground)
    for (const path of this.map.paths) {
      const start = path[0];
      const end = path[path.length - 1];
      // inset past the edge wall so the halo ring and label clear the frame
      const sx = Phaser.Math.Clamp(start.x, 44, GAME_W - 44);
      const ex = Phaser.Math.Clamp(end.x, 44, GAME_W - 44);
      const dirIn = Math.atan2(path[1].y - path[0].y, path[1].x - path[0].x);
      const dirOut = Math.atan2(
        end.y - path[path.length - 2].y,
        end.x - path[path.length - 2].x,
      );
      // painted gate sheets (ART_PROMPTS §19.4) swap over the procedural
      // gate once they land; both are square-symmetric so rotation aligns
      // them with the track direction
      if (this.textures.exists('gate_entry') && this.textures.exists('gate_exit')) {
        const gs = (this.map.pathWidth + 40) / 256;
        this.add.image(sx, start.y, 'gate_entry').setScale(gs).setRotation(dirIn).setDepth(1);
        this.add.image(ex, end.y, 'gate_exit').setScale(gs).setRotation(dirOut).setDepth(1);
      } else {
        this.drawGate(g, sx, start.y, dirIn, 0x6ab04c);
        this.drawGate(g, ex, end.y, dirOut, 0xeb4d5b);
      }
      // gate-side warning beacons: painted props with a flickering amber
      // lens glow on the additive layer
      if (this.textures.exists('prop_beacon')) {
        const gates: [number, number, number][] = [
          [sx, start.y, dirIn],
          [ex, end.y, dirOut],
        ];
        for (const [gx, gy, gd] of gates) {
          const pa = gd + Math.PI / 2;
          for (const s of [-1, 1]) {
            const bx = gx + Math.cos(pa) * (this.map.pathWidth / 2 + 14) * s;
            const by = gy + Math.sin(pa) * (this.map.pathWidth / 2 + 14) * s;
            if (bx < 24 || bx > GAME_W - 24 || by < PLAY_TOP + 10 || by > PLAY_BOTTOM - 10) continue;
            this.add.image(bx, by, 'prop_beacon').setScale(36 / 256).setDepth(2);
            this.beacons.push({ x: bx, y: by });
          }
        }
      }
      g.fillStyle(0x6ab04c, 0.9);
      g.fillCircle(sx, start.y, 9);
      g.lineStyle(2, 0x6ab04c, 0.5);
      g.strokeCircle(sx, start.y, 13);
      g.fillStyle(0xeb4d5b, 0.9);
      g.fillCircle(ex, end.y, 9);
      g.lineStyle(2, 0xeb4d5b, 0.5);
      g.strokeCircle(ex, end.y, 13);
      const label = { fontFamily: 'monospace', fontSize: '10px' };
      this.add
        .text(sx, start.y - 18, 'SPAWN', { ...label, color: '#8fd47a' })
        .setOrigin(0.5, 1)
        .setAlpha(0.85)
        .setDepth(2);
      this.add
        .text(ex, end.y - 18, 'EXIT', { ...label, color: '#f28b96' })
        .setOrigin(0.5, 1)
        .setAlpha(0.85)
        .setDepth(2);
    }
  }

  /**
   * Mechanical entry/exit gate at a track end: flanking pillar plates, a
   * lintel bar across the opening and warning chevrons pointing along the
   * direction of travel. Sits under the spawn/exit dot markers.
   */
  private drawGate(g: Phaser.GameObjects.Graphics, x: number, y: number, angle: number, tint: number): void {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const px = -sa;
    const py = ca;
    const half = this.map.pathWidth / 2 + 8;
    // pillar plates on both sides of the opening
    for (const s of [-1, 1]) {
      const gx = x + px * half * s;
      const gy = y + py * half * s;
      g.fillStyle(0x0c1017, 0.9).fillRect(gx - 8, gy - 8, 16, 16);
      g.fillStyle(0x232c40, 0.95).fillRect(gx - 7, gy - 7, 14, 14);
      g.lineStyle(1.5, 0x6a7484, 0.9).strokeRect(gx - 7, gy - 7, 14, 14);
      g.fillStyle(0xd9a441, 0.85).fillCircle(gx, gy, 2.5);
      g.fillStyle(0x11151d, 0.9).fillCircle(gx + ca * 5, gy + sa * 5, 1.5);
    }
    // lintel bar across the opening
    g.lineStyle(5, 0x2a3550, 0.95);
    g.lineBetween(x - px * half, y - py * half, x + px * half, y + py * half);
    g.lineStyle(1.5, tint, 0.7);
    g.lineBetween(x - px * (half - 3), y - py * (half - 3), x + px * (half - 3), y + py * (half - 3));
    // warning chevrons pointing along travel
    for (let i = -1; i <= 1; i++) {
      const bx = x + ca * 12 + px * i * 10;
      const by = y + sa * 12 + py * i * 10;
      g.lineStyle(2, tint, 0.5);
      g.lineBetween(bx - ca * 4 - px * 3, by - sa * 4 - py * 3, bx, by);
      g.lineBetween(bx - ca * 4 + px * 3, by - sa * 4 + py * 3, bx, by);
    }
  }

  private drawOpenMap(): void {
    const g = this.add.graphics().setDepth(0);
    const grid = this.grid!;
    // grid lines
    g.lineStyle(1, 0xffffff, 0.06);
    for (let c = 0; c <= grid.cols; c++) {
      const x = grid.offsetX + c * grid.tile;
      g.lineBetween(x, grid.offsetY, x, grid.offsetY + grid.rows * grid.tile);
    }
    for (let r = 0; r <= grid.rows; r++) {
      const y = grid.offsetY + r * grid.tile;
      g.lineBetween(grid.offsetX, y, grid.offsetX + grid.cols * grid.tile, y);
    }
    // terrain walls: riveted steel plates
    for (const cell of this.map.grid!.blocked) {
      const p = cellCenter(cellIndex(cell.col, cell.row, grid.cols), grid);
      const t = grid.tile;
      g.fillStyle(0x39415a, 1);
      g.fillRect(p.x - t / 2, p.y - t / 2, t, t);
      g.lineStyle(2, 0x565f78, 1);
      g.strokeRect(p.x - t / 2 + 2, p.y - t / 2 + 2, t - 4, t - 4);
      g.fillStyle(0x8292b0, 1);
      for (const [rx, ry] of [
        [-t / 2 + 8, -t / 2 + 8],
        [t / 2 - 8, -t / 2 + 8],
        [-t / 2 + 8, t / 2 - 8],
        [t / 2 - 8, t / 2 - 8],
      ]) {
        g.fillCircle(p.x + rx, p.y + ry, 2.5);
      }
    }
    // entries & goals: riveted gate plates so the maze openings read as
    // machinery, not just coloured dots
    for (const e of this.map.grid!.entries) {
      const p = cellCenter(cellIndex(e.col, e.row, grid.cols), grid);
      g.fillStyle(0x0c1017, 0.9).fillRect(p.x - 22, p.y - 22, 44, 44);
      g.fillStyle(0x232c40, 0.95).fillRect(p.x - 21, p.y - 21, 42, 42);
      g.lineStyle(2, 0x6ab04c, 0.8).strokeRect(p.x - 21, p.y - 21, 42, 42);
      for (const [bx, by] of [
        [-17, -17],
        [17, -17],
        [-17, 17],
        [17, 17],
      ]) {
        g.fillStyle(0xd9a441, 0.7).fillCircle(p.x + bx, p.y + by, 2);
      }
      g.fillStyle(0x6ab04c, 0.9);
      g.fillCircle(p.x - 10, p.y, 6);
    }
    for (const goal of this.map.grid!.goals) {
      const p = cellCenter(cellIndex(goal.col, goal.row, grid.cols), grid);
      g.fillStyle(0x0c1017, 0.9).fillRect(p.x - 18, p.y - 18, 36, 36);
      g.fillStyle(0x232c40, 0.95).fillRect(p.x - 17, p.y - 17, 34, 34);
      g.lineStyle(2, 0xeb4d5b, 0.8).strokeRect(p.x - 17, p.y - 17, 34, 34);
      g.fillStyle(0xeb4d5b, 0.9);
      g.fillRect(p.x - 14, p.y - 14, 28, 28);
    }
  }

  /**
   * Seeded steampunk set dressing (Tier 2): barrels, pipes, crates, lamp
   * posts and big corner gears, scattered clear of the tracks. Purely
   * decorative — drawn under the towers so building on top never breaks.
   */
  private drawDecor(): void {
    const g = this.add.graphics().setDepth(1);
    const rng = new Rng(this.map.order * 104729 + 7);

    const clearOfTracks = (x: number, y: number, margin: number): boolean =>
      this.map.type === 'fixed' ? !this.tracks.some((p) => p.isWithin(x, y, margin)) : true;

    const scatter = (n: number, margin: number, fn: (x: number, y: number) => void): void => {
      let placed = 0;
      let tries = 0;
      while (placed < n && tries < n * 14) {
        tries++;
        const x = rng.float(34, GAME_W - 34);
        const y = rng.float(PLAY_TOP + 34, PLAY_BOTTOM - 34);
        if (!clearOfTracks(x, y, margin)) continue;
        fn(x, y);
        placed++;
      }
    };

    // big slow gears in the corners (animated on the env layer)
    const corners: Point[] = [
      { x: 46, y: PLAY_TOP + 48 },
      { x: GAME_W - 46, y: PLAY_TOP + 48 },
      { x: GAME_W - 46, y: PLAY_BOTTOM - 48 },
      { x: 46, y: PLAY_BOTTOM - 48 },
    ];
    for (const spot of corners) {
      if (!clearOfTracks(spot.x, spot.y, 44)) continue;
      this.gears.push({
        x: spot.x,
        y: spot.y,
        r: 24 + rng.float(0, 12),
        teeth: rng.int(8, 12),
        speed: rng.float(0.15, 0.45) * (this.gears.length % 2 === 0 ? 1 : -1),
        offset: rng.float(0, Math.PI * 2),
      });
    }

    // prop mix per atmosphere theme
    const heavy = this.atmoKind === 'embers' ? 7 : 5; // barrels
    const pipes = this.atmoKind === 'wisps' ? 6 : 4;
    const crates = this.atmoKind === 'soot' ? 6 : 4;
    const lamps = this.atmoKind === 'wisps' ? 4 : 3;

    scatter(heavy, 36, (x, y) => this.drawBarrel(g, x, y, rng.next() < 0.5));
    scatter(pipes, 32, (x, y) => this.drawPipe(g, x, y, rng));
    scatter(crates, 32, (x, y) => this.drawCrate(g, x, y, rng));
    scatter(lamps, 44, (x, y) => {
      this.lamps.push({ x, y });
      this.drawLamp(g, x, y);
    });

    // ventilation fan: painted housing when the prop sheet landed (the whole
    // housing spins on the env layer); procedural housing + blades otherwise
    scatter(1, 40, (x, y) => {
      const fan = {
        x,
        y,
        angle: rng.float(0, Math.PI * 2),
        speed: rng.float(1.6, 3) * (rng.float(0, 1) < 0.5 ? 1 : -1),
        img: undefined as Phaser.GameObjects.Image | undefined,
      };
      if (this.textures.exists('prop_fan')) {
        fan.img = this.add.image(x, y, 'prop_fan').setScale(40 / 256).setDepth(2);
      } else {
        g.fillStyle(0x000000, 0.25).fillEllipse(x + 2, y + 5, 28, 12);
        g.fillStyle(0x232c40, 0.95).fillCircle(x, y, 12);
        g.lineStyle(2, 0x6a7484, 0.9).strokeCircle(x, y, 12);
        g.lineStyle(1, 0x8a6a3f, 0.6).strokeCircle(x, y, 9);
      }
      this.fans.push(fan);
    });

    // valve cluster prop as extra roadside dressing when painted
    if (this.textures.exists('prop_valves')) {
      scatter(1, 40, (x, y) => {
        this.add.image(x, y, 'prop_valves').setScale(52 / 256).setDepth(2);
      });
    }

    // one welding spot per map: periodic bright sparks
    let weld: Point | null = null;
    for (let i = 0; i < 24 && !weld; i++) {
      const x = rng.float(70, GAME_W - 70);
      const y = rng.float(PLAY_TOP + 60, PLAY_BOTTOM - 60);
      if (clearOfTracks(x, y, 46)) weld = { x, y };
    }
    this.weldPoint = weld;
    if (weld) {
      // small welding rig prop
      g.fillStyle(0x241a12, 0.5).fillEllipse(weld.x, weld.y + 6, 16, 7);
      g.lineStyle(3, 0x39415a, 1).lineBetween(weld.x, weld.y + 5, weld.x + 8, weld.y - 8);
      g.fillStyle(0x6a7484, 1).fillRect(weld.x + 5, weld.y - 12, 6, 5);
    }
  }

  private drawBarrel(g: Phaser.GameObjects.Graphics, x: number, y: number, rusty: boolean): void {
    g.fillStyle(0x000000, 0.25).fillEllipse(x + 2, y + 5, 18, 8);
    g.fillStyle(rusty ? 0x6e4f2f : 0x4f5a3a, 1).fillCircle(x, y, 8);
    g.lineStyle(2, 0x1b1410, 1).strokeCircle(x, y, 8);
    g.lineStyle(1.5, 0x8a6a3f, 0.9).strokeCircle(x, y, 4.5);
  }

  private drawPipe(g: Phaser.GameObjects.Graphics, x: number, y: number, rng: Rng): void {
    const ang = rng.float(0, Math.PI);
    const len = 20 + rng.float(0, 12);
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    g.lineStyle(7, 0x39415a, 1).lineBetween(x, y, x2, y2);
    g.lineStyle(2.5, 0x6a7484, 0.9).lineBetween(x, y, x2, y2);
    g.fillStyle(0x2c3444, 1).fillCircle(x, y, 4.5).fillCircle(x2, y2, 4.5);
  }

  private drawCrate(g: Phaser.GameObjects.Graphics, x: number, y: number, rng: Rng): void {
    const s = 13 + rng.float(0, 6);
    g.fillStyle(0x000000, 0.25).fillRect(x - s / 2 + 2, y - s / 2 + 3, s, s);
    g.fillStyle(0x5a4632, 1).fillRect(x - s / 2, y - s / 2, s, s);
    g.lineStyle(1.5, 0x2e2318, 1).strokeRect(x - s / 2, y - s / 2, s, s);
    g.lineStyle(1, 0x6e5638, 0.9).lineBetween(x - s / 2, y - s / 2, x + s / 2, y + s / 2);
  }

  private drawLamp(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    g.fillStyle(0x000000, 0.25).fillEllipse(x + 1, y + 7, 12, 5);
    g.lineStyle(3, 0x3a3f4a, 1).lineBetween(x, y + 6, x, y - 8);
    g.fillStyle(0xffd369, 1).fillCircle(x, y - 10, 3.5);
    g.lineStyle(1.5, 0x8a6a3f, 1).strokeCircle(x, y - 10, 5);
  }

  /** Toothed gear: rim circle + tooth nubs + spokes + hub. */
  private drawGear(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    r: number,
    teeth: number,
    angle: number,
    color: number,
    alpha: number,
  ): void {
    g.fillStyle(color, alpha);
    for (let i = 0; i < teeth; i++) {
      const a = angle + (i / teeth) * Math.PI * 2;
      g.fillCircle(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.2);
    }
    g.fillCircle(x, y, r * 0.92);
    g.lineStyle(3, 0x11151d, alpha);
    for (let i = 0; i < 4; i++) {
      const a = angle + (i / 4) * Math.PI * 2;
      g.lineBetween(x, y, x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    }
    g.fillStyle(0x11151d, alpha).fillCircle(x, y, r * 0.28);
  }

  /** Marching-dash overlay along one enemy route (route preview). */
  private drawDashedRoute(route: Point[], t: number, alpha = 0.55): void {
    const g = this.pathG;
    const dash = 10;
    const period = 20;
    const offset = (t * 36) % period;
    const segs: { a: Point; b: Point; len: number; start: number }[] = [];
    let total = 0;
    for (let i = 1; i < route.length; i++) {
      const len = Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y);
      segs.push({ a: route[i - 1], b: route[i], len, start: total });
      total += len;
    }
    if (total <= 0) return;
    const at = (d: number): Point => {
      for (const s of segs) {
        if (d <= s.start + s.len) {
          const f = s.len > 0 ? (d - s.start) / s.len : 0;
          return { x: s.a.x + (s.b.x - s.a.x) * f, y: s.a.y + (s.b.y - s.a.y) * f };
        }
      }
      return route[route.length - 1];
    };
    g.lineStyle(2, 0x6ab04c, alpha);
    for (let d = offset - period; d < total; d += period) {
      const d0 = Math.max(0, d);
      const d1 = Math.min(total, d + dash);
      if (d1 <= d0) continue;
      const p0 = at(d0);
      const p1 = at(d1);
      g.lineBetween(p0.x, p0.y, p1.x, p1.y);
    }
  }

  /** Skybridge lightning: jagged bolt + full-screen flash + distant boom. */
  private strikeLightning(): void {
    const pts: Point[] = [];
    let px = 120 + Math.random() * (GAME_W - 240);
    let py = PLAY_TOP;
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      pts.push({ x: px, y: py });
      px += Phaser.Math.FloatBetween(-30, 30);
      py += ((PLAY_BOTTOM - PLAY_TOP) / steps) * Phaser.Math.FloatBetween(0.5, 1);
    }
    const bolt = (g: Phaser.GameObjects.Graphics, width: number, color: number, a: number): void => {
      g.lineStyle(width, color, a);
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
      g.strokePath();
    };
    this.effects.push({
      ttl: 0.22,
      max: 0.22,
      render: (g, a) => {
        bolt(g, 6, 0x9be7ff, a * 0.35);
        bolt(g, 2.5, 0xeaf6ff, a);
      },
    });
    if (feelFlags.flash) {
      this.effects.push({
        ttl: 0.14,
        max: 0.14,
        render: (g, a) => {
          g.fillStyle(0xdfeaff, a * 0.16).fillRect(0, PLAY_TOP, GAME_W, PLAY_BOTTOM - PLAY_TOP);
        },
      });
    }
    this.flashLight(pts[0].x, PLAY_TOP + 140, 'light_l', 0.35);
    audio.play('boom', { volume: 0.1, rate: 0.5 });
  }

  /** Locomotive silhouette for the aqueduct easter egg. */
  private drawTrain(x: number, y: number): void {
    const g = this.envG;
    const body = 0x17110b;
    // short rail stretch under the train
    g.lineStyle(2, 0x241a12, 0.8).lineBetween(x - 75, y + 14, x + 75, y + 14);
    // boiler, cab, stack
    g.fillStyle(body, 0.92);
    g.fillRect(x - 48, y - 8, 64, 18);
    g.fillRect(x + 16, y - 18, 24, 28);
    g.fillRect(x - 42, y - 20, 9, 13);
    // wheels
    g.fillStyle(0x0d0a07, 0.95);
    g.fillCircle(x - 34, y + 11, 5);
    g.fillCircle(x - 14, y + 11, 5);
    g.fillCircle(x + 26, y + 11, 6);
    // cab window light
    g.fillStyle(0xffd369, 0.55).fillRect(x + 22, y - 12, 8, 6);
  }

  // ---------------------------------------------------------------- events

  private bindEvents(): void {
    this.unsubs.push(
      bus.on('gold:changed', () => this.refreshHud()),
      bus.on('integrity:changed', () => this.refreshHud()),
      bus.on('wave:started', () => this.refreshHud()),
      bus.on('wave:started', () => this.showWaveBanner()),
      bus.on('achievement:unlocked', (e) => showAchievementToast(this, e.id)),
    );
    this.events.once('shutdown', () => {
      for (const off of this.unsubs) off();
      this.unsubs = [];
      this.hud?.destroy();
      this.towerPanel?.destroy();
      this.selectionPanel?.destroy();
      this.spellBar?.destroy();
      this.spellBar = null;
      this.clearPerkOverlay();
    });
  }

  private refreshHud(): void {
    this.hud.setGold(this.gold);
    this.hud.setIntegrity(this.integrity, this.maxIntegrity);
    this.hud.setWave(this.director.waveIndex + 1, this.director.totalWaves);
    this.towerPanel.setGold(this.gold);
    if (this.selected) this.selectionPanel.refresh();
    // trackers for the conditional sweepEnemies tail emits (review R4)
    this.hudGold = this.gold;
    this.hudIntegrity = this.integrity;
  }

  private bindInput(): void {
    this.input.mouse?.disableContextMenu();

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      this.updateGhost(pointer.x, pointer.y);
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
      if (this.gameOver || this.perkOffer) {
        this.consumedPointers.add(pointer.id);
        return;
      }
      if (this.revealing) {
        this.endReveal(); // any click skips the battlefield pan
        this.consumedPointers.add(pointer.id);
        return;
      }
      if (pointer.rightButtonDown()) {
        this.cancelPlacement();
        this.targetingSpell = null;
        this.deselect();
        return;
      }
      if (this.isOverUi(pointer.x, pointer.y)) return;
      // object events dispatch before this handler, so a click that hit an
      // interactive object (perk buttons, tower cards) must not also place
      // or cast at the same point
      if ((this.placingId || this.targetingSpell) && currentlyOver && currentlyOver.length > 0) return;
      if (this.targetingSpell) {
        this.castSpell(this.targetingSpell, pointer.x, pointer.y);
        return;
      }
      if (this.placingId) {
        this.tryPlace(pointer.x, pointer.y);
        return;
      }
      const tower = this.towerAt(pointer.x, pointer.y);
      if (tower) this.select(tower);
      else this.deselect();
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.gameOver || this.perkOffer || this.revealing) return;
      // a pointer whose press was consumed (reveal-skip, modal) may not act
      // on its release
      if (this.consumedPointers.delete(pointer.id)) return;
      // only the pointer that armed the mode may drag-release it (stops
      // multi-touch double-builds from a second finger's release)
      if (this.dragPointerId !== pointer.id) return;
      this.dragPointerId = null;
      // Drag-and-drop from the bottom panel — the gesture mobile players
      // expect: press starts on a card/spell slot, release lands on the
      // field. Plain taps are already handled by pointerdown above.
      if (pointer.downY <= PLAY_BOTTOM) return;
      if (this.isOverUi(pointer.x, pointer.y)) return;
      if (this.targetingSpell) {
        this.castSpell(this.targetingSpell, pointer.x, pointer.y);
        return;
      }
      if (this.placingId) this.tryPlace(pointer.x, pointer.y);
    });

    const kb = this.input.keyboard!;
    const NUM_KEY_NAMES = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT'] as const;
    TOWERS.forEach((def, i) => {
      const keyName = NUM_KEY_NAMES[i];
      if (keyName) kb.on(`keydown-${keyName}`, () => this.startPlacement(def.id));
    });
    kb.on('keydown-ESC', () => {
      this.cancelPlacement();
      this.targetingSpell = null;
      this.deselect();
    });
    kb.on('keydown-SPACE', () => this.pauseGame());
    kb.on('keydown-F', () => this.toggleSpeed());
    kb.on('keydown-T', () => this.cycleTargeting());
    kb.on('keydown-Q', () => this.hotkeySpell('q'));
    kb.on('keydown-W', () => this.hotkeySpell('w'));
    kb.on('keydown-E', () => this.hotkeySpell('e'));
    kb.on('keydown-R', () => this.hotkeySpell('r'));
    kb.on('keydown-F9', () => this.toggleDebug());
    kb.on('keydown-P', () => {
      this.pathPreview = !this.pathPreview;
    });
    // debug commands (only while overlay is open)
    kb.on('keydown-G', () => this.debugOpen && this.addGold(100));
    kb.on('keydown-N', () => this.debugOpen && this.onWaveButton());
    kb.on('keydown-K', () => {
      if (!this.debugOpen) return;
      for (const e of this.enemies) e.hp = 0, (e.dead = true);
    });
  }

  private isOverUi(x: number, y: number): boolean {
    if (y < PLAY_TOP || y > PLAY_BOTTOM) return true;
    // selection panel region — the rect lives in SelectionPanel (review R19);
    // the old hardcoded numbers had already drifted 4px off the real panel
    if (this.selected && isOverSelectionPanel(x, y)) return true;
    return false;
  }

  private toggleDebug(): void {
    this.debugOpen = !this.debugOpen;
    this.debugText.setVisible(this.debugOpen);
  }

  private addGold(n: number): void {
    this.gold += n;
    if (n > 0) this.goldEarned += n;
    bus.emit('gold:changed', { gold: this.gold, delta: n });
  }

  // ------------------------------------------------------------- placement

  private startPlacement(id: string, pointerId?: number): void {
    if (this.gameOver) return;
    this.deselect();
    // placement and spell targeting are mutually exclusive modes
    this.targetingSpell = null;
    this.placingId = id;
    this.dragPointerId = pointerId ?? null;
    this.towerPanel.setSelected(id);
  }

  private cancelPlacement(): void {
    this.placingId = null;
    this.targetingSpell = null;
    this.dragPointerId = null;
    this.ghost.clear();
    this.ghostImg.setVisible(false);
    this.towerPanel.setSelected(null);
  }

  private updateGhost(x: number, y: number): void {
    this.ghostFlashId++;
    this.ghost.clear();
    this.ghostImg.setVisible(false);
    if (this.targetingSpell) {
      const r = this.spellRadius(this.targetingSpell);
      this.ghost
        .lineStyle(2, 0xd9a441, 0.8)
        .strokeCircle(x, y, r);
      this.ghost.fillStyle(this.targetingSpell.color, 0.15).fillCircle(x, y, r);
      return;
    }
    if (!this.placingId) return;
    const def = towerById.get(this.placingId)!;
    const spot = this.snapPlacement(x, y);
    if (!spot) return;
    const ok = this.canPlaceAt(spot.x, spot.y, spot.cell);
    const color = ok ? 0x6ab04c : 0xeb4d5b;
    const previewRange = def.tiers[0].support
      ? def.tiers[0].support.auraRadius
      : def.tiers[0].range;
    // translucent tower render at the snapped point: the player sees the
    // actual machine they are about to build, not a coloured box
    const artKey = this.textures.exists(`tower-${def.id}-t0`)
      ? `tower-${def.id}-t0`
      : this.textures.exists(`towerproc-${def.id}-t0`)
        ? `towerproc-${def.id}-t0`
        : null;
    if (artKey) {
      const srcW = this.textures.get(artKey).getSourceImage().width || 40;
      this.ghostImg
        .setTexture(artKey)
        .setScale(46 / srcW)
        .setPosition(spot.x, spot.y)
        .setAlpha(0.65)
        .setVisible(true);
    }
    this.ghost.lineStyle(2, color, 0.9).strokeRect(spot.x - 17, spot.y - 17, 34, 34);
    this.ghost.lineStyle(1, color, 0.35).strokeCircle(spot.x, spot.y, previewRange);
  }

  /** Snap a free click to a grid cell (open maps) or return the raw point. */
  private snapPlacement(x: number, y: number): { x: number; y: number; cell: number } | null {
    if (this.map.type === 'open' && this.grid) {
      const cell = worldToCell(x, y, this.grid);
      if (cell.col < 0 || cell.col >= this.grid.cols || cell.row < 0 || cell.row >= this.grid.rows) {
        return null;
      }
      const idx = cellIndex(cell.col, cell.row, this.grid.cols);
      const center = cellCenter(idx, this.grid);
      return { x: center.x, y: center.y, cell: idx };
    }
    return { x, y, cell: -1 };
  }

  private canPlaceAt(x: number, y: number, cell: number): boolean {
    if (y < PLAY_TOP + 18 || y > PLAY_BOTTOM - 18 || x < 18 || x > GAME_W - 18) return false;

    if (this.map.type === 'open' && this.grid) {
      if (cell < 0) return false;
      if (this.grid.terrain.has(cell) || this.grid.towers.has(cell)) return false;
      // no building on top of a living enemy
      for (const e of this.enemies) {
        if (!e.alive || e.def.flying) continue;
        const ec = worldToCell(e.position.x, e.position.y, this.grid);
        if (cellIndex(ec.col, ec.row, this.grid.cols) === cell) return false;
      }
      // memoized A* fan-out (entries × goals searches per pointermove —
      // review R12); the memo is cleared wholesale on place/sell
      let valid = this.placementMemo.get(cell);
      if (valid === undefined) {
        valid = isPlacementValid(this.grid, cell);
        this.placementMemo.set(cell, valid);
      }
      return valid;
    }

    // fixed maps: keep clear of the track and other towers
    const clearance = this.map.pathWidth / 2 + 22;
    for (const path of this.tracks) {
      if (path.isWithin(x, y, clearance)) return false;
    }
    for (const t of this.towers) {
      if (Math.hypot(t.x - x, t.y - y) < 36) return false;
    }
    return true;
  }

  private tryPlace(x: number, y: number): void {
    const def = towerById.get(this.placingId!)!;
    const cost = towerCost(def.buildCost, this.mods);
    if (this.gold < cost) {
      this.flashGhostAt(x, y);
      return;
    }
    const spot = this.snapPlacement(x, y);
    if (!spot || !this.canPlaceAt(spot.x, spot.y, spot.cell)) {
      this.flashGhostAt(x, y);
      return;
    }

    this.gold -= cost;
    bus.emit('gold:changed', { gold: this.gold, delta: -cost });

    const tower = new Tower(this, def, spot.x, spot.y, spot.cell, this.mods, this.perkMults);
    // refund accounting follows the price actually paid (tree discounts apply)
    tower.invested = cost;
    this.towers.push(tower);
    if (this.grid && spot.cell >= 0) {
      this.grid.towers.add(spot.cell);
      // a new tower changes OTHER cells' validity too — drop the whole memo
      this.placementMemo.clear();
      this.rerouteGroundEnemies();
    }
    this.refreshAuras();
    bus.emit('codex:unlock', { entryId: `tower-${def.id}` });
    audio.play('place', { volume: 0.4 });
    this.advanceCoach(0);
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      this.spawnParticle(spot.x, spot.y, 'dust', 0x8a7a5c, 0.6, 3 + Math.random() * 2, {
        vx: Math.cos(a) * 30,
        vy: Math.sin(a) * 30,
        alpha: 0.5,
      });
    }
    this.updateGhost(x, y);
  }

  /** Bumped on every ghost redraw; invalidates pending flash clears. */
  private ghostFlashId = 0;

  private flashGhost(): void {
    this.ghost.clear();
    this.ghost.fillStyle(0xeb4d5b, 0.35).fillRect(0, PLAY_TOP, GAME_W, 6);
  }

  /** Red box at the rejected tap point — obvious on phones where the thin
   *  top bar alone is easy to miss. Cleared shortly unless redrawn. */
  private flashGhostAt(x: number, y: number): void {
    this.flashGhost();
    this.ghost.fillStyle(0xeb4d5b, 0.3).fillRect(x - 20, y - 20, 40, 40);
    this.ghost.lineStyle(2, 0xeb4d5b, 0.9).strokeRect(x - 21, y - 21, 42, 42);
    const id = ++this.ghostFlashId;
    this.time.delayedCall(450, () => {
      if (this.ghostFlashId === id) this.ghost.clear();
    });
  }

  /** Open maps: towers change the maze — recompute every ground enemy's route. */
  private rerouteGroundEnemies(): void {
    if (!this.grid) return;
    // single-goal assumption: every open map ships exactly one goal (pinned
    // by tests/data.test.ts)
    const goal = this.grid.goals[0];
    const goalIdx = cellIndex(goal.col, goal.row, this.grid.cols);
    for (const e of this.enemies) {
      if (!e.alive || e.def.flying) continue;
      const fromIdx = nearestOpenCell(this.grid, e.position.x, e.position.y);
      const route = routeFor(this.grid, fromIdx, goalIdx);
      if (!route) continue; // shouldn't happen thanks to placement validation
      const points: Point[] = [{ x: e.position.x, y: e.position.y }, ...route.slice(1)];
      // degenerate guard: WaypointPath needs >= 2 distinct points
      if (points.length < 2) {
        points.push({ x: points[0].x + 1, y: points[0].y });
      }
      e.retrack(new WaypointPath(points));
    }
  }

  // -------------------------------------------------------------- selection

  private towerAt(x: number, y: number): Tower | null {
    for (const t of this.towers) {
      if (Math.hypot(t.x - x, t.y - y) <= 24) return t;
    }
    return null;
  }

  private select(tower: Tower): void {
    this.deselect();
    this.selected = tower;
    tower.showRange(true);
    this.selectionPanel.show(tower);
  }

  private deselect(): void {
    if (this.selected) this.selected.showRange(false);
    this.selected = null;
    this.selectionPanel.hide();
  }

  private cycleTargeting(): void {
    const t = this.selected;
    if (!t || this.gameOver) return;
    const i = TARGETING_MODES.indexOf(t.targeting);
    t.targeting = TARGETING_MODES[(i + 1) % TARGETING_MODES.length];
    this.selectionPanel.refresh();
  }

  private upgradeSelected(): void {
    const t = this.selected;
    if (!t || this.gameOver || t.maxTier) return;
    const cost = t.upgradeCost ?? 0;
    if (this.gold < cost) return;
    this.gold -= cost;
    bus.emit('gold:changed', { gold: this.gold, delta: -cost });
    t.applyUpgrade();
    audio.play('upgrade', { volume: 0.35 });
    this.refreshAuras();
    this.selectionPanel.refresh();
    this.advanceCoach(2);
  }

  private sellSelected(): void {
    const t = this.selected;
    if (!t || this.gameOver) return;
    const refund = t.refund;
    this.gold += refund;
    bus.emit('gold:changed', { gold: this.gold, delta: refund });
    audio.play('sell', { volume: 0.35 });
    this.advanceCoach(2);
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      this.spawnParticle(t.x, t.y, 'debris', t.def.color, 0.6, 3 + Math.random() * 2, {
        vx: Math.cos(a) * 50,
        vy: Math.sin(a) * 50 - 30,
        grav: 260,
      });
    }
    if (t.cell >= 0 && this.grid) {
      this.grid.towers.delete(t.cell);
      this.placementMemo.clear();
    }
    t.destroy();
    this.towers = this.towers.filter((x) => x !== t);
    this.deselect();
    this.refreshAuras();
    if (this.map.type === 'open') this.rerouteGroundEnemies();
  }

  /** Recompute support-aura bonuses (workshops don't stack; best covers each tower). */
  private refreshAuras(): void {
    const sources = this.towers.filter((t) => t.isSupport).map((t) => ({
      x: t.x,
      y: t.y,
      radius: t.support?.auraRadius ?? 0,
      fireRateBonus: t.support?.fireRateBonus ?? 0,
      rangeBonus: t.support?.rangeBonus ?? 0,
    }));
    for (const t of this.towers) {
      if (t.isSupport) {
        t.auraFireRate = 0;
        t.auraRange = 0;
        continue;
      }
      const bonus = bestAura(sources, t);
      t.auraFireRate = bonus.fireRate;
      t.auraRange = bonus.range;
    }
  }

  // ------------------------------------------------------------------ waves

  private onWaveButton(): void {
    if (this.gameOver) return;
    // State guard (review R5): a same-frame double press (multi-touch) must
    // not re-queue the next wave — startNextWave resets `pending`, silently
    // dropping the in-flight wave's spawn list. The HUD button's visibility
    // update happens a frame late, so the guard lives here, not in the UI.
    if (this.director.state !== 'pre' && this.director.state !== 'intermission') return;
    if (this.director.state === 'intermission') {
      this.director.startIntermission(0);
    }
    this.startWave();
  }

  private startWave(): void {
    if (!this.director.startNextWave()) return;
    bus.emit('wave:started', {
      index: this.director.waveIndex,
      total: this.director.totalWaves,
    });
    audio.play('wave', { volume: 0.4 });
    this.refreshHud();
    this.advanceCoach(1);
  }

  /**
   * Spawn one enemy. Returns the created Enemy, or null when the spawn was
   * skipped (unknown enemy id / open-map route failure — both "shouldn't
   * happen", guarded by the data tests). Callers must use this return value
   * rather than enemies[length-1], which would belong to a previous spawn
   * when the spawn was skipped (review R11).
   */
  private spawnEnemy(enemyId: string, entryIndex: number): Enemy | null {
    const def = enemyById.get(enemyId);
    if (!def) return null;
    bus.emit('codex:unlock', { entryId: `enemy-${def.id}` });
    if (def.boss && !this.gameOver) {
      this.showBanner(def.name);
      audio.play('boss', { volume: 0.5 });
    }

    let track: WaypointPath;
    if (this.map.type === 'fixed') {
      track = this.tracks[entryIndex % this.tracks.length];
    } else {
      const grid = this.grid!;
      const entry = grid.entries[entryIndex % grid.entries.length];
      // single-goal assumption (pinned by tests/data.test.ts)
      const goal = grid.goals[0];
      const entryIdx = cellIndex(entry.col, entry.row, grid.cols);
      const goalIdx = cellIndex(goal.col, goal.row, grid.cols);
      const entryCenter = cellCenter(entryIdx, grid);
      const start: Point = { x: entryCenter.x - grid.tile, y: entryCenter.y };

      if (def.flying) {
        // flyers go straight over everything
        const goalCenter = cellCenter(goalIdx, grid);
        track = new WaypointPath([
          start,
          { x: goalCenter.x + grid.tile, y: goalCenter.y },
        ]);
      } else {
        const route = routeFor(grid, entryIdx, goalIdx);
        if (!route) return null; // map data problem; data tests guard this
        track = new WaypointPath([start, ...route]);
      }
    }
    const waveHp = this.director.currentWave?.hpMult ?? 1;
    const enemy = new Enemy(this, def, track, this.diff.hp * waveHp, this.diff.speed);
    this.enemies.push(enemy);

    // portal discharge: ring + steam at the spawn point
    const pp = this.portalPos(entryIndex);
    if (pp) {
      this.flashLight(pp.x, pp.y, 'light_m', 0.2);
      this.effects.push({
        ttl: 0.25,
        max: 0.25,
        render: (g, a) => {
          g.lineStyle(2, 0x6ab04c, a * 0.8).strokeCircle(pp.x, pp.y, 10 + (1 - a) * 9);
        },
      });
      this.burstPuffs(pp.x, pp.y);
    }
    return enemy;
  }

  /** World position of the portal an entry index spawns from. */
  private portalPos(entryIndex: number): Point | null {
    if (this.map.type === 'fixed') {
      const track = this.tracks[entryIndex % this.tracks.length];
      const s = track.points[0];
      return { x: Phaser.Math.Clamp(s.x, 16, GAME_W - 16), y: s.y };
    }
    if (!this.grid || this.grid.entries.length === 0) return null;
    const e = this.grid.entries[entryIndex % this.grid.entries.length];
    return cellCenter(cellIndex(e.col, e.row, this.grid.cols), this.grid);
  }

  // ------------------------------------------------------------------ firing

  private fire(tower: Tower, target: Enemy): void {
    audio.play(`fire_${tower.def.id}`, {
      volume: 0.08,
      throttleMs: 45,
      rate: 0.9 + Math.random() * 0.2,
    });

    // procedural feedback: positional recoil + tower-specific muzzle flash
    const rot = tower.sprite.rotation;
    const muzzle = this.muzzleOf(tower, rot);
    if (tower.sprite.active) {
      // kill any in-flight pulse and RESET to the stored base scale first:
      // sampling sprite.scale after a kill bakes in the inflated value and
      // compounds the growth at high fire rates
      this.tweens.killTweensOf(tower.sprite);
      tower.sprite.setScale(tower.baseScale);
      // the turret kicks back along its aim line, then settles
      tower.sprite.setPosition(tower.x - Math.cos(rot) * 3.5, tower.y - Math.sin(rot) * 3.5);
      this.tweens.add({
        targets: tower.sprite,
        x: tower.x,
        y: tower.y,
        duration: 90,
        ease: 'Quad.easeOut',
      });
      this.tweens.add({
        targets: tower.sprite,
        scale: tower.baseScale * 1.06,
        duration: 60,
        yoyo: true,
      });
    }
    // component towers: the barrel slides back along its own axis too
    tower.recoilBarrel(-Math.cos(rot) * 3, -Math.sin(rot) * 3);
    this.flashLight(muzzle.x, muzzle.y, 'light_s', 0.09);
    tower.shotsFired++;
    if (tower.shotsFired === 45) tower.markScorched();
    this.muzzleEffect(tower, muzzle, rot);

    if (tower.def.instant) {
      this.fireChain(tower, target);
      return;
    }
    const s = tower.stats;
    const spec: ProjectileSpec = {
      speed: tower.def.projectileSpeed,
      color: tower.def.color,
      radius: 5,
      damage: tower.damage,
      pierce: s.armorPierce,
      splashRadius: tower.splashRadius > 0 ? tower.splashRadius : undefined,
      slow: s.slowFactor ? { factor: s.slowFactor, duration: s.slowDuration ?? 1 } : undefined,
      poison: s.poisonDps ? { dps: s.poisonDps, duration: s.poisonDuration ?? 1 } : undefined,
      splashHitsAir: tower.def.targetsAir,
      splashHitsGround: tower.def.targetsGround,
      owner: tower,
      impact: tower.def.impact,
      arc: tower.def.arc,
    };
    this.projectiles.push(new Projectile(this, muzzle.x, muzzle.y, target, spec));
  }

  /** Barrel tip in world space — where muzzle flashes belong. */
  private muzzleOf(t: Tower, rot: number): Point {
    const len = t.muzzleLen;
    return { x: t.x + Math.cos(rot) * len, y: t.y + Math.sin(rot) * len };
  }

  /**
   * Tower-specific muzzle presentation at the barrel tip: directional flash
   * star plus the type's exhaust (steam, vapour, spray, tracer). Keeps each
   * tower's firing readable without implying any damage area.
   */
  private muzzleEffect(t: Tower, m: Point, rot: number): void {
    const id = t.def.id;
    if (id === 'workshop') return; // support tower never fires
    const flash = (color: number, r: number): void => {
      this.effects.push({
        ttl: 0.07,
        max: 0.07,
        additive: true,
        render: (g, a) => {
          g.fillStyle(color, a * 0.9).fillCircle(m.x, m.y, r);
          g.fillStyle(0xffffff, a * 0.8).fillCircle(m.x, m.y, r * 0.45);
          g.lineStyle(2, color, a * 0.7);
          for (let i = 0; i < 4; i++) {
            const ang = rot + (i / 4) * Math.PI * 2 + Math.PI / 4;
            g.lineBetween(m.x, m.y, m.x + Math.cos(ang) * r * 1.8, m.y + Math.sin(ang) * r * 1.8);
          }
        },
      });
    };
    switch (id) {
      case 'rivet':
        flash(0xffd369, 5);
        this.spawnParticle(m.x, m.y, 'spark', 0xffd369, 0.12, 1.5, {
          vx: Math.cos(rot) * 90,
          vy: Math.sin(rot) * 90,
        });
        break;
      case 'cannon':
        flash(0xfff2d8, 6);
        this.flashLight(m.x, m.y, 'light_m', 0.12);
        for (let i = 0; i < 2; i++) {
          this.spawnParticle(m.x, m.y, 'steam', 0xe8e4da, 0.7, 2 + Math.random() * 2, {
            vx: Math.cos(rot) * (20 + Math.random() * 14),
            vy: Math.sin(rot) * (20 + Math.random() * 14) - 8,
            grow: 7,
            alpha: 0.5,
          });
        }
        break;
      case 'arc':
        // coil discharge: no directional barrel — spark at the coil head
        this.effects.push({
          ttl: 0.09,
          max: 0.09,
          additive: true,
          render: (g, a) => {
            g.fillStyle(0x9be7ff, a * 0.8).fillCircle(t.x, t.y - 12, 5);
          },
        });
        break;
      case 'cryo':
        flash(0x9be7ff, 4);
        this.spawnParticle(m.x, m.y, 'steam', 0x9be7ff, 0.6, 2, {
          vx: Math.cos(rot) * 16,
          vy: Math.sin(rot) * 16 - 6,
          grow: 6,
          alpha: 0.35,
        });
        break;
      case 'chem':
        flash(0x9ee060, 4);
        for (let i = 0; i < 3; i++) {
          const spread = (i - 1) * 0.22;
          this.spawnParticle(m.x, m.y, 'shard', 0x9ee060, 0.35, 2.5, {
            vx: Math.cos(rot + spread) * 70,
            vy: Math.sin(rot + spread) * 70,
            alpha: 0.8,
          });
        }
        break;
      case 'longbarrel': {
        // railgun crack: instant tracer line along the aim + tight flash
        const tx = t.x + Math.cos(rot) * 420;
        const ty = t.y + Math.sin(rot) * 420;
        this.effects.push({
          ttl: 0.08,
          max: 0.08,
          additive: true,
          render: (g, a) => {
            g.lineStyle(4, t.def.color, a * 0.25);
            g.lineBetween(m.x, m.y, tx, ty);
            g.lineStyle(1.5, 0xffffff, a * 0.9);
            g.lineBetween(m.x, m.y, tx, ty);
          },
        });
        flash(0xffffff, 4);
        break;
      }
      case 'flak':
        flash(0xff8c42, 6);
        this.flashLight(m.x, m.y, 'light_m', 0.1);
        this.spawnParticle(m.x, m.y, 'steam', 0x8a8880, 0.8, 2.5, {
          vx: Math.cos(rot) * 18,
          vy: Math.sin(rot) * 18 - 10,
          grow: 6,
          alpha: 0.45,
        });
        break;
    }
  }

  /** Arc Dynamo: instant chain lightning with falloff. */
  private fireChain(tower: Tower, first: Enemy): void {
    const jumps = tower.stats.chainJumps ?? 1;
    const falloff = tower.stats.chainFalloff ?? 0.75;
    const hit = new Set<Enemy>([first]);
    const points: Point[] = [{ x: tower.x, y: tower.y }, { x: first.position.x, y: first.position.y }];

    let current = first;
    let damage = tower.damage;
    current.applyHit(damage);
    this.addDamage(tower, damage);
    this.dischargeHit(first.position.x, first.position.y);

    for (let j = 1; j < jumps; j++) {
      damage *= falloff;
      let next: Enemy | null = null;
      let bestD = 110;
      for (const e of this.enemies) {
        if (!e.alive || hit.has(e)) continue;
        if (e.def.flying && !tower.def.targetsAir) continue;
        const d = Math.hypot(e.position.x - current.position.x, e.position.y - current.position.y);
        if (d < bestD) {
          bestD = d;
          next = e;
        }
      }
      if (!next) break;
      hit.add(next);
      points.push({ x: next.position.x, y: next.position.y });
      next.applyHit(damage);
      this.addDamage(tower, damage);
      this.dischargeHit(next.position.x, next.position.y);
      current = next;
    }

    // jagged beam visual: wide glow pass + bright core + short side branches
    const jagged: Point[] = [];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const steps = 4;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const jitter = s === 0 || s === steps ? 0 : Phaser.Math.FloatBetween(-6, 6);
        jagged.push({
          x: a.x + (b.x - a.x) * t + jitter,
          y: a.y + (b.y - a.y) * t + jitter,
        });
      }
    }
    const branches: [Point, Point][] = [];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const px = -dy / len;
      const py = dx / len;
      const side = Math.random() < 0.5 ? 1 : -1;
      const bl = 6 + Math.random() * 8;
      branches.push([
        { x: mx, y: my },
        { x: mx + px * side * bl + (dx / len) * 3, y: my + py * side * bl + (dy / len) * 3 },
      ]);
    }
    this.effects.push({
      ttl: 0.12,
      max: 0.12,
      additive: true,
      render: (g, alpha) => {
        g.lineStyle(5, 0x9be7ff, alpha * 0.3);
        g.beginPath();
        g.moveTo(jagged[0].x, jagged[0].y);
        for (const p of jagged.slice(1)) g.lineTo(p.x, p.y);
        g.strokePath();
        g.lineStyle(2, 0xeaf6ff, alpha);
        g.beginPath();
        g.moveTo(jagged[0].x, jagged[0].y);
        for (const p of jagged.slice(1)) g.lineTo(p.x, p.y);
        g.strokePath();
        g.lineStyle(1, 0xcfe8ff, alpha * 0.7);
        for (const [a2, b2] of branches) g.lineBetween(a2.x, a2.y, b2.x, b2.y);
      },
    });
  }

  /** Localised blue flash + discharge sparks where a chain bolt lands. */
  private dischargeHit(x: number, y: number): void {
    this.flashLight(x, y, 'light_s', 0.1);
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      this.spawnParticle(x, y, 'spark', 0x9be7ff, 0.18, 1.5, {
        vx: Math.cos(a) * 60,
        vy: Math.sin(a) * 60,
      });
    }
  }

  private resolveHit(p: Projectile): void {
    const spec = p.spec;
    const impacted = new Set<Enemy>();

    if (spec.splashRadius) {
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (e.def.flying && !spec.splashHitsAir) continue;
        if (!e.def.flying && !spec.splashHitsGround) continue;
        const d = Math.hypot(e.position.x - p.x, e.position.y - p.y);
        if (d <= spec.splashRadius + e.def.radius) {
          e.applyHit(spec.damage, spec.pierce);
          this.applyStatus(e, spec);
          this.addDamage(spec.owner, spec.damage);
          impacted.add(e);
        }
      }
      this.explosion(p.x, p.y, spec.splashRadius, spec.color);
      audio.play('boom', { volume: 0.18, throttleMs: 90 });
      this.impactEffect(p.x, p.y, spec.impact ?? 'spark', spec.color);
    } else if (p.target && p.target.alive) {
      p.target.applyHit(spec.damage, spec.pierce);
      this.applyStatus(p.target, spec);
      this.addDamage(spec.owner, spec.damage);
      this.impactEffect(p.x, p.y, spec.impact ?? 'spark', spec.color);
      impacted.add(p.target);
    }
  }

  private applyStatus(e: Enemy, spec: ProjectileSpec): void {
    if (spec.slow) e.applySlow(spec.slow.factor, spec.slow.duration);
    if (spec.poison) e.applyPoison(spec.poison.dps, spec.poison.duration);
  }

  private explosion(x: number, y: number, radius: number, color: number): void {
    this.effects.push({
      ttl: 0.18,
      max: 0.18,
      render: (g, alpha) => {
        g.fillStyle(color, alpha * 0.4).fillCircle(x, y, radius * (1.2 - alpha * 0.2));
        g.lineStyle(2, 0xffffff, alpha * 0.6).strokeCircle(x, y, radius);
      },
    });
    // expanding shockwave ring sells the pressure release
    this.effects.push({
      ttl: 0.26,
      max: 0.26,
      additive: true,
      render: (g, a) => {
        g.lineStyle(2.5, 0xffd369, a * 0.5);
        g.strokeCircle(x, y, radius * (0.6 + (1 - a) * 0.9));
      },
    });
    // metallic fragments + dissipating smoke
    const n = Math.max(2, Math.round(4 * this.qualityFactor));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 50 + Math.random() * 70;
      this.spawnParticle(x, y, 'debris', 0x6a7484, 0.5 + Math.random() * 0.3, 2 + Math.random() * 2, {
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        grav: 300,
      });
    }
    this.spawnParticle(x, y, 'steam', 0x4a4a45, 1.0, radius * 0.35, { vy: -14, grow: 10, alpha: 0.3 });
    // additive ground flash
    if (feelFlags.flash) {
      this.spawnParticle(x, y, 'flash', color, 0.22, radius * 1.1, { alpha: 0.55 });
    }
    this.flashLight(x, y, radius > 60 ? 'light_l' : 'light_m', 0.22);
    // major blasts rattle the camera
    if (radius >= 48 && feelFlags.shake) this.cameras.main.shake(90, 0.003);
  }

  // ---------------------------------------------------------------- spells

  private hotkeySpell(hotkey: string): void {
    const def = this.spellDefs.find((s) => s.hotkey === hotkey);
    if (def) this.pickSpell(def.id);
  }

  private pickSpell(id: string, pointerId?: number): void {
    if (this.gameOver || this.perkOffer) return;
    const def = this.spellDefs.find((s) => s.id === id);
    if (!def) return;
    if ((this.spellCdLeft.get(id) ?? 0) > 0) return;
    if (def.targeting === 'none') {
      this.castSpell(def, GAME_W / 2, GAME_H / 2);
      return;
    }
    const wasArmed = this.targetingSpell === def;
    this.cancelPlacement();
    this.deselect();
    this.targetingSpell = wasArmed ? null : def;
    this.dragPointerId = this.targetingSpell ? (pointerId ?? null) : null;
  }

  private spellRadius(def: SpellDef): number {
    const base = def.radius ?? 0;
    if (def.id === 'artillery') return base * (1 + this.mods.artilleryRadius);
    if (def.id === 'vent') return base * (1 + this.mods.ventRadius);
    return base;
  }

  private castSpell(def: SpellDef, x: number, y: number): void {
    this.targetingSpell = null;
    const total = spellCooldown(def.cooldown, this.mods) * this.perkSpellCd;
    this.spellCdLeft.set(def.id, total);
    this.spellCdTotal.set(def.id, total);
    bus.emit('codex:unlock', { entryId: `spell-${def.id}` });
    audio.play('cast', { volume: 0.4 });

    switch (def.id) {
      case 'artillery':
        this.blasts.push({
          timer: 0.7,
          x,
          y,
          radius: this.spellRadius(def),
          damage: def.damage ?? 0,
        });
        break;
      case 'vent': {
        const r = this.spellRadius(def);
        const stun = (def.stunDuration ?? 0) + this.mods.ventStun;
        for (const e of this.enemies) {
          if (!e.alive || e.def.flying) continue;
          if (Math.hypot(e.position.x - x, e.position.y - y) <= r + e.def.radius) {
            e.applyKnockback(def.knockback ?? 0);
            e.applyStun(stun);
          }
        }
        this.ringEffect(x, y, r, def.color);
        break;
      }
      case 'overclock': {
        const r = def.radius ?? 0;
        const dur = (def.duration ?? 0) + this.mods.overclockDuration;
        for (const t of this.towers) {
          if (Math.hypot(t.x - x, t.y - y) <= r) {
            t.applyOverclock(def.fireRateMult ?? 1.5, dur);
          }
        }
        this.ringEffect(x, y, r, def.color);
        break;
      }
      case 'repair': {
        const amount = def.repair ?? 0;
        this.integrity = Math.min(this.maxIntegrity, this.integrity + amount);
        bus.emit('integrity:changed', { integrity: this.integrity, delta: amount });
        break;
      }
    }
  }

  private detonate(blast: { x: number; y: number; radius: number; damage: number }): void {
    // artillery hits everything in the blast zone, air and ground alike
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.position.x - blast.x, e.position.y - blast.y) <= blast.radius + e.def.radius) {
        e.applyHit(blast.damage);
      }
    }
    this.explosion(blast.x, blast.y, blast.radius, 0xff8c42);
    if (feelFlags.shake) this.cameras.main.shake(120, 0.004);
    audio.play('boom', { volume: 0.45 });
  }

  private ringEffect(x: number, y: number, radius: number, color: number): void {
    this.effects.push({
      ttl: 0.3,
      max: 0.3,
      render: (g, alpha) => {
        g.lineStyle(3, color, alpha * 0.8).strokeCircle(x, y, radius * (1.1 - alpha * 0.1));
      },
    });
  }

  /** small steam burst (enemy deaths, impacts) */
  private burstPuffs(x: number, y: number): void {
    const n = Math.max(2, Math.round(4 * this.qualityFactor));
    for (let i = 0; i < n; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.random();
      this.spawnParticle(x, y, 'steam', 0xd8d3c8, 0.9, 2 + Math.random() * 2, {
        vx: Math.cos(a) * 20,
        vy: Math.sin(a) * 20 - 10,
        grow: 6,
      });
    }
  }

  private addDamage(t: Tower | undefined, dmg: number): void {
    if (!t) return;
    this.towerDamage.set(t, (this.towerDamage.get(t) ?? 0) + dmg);
  }

  /** First-run hints: build → wave → upgrade/sell, then persisted done. */
  private initCoach(): void {
    if (saveManager.load().tutorials.includes('battle-basics')) return;
    this.coachStep = 0;
    this.coachText = this.add
      .text(GAME_W / 2, PLAY_TOP + 50, 'Pick a tower below (keys 1–8), then click the field to build', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#ffd369',
        shadow: { offsetX: 1, offsetY: 1, color: '#000000', blur: 0, fill: true },
      })
      .setOrigin(0.5)
      .setDepth(45);
  }

  private advanceCoach(step: number): void {
    if (this.coachStep < 0 || step !== this.coachStep) return;
    if (step === 0) {
      this.coachStep = 1;
      this.coachText?.setText('Press START WAVE when you are ready');
    } else if (step === 1) {
      this.coachStep = 2;
      this.coachText?.setText('Click a built tower to upgrade or sell it');
    } else if (step === 2) {
      this.coachStep = -1;
      this.coachText?.destroy();
      this.coachText = undefined;
      saveManager.update((d) => {
        if (!d.tutorials.includes('battle-basics')) d.tutorials.push('battle-basics');
      });
    }
  }

  /** wave-start banner sweep: salience for the beat's beginning */
  private showWaveBanner(): void {
    const n = this.director.waveIndex + 1;
    const t = this.add
      .text(GAME_W / 2, GAME_H / 2 - 70, `WAVE ${n}`, {
        fontFamily: 'monospace',
        fontSize: '34px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(60)
      .setAlpha(0)
      .setScale(0.92);
    this.tweens.add({
      targets: t,
      alpha: 1,
      scale: 1,
      duration: 180,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: t,
          alpha: 0,
          delay: 750,
          duration: 350,
          onComplete: () => t.destroy(),
        });
      },
    });
  }

  /** codex title for a boss enemy, falling back to the raw id */
  private bossTitle(id: string): string {
    return CODEX.find((c) => c.id === `enemy-${id}`)?.title ?? id.toUpperCase();
  }

  private addBossPlate(e: Enemy): void {
    const text = this.add
      .text(0, 0, this.bossTitle(e.def.id), {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#ffd369',
        backgroundColor: '#11151f',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5)
      .setDepth(60)
      .setAlpha(0);
    this.bossPlates.push({ text, enemy: e, ttl: 4 });
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    if (!feelFlags.floaters) return;
    if (this.floatsActive >= 8) return; // cap concurrent floaters
    this.floatsActive++;
    const t = this.add
      .text(x, y, text, {
        fontFamily: 'monospace',
        fontSize: '13px',
        color,
      })
      .setOrigin(0.5)
      .setDepth(45);
    this.tweens.add({
      targets: t,
      y: y - 26,
      alpha: 0,
      duration: 700,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        t.destroy();
        this.floatsActive--;
      },
    });
  }

  /** Transient light source for the darkness-mask pass (muzzle, blast, …). */
  private flashLight(x: number, y: number, size: 'light_s' | 'light_m' | 'light_l', ttl: number): void {
    this.flashLights.push({ x, y, size, ttl, max: ttl });
  }

  private spawnParticle(
    x: number,
    y: number,
    kind: Particle['kind'],
    color: number,
    life: number,
    r: number,
    opts: { vx?: number; vy?: number; grow?: number; grav?: number; alpha?: number } = {},
  ): void {
    this.particles.push({
      x,
      y,
      kind,
      color,
      life,
      max: life,
      r,
      vx: opts.vx ?? 0,
      vy: opts.vy ?? 0,
      grow: opts.grow ?? 0,
      grav: opts.grav ?? 0,
      alpha: opts.alpha ?? 1,
    });
  }

  /** per-map ambient particle field */
  private spawnAmbient(): void {
    if (Math.random() > this.qualityFactor) return;
    const x = 40 + Math.random() * (GAME_W - 80);
    const y = PLAY_TOP + 20 + Math.random() * (PLAY_BOTTOM - PLAY_TOP - 40);
    switch (this.atmoKind) {
      case 'embers':
        this.spawnParticle(x, y, 'ember', 0xff7a3c, 2.2, 1 + Math.random() * 1.5, {
          vx: (Math.random() - 0.5) * 10,
          vy: -25 - Math.random() * 15,
          alpha: 0.9,
        });
        break;
      case 'wisps':
        this.spawnParticle(x, y, 'steam', 0xbfc8d4, 5, 8 + Math.random() * 6, {
          vx: (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 8),
          vy: -2,
          alpha: 0.07,
        });
        break;
      default:
        // soot flecks drifting down
        this.spawnParticle(x, y, 'dust', 0x181310, 3.5, 1 + Math.random(), {
          vx: (Math.random() - 0.5) * 6,
          vy: 14 + Math.random() * 8,
          alpha: 0.5,
        });
    }
  }

  /** death visuals: steam + debris + scorch decal (+ extras for bosses) */
  private deathBurst(x: number, y: number, color: number, boss: boolean): void {
    this.burstPuffs(x, y);
    const n = Math.max(2, Math.round((boss ? 8 : 4) * this.qualityFactor));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 60;
      this.spawnParticle(x, y, 'debris', color, 0.7 + Math.random() * 0.4, 3 + Math.random() * 3, {
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        grav: 260,
      });
    }
    // torn-off gears / plates: brighter metal shards with spin-less tumble
    for (let i = 0; i < (boss ? 4 : 2); i++) {
      const a = Math.random() * Math.PI * 2;
      this.spawnParticle(x, y, 'shard', 0x8a6a3f, 0.6 + Math.random() * 0.3, 3, {
        vx: Math.cos(a) * (50 + Math.random() * 40),
        vy: Math.sin(a) * (50 + Math.random() * 40) - 50,
        grav: 300,
      });
    }
    this.spawnParticle(x, y, 'spark', 0xffd369, 0.25, 4);
    this.flashLight(x, y, boss ? 'light_m' : 'light_s', 0.15);
    this.decals.push({ x, y, r: (boss ? 24 : 11) + Math.random() * 6, life: 7, max: 7 });
  }

  /** per-tower impact burst style */
  private impactEffect(x: number, y: number, kind: string, color: number): void {
    switch (kind) {
      case 'smoke':
        for (let i = 0; i < 3; i++) {
          this.spawnParticle(x, y, 'steam', 0x9a9a92, 0.8, 3 + Math.random() * 2, {
            vx: (Math.random() - 0.5) * 30,
            vy: -20 - Math.random() * 10,
            grow: 8,
          });
        }
        // spent shell fragments skitter off the plate
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnParticle(x, y, 'debris', 0x6a7484, 0.45, 2, {
            vx: Math.cos(a) * 55,
            vy: Math.sin(a) * 55 - 25,
            grav: 300,
          });
        }
        this.effects.push({
          ttl: 0.15,
          max: 0.15,
          render: (g, a) => {
            g.lineStyle(2, 0xffb066, a * 0.7).strokeCircle(x, y, 10 * (1.3 - a));
          },
        });
        break;
      case 'frost':
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnParticle(x, y, 'spark', 0x9be7ff, 0.35, 2, {
            vx: Math.cos(a) * 50,
            vy: Math.sin(a) * 50,
          });
        }
        // ice shards clatter down
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnParticle(x, y, 'shard', 0xcfe8ff, 0.5, 2.5, {
            vx: Math.cos(a) * 45,
            vy: Math.sin(a) * 45 - 20,
            grav: 320,
          });
        }
        this.effects.push({
          ttl: 0.2,
          max: 0.2,
          render: (g, a) => {
            g.lineStyle(2, 0x7fd4e8, a * 0.8).strokeCircle(x, y, 8 * (1.4 - a));
          },
        });
        break;
      case 'acid':
        for (let i = 0; i < 5; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnParticle(x, y, 'shard', 0x9ee060, 0.5, 3, {
            vx: Math.cos(a) * 40,
            vy: Math.sin(a) * 40 - 30,
            grav: 300,
          });
        }
        // corrosive mist hangs at the impact point
        this.spawnParticle(x, y, 'steam', 0x9ee060, 0.7, 4, {
          vy: -8,
          grow: 8,
          alpha: 0.22,
        });
        break;
      case 'tracer':
        this.effects.push({
          ttl: 0.08,
          max: 0.08,
          additive: true,
          render: (g, a) => {
            g.lineStyle(4, 0xd9a441, a * 0.3);
            g.lineBetween(x - 26, y - 6, x + 6, y + 2);
            g.lineStyle(2, 0xffffff, a);
            g.lineBetween(x - 26, y - 6, x + 6, y + 2);
          },
        });
        this.spawnParticle(x, y, 'steam', 0x9a9a92, 0.4, 2, {
          vy: -14,
          grow: 5,
          alpha: 0.3,
        });
        break;
      default:
        // spark
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnParticle(x, y, 'spark', color, 0.2, 2, {
            vx: Math.cos(a) * 60,
            vy: Math.sin(a) * 60,
          });
        }
        // small metallic fragment for material feedback
        this.spawnParticle(x, y, 'debris', 0x6a7484, 0.4, 2, {
          vx: (Math.random() - 0.5) * 70,
          vy: -30 - Math.random() * 20,
          grav: 320,
        });
    }
  }

  /** boss entrance: name banner + brief slow-mo */
  private showBanner(name: string): void {
    this.bannerText?.destroy();
    this.bannerSub?.destroy();
    const t = this.add
      .text(GAME_W / 2, 190, name.toUpperCase(), {
        fontFamily: 'monospace',
        fontSize: '38px',
        color: '#eb4d5b',
      })
      .setOrigin(0.5)
      .setDepth(40)
      .setAlpha(0);
    const s = this.add
      .text(GAME_W / 2, 228, "THE BARON'S WAR MACHINE", {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(40)
      .setAlpha(0);
    this.bannerText = t;
    this.bannerSub = s;
    this.tweens.add({ targets: [t, s], alpha: 1, duration: 180 });
    this.tweens.add({
      targets: [t, s],
      alpha: 0,
      delay: 1500,
      duration: 400,
      onComplete: () => {
        t.destroy();
        s.destroy();
        if (this.bannerText === t) this.bannerText = undefined;
        if (this.bannerSub === s) this.bannerSub = undefined;
      },
    });
    this.slowmoTimer = 0.8;
  }

  private updateSpellBar(): void {
    if (!this.spellBar) return;
    const states = new Map<string, SpellSlotState>();
    for (const def of this.spellDefs) {
      states.set(def.id, {
        cdLeft: this.spellCdLeft.get(def.id) ?? 0,
        cdTotal: this.spellCdTotal.get(def.id) ?? 1,
        selected: this.targetingSpell?.id === def.id,
      });
    }
    this.spellBar.update(states);
  }

  // ---------------------------------------------------------------- perks

  private offerPerks(onDone: () => void): void {
    const options = this.rng.sample(PERKS, 3);
    const done = onDone;
    this.perkOffer = { onDone };

    const dim = this.add
      .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.55)
      .setDepth(80);
    const panel = this.add
      .rectangle(GAME_W / 2, 370, 1000, 250, 0x1b2333, 1)
      .setStrokeStyle(1, 0xd9a441, 1)
      .setDepth(81);
    const frame = drawBrassFrame(this, GAME_W / 2, 370, 1000, 250, 81);
    const title = this.add
      .text(GAME_W / 2, 280, 'FIELD UPGRADES — choose one', {
        fontFamily: 'monospace',
        fontSize: '20px',
        color: '#d9a441',
      })
      .setOrigin(0.5)
      .setDepth(82);
    this.perkObjects.push(dim, panel, frame, title);

    options.forEach((perk, i) => {
      const x = GAME_W / 2 + (i - 1) * 330;
      const y = 390;
      const btn = makeButton(
        this,
        x,
        y,
        perk.name,
        () => {
          this.applyPerk(perk);
          audio.play('upgrade', { volume: 0.3 });
          this.clearPerkOverlay();
          this.perkOffer = null;
          this.refreshHud();
          done();
        },
        { width: 300, height: 110, fontSize: 17 },
      );
      btn.bg.setDepth(82);
      btn.label.setDepth(83);
      const desc = this.add
        .text(x, y + 26, perk.description, {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#aeb9d0',
          wordWrap: { width: 280 },
          align: 'center',
        })
        .setOrigin(0.5)
        .setDepth(83);
      this.perkObjects.push(btn.bg, btn.label, desc);
    });
  }

  private applyPerk(perk: PerkDef): void {
    const e = perk.effect;
    // Towers hold a reference to perkMults, so existing towers benefit too.
    if (e.damageMult) this.perkMults.damage *= e.damageMult;
    if (e.fireRateMult) this.perkMults.fireRate *= e.fireRateMult;
    if (e.rangeMult) this.perkMults.range *= e.rangeMult;
    if (e.gold) this.addGold(e.gold);
    if (e.integrity) {
      this.integrity = Math.min(this.maxIntegrity, this.integrity + e.integrity);
      bus.emit('integrity:changed', { integrity: this.integrity, delta: e.integrity });
    }
    if (e.waveGoldMult) this.waveRewardMult *= e.waveGoldMult;
    if (e.spellCdMult) this.perkSpellCd *= e.spellCdMult;
    if (e.goldPerSec) this.goldPerSec += e.goldPerSec;
    if (e.repairPerWave) this.repairPerWave += e.repairPerWave;
  }

  private clearPerkOverlay(): void {
    for (const o of this.perkObjects) o.destroy();
    this.perkObjects = [];
  }

  // ------------------------------------------------------------------ speed

  private toggleSpeed(): void {
    this.speed = this.speed === 1 ? 2 : 1;
    this.hud.setSpeed(this.speed);
  }

  private pauseGame(): void {
    if (this.gameOver) return;
    this.scene.pause();
    this.scene.launch('PauseScene', {
      // forward the original run payload verbatim (endless/challenge/dailyKey/
      // midBeatId included) so Restart Map reproduces the same run mode
      ...this.startData,
      stats: {
        wave: Math.min(this.director.waveIndex + 1, this.director.totalWaves),
        totalWaves: this.director.totalWaves,
        gold: Math.round(this.gold),
        goldEarned: Math.round(this.goldEarned),
        integrity: Math.max(0, Math.round(this.integrity)),
        maxIntegrity: this.maxIntegrity,
        leaks: this.leaks,
        towers: this.towers.length,
      },
    });
  }

  // ------------------------------------------------------------------ loop

  update(time: number, delta: number): void {
    // NOTE: the sim keeps running briefly after game over so the victory/
    // defeat world reactions animate; every input path is gameOver-guarded.
    const rdt = Math.min(delta / 1000, 0.05);
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rdt;
      return; // micro-freeze on boss kills
    }
    if (this.slowmoTimer > 0) this.slowmoTimer -= rdt;
    const slow = this.slowmoTimer > 0 ? 0.35 : 1;
    const dt = rdt * this.speed * slow;

    // perk choice freezes the simulation
    if (this.perkOffer) {
      this.updateSpellBar();
      return;
    }

    // spell cooldowns
    for (const [id, left] of this.spellCdLeft) {
      if (left > 0) this.spellCdLeft.set(id, Math.max(0, left - dt));
    }

    // artillery shells in flight
    if (this.blasts.length > 0) {
      const kept: typeof this.blasts = [];
      for (const b of this.blasts) {
        b.timer -= dt;
        if (b.timer <= 0) this.detonate(b);
        else kept.push(b);
      }
      this.blasts = kept;
    }

    // passive gold perks
    if (this.goldPerSec > 0) {
      const gain = this.goldPerSec * dt;
      this.gold += gain;
      this.goldEarned += gain;
    }

    // intermission countdown
    if (this.director.state === 'intermission') {
      this.director.updateIntermission(dt);
      const left = Math.ceil(this.director.intermissionLeft);
      this.hud.setNextWave(`Next wave (${left})`, true);
      this.hud.setIncoming(this.director.waves[this.director.waveIndex + 1] ?? null);
      if (this.director.intermissionLeft <= 0) this.startWave();
    } else if (this.director.state === 'pre') {
      this.hud.setNextWave('Start Wave', true);
      this.hud.setIncoming(this.director.waves[this.director.waveIndex + 1] ?? null);
    } else {
      this.hud.setNextWave(null);
      this.hud.setIncoming(null);
    }

    // spawns
    for (const spawn of this.director.update(dt)) {
      // plate the RETURNED enemy, not enemies[length-1]: a skipped spawn
      // (early return inside spawnEnemy) would otherwise attach a duplicate
      // boss nameplate to the previous spawn (review R11)
      const spawned = this.spawnEnemy(spawn.enemyId, spawn.entryIndex);
      if (spawned?.def.boss) this.addBossPlate(spawned);
    }

    // boss nameplates follow their enemy, then fade
    const keptPlates: typeof this.bossPlates = [];
    for (const p of this.bossPlates) {
      p.ttl -= dt;
      if (p.ttl <= 0 || !p.enemy.alive) {
        p.text.destroy();
        continue;
      }
      p.text.setPosition(p.enemy.position.x, p.enemy.position.y - p.enemy.def.radius - 26);
      p.text.setAlpha(Math.min(1, p.ttl / 0.6));
      keptPlates.push(p);
    }
    this.bossPlates = keptPlates;

    // enemies
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.update(dt);
      // badly damaged units trail smoke
      if (e.hp / e.maxHp < 0.4 && Math.random() < dt * 1.6 * this.qualityFactor) {
        this.spawnParticle(e.position.x, e.position.y - e.def.radius * 0.6, 'steam', 0x4a4a45, 0.9, 2 + Math.random() * 2, {
          vy: -20,
          grow: 6,
          alpha: 0.45,
        });
      } else if (e.hp / e.maxHp < 0.2 && Math.random() < dt * 1.2 * this.qualityFactor) {
        // failing machinery spits sparks before it goes
        this.spawnParticle(e.position.x, e.position.y, 'spark', 0xffb066, 0.15, 1.5, {
          vx: (Math.random() - 0.5) * 50,
          vy: -20 - Math.random() * 20,
        });
      }
    }
    this.sweepEnemies();

    // towers
    for (const t of this.towers) {
      const target = t.update(dt, this.enemies);
      if (target) {
        t.aimAt(target.position.x, target.position.y);
        this.fire(t, target);
      } else {
        t.spin(dt);
      }
    }
    if (this.selected) this.selected.tickRange((time / 1000) * 0.6);

    // projectiles
    const kept: Projectile[] = [];
    for (const p of this.projectiles) {
      if (p.update(dt)) {
        this.resolveHit(p);
        p.destroy();
      } else {
        kept.push(p);
      }
    }
    this.projectiles = kept;

    // steam vents breathe puffs
    this.ventTimer -= dt;
    if (this.ventTimer <= 0 && this.vents.length > 0) {
      this.ventTimer = 0.9 + Math.random() * 0.8;
      const v = this.vents[this.rng.int(0, this.vents.length - 1)];
      this.spawnParticle(v.x, v.y, 'steam', 0xd8d3c8, 1.8, 3 + Math.random() * 3, {
        vx: (Math.random() - 0.5) * 8,
        vy: -14 - Math.random() * 10,
        grow: 5,
      });
    }

    // per-map ambient field (soot / embers / wisps)
    this.atmoTimer -= dt;
    if (this.atmoTimer <= 0) {
      this.atmoTimer = 0.35;
      this.spawnAmbient();
    }

    // victory: spark shower over the held line
    if (this.victoryFxTimer > 0) {
      this.victoryFxTimer -= dt;
      for (let i = 0; i < 2; i++) {
        const x = 40 + Math.random() * (GAME_W - 80);
        const y = PLAY_TOP + 20 + Math.random() * (PLAY_BOTTOM - PLAY_TOP - 40);
        this.spawnParticle(x, y, 'ember', 0xffd369, 1.4 + Math.random(), 1.5 + Math.random() * 2, {
          vx: (Math.random() - 0.5) * 50,
          vy: -30 - Math.random() * 40,
          alpha: 0.9,
        });
      }
    }

    // weather: rain streaks + ripples, thickening fog, foundry heat shimmer
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0 && this.weatherKind) {
      switch (this.weatherKind) {
        case 'rain':
          this.weatherTimer = 0.05;
          for (let i = 0; i < (this.qualityFactor >= 0.6 ? 2 : 1); i++) {
            this.spawnParticle(
              40 + Math.random() * (GAME_W - 80),
              PLAY_TOP + Math.random() * (PLAY_BOTTOM - PLAY_TOP),
              'rain',
              0x9fb4cc,
              0.5,
              1,
              { vx: -60, vy: 420, alpha: 0.35 },
            );
          }
          if (Math.random() < 0.3 * this.qualityFactor) {
            const rx = 40 + Math.random() * (GAME_W - 80);
            const ry = PLAY_TOP + 20 + Math.random() * (PLAY_BOTTOM - PLAY_TOP - 40);
            this.effects.push({
              ttl: 0.3,
              max: 0.3,
              render: (g, a) => {
                g.lineStyle(1, 0x9fb4cc, a * 0.3).strokeCircle(rx, ry, 3 + (1 - a) * 6);
              },
            });
          }
          break;
        case 'fog': {
          this.weatherTimer = 0.5;
          // fog thickens as the battle drags on
          const density = Math.min(1, 0.35 + Math.max(0, this.director.waveIndex) * 0.12);
          if (Math.random() < density * this.qualityFactor) {
            this.spawnParticle(
              Math.random() * GAME_W,
              PLAY_TOP + 40 + Math.random() * (PLAY_BOTTOM - PLAY_TOP - 80),
              'steam',
              0xbfc8d4,
              6,
              26 + Math.random() * 22,
              {
                vx: (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 6),
                vy: -1,
                alpha: 0.05 + density * 0.05,
              },
            );
          }
          break;
        }
        case 'shimmer': {
          this.weatherTimer = 0.22;
          const v = this.vents.length > 0 ? this.vents[this.rng.int(0, this.vents.length - 1)] : null;
          if (v && Math.random() < this.qualityFactor) {
            this.spawnParticle(v.x + (Math.random() - 0.5) * 12, v.y, 'shimmer', 0xd9c9a8, 1.2, 2 + Math.random() * 2, {
              vy: -30,
              alpha: 0.12,
            });
          }
          break;
        }
      }
    }

    // particles
    const keptParticles: Particle[] = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.grav) p.vy += p.grav * dt;
      if (p.grow) p.r += p.grow * dt;
      if (p.kind === 'shimmer') p.x += Math.sin(p.life * 18) * 16 * dt;
      keptParticles.push(p);
    }
    this.particles = keptParticles;

    // scorch decals fade out
    this.decalG.clear();
    const keptDecals: typeof this.decals = [];
    for (const d of this.decals) {
      d.life -= dt;
      if (d.life <= 0) continue;
      this.decalG.fillStyle(0x120d08, (d.life / d.max) * 0.35);
      this.decalG.fillCircle(d.x, d.y, d.r);
      keptDecals.push(d);
    }
    this.decals = keptDecals;

    // flyer ground shadows
    this.shadowG.clear();
    for (const e of this.enemies) {
      if (!e.alive || !e.def.flying) continue;
      const p = e.position;
      this.shadowG.fillStyle(0x000000, 0.22);
      this.shadowG.fillEllipse(p.x, p.y + e.def.radius * 0.9, e.def.radius * 1.7, e.def.radius * 0.7);
    }

    // animated environment: gears, clouds, water shimmer, welding sparks
    this.envGearAngle += dt * 0.5 * this.envGearBoost;
    this.envGearBoost += (1 - this.envGearBoost) * Math.min(1, dt * 0.8);
    this.envG.clear();
    for (const gear of this.gears) {
      this.drawGear(
        this.envG,
        gear.x,
        gear.y,
        gear.r,
        gear.teeth,
        this.envGearAngle * gear.speed + gear.offset,
        0x2c3444,
        0.5,
      );
    }
    // ventilation fans: housing is static decor, blades spin here
    for (const f of this.fans) {
      f.angle += dt * f.speed * this.envGearBoost;
      if (f.img) {
        // painted fan: the whole housing spins (blades are painted in)
        f.img.rotation = f.angle;
        continue;
      }
      this.envG.lineStyle(3, 0x39415a, 0.85);
      for (let i = 0; i < 3; i++) {
        const a = f.angle + (i / 3) * Math.PI * 2;
        this.envG.lineBetween(f.x, f.y, f.x + Math.cos(a) * 9, f.y + Math.sin(a) * 9);
      }
      this.envG.fillStyle(0x8a6a3f, 0.8).fillCircle(f.x, f.y, 2.5);
    }

    // spawn portals: swirl faster + brighter as the next spawn approaches
    const nextIn = this.director.nextSpawnIn;
    this.portalGlow = nextIn !== null && nextIn < 1.2 ? 1 - nextIn / 1.2 : 0;
    for (const pt of this.portals) {
      const spin = (time / 1000) * (1.5 + this.portalGlow * 6);
      this.envG.fillStyle(0x0c0f16, 0.85).fillCircle(pt.x, pt.y, 9);
      this.envG.lineStyle(2, 0x6ab04c, 0.3 + this.portalGlow * 0.45);
      this.envG.strokeCircle(pt.x, pt.y, 12);
      this.envG.fillStyle(0x6ab04c, 0.45 + this.portalGlow * 0.5);
      for (let i = 0; i < 6; i++) {
        const a = spin + (i / 6) * Math.PI * 2;
        this.envG.fillCircle(pt.x + Math.cos(a) * 12, pt.y + Math.sin(a) * 12, 2);
      }
    }
    for (const c of this.clouds) {
      c.x += c.v * dt;
      if (c.x > GAME_W + 140) c.x = -140;
      this.envG.fillStyle(0xcfd6df, 0.05);
      this.envG.fillEllipse(c.x, c.y, 230, 44);
      this.envG.fillEllipse(c.x + 70, c.y + 10, 140, 30);
    }
    if (this.map.id === 'aqueduct') {
      const t = time / 1000;
      for (const path of this.tracks) {
        for (let i = 1; i < path.points.length; i++) {
          const a = path.points[i - 1];
          const b = path.points[i];
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          const n = Math.max(1, Math.floor(len / 46));
          for (let k = 0; k < n; k++) {
            const ph = (k / n + t * 0.12) % 1;
            this.envG.fillStyle(0x9be7ff, 0.16);
            this.envG.fillCircle(a.x + (b.x - a.x) * ph, a.y + (b.y - a.y) * ph, 3);
          }
        }
      }
    }
    this.weldTimer -= dt;
    if (this.weldTimer <= 0) {
      this.weldTimer = 1.6 + Math.random() * 2.4;
      if (this.weldPoint) {
        this.flashLight(this.weldPoint.x + 8, this.weldPoint.y - 12, 'light_s', 0.18);
        for (let i = 0; i < 7; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnParticle(this.weldPoint.x + 8, this.weldPoint.y - 12, 'spark', 0xcfe8ff, 0.32, 1.5, {
            vx: Math.cos(a) * 70,
            vy: Math.abs(Math.sin(a)) * 40 + 10,
            grav: 220,
          });
        }
      }
    }

    // smog bands: lower layer drifts right, upper layer (over the grading)
    // drifts left — cheap parallax over open maps
    this.smogTop.clear();
    for (const s of this.smog) {
      s.x += s.v * dt;
      if (s.x > GAME_W + 220) s.x = -220;
      this.envG.fillStyle(0x8a93a3, s.a);
      this.envG.fillEllipse(s.x, s.y, 420, 90);
      this.smogTop.fillStyle(0x6b7383, s.a * 0.8);
      this.smogTop.fillEllipse(GAME_W - s.x, s.y + 60, 460, 100);
    }

    // route preview: marching dashes along every ground route. Shown fully
    // while the P preview is armed; during prep/intermission a faint version
    // runs automatically so the incoming route is never a guess.
    this.pathG.clear();
    const previewState = this.director.state;
    if (this.pathPreview || previewState === 'pre' || previewState === 'intermission') {
      const t = time / 1000;
      const routes: Point[][] = [];
      if (this.map.type === 'fixed') {
        for (const track of this.tracks) routes.push(track.points);
      } else if (this.grid) {
        // single-goal assumption (pinned by tests/data.test.ts)
        const goal = this.grid.goals[0];
        const goalIdx = cellIndex(goal.col, goal.row, this.grid.cols);
        for (const entry of this.grid.entries) {
          const entryIdx = cellIndex(entry.col, entry.row, this.grid.cols);
          const route = routeFor(this.grid, entryIdx, goalIdx);
          if (!route) continue;
          const c = cellCenter(entryIdx, this.grid);
          routes.push([{ x: c.x - this.grid.tile, y: c.y }, ...route]);
        }
      }
      const alpha = this.pathPreview ? 0.55 : 0.22;
      for (const route of routes) this.drawDashedRoute(route, t, alpha);
    }

    // skybridge: occasional lightning strike
    if (this.map.id === 'skybridge') {
      this.lightningTimer -= rdt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 7 + Math.random() * 9;
        this.strikeLightning();
      }
    }

    // aqueduct easter egg: a steam locomotive crosses between waves
    if (this.map.id === 'aqueduct') {
      const y = PLAY_TOP + 34;
      if (this.trainX < 0) {
        const betweenWaves =
          !this.gameOver &&
          (this.director.state === 'intermission' || this.director.state === 'pre');
        if (betweenWaves) {
          this.trainTimer -= dt;
          if (this.trainTimer <= 0) this.trainX = -90;
        }
      } else {
        this.trainX += 95 * dt;
        if (Math.random() < dt * 9) {
          this.spawnParticle(this.trainX - 38, y - 22, 'steam', 0xd8d3c8, 1.4, 3, {
            vx: -14 - Math.random() * 8,
            vy: -18 - Math.random() * 8,
            grow: 6,
            alpha: 0.5,
          });
        }
        this.drawTrain(this.trainX, y);
        if (this.trainX > GAME_W + 120) {
          this.trainX = -1;
          this.trainTimer = 20 + Math.random() * 16;
        }
      }
    }

    // effects + additive glow layer
    this.fx.clear();
    this.glow.clear();
    const aliveFx: Effect[] = [];
    for (const fx of this.effects) {
      fx.ttl -= dt;
      if (fx.ttl > 0) {
        fx.render(fx.additive ? this.glow : this.fx, Math.max(0, fx.ttl / fx.max));
        aliveFx.push(fx);
      }
    }
    this.effects = aliveFx;

    // projectile trails + additive core so shots read against dark ground
    for (const proj of this.projectiles) {
      const pts = proj.trailPoints;
      for (let i = 0; i < pts.length; i++) {
        const a = ((i + 1) / pts.length) * 0.35;
        this.fx.fillStyle(proj.spec.color, a);
        this.fx.fillCircle(pts[i].x, pts[i].y, 2 + (i / pts.length) * 2);
      }
      this.glow.fillStyle(proj.spec.color, 0.45);
      this.glow.fillCircle(proj.sprite.x, proj.sprite.y, proj.spec.radius * 0.8);
    }

    // particles: soft on fx, additive on glow
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.max) * (p.alpha ?? 1);
      if (p.kind === 'rain') {
        this.fx.lineStyle(1, p.color, a);
        this.fx.lineBetween(p.x, p.y, p.x + 1.6, p.y + 7);
      } else if (p.kind === 'steam' || p.kind === 'dust' || p.kind === 'shimmer') {
        this.fx.fillStyle(p.color, a * 0.5);
        this.fx.fillCircle(p.x, p.y, p.r);
      } else if (p.kind === 'debris' || p.kind === 'shard') {
        this.fx.fillStyle(p.color, a);
        this.fx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r);
      } else {
        this.glow.fillStyle(p.color, a);
        this.glow.fillCircle(p.x, p.y, p.r);
      }
    }

    // flickering light pools + steady lamp glows (additive)
    const now = time / 1000;
    this.pools.forEach((pool, i) => {
      // subtle warm wash; the soft darkness hole carries the pool itself
      this.glow.fillStyle(0xffb066, 0.075 + 0.02 * Math.sin(now * 2.5 + i * 1.7));
      this.glow.fillCircle(pool.x, pool.y, 60);
    });
    for (const lamp of this.lamps) {
      this.glow.fillStyle(0xffd369, 0.16 + 0.02 * Math.sin(now * 3.3 + lamp.x));
      this.glow.fillCircle(lamp.x, lamp.y - 10, 16);
    }
    // gate beacons: irregular amber flicker, staggered per beacon
    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      const flick = Math.max(0, Math.sin(now * 4 + i * 1.3)) * Math.max(0, Math.sin(now * 9.7 + i));
      this.glow.fillStyle(0xffb066, 0.08 + 0.12 * flick);
      this.glow.fillCircle(b.x, b.y - 3, 10);
    }
    for (const pt of this.portals) {
      this.glow.fillStyle(0x6ab04c, 0.07 + this.portalGlow * 0.22);
      this.glow.fillCircle(pt.x, pt.y, 15 + this.portalGlow * 9);
    }
    // leak pulses: expanding additive ring marks where integrity was lost
    const keptPulses: typeof this.leakPulses = [];
    for (const p of this.leakPulses) {
      p.ttl -= rdt;
      if (p.ttl <= 0) continue;
      const k = 1 - p.ttl / p.max;
      this.glow.lineStyle(3, 0xeb4d5b, 0.55 * (p.ttl / p.max));
      this.glow.strokeCircle(p.x, p.y, 12 + k * 34);
      keptPulses.push(p);
    }
    this.leakPulses = keptPulses;

    // selected-tower highlight: pulsing brass ring seating the pick
    if (this.selected) {
      const s = this.selected;
      this.fx.lineStyle(2, 0xd9a441, 0.3 + 0.12 * Math.sin(now * 4)).strokeCircle(s.x, s.y, 24);
      this.fx.fillStyle(0xd9a441, 0.05).fillCircle(s.x, s.y, 24);
    }

    // lighting pass: darkness mask with light holes punched out.
    // erase() has no alpha in Phaser 3.90 — holes are binary; the soft
    // radial texture edges + additive flash particles carry the fade.
    const eraseAt = (key: 'light_s' | 'light_m' | 'light_l', x: number, y: number): void => {
      const s = key === 'light_s' ? 64 : key === 'light_m' ? 128 : 256;
      this.lightRT.erase(key, x - s / 2, y - s / 2);
    };
    this.lightRT.clear();
    this.lightRT.fill(0x0a0e18, this.darknessAlpha);
    for (const lamp of this.lamps) eraseAt('light_m', lamp.x, lamp.y - 10);
    for (const pool of this.pools) eraseAt('light_l', pool.x, pool.y);
    for (const pt of this.portals) eraseAt('light_m', pt.x, pt.y);
    const keptLights: typeof this.flashLights = [];
    for (const L of this.flashLights) {
      L.ttl -= rdt;
      if (L.ttl <= 0) continue;
      eraseAt(L.size, L.x, L.y);
      keptLights.push(L);
    }
    this.flashLights = keptLights;

    // low-integrity pulse vignette
    this.vignette.clear();
    const ratio = this.maxIntegrity > 0 ? this.integrity / this.maxIntegrity : 1;
    if (ratio <= 0.3 && !this.gameOver) {
      const pulse = 0.12 + 0.08 * Math.sin(now * 5);
      this.vignette.fillStyle(0xeb4d5b, pulse);
      this.vignette.fillRect(0, 0, GAME_W, 26);
      this.vignette.fillRect(0, GAME_H - 26, GAME_W, 26);
      this.vignette.fillRect(0, 0, 26, GAME_H);
      this.vignette.fillRect(GAME_W - 26, 0, 26, GAME_H);
    }

    if (this.debugOpen) {
      this.debugText.setText(
        [
          `fps ${this.game.loop.actualFps.toFixed(0)}`,
          `enemies ${this.enemies.length} towers ${this.towers.length} proj ${this.projectiles.length}`,
          `state ${this.director.state} wave ${this.director.waveIndex + 1}/${this.director.totalWaves}`,
          `gold ${Math.floor(this.gold)} integrity ${this.integrity} leaks ${this.leaks}`,
          'G +100g · N wave · K kill · F9 close',
        ].join('\n'),
      );
    }

    this.updateSpellBar();
    this.hud.tick(rdt);
    this.updateBossBar();
    this.checkWaveEnd();
  }

  /** Named boss HP bar, top-center, while a boss is alive. */
  private updateBossBar(): void {
    const boss = this.enemies.find((e) => e.alive && e.def.boss);
    if (!boss) {
      this.bossG.clear();
      this.bossName?.setVisible(false);
      return;
    }
    if (this.bossNameLast !== boss.def.name) {
      this.bossNameLast = boss.def.name;
      if (!this.bossName) {
        this.bossName = this.add
          .text(GAME_W / 2, PLAY_TOP + 16, '', {
            fontFamily: 'monospace',
            fontSize: '13px',
            color: '#eb4d5b',
          })
          .setOrigin(0.5, 1)
          .setDepth(56);
      }
      this.bossName.setText(boss.def.name.toUpperCase());
    }
    this.bossName?.setVisible(true);
    const g = this.bossG;
    g.clear();
    const w = 420;
    const h = 10;
    const x = GAME_W / 2 - w / 2;
    const y = PLAY_TOP + 22;
    const pct = Phaser.Math.Clamp(boss.hp / boss.maxHp, 0, 1);
    g.fillStyle(0x11151f, 0.9).fillRect(x - 3, y - 3, w + 6, h + 6);
    g.fillStyle(0x3a1520, 1).fillRect(x, y, w, h);
    g.fillStyle(0xeb4d5b, 1).fillRect(x, y, w * pct, h);
    g.fillStyle(0xff8c42, 0.6).fillRect(x, y, w * pct, 3);
    g.lineStyle(1.5, BRASS, 0.9).strokeRect(x - 3, y - 3, w + 6, h + 6);
  }

  private sweepEnemies(): void {
    const kept: Enemy[] = [];
    for (const e of this.enemies) {
      if (e.dead) {
        const reward = Math.round(e.def.gold * this.diff.gold);
        this.gold += reward;
        this.goldEarned += reward;
        // emit at the mutation site (review R4): the old unconditional tail
        // emit was the only way this reached the HUD/achievements listeners
        bus.emit('gold:changed', { gold: this.gold, delta: reward });
        bus.emit('enemy:killed', { enemyId: e.def.id, gold: reward });
        // Lore: putting down a clockwork giant reveals what the Engine powers
        if (e.def.boss) bus.emit('codex:unlock', { entryId: 'lore-engine' });
        audio.play('hit', { volume: 0.12, throttleMs: 50 });
        this.explosion(e.position.x, e.position.y, e.def.radius + 8, e.def.color);
        this.deathBurst(e.position.x, e.position.y, e.def.color, !!e.def.boss);
        this.floatText(e.position.x, e.position.y - e.def.radius - 6, `+${reward}`, '#ffd369');
        if (e.def.boss) {
          this.hitstopTimer = 0.12;
          // zoom punch on the killing blow
          this.tweens.add({
            targets: this.cameras.main,
            zoom: 1.05,
            duration: 90,
            yoyo: true,
            ease: 'Quad.easeOut',
          });
        }
        e.destroy();
        continue;
      }
      if (e.leaked) {
        this.leaks++;
        this.integrity -= e.def.leakCost;
        // emit at the mutation site (review R4) — 'enemy:leaked' has no HUD
        // listener; this is what keeps the integrity gauge honest
        bus.emit('integrity:changed', { integrity: this.integrity, delta: -e.def.leakCost });
        bus.emit('enemy:leaked', { enemyId: e.def.id, cost: e.def.leakCost });
        audio.play('leak', { volume: 0.5 });
        this.leakPulses.push({ x: e.position.x, y: e.position.y, ttl: 0.45, max: 0.45 });
        this.floatText(e.position.x, e.position.y - 14, `-${e.def.leakCost}`, '#eb4d5b');
        e.destroy();
        if (this.integrity <= 0 && !this.gameOver) this.endGame(false);
        continue;
      }
      kept.push(e);
    }
    this.enemies = kept;
    // Conditional safety net (review R4): the old unconditional tail rebuilt
    // the entire HUD twice per frame even when nothing changed (delta 0).
    // Real mutations emit at their own sites; what is left here is only an
    // unannounced change — currently passive gold income alone.
    if (this.gold !== this.hudGold) {
      bus.emit('gold:changed', { gold: this.gold, delta: this.gold - this.hudGold });
    }
    if (this.integrity !== this.hudIntegrity) {
      bus.emit('integrity:changed', {
        integrity: this.integrity,
        delta: this.integrity - this.hudIntegrity,
      });
    }
  }

  private checkWaveEnd(): void {
    if (this.gameOver) return;
    // in-place count — the old filter().length allocated a fresh array every
    // frame (review R12)
    let alive = 0;
    for (const e of this.enemies) if (e.alive) alive++;
    if (!this.director.isWaveComplete(alive)) return;

    const waveNumber = this.director.waveIndex + 1;

    // pay the wave reward exactly once (a dialogue overlay may interrupt)
    if (this.lastRewardedWave !== this.director.waveIndex) {
      this.lastRewardedWave = this.director.waveIndex;
      const wave = this.director.currentWave!;
      const mult = this.diff.gold * (1 + this.mods.waveGold) * this.waveRewardMult;
      const reward = waveReward(wave.reward, mult);
      this.gold += reward;
      this.goldEarned += reward;
      this.waveRewardMult = 1;
      // emit at the mutation site (review R4): the conditional tail emit
      // would otherwise suppress these values from the HUD/achievements
      // listeners — the old unconditional tail accidentally covered them
      bus.emit('gold:changed', { gold: this.gold, delta: reward });
      bus.emit('wave:completed', { index: this.director.waveIndex, reward });

      const repairs = this.mods.repairPerWave + this.repairPerWave;
      if (repairs > 0) {
        const before = this.integrity;
        this.integrity = Math.min(this.maxIntegrity, this.integrity + repairs);
        const delta = this.integrity - before;
        if (delta !== 0) {
          bus.emit('integrity:changed', { integrity: this.integrity, delta });
        }
      }
      this.refreshHud();
    }

    if (this.director.waveIndex >= this.director.totalWaves - 1) {
      this.endGame(true);
      return;
    }

    // mid-battle story beat, shown once at the halfway wave (campaign only)
    if (this.midBeatId && !this.endless && waveNumber === this.midWave && !this.midShown) {
      this.midShown = true;
      this.scene.pause();
      this.scene.launch('DialogueScene', { beatId: this.midBeatId, resume: true });
      return;
    }

    // rogue-lite beat: choose 1 of 3 perks every 3rd wave
    if (waveNumber % 3 === 0) {
      this.offerPerks(() => this.director.startIntermission(INTERMISSION));
    } else {
      this.director.startIntermission(INTERMISSION);
    }
  }

  private endGame(won: boolean): void {
    if (this.gameOver) return;
    this.gameOver = true;
    // Snapshot run state at game over: the sim keeps running for the ~2s
    // defeat/victory FX, and reading live fields inside the delayed
    // ResultScene payload would count post-mortem leaks and gold.
    const snap = {
      leaks: this.leaks,
      goldEarned: Math.round(this.goldEarned),
      integrity: Math.max(0, Math.round(this.integrity)),
      wavesCleared: won
        ? this.director.totalWaves
        : Math.min(this.director.waveIndex, this.director.totalWaves - 1),
      totalWaves: this.director.totalWaves,
      towerStats: this.towers.map((t) => ({
        id: t.def.id,
        name: t.def.name,
        tier: t.tier,
        damage: Math.round(this.towerDamage.get(t) ?? 0),
      })),
    };
    const stars = won ? starsForRun(snap.leaks) : 0;
    bus.emit('game:over', {
      won,
      stars,
      leaks: snap.leaks,
      difficulty: this.diff.id,
    });
    audio.play(won ? 'victory' : 'defeat', { volume: 0.5 });
    this.hud.setNextWave(null);
    this.hud.setIncoming(null);
    if (won) {
      // the works spin up + a spark shower over the held line
      this.envGearBoost = 6;
      this.victoryFxTimer = 1.6;
      this.tweens.add({
        targets: this.cameras.main,
        zoom: 1.05,
        duration: 220,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
    } else {
      // the line breaks: grey wash + slow camera drift
      const wash = this.add
        .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x2a2d33, 1)
        .setDepth(56)
        .setAlpha(0);
      this.tweens.add({ targets: wash, alpha: 0.45, duration: 1300 });
      this.tweens.add({
        targets: this.cameras.main,
        scrollY: '+=26',
        duration: 2400,
        ease: 'Sine.easeIn',
      });
    }
    // endless: persist the personal best; BP pays only the delta between
    // best-wave tiers, so replaying the same wave cannot farm it
    const endlessInfo = { bestWave: 0, best: 0, bp: 0, newBest: false };
    if (this.endless) {
      const bestWave = won ? this.director.totalWaves : Math.max(0, this.director.waveIndex + 1);
      saveManager.update((save) => {
        const prev = save.endlessBest[this.map.id] ?? 0;
        endlessInfo.newBest = bestWave > prev;
        if (endlessInfo.newBest) save.endlessBest[this.map.id] = bestWave;
        endlessInfo.bestWave = bestWave;
        endlessInfo.best = Math.max(prev, bestWave);
        endlessInfo.bp = Math.max(0, Math.floor(bestWave / 4) - Math.floor(prev / 4));
        save.bp += endlessInfo.bp;
      });
    }
    this.time.delayedCall(won ? 1800 : 2100, () => {
      this.scene.start('ResultScene', {
        mapId: this.map.id,
        difficulty: this.diff.id,
        won,
        stars,
        leaks: snap.leaks,
        endless: this.endless,
        dailyKey: this.dailyKey,
        endlessInfo: this.endless ? endlessInfo : undefined,
        goldEarned: snap.goldEarned,
        integrity: snap.integrity,
        maxIntegrity: this.maxIntegrity,
        wavesCleared: snap.wavesCleared,
        totalWaves: snap.totalWaves,
        towerStats: snap.towerStats,
      });
    });
  }
}
