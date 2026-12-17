import Phaser from 'phaser';
import { bus } from '../core/bus';
import { DIFFICULTIES, type DifficultyId, type DifficultyMods } from '../core/Difficulty';
import { starsForRun, towerCost, waveReward, ZERO_MODIFIERS } from '../core/Balance';
import {
  GAME_W,
  PLAY_BOTTOM,
  PLAY_TOP,
  type MapDef,
  type Point,
  type TreeModifiers,
} from '../core/types';
import { enemyById, mapById, towerById, TOWERS } from '../data';
import { Enemy } from '../entities/Enemy';
import { Projectile, type ProjectileSpec } from '../entities/Projectile';
import { Tower, type TowerPerkMults } from '../entities/Tower';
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
import { Hud } from '../ui/Hud';
import { SelectionPanel } from '../ui/SelectionPanel';
import { TowerPanel } from '../ui/TowerPanel';

interface Effect {
  ttl: number;
  max: number;
  render: (g: Phaser.GameObjects.Graphics, alpha: number) => void;
}

export interface BattleData {
  mapId: string;
  difficulty: DifficultyId;
  mods?: TreeModifiers;
}

const INTERMISSION = 4;
const PREP_GOLD = 220;

export class BattleScene extends Phaser.Scene {
  private map!: MapDef;
  private diff!: DifficultyMods;
  private mods: TreeModifiers = ZERO_MODIFIERS;

  private tracks: WaypointPath[] = [];
  private grid: GridState | null = null;
  private director!: WaveDirector;

  private enemies: Enemy[] = [];
  private towers: Tower[] = [];
  private projectiles: Projectile[] = [];
  private effects: Effect[] = [];
  private fx!: Phaser.GameObjects.Graphics;

  private gold = 0;
  private integrity = 0;
  private maxIntegrity = 0;
  private leaks = 0;

  private speed = 1;
  private gameOver = false;
  private waveRewardMult = 1;

  private placingId: string | null = null;
  private ghost!: Phaser.GameObjects.Graphics;
  private selected: Tower | null = null;

  private hud!: Hud;
  private towerPanel!: TowerPanel;
  private selectionPanel!: SelectionPanel;
  private debugText!: Phaser.GameObjects.Text;
  private debugOpen = false;
  private unsubs: (() => void)[] = [];

  private perkMults: TowerPerkMults = { damage: 1, fireRate: 1, range: 1 };

  constructor() {
    super('BattleScene');
  }

  init(data: BattleData): void {
    const map = mapById.get(data.mapId);
    if (!map) throw new Error(`Unknown map: ${data.mapId}`);
    this.map = map;
    this.diff = DIFFICULTIES[data.difficulty] ?? DIFFICULTIES.engineer;
    this.mods = data.mods ?? ZERO_MODIFIERS;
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
    this.waveRewardMult = 1;

    // --- routes -----------------------------------------------------------
    if (this.map.type === 'fixed') {
      this.tracks = this.map.paths.map((p) => new WaypointPath(p));
    } else {
      const g = this.map.grid!;
      this.grid = createGridState(g.blocked, g.entries, g.goals);
    }
    const entryCount =
      this.map.type === 'fixed' ? this.tracks.length : this.grid!.entries.length;
    this.director = new WaveDirector(this.map.waves, entryCount);

    // --- economy ----------------------------------------------------------
    this.gold = Math.round(PREP_GOLD * this.diff.gold) + this.mods.startGold;
    this.maxIntegrity = this.diff.integrity + this.mods.integrity;
    this.integrity = this.maxIntegrity;

    // --- world visuals ----------------------------------------------------
    if (this.map.type === 'fixed') this.drawFixedMap();
    else this.drawOpenMap();

    this.fx = this.add.graphics().setDepth(20);
    this.ghost = this.add.graphics().setDepth(30);

    // --- UI ---------------------------------------------------------------
    this.hud = new Hud(this, {
      onToggleSpeed: () => this.toggleSpeed(),
      onPause: () => this.pauseGame(),
      onNextWave: () => this.onWaveButton(),
    });
    const costOf = (id: string) => towerCost(towerById.get(id)!.buildCost, this.mods);
    this.towerPanel = new TowerPanel(this, TOWERS, { onSelect: (id) => this.startPlacement(id), onCancel: () => this.cancelPlacement() }, costOf);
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

    this.bindEvents();
    this.bindInput();
    this.refreshHud();
  }

  // ---------------------------------------------------------------- visuals

  private drawFixedMap(): void {
    const g = this.add.graphics().setDepth(0);
    const w = this.map.pathWidth;
    for (const path of this.map.paths) {
      // track body
      g.lineStyle(w, 0x2c3a52, 1);
      g.beginPath();
      g.moveTo(path[0].x, path[0].y);
      for (const p of path.slice(1)) g.lineTo(p.x, p.y);
      g.strokePath();
      // rails
      g.lineStyle(2, 0x55688c, 0.8);
      g.beginPath();
      g.moveTo(path[0].x, path[0].y);
      for (const p of path.slice(1)) g.lineTo(p.x, p.y);
      g.strokePath();
      // spawn & exit markers
      const start = path[0];
      const end = path[path.length - 1];
      g.fillStyle(0x6ab04c, 0.9);
      g.fillCircle(Phaser.Math.Clamp(start.x, 8, GAME_W - 8), start.y, 7);
      g.fillStyle(0xeb4d5b, 0.9);
      g.fillCircle(Phaser.Math.Clamp(end.x, 8, GAME_W - 8), end.y, 7);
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
    // terrain walls
    g.fillStyle(0x3a4664, 1);
    for (const cell of this.map.grid!.blocked) {
      const p = cellCenter(cellIndex(cell.col, cell.row, grid.cols), grid);
      g.fillRect(p.x - grid.tile / 2, p.y - grid.tile / 2, grid.tile, grid.tile);
    }
    // entries & goals
    for (const e of this.map.grid!.entries) {
      const p = cellCenter(cellIndex(e.col, e.row, grid.cols), grid);
      g.fillStyle(0x6ab04c, 0.9);
      g.fillCircle(p.x - 10, p.y, 6);
    }
    for (const goal of this.map.grid!.goals) {
      const p = cellCenter(cellIndex(goal.col, goal.row, grid.cols), grid);
      g.fillStyle(0xeb4d5b, 0.9);
      g.fillRect(p.x - 14, p.y - 14, 28, 28);
    }
  }

  // ---------------------------------------------------------------- events

  private bindEvents(): void {
    this.unsubs.push(
      bus.on('gold:changed', () => this.refreshHud()),
      bus.on('integrity:changed', () => this.refreshHud()),
      bus.on('wave:started', () => this.refreshHud()),
    );
    this.events.once('shutdown', () => {
      for (const off of this.unsubs) off();
      this.unsubs = [];
      this.hud?.destroy();
      this.towerPanel?.destroy();
      this.selectionPanel?.destroy();
    });
  }

  private refreshHud(): void {
    this.hud.setGold(this.gold);
    this.hud.setIntegrity(this.integrity, this.maxIntegrity);
    this.hud.setWave(this.director.waveIndex + 1, this.director.totalWaves);
    this.towerPanel.setGold(this.gold);
    if (this.selected) this.selectionPanel.refresh();
  }

  private bindInput(): void {
    this.input.mouse?.disableContextMenu();

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      this.updateGhost(pointer.x, pointer.y);
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.gameOver) return;
      if (pointer.rightButtonDown()) {
        this.cancelPlacement();
        this.deselect();
        return;
      }
      if (this.isOverUi(pointer.x, pointer.y)) return;
      if (this.placingId) {
        this.tryPlace(pointer.x, pointer.y);
        return;
      }
      const tower = this.towerAt(pointer.x, pointer.y);
      if (tower) this.select(tower);
      else this.deselect();
    });

    const kb = this.input.keyboard!;
    kb.on('keydown-ONE', () => this.startPlacement(TOWERS[0].id));
    kb.on('keydown-TWO', () => this.startPlacement(TOWERS[1].id));
    kb.on('keydown-THREE', () => this.startPlacement(TOWERS[2].id));
    kb.on('keydown-FOUR', () => this.startPlacement(TOWERS[3].id));
    kb.on('keydown-FIVE', () => this.startPlacement(TOWERS[4].id));
    kb.on('keydown-SIX', () => this.startPlacement(TOWERS[5].id));
    kb.on('keydown-ESC', () => {
      this.cancelPlacement();
      this.deselect();
    });
    kb.on('keydown-SPACE', () => this.pauseGame());
    kb.on('keydown-F', () => this.toggleSpeed());
    kb.on('keydown-T', () => this.cycleTargeting());
    kb.on('keydown-F9', () => this.toggleDebug());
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
    // selection panel region
    if (this.selected && x > GAME_W - 262 && y < PLAY_TOP + 268) return true;
    return false;
  }

  private toggleDebug(): void {
    this.debugOpen = !this.debugOpen;
    this.debugText.setVisible(this.debugOpen);
  }

  private addGold(n: number): void {
    this.gold += n;
    bus.emit('gold:changed', { gold: this.gold, delta: n });
  }

  // ------------------------------------------------------------- placement

  private startPlacement(id: string): void {
    if (this.gameOver) return;
    this.deselect();
    this.placingId = id;
    this.towerPanel.setSelected(id);
  }

  private cancelPlacement(): void {
    this.placingId = null;
    this.ghost.clear();
    this.towerPanel.setSelected(null);
  }

  private updateGhost(x: number, y: number): void {
    this.ghost.clear();
    if (!this.placingId) return;
    const def = towerById.get(this.placingId)!;
    const spot = this.snapPlacement(x, y);
    if (!spot) return;
    const ok = this.canPlaceAt(spot.x, spot.y, spot.cell);
    const color = ok ? 0x6ab04c : 0xeb4d5b;
    this.ghost.fillStyle(def.color, 0.5).fillRect(spot.x - 16, spot.y - 16, 32, 32);
    this.ghost.lineStyle(2, color, 0.9).strokeRect(spot.x - 17, spot.y - 17, 34, 34);
    this.ghost.lineStyle(1, color, 0.35).strokeCircle(spot.x, spot.y, def.tiers[0].range);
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
      return isPlacementValid(this.grid, cell);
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
      this.flashGhost();
      return;
    }
    const spot = this.snapPlacement(x, y);
    if (!spot || !this.canPlaceAt(spot.x, spot.y, spot.cell)) {
      this.flashGhost();
      return;
    }

    this.gold -= cost;
    bus.emit('gold:changed', { gold: this.gold, delta: -cost });

    const tower = new Tower(this, def, spot.x, spot.y, spot.cell, this.mods, this.perkMults);
    this.towers.push(tower);
    if (this.grid && spot.cell >= 0) {
      this.grid.towers.add(spot.cell);
      this.rerouteGroundEnemies();
    }
    bus.emit('tower:placed', { towerId: def.id });
    this.updateGhost(x, y);
  }

  private flashGhost(): void {
    this.ghost.clear();
    this.ghost.fillStyle(0xeb4d5b, 0.35).fillRect(0, PLAY_TOP, GAME_W, 6);
  }

  /** Open maps: towers change the maze — recompute every ground enemy's route. */
  private rerouteGroundEnemies(): void {
    if (!this.grid) return;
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
    if (!t) return;
    const modes = ['first', 'last', 'closest', 'strongest'] as const;
    const i = modes.indexOf(t.targeting);
    t.targeting = modes[(i + 1) % modes.length];
    this.selectionPanel.refresh();
  }

  private upgradeSelected(): void {
    const t = this.selected;
    if (!t || t.maxTier) return;
    const cost = t.upgradeCost ?? 0;
    if (this.gold < cost) return;
    this.gold -= cost;
    bus.emit('gold:changed', { gold: this.gold, delta: -cost });
    t.applyUpgrade();
    this.selectionPanel.refresh();
  }

  private sellSelected(): void {
    const t = this.selected;
    if (!t) return;
    const refund = t.refund;
    this.gold += refund;
    bus.emit('gold:changed', { gold: this.gold, delta: refund });
    bus.emit('tower:sold', { refund });
    if (t.cell >= 0 && this.grid) this.grid.towers.delete(t.cell);
    t.destroy();
    this.towers = this.towers.filter((x) => x !== t);
    this.deselect();
    if (this.map.type === 'open') this.rerouteGroundEnemies();
  }

  // ------------------------------------------------------------------ waves

  private onWaveButton(): void {
    if (this.gameOver) return;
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
    this.refreshHud();
  }

  private spawnEnemy(enemyId: string, entryIndex: number): void {
    const def = enemyById.get(enemyId);
    if (!def) return;

    let track: WaypointPath;
    if (this.map.type === 'fixed') {
      track = this.tracks[entryIndex % this.tracks.length];
    } else {
      const grid = this.grid!;
      const entry = grid.entries[entryIndex % grid.entries.length];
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
        if (!route) return; // map data problem; data tests guard this
        track = new WaypointPath([start, ...route]);
      }
    }
    this.enemies.push(new Enemy(this, def, track));
  }

  // ------------------------------------------------------------------ firing

  private fire(tower: Tower, target: Enemy): void {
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
    };
    this.projectiles.push(new Projectile(this, tower.x, tower.y - 10, target, spec));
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
      current = next;
    }

    // jagged beam visual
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
    this.effects.push({
      ttl: 0.12,
      max: 0.12,
      render: (g, alpha) => {
        g.lineStyle(2, 0x9be7ff, alpha);
        g.beginPath();
        g.moveTo(jagged[0].x, jagged[0].y);
        for (const p of jagged.slice(1)) g.lineTo(p.x, p.y);
        g.strokePath();
      },
    });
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
          impacted.add(e);
        }
      }
      this.explosion(p.x, p.y, spec.splashRadius, spec.color);
    } else if (p.target && p.target.alive) {
      p.target.applyHit(spec.damage, spec.pierce);
      this.applyStatus(p.target, spec);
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
      mapId: this.map.id,
      difficulty: this.diff.id,
      mods: this.mods,
    });
  }

  // ------------------------------------------------------------------ loop

  update(_time: number, delta: number): void {
    if (this.gameOver) return;
    const dt = Math.min(delta / 1000, 0.05) * this.speed;

    // intermission countdown
    if (this.director.state === 'intermission') {
      this.director.updateIntermission(dt);
      const left = Math.ceil(this.director.intermissionLeft);
      this.hud.setNextWave(`Next wave (${left})`, true);
      if (this.director.intermissionLeft <= 0) this.startWave();
    } else if (this.director.state === 'pre') {
      this.hud.setNextWave('Start Wave', true);
    } else {
      this.hud.setNextWave(null);
    }

    // spawns
    for (const spawn of this.director.update(dt)) {
      this.spawnEnemy(spawn.enemyId, spawn.entryIndex);
    }

    // enemies
    for (const e of this.enemies) {
      if (e.alive) e.update(dt);
    }
    this.sweepEnemies();

    // towers
    for (const t of this.towers) {
      const target = t.update(dt, this.enemies);
      if (target) this.fire(t, target);
    }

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

    // effects
    this.fx.clear();
    const aliveFx: Effect[] = [];
    for (const fx of this.effects) {
      fx.ttl -= dt;
      if (fx.ttl > 0) {
        fx.render(this.fx, Math.max(0, fx.ttl / fx.max));
        aliveFx.push(fx);
      }
    }
    this.effects = aliveFx;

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

    this.checkWaveEnd();
  }

  private sweepEnemies(): void {
    const kept: Enemy[] = [];
    for (const e of this.enemies) {
      if (e.dead) {
        const reward = Math.round(e.def.gold * this.diff.gold);
        this.gold += reward;
        bus.emit('enemy:killed', { enemyId: e.def.id, gold: reward });
        e.destroy();
        continue;
      }
      if (e.leaked) {
        this.leaks++;
        this.integrity -= e.def.leakCost;
        bus.emit('enemy:leaked', { enemyId: e.def.id, cost: e.def.leakCost });
        e.destroy();
        if (this.integrity <= 0 && !this.gameOver) this.endGame(false);
        continue;
      }
      kept.push(e);
    }
    this.enemies = kept;
    bus.emit('gold:changed', { gold: this.gold, delta: 0 });
    bus.emit('integrity:changed', { integrity: this.integrity, delta: 0 });
  }

  private checkWaveEnd(): void {
    if (this.gameOver) return;
    const alive = this.enemies.filter((e) => e.alive).length;
    if (!this.director.isWaveComplete(alive)) return;

    const wave = this.director.currentWave!;
    const mult = this.diff.gold * (1 + this.mods.waveGold) * this.waveRewardMult;
    const reward = waveReward(wave.reward, mult);
    this.gold += reward;
    this.waveRewardMult = 1;
    bus.emit('wave:completed', { index: this.director.waveIndex, reward });

    const repairs = this.mods.repairPerWave;
    if (repairs > 0) {
      this.integrity = Math.min(this.maxIntegrity, this.integrity + repairs);
    }
    this.refreshHud();

    if (this.director.waveIndex >= this.director.totalWaves - 1) {
      this.endGame(true);
    } else {
      this.director.startIntermission(INTERMISSION);
    }
  }

  private endGame(won: boolean): void {
    if (this.gameOver) return;
    this.gameOver = true;
    const stars = won ? starsForRun(this.leaks) : 0;
    bus.emit('game:over', { won, stars });
    this.hud.setNextWave(null);
    this.time.delayedCall(900, () => {
      this.scene.start('ResultScene', {
        mapId: this.map.id,
        difficulty: this.diff.id,
        won,
        stars,
        leaks: this.leaks,
      });
    });
  }
}
