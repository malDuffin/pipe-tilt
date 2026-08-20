/**
 * box3d.js physics wrapper for Pipe Tilt.
 * Coins are dynamic spheres; player is a kinematic sensor body;
 * obstacles are static sensor boxes. Gravity reoriented with pipe angle.
 */
import Box3D from "box3d.js/inline";
import type { Box3DModule, b3WorldId, b3BodyId } from "box3d.js";

const IDENTITY_Q = { v: { x: 0, y: 0, z: 0 }, s: 1 };

export class PipePhysics {
  b3: Box3DModule | null = null;
  world: b3WorldId | null = null;
  ready = false;
  private player: b3BodyId | null = null;
  private coins = new Map<number, b3BodyId>();
  private obstacles = new Map<number, b3BodyId>();

  async init() {
    if (this.ready) return;
    const b3 = await Box3D();
    this.b3 = b3;
    const def = b3.b3DefaultWorldDef();
    def.gravity = { x: 0, y: -18, z: 0 };
    this.world = b3.b3CreateWorld(def);

    const pDef = b3.b3DefaultBodyDef();
    pDef.type = b3.b3BodyType.b3_kinematicBody;
    pDef.position = { x: 0, y: -3.2, z: 0 };
    this.player = b3.b3CreateBody(this.world, pDef);
    const sDef = b3.b3DefaultShapeDef();
    sDef.isSensor = true;
    sDef.enableSensorEvents = true;
    b3.b3CreateSphereShape(this.player, sDef, {
      center: { x: 0, y: 0, z: 0 },
      radius: 0.55,
    });

    this.ready = true;
  }

  setGravityTowardBottom(pipeAngle: number) {
    if (!this.b3 || !this.world) return;
    const g = 18;
    this.b3.b3World_SetGravity(this.world, {
      x: Math.sin(pipeAngle) * g,
      y: -Math.cos(pipeAngle) * g,
      z: 0,
    });
  }

  spawnCoin(tag: number, x: number, y: number, z: number): number {
    if (!this.b3 || !this.world) return tag;
    const existing = this.coins.get(tag);
    if (existing) {
      this.b3.b3Body_SetTransform(existing, { x, y, z }, IDENTITY_Q);
      this.b3.b3Body_SetLinearVelocity(existing, { x: 0, y: 0, z: 0 });
      this.b3.b3Body_Enable(existing);
      return tag;
    }
    const bDef = this.b3.b3DefaultBodyDef();
    bDef.type = this.b3.b3BodyType.b3_dynamicBody;
    bDef.position = { x, y, z };
    bDef.linearDamping = 0.4;
    bDef.angularDamping = 0.6;
    const body = this.b3.b3CreateBody(this.world, bDef);
    const sDef = this.b3.b3DefaultShapeDef();
    sDef.density = 0.8;
    sDef.baseMaterial.restitution = 0.4;
    sDef.baseMaterial.friction = 0.3;
    const shape = this.b3.b3CreateSphereShape(body, sDef, {
      center: { x: 0, y: 0, z: 0 },
      radius: 0.28,
    });
    this.b3.b3Shape_SetRestitution(shape, 0.4);
    this.b3.b3Shape_SetFriction(shape, 0.3);
    this.coins.set(tag, body);
    return tag;
  }

  disableCoin(tag: number) {
    if (!this.b3) return;
    const body = this.coins.get(tag);
    if (!body) return;
    this.b3.b3Body_Disable(body);
  }

  spawnObstacle(
    tag: number,
    x: number,
    y: number,
    z: number,
    hx = 0.5,
    hy = 0.5,
    hz = 0.5,
  ) {
    if (!this.b3 || !this.world) return tag;
    const existing = this.obstacles.get(tag);
    if (existing) {
      this.b3.b3Body_SetTransform(existing, { x, y, z }, IDENTITY_Q);
      this.b3.b3Body_Enable(existing);
      return tag;
    }
    const bDef = this.b3.b3DefaultBodyDef();
    bDef.type = this.b3.b3BodyType.b3_staticBody;
    bDef.position = { x, y, z };
    const body = this.b3.b3CreateBody(this.world, bDef);
    const sDef = this.b3.b3DefaultShapeDef();
    sDef.isSensor = true;
    sDef.enableSensorEvents = true;
    this.b3.b3CreateBoxShape(body, sDef, hx, hy, hz);
    this.obstacles.set(tag, body);
    return tag;
  }

  disableObstacle(tag: number) {
    if (!this.b3) return;
    const body = this.obstacles.get(tag);
    if (!body) return;
    this.b3.b3Body_Disable(body);
  }

  setPlayerPos(x: number, y: number, z: number) {
    if (!this.b3 || !this.player) return;
    this.b3.b3Body_SetTransform(this.player, { x, y, z }, IDENTITY_Q);
  }

  getCoinPosition(tag: number): { x: number; y: number; z: number } | null {
    if (!this.b3) return null;
    const body = this.coins.get(tag);
    if (!body) return null;
    try {
      if (!this.b3.b3Body_IsEnabled(body)) return null;
      return this.b3.b3Body_GetPosition(body);
    } catch {
      return null;
    }
  }

  step(dt: number) {
    if (!this.b3 || !this.world || !this.ready) return;
    this.b3.b3World_Step(this.world, Math.min(dt, 1 / 30), 4);
  }

  destroy() {
    if (this.b3 && this.world) {
      try {
        this.b3.b3DestroyWorld(this.world);
      } catch {
        /* ignore */
      }
    }
    this.ready = false;
    this.world = null;
    this.b3 = null;
    this.coins.clear();
    this.obstacles.clear();
  }
}

export const pipePhysics = new PipePhysics();
