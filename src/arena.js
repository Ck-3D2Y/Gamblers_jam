import * as THREE from 'three';
import { attachCustomPngIfPresent } from './sprites.js';
import { retroMat } from './retro.js';

// ------------------------------------------------------------
// arena.js — the stage everything happens on
// ------------------------------------------------------------
// This builds the round colosseum: the floor, the rim, the 12 spring bumpers
// around the edge, the 4 launch pads, and the big pillars floating in the
// background. It also owns the little "squish" animations when something
// hits a bumper or pad. Actual collision/bounce maths lives in main.js; we
// just hand it the positions + radii through `bumpers` and `bouncePads`.
//
// Retro pass: everything uses retroMat (flat-shaded Lambert) and the round
// stuff has way fewer segments than before. With flat shading, low segment
// counts give you those visible facets that make it read as "old console"
// instead of "smooth modern render".

// Everything else (spawning, knockback ring-outs, pad placement) is sized off
// this, so if you change it, expect to retune a bunch of other numbers.
export const ARENA_RADIUS = 24;

export class Arena {
  constructor(scene) {
    this.scene = scene;
    // All arena meshes go in one group so we can hide the whole thing in
    // the lobby with a single `visible = false`.
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.bumpers = [];
    this.bouncePads = [];
    this.ambientMeshes = [];
    this.build();
  }

  /**
   * Generates a crisp 16-bit green poker-table felt texture on a tiny canvas.
   */
  makeBrickTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1f6f46';
    ctx.fillRect(0, 0, 64, 64);

    // Subtle 16-bit felt weave & gold diamond accents
    ctx.fillStyle = '#185938';
    for (let y = 0; y < 64; y += 8) {
      for (let x = (y % 16 === 0 ? 0 : 4); x < 64; x += 8) {
        ctx.fillRect(x, y, 4, 4);
      }
    }
    ctx.fillStyle = '#298756';
    ctx.fillRect(30, 30, 4, 4);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
  }

  /**
   * Generates a tiled 16-bit purple casino carpet texture with diamond motifs
   * matching the MFG Gambler's Jam banner!
   */
  makeWaterTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2b1035';
    ctx.fillRect(0, 0, 64, 64);

    // Purple diamond pattern
    ctx.fillStyle = '#401850';
    ctx.fillRect(14, 14, 12, 12);
    ctx.fillRect(46, 46, 12, 12);
    ctx.fillStyle = '#ff5e8a';
    ctx.fillRect(18, 18, 4, 4);
    ctx.fillStyle = '#ffbd01';
    ctx.fillRect(50, 50, 4, 4);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(28, 28);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
  }

  build() {
    // Lobby Shadow Disc under character feet
    const shadowGeo = new THREE.CircleGeometry(0.95, 10);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x0d0a12,
      transparent: true,
      opacity: 0.42,
    });
    this.lobbyShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.lobbyShadow.position.y = 0.01;
    this.scene.add(this.lobbyShadow);

    // Surrounding 16-Bit Purple Casino Carpet Floor
    const waterTex = this.makeWaterTexture();
    const carpet = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: waterTex })
    );
    carpet.position.y = -1.35;
    this.group.add(carpet);
    this.waterTex = null;

    // Gold/Pink Neon Trim Ring around the poker table base
    const foamRing = new THREE.Mesh(
      new THREE.RingGeometry(ARENA_RADIUS + 2.4, ARENA_RADIUS + 3.1, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff5e8a })
    );
    foamRing.position.y = -1.31;
    this.group.add(foamRing);

    // Stepped Mahogany Poker Table Base
    const baseGeo = new THREE.CylinderGeometry(ARENA_RADIUS + 1.8, ARENA_RADIUS + 2.6, 2.2, 16);
    const baseMat = retroMat({ color: 0x5c2914 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -1.15;
    base.receiveShadow = true;
    this.group.add(base);

    // Main Arena Floor (16-bit green poker felt)
    const floorTex = this.makeBrickTexture();
    const floorGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS, 0.3, 16);
    const floorMat = retroMat({
      color: 0xffffff,
      map: floorTex,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.15;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Center Casino Table Betting Line Rings
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 3.65, 12).rotateX(-Math.PI / 2),
      retroMat({ color: 0xffbd01, emissive: 0x78350f, emissiveIntensity: 0.3 })
    );
    innerRing.position.y = 0.02;
    this.group.add(innerRing);

    const midRing = new THREE.Mesh(
      new THREE.RingGeometry(14.5, 14.8, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xf4ead2 })
    );
    midRing.position.y = 0.015;
    this.group.add(midRing);

    // Outer Mahogany Rail & Gold Studs
    const rimGeo = new THREE.TorusGeometry(ARENA_RADIUS, 0.38, 5, 16);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = retroMat({ color: 0x7a381c });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = 0.16;
    this.group.add(rim);

    const goldStudMat = retroMat({ color: 0xffbd01 });
    const railBlockMat = retroMat({ color: 0x5c2914 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
      const rx = Math.cos(a) * (ARENA_RADIUS + 0.3);
      const rz = Math.sin(a) * (ARENA_RADIUS + 0.3);
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9 + (i % 2) * 0.3, 1.3), railBlockMat);
      post.position.set(rx, 0.35, rz);
      post.rotation.y = a;
      post.castShadow = true;
      this.group.add(post);

      const stud = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.25, 0.45), goldStudMat);
      stud.position.set(rx, 0.9 + (i % 2) * 0.3, rz);
      this.group.add(stud);
    }

    // 12 Sculpted Piston Spring Bumpers
    // Each bumper is post + glowing red spring core + cap. The geometry is
    // shared between all 12 so we're not making 36 separate geometries.
    // 8 sides is plenty for these at retro resolution.
    const bumperCount = 12;
    const basePostGeo = new THREE.CylinderGeometry(1.15, 1.32, 0.65, 8);
    const springCoreGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.75, 8);
    const capGeo = new THREE.CylinderGeometry(1.28, 1.18, 0.34, 8);

    for (let i = 0; i < bumperCount; i++) {
      const angle = (i / bumperCount) * Math.PI * 2;
      // Pulled in a bit from the edge so the bumper sits fully on the floor
      // instead of hanging off the rim.
      const dist = ARENA_RADIUS - 0.85;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      const group = new THREE.Group();
      group.position.set(x, 0, z);

      // The 3D bits live in their own sub-group so that if a custom
      // bumper.png sprite exists, sprites.js can hide just the 3D model and
      // swap the PNG in, while the outer group (which we scale for the
      // squish animation and use for collision) stays the same.
      const visualGroup = new THREE.Group();
      group.add(visualGroup);

      const post = new THREE.Mesh(
        basePostGeo,
        retroMat({ color: 0x18181f, metalness: 0.6, roughness: 0.35 })
      );
      post.position.y = 0.32;
      post.castShadow = true;
      visualGroup.add(post);

      // Red + emissive so bumpers pop as "danger / bouncy" from across the map.
      const core = new THREE.Mesh(
        springCoreGeo,
        retroMat({
          color: 0xff4d3d,
          emissive: 0xb91c1c,
          emissiveIntensity: 0.75,
          roughness: 0.25,
        })
      );
      core.position.y = 0.95;
      core.castShadow = true;
      visualGroup.add(core);

      const cap = new THREE.Mesh(
        capGeo,
        retroMat({
          color: 0xf4f1ea,
          metalness: 0.4,
          roughness: 0.3,
        })
      );
      cap.position.y = 1.45;
      cap.castShadow = true;
      visualGroup.add(cap);

      attachCustomPngIfPresent('bumper.png', group, 2.2, visualGroup);

      this.group.add(group);
      // `radius` is the collision radius main.js uses. It's a touch bigger
      // than the post so hits feel generous rather than pixel-perfect.
      // `pulse` drives the squish animation in update().
      this.bumpers.push({
        mesh: group,
        pos: new THREE.Vector3(x, 0, z),
        radius: 1.35,
        pulse: 0,
      });
    }

    // 4 Quadrant Kinetic Launch Pads
    // One in each quadrant, symmetric, so no spawn side gets an advantage.
    const padPositions = [
      new THREE.Vector3(10, 0, 10),
      new THREE.Vector3(-10, 0, 10),
      new THREE.Vector3(10, 0, -10),
      new THREE.Vector3(-10, 0, -10),
    ];

    // Octagons on purpose (these were already 8 sides before the retro pass)
    // so they look different from the round bumpers at a glance.
    const padBaseGeo = new THREE.CylinderGeometry(1.85, 2.1, 0.24, 8);
    const padTopGeo = new THREE.CylinderGeometry(1.38, 1.45, 0.14, 8);

    for (const p of padPositions) {
      const baseMesh = new THREE.Mesh(
        padBaseGeo,
        retroMat({ color: 0x1a1a22, metalness: 0.65, roughness: 0.3 })
      );
      baseMesh.position.set(p.x, 0.12, p.z);
      baseMesh.receiveShadow = true;

      // Bright green top = "step here to go up". It's the part that pops
      // up when triggered.
      const top = new THREE.Mesh(
        padTopGeo,
        retroMat({
          color: 0xb8f342,
          emissive: 0x65a30d,
          emissiveIntensity: 0.8,
        })
      );
      top.position.y = 0.15;
      baseMesh.add(top);

      this.group.add(baseMesh);
      this.bouncePads.push({
        mesh: baseMesh,
        top,
        pos: p.clone(),
        radius: 1.85,
        pulse: 0,
      });
    }

    // Surrounding Gambler's Jam Props: Giant Poker Chips, Playing Cards, Palm Trees & Slot Pillars
    const chipRedMat = retroMat({ color: 0xd9384a });
    const chipTealMat = retroMat({ color: 0x2a9d8f });
    const chipGoldMat = retroMat({ color: 0xffbd01 });
    const whiteCardMat = retroMat({ color: 0xf4ead2 });
    const palmTrunkMat = retroMat({ color: 0x8f5329 });
    const palmLeafMat = retroMat({ color: 0x3f7870 });
    const slotBoxMat = retroMat({ color: 0x3c174a });

    // 20 Giant Poker Chips & Playing Cards scattered on the casino floor
    const chipGeo = new THREE.CylinderGeometry(1.2, 1.2, 0.35, 8);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + (i % 3) * 0.12;
      const dist = ARENA_RADIUS + 4.8 + (i % 4) * 4.0;
      const cx = Math.cos(a) * dist;
      const cz = Math.sin(a) * dist;

      const stackHeight = 1 + (i % 3);
      const mat = i % 3 === 0 ? chipRedMat : i % 3 === 1 ? chipGoldMat : chipTealMat;
      for (let h = 0; h < stackHeight; h++) {
        const chip = new THREE.Mesh(chipGeo, mat);
        chip.position.set(cx, -1.18 + h * 0.38, cz);
        this.group.add(chip);
      }

      if (i % 2 === 0) {
        const card = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 2.4), whiteCardMat);
        card.position.set(cx + 2.2, -1.3, cz - 1.4);
        card.rotation.y = a;
        this.group.add(card);
      }
    }

    // 8 Tropical Casino Palm Trees (matching the bottom corners of the banner!)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.25;
      const dist = ARENA_RADIUS + 10 + (i % 2) * 6;
      const palm = new THREE.Group();
      palm.position.set(Math.cos(a) * dist, -1.35, Math.sin(a) * dist);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 4.2, 6), palmTrunkMat);
      trunk.position.y = 2.1;
      trunk.rotation.z = 0.12;
      palm.add(trunk);

      for (let f = 0; f < 5; f++) {
        const fa = (f / 5) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.8), palmLeafMat);
        frond.position.set(Math.cos(fa) * 1.2 - 0.2, 4.2, Math.sin(fa) * 1.2);
        frond.rotation.y = -fa;
        frond.rotation.z = -0.25;
        palm.add(frond);
      }

      this.group.add(palm);
    }

    // 6 Giant Neon Slot-Machine Towers around the outer room
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.52;
      const dist = ARENA_RADIUS + 15 + (i % 2) * 4;
      const slot = new THREE.Group();
      const baseY = 0.5 + (i % 2) * 0.6;
      slot.position.set(Math.cos(a) * dist, baseY, Math.sin(a) * dist);
      slot.rotation.y = a + Math.PI;

      const cab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 5.2, 2.4), slotBoxMat);
      slot.add(cab);

      const screen = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 0.2), whiteCardMat);
      screen.position.set(0, 0.6, 1.22);
      slot.add(screen);

      const marquee = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.8, 0.25), chipGoldMat);
      marquee.position.set(0, 2.0, 1.22);
      slot.add(marquee);

      this.group.add(slot);
      this.ambientMeshes.push({ mesh: slot, baseY, phase: i * 0.8 });
    }
  }

  // In the lobby we only want the little shadow under the character, not
  // the whole arena.
  setLobbyMode(isLobby) {
    this.group.visible = !isLobby;
    this.lobbyShadow.visible = isLobby;
  }

  update(dt, time) {
    // Bumper squish: pulse gets set to 1 on hit (from main.js) and drains
    // over ~0.25s. We widen in x/z and shrink in y by 1/sqrt(s) so it
    // roughly keeps its volume, which reads as a squishy spring.
    for (const b of this.bumpers) {
      if (b.pulse > 0) {
        b.pulse = Math.max(0, b.pulse - dt * 4);
        const s = 1 + Math.sin(b.pulse * Math.PI) * 0.26;
        b.mesh.scale.set(s, 1 / Math.sqrt(s), s);
      }
    }

    // Pads pop their top up when triggered, otherwise they idle with a tiny
    // bob so you can tell they're "live" and not just floor decoration.
    for (const pad of this.bouncePads) {
      if (pad.pulse > 0) {
        pad.pulse = Math.max(0, pad.pulse - dt * 4);
        pad.top.position.y = 0.15 + Math.sin(pad.pulse * Math.PI) * 0.45;
      } else {
        pad.top.position.y = 0.15 + Math.sin(time * 3) * 0.03;
      }
    }

    // Gently drift the 16-bit water ripples in stepped increments.
    if (this.waterTex) {
      this.waterTex.offset.x = Math.floor(time * 2) * 0.02;
    }

    // Sunken ruins bob slightly in the water in stepped retro increments.
    for (const a of this.ambientMeshes) {
      const offset = Math.sin(time * 0.7 + a.phase) * 0.18;
      a.mesh.position.y = a.baseY + Math.round(offset * 8) / 8;
    }
  }
}
