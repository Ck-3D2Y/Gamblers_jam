import * as THREE from 'three';
import { ARENA_RADIUS } from './arena.js';
import { attachCustomPngIfPresent } from './sprites.js';
import { retroMat } from './retro.js';

// ------------------------------------------------------------
// echoes.js — Past-Life Echo AI allies spawned on Bounce Back
// ------------------------------------------------------------
// Every time you get knocked out, an Echo spawns to fight alongside you
// (capped at 8 so the screen doesn't turn into total chaos — past 8,
// existing Echoes just get a 1.2x damage buff instead).

export class EchoAlly {
  constructor(scene, particles, spawnPos, powerMult = 1) {
    this.scene = scene;
    this.particles = particles;
    this.pos = spawnPos.clone();
    this.pos.y = 0;
    this.vel = new THREE.Vector3();
    this.powerMult = powerMult;
    this.attackCooldown = 0.3;
    this.swingTimer = 0;
    this.facingYaw = 0;
    this.bobPhase = Math.random() * Math.PI * 2;
    this.radius = 0.55;
    this.buildMesh();
  }

  buildMesh() {
    this.group = new THREE.Group();

    // Reddish-Brown Card Raccoon sidekick from the MFG Gambler's Jam banner!
    const furMat = retroMat({
      color: 0x9b4536,
      emissive: 0x3b150e,
      emissiveIntensity: 0.15,
    });
    const maskMat = new THREE.MeshBasicMaterial({ color: 0x16141a });
    const snoutMat = retroMat({ color: 0xc26e5c });
    const cardMat = retroMat({ color: 0xd9384a });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const goldMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
    });

    // Raccoon Torso & Head
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.56, 0.38), furMat);
    torso.position.y = 0.54;
    this.group.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.46), furMat);
    head.position.y = 1.06;
    this.group.add(head);

    // Pointy Raccoon Ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 4), furMat);
      ear.position.set(side * 0.22, 1.38, 0);
      this.group.add(ear);
    }

    // Bandit Mask + Bright Eyes + Little Snout
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.06), maskMat);
    mask.position.set(0, 1.08, 0.22);
    this.group.add(mask);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), eyeMat);
      eye.position.set(side * 0.13, 1.08, 0.24);
      this.group.add(eye);
    }

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.12), snoutMat);
    snout.position.set(0, 0.96, 0.25);
    this.group.add(snout);

    // Striped Raccoon Tail
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.2, 0.22),
        i % 2 === 0 ? furMat : maskMat
      );
      seg.position.set(0, 0.34 + i * 0.14, -0.3 - i * 0.14);
      this.group.add(seg);
    }

    // Left Paw holding a Red Card
    const leftCard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.04), cardMat);
    leftCard.position.set(-0.34, 0.68, 0.22);
    this.group.add(leftCard);

    // Right Paw + Sidekick Blade
    this.armPivot = new THREE.Group();
    this.armPivot.rotation.order = 'YXZ';
    this.armPivot.position.set(0.36, 0.68, 0.12);
    const rightPaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.18), furMat);
    this.armPivot.add(rightPaw);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.95), goldMat);
    blade.position.z = 0.52;
    this.armPivot.add(blade);
    this.group.add(this.armPivot);

    // Floating Halo Ring (8-sided octagon above the raccoon ears)
    const haloGeo = new THREE.TorusGeometry(0.36, 0.04, 6, 8);
    haloGeo.rotateX(Math.PI / 2);
    this.halo = new THREE.Mesh(haloGeo, goldMat);
    this.halo.position.y = 1.65;
    this.group.add(this.halo);

    this.group.position.copy(this.pos);
    attachCustomPngIfPresent('echo.png', this.group, 1.9, null).then((sprite) => {
      if (sprite) {
        for (const child of this.group.children) {
          if (child !== sprite && child !== this.halo) {
            child.visible = false;
          }
        }
      }
    });
    this.scene.add(this.group);
  }

  update(dt, time, enemies, allEchoes, onHitCallback) {
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.swingTimer = Math.max(0, this.swingTimer - dt);

    // Find nearest living enemy
    let nearest = null;
    let bestDist = Infinity;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = this.pos.distanceToSquared(e.pos);
      if (d < bestDist) {
        bestDist = d;
        nearest = e;
      }
    }

    if (nearest) {
      const toEnemy = new THREE.Vector3().subVectors(nearest.pos, this.pos);
      toEnemy.y = 0;
      const dist = toEnemy.length();
      const dir = dist > 0.01 ? toEnemy.clone().normalize() : new THREE.Vector3(0, 0, 1);

      const speed = 10.8;
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, dir.x * speed, Math.min(1, 8 * dt));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, dir.z * speed, Math.min(1, 8 * dt));
      this.facingYaw = Math.atan2(dir.x, dir.z);

      if (dist <= nearest.radius + 1.85 && this.attackCooldown <= 0) {
        this.attackCooldown = 0.52;
        this.swingTimer = 0.2;
        const dmg = Math.round(16 * this.powerMult);
        nearest.takeDamage(dmg, dir, 9);
        this.particles.burst(nearest.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xfacc15, 6, 4, 0.7);
        if (onHitCallback) onHitCallback(nearest, dmg);
      }
    } else {
      this.vel.multiplyScalar(0.88);
    }

    // Separation between Echoes so they fan out instead of stacking
    if (allEchoes) {
      for (const other of allEchoes) {
        if (other === this) continue;
        const dx = this.pos.x - other.pos.x;
        const dz = this.pos.z - other.pos.z;
        const dSq = dx * dx + dz * dz;
        const minSep = 1.25;
        if (dSq > 0.0001 && dSq < minSep * minSep) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) * 10 * dt;
          this.pos.x += (dx / d) * push;
          this.pos.z += (dz / d) * push;
        }
      }
    }

    this.pos.addScaledVector(this.vel, dt);
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > ARENA_RADIUS - 1) {
      this.pos.x *= (ARENA_RADIUS - 1) / r;
      this.pos.z *= (ARENA_RADIUS - 1) / r;
    }

    if (this.swingTimer > 0) {
      const p = 1 - this.swingTimer / 0.2;
      this.armPivot.rotation.y = THREE.MathUtils.lerp(-1.2, 1.2, p);
    } else {
      this.armPivot.rotation.y = THREE.MathUtils.lerp(this.armPivot.rotation.y, 0, Math.min(1, 12 * dt));
    }

    this.group.position.set(
      this.pos.x,
      Math.sin(time * 5 + this.bobPhase) * 0.14,
      this.pos.z
    );
    this.group.rotation.y = this.facingYaw;
    this.halo.rotation.z = time * 2.5;
  }

  destroy() {
    this.scene.remove(this.group);
  }
}
