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

    const furMat = retroMat({
      color: 0xede8f8,
      emissive: 0x6b608e,
      emissiveIntensity: 0.18,
    });
    const pinkMat = retroMat({ color: 0xf4b6c2 });
    const mouthMat = retroMat({ color: 0xe8929e });
    const outlineMat = new THREE.MeshBasicMaterial({ color: 0x5e5682 });
    const eyeShineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const goldMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
    });

    // Chubby Pear-Shaped Bunny Body (low-poly 8x6 sphere, wider at the bottom)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 8, 6), furMat);
    body.scale.set(1.06, 1.24, 0.96);
    body.position.y = 0.62;
    this.group.add(body);

    // Little Bunny Tail puff on the back
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), furMat);
    tail.position.set(0, 0.36, -0.44);
    this.group.add(tail);

    // Tall Upright Bunny Ears + Pink Inner Ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 0.14), furMat);
      ear.position.set(side * 0.16, 1.36, 0.02);
      ear.rotation.z = side * -0.08;
      this.group.add(ear);

      const innerEar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.04), pinkMat);
      innerEar.position.set(side * 0.16, 1.34, 0.09);
      innerEar.rotation.z = side * -0.08;
      this.group.add(innerEar);
    }

    // Little Dark Eyes + White Shine
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.04), outlineMat);
      eye.position.set(side * 0.13, 0.92, 0.42);
      this.group.add(eye);

      const shine = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.05), eyeShineMat);
      shine.position.set(side * 0.13 - 0.015, 0.94, 0.425);
      this.group.add(shine);
    }

    // Big Rosy Cheeks + Little Whiskers
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 6), pinkMat);
      cheek.rotation.x = Math.PI / 2;
      cheek.position.set(side * 0.25, 0.78, 0.41);
      this.group.add(cheek);

      for (const wy of [-0.03, 0.03]) {
        const whisker = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.03), outlineMat);
        whisker.position.set(side * 0.38, 0.78 + wy, 0.36);
        whisker.rotation.z = side * wy * 4;
        this.group.add(whisker);
      }
    }

    // Surprised Little Triangle Mouth
    const mouth = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.14, 3), mouthMat);
    mouth.rotation.x = -Math.PI / 2;
    mouth.position.set(0, 0.75, 0.43);
    this.group.add(mouth);

    // Stubby Left Paw
    const leftPaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.18), furMat);
    leftPaw.position.set(-0.38, 0.62, 0.28);
    this.group.add(leftPaw);

    // Right Paw + Little Sidekick Blade
    this.armPivot = new THREE.Group();
    this.armPivot.rotation.order = 'YXZ';
    this.armPivot.position.set(0.38, 0.62, 0.22);
    const rightPaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.18), furMat);
    this.armPivot.add(rightPaw);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.95), goldMat);
    blade.position.z = 0.52;
    this.armPivot.add(blade);
    this.group.add(this.armPivot);

    // Floating Halo Ring (8-sided octagon above the bunny ears)
    const haloGeo = new THREE.TorusGeometry(0.38, 0.04, 6, 8);
    haloGeo.rotateX(Math.PI / 2);
    this.halo = new THREE.Mesh(haloGeo, goldMat);
    this.halo.position.y = 1.78;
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
