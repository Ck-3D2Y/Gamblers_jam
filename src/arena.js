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
   * Generates a crisp 16-bit sandstone brick texture on a tiny canvas so the
   * arena floor looks like SNES/GBA temple stonework.
   */
  makeBrickTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const shades = ['#cfa86e', '#c2975b', '#dbb880', '#b7894c'];

    // Mortar background
    ctx.fillStyle = '#75532d';
    ctx.fillRect(0, 0, 64, 64);

    // 4 rows of staggered bricks
    for (let row = 0; row < 4; row++) {
      const y = row * 16;
      const offset = (row % 2) * 16;
      for (let col = -1; col < 3; col++) {
        const x = col * 32 + offset;
        ctx.fillStyle = shades[(row * 3 + col + 4) % shades.length];
        ctx.fillRect(x + 1, y + 1, 30, 14);
        // Top highlight edge
        ctx.fillStyle = '#ebd09e';
        ctx.fillRect(x + 1, y + 1, 30, 2);
      }
    }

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
   * Generates a tiled 16-bit azure water texture with white pixel wave crests.
   */
  makeWaterTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1493e8';
    ctx.fillRect(0, 0, 64, 64);

    // Little 16-bit wave ripples
    ctx.fillStyle = '#52c0ff';
    ctx.fillRect(8, 12, 10, 2);
    ctx.fillRect(38, 28, 12, 2);
    ctx.fillRect(16, 48, 10, 2);

    ctx.fillStyle = '#d9f4ff';
    ctx.fillRect(11, 10, 4, 2);
    ctx.fillRect(42, 26, 4, 2);
    ctx.fillRect(19, 46, 4, 2);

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
    // This one is added straight to the scene (not the arena group) because
    // it's the only thing we show in the lobby, where the arena is hidden.
    const shadowGeo = new THREE.CircleGeometry(0.95, 10);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x0d0a12,
      transparent: true,
      opacity: 0.42,
    });
    this.lobbyShadow = new THREE.Mesh(shadowGeo, shadowMat);
    // Tiny lift off y=0 so it doesn't z-fight with anything on the ground.
    this.lobbyShadow.position.y = 0.01;
    this.scene.add(this.lobbyShadow);

    // Surrounding 16-Bit Azure Water Plane
    const waterTex = this.makeWaterTexture();
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: waterTex })
    );
    water.position.y = -1.35;
    this.group.add(water);
    this.waterTex = waterTex;

    // White Pixel Foam Ring where the temple base meets the water
    const foamRing = new THREE.Mesh(
      new THREE.RingGeometry(ARENA_RADIUS + 2.4, ARENA_RADIUS + 3.25, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xd9f4ff })
    );
    foamRing.position.y = -1.31;
    this.group.add(foamRing);

    // Stepped Sandstone Temple Base
    const baseGeo = new THREE.CylinderGeometry(ARENA_RADIUS + 1.8, ARENA_RADIUS + 2.6, 2.2, 16);
    const baseMat = retroMat({ color: 0xb0844c });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -1.15;
    base.receiveShadow = true;
    this.group.add(base);

    // Main Arena Floor (16-bit sandstone brick texture)
    const floorTex = this.makeBrickTexture();
    const floorGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS, 0.3, 16);
    const floorMat = retroMat({
      color: 0xffffff,
      map: floorTex,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    // Sink the floor so its top surface sits right at y=0, which is where
    // all the gameplay code assumes the ground is.
    floor.position.y = -0.15;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Center Sandstone Emblem Rings
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 3.65, 12).rotateX(-Math.PI / 2),
      retroMat({ color: 0xebd09e, emissive: 0x8f6632, emissiveIntensity: 0.25 })
    );
    innerRing.position.y = 0.02;
    this.group.add(innerRing);

    const midRing = new THREE.Mesh(
      new THREE.RingGeometry(14.5, 14.8, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x8a6438 })
    );
    midRing.position.y = 0.015;
    this.group.add(midRing);

    // Outer Sandstone Border Blocks & Mossy Vines (like the bridge parapet in the reference)
    const rimGeo = new THREE.TorusGeometry(ARENA_RADIUS, 0.36, 5, 16);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = retroMat({ color: 0xdcc08e });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = 0.16;
    this.group.add(rim);

    const mossMat = retroMat({ color: 0x3b8c18 });
    const stoneBlockMat = retroMat({ color: 0xc9a870 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
      const rx = Math.cos(a) * (ARENA_RADIUS + 0.3);
      const rz = Math.sin(a) * (ARENA_RADIUS + 0.3);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3 + (i % 3) * 0.45, 1.3), stoneBlockMat);
      pillar.position.set(rx, 0.45, rz);
      pillar.rotation.y = a;
      pillar.castShadow = true;
      this.group.add(pillar);

      if (i % 3 === 0) {
        const vine = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 0.5), mossMat);
        vine.position.set(Math.cos(a) * (ARENA_RADIUS + 0.8), 0.15, Math.sin(a) * (ARENA_RADIUS + 0.8));
        vine.rotation.y = a;
        this.group.add(vine);
      }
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

    // Surrounding Sunken Temple Ruins, Lily Pads, Pink Lotuses & Mangrove Trees
    const lilyMat = retroMat({ color: 0x4aa81c });
    const lilyDarkMat = retroMat({ color: 0x348212 });
    const lotusMat = retroMat({ color: 0xff7ab6, emissive: 0x9e3262, emissiveIntensity: 0.25 });
    const trunkMat = retroMat({ color: 0x8f5329 });
    const canopyMat = retroMat({ color: 0x2f7810 });
    const canopyTopMat = retroMat({ color: 0x6fd128 });
    const ruinMat = retroMat({ color: 0xc2a26e });

    // 28 Floating Lily Pads (some with pink lotus flowers)
    const padCircleGeo = new THREE.CylinderGeometry(1.15, 1.15, 0.08, 7);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + (i % 3) * 0.11;
      const dist = ARENA_RADIUS + 4.5 + (i % 5) * 4.2;
      const lx = Math.cos(a) * dist;
      const lz = Math.sin(a) * dist;
      const lily = new THREE.Mesh(padCircleGeo, i % 2 === 0 ? lilyMat : lilyDarkMat);
      lily.position.set(lx, -1.28, lz);
      lily.scale.setScalar(0.8 + (i % 3) * 0.35);
      this.group.add(lily);

      if (i % 3 === 0) {
        const lotus = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), lotusMat);
        lotus.position.set(lx, -1.0, lz);
        this.group.add(lotus);
      }
    }

    // 8 Mangrove Trees standing in the water
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const dist = ARENA_RADIUS + 9 + (i % 2) * 7;
      const tree = new THREE.Group();
      tree.position.set(Math.cos(a) * dist, -1.35, Math.sin(a) * dist);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.1, 2.2, 6), trunkMat);
      trunk.position.y = 1.1;
      tree.add(trunk);

      const leaves = new THREE.Mesh(new THREE.DodecahedronGeometry(2.3, 0), canopyMat);
      leaves.position.y = 3.1;
      tree.add(leaves);

      const leavesTop = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 0), canopyTopMat);
      leavesTop.position.y = 4.3;
      tree.add(leavesTop);

      this.group.add(tree);
    }

    // 6 Sunken Stone Ruin Heads peeking out of the water
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.52;
      const dist = ARENA_RADIUS + 12 + (i % 2) * 5;
      const ruin = new THREE.Group();
      const baseY = -0.35 + (i % 2) * 0.4;
      ruin.position.set(Math.cos(a) * dist, baseY, Math.sin(a) * dist);
      ruin.rotation.y = a + Math.PI;

      const headBlock = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 2.8), ruinMat);
      ruin.add(headBlock);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 0.5), stoneBlockMat);
      brow.position.set(0, 0.65, 1.35);
      ruin.add(brow);

      const nose = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.3, 0.6), stoneBlockMat);
      nose.position.set(0, 0, 1.45);
      ruin.add(nose);

      this.group.add(ruin);
      this.ambientMeshes.push({ mesh: ruin, baseY, phase: i * 0.8 });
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
