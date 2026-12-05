import * as THREE from 'three';

// ------------------------------------------------------------
// particles.js — hit sparks and shockwave rings
// ------------------------------------------------------------
// Two kinds of juice: `burst()` throws a handful of little cubes out of a
// point (hits, deaths, bounces), and `shockwave()` spawns a flat ring that
// expands across the floor (slams, big impacts). Both are fire-and-forget:
// call them, and update() cleans them up when they're done.
//
// Retro pass: particles no longer spin, and they fade out in hard steps
// instead of a smooth alpha ramp. Old hardware didn't do smooth fades on
// tiny sprites, so the choppy look sells the vibe. Everything is
// MeshBasicMaterial (unlit), which already looks flat, so no retroMat here.

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.rings = [];

    // Shared geometry for every particle/ring. Each one still gets its own
    // material, because opacity is per-particle.
    this.particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    // 12 segments makes the shockwave a visible dodecagon, which fits the
    // low-poly look better than a perfectly round ring.
    this.ringGeo = new THREE.RingGeometry(0.7, 1.0, 12);
    this.ringGeo.rotateX(-Math.PI / 2);
  }

  burst(pos, color = 0x38bdf8, count = 14, speed = 7, scale = 1) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(pos);
      // Randomised size so a burst doesn't look like a grid of clones.
      mesh.scale.setScalar(scale * (0.6 + Math.random() * 0.7));

      // Pick a random direction in an upward cone (phi up to ~117 degrees
      // from straight up), plus a flat +2.5 upward kick so sparks always
      // pop up off the floor before gravity takes over.
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.65;
      const spd = speed * (0.5 + Math.random() * 0.8);
      const vel = new THREE.Vector3(
        Math.cos(theta) * Math.sin(phi) * spd,
        Math.cos(phi) * spd + 2.5,
        Math.sin(theta) * Math.sin(phi) * spd
      );

      this.scene.add(mesh);
      // Life is randomised (0.35-0.65s) so the burst thins out gradually
      // instead of every particle vanishing on the same frame.
      this.particles.push({
        mesh,
        vel,
        life: 0.35 + Math.random() * 0.3,
        maxLife: 0.65,
      });
    }
  }

  shockwave(pos, color = 0xfacc15, maxRadius = 8, duration = 0.45) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      // DoubleSide so the ring still shows if the camera ever ends up
      // looking at it from a weird angle.
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    // Always on the floor (ignore pos.y) and lifted slightly so it draws
    // above the floor and emblem rings.
    mesh.position.set(pos.x, 0.12, pos.z);
    mesh.scale.setScalar(0.5);
    this.scene.add(mesh);

    this.rings.push({
      mesh,
      life: duration,
      maxLife: duration,
      maxRadius,
    });
  }

  update(dt) {
    // Loop backwards so splicing finished particles out doesn't skip any.
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        // Geometry is shared, so we only dispose the material.
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      // Heavier-than-real gravity so sparks feel snappy and don't float.
      p.vel.y -= 18 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      // (No rotation anymore — spinning cubes looked too smooth/modern for
      // the retro style, so they just fly straight now.)
      // Cheap floor bounce: clamp to just above the ground and flip the
      // vertical velocity, losing more than half of it each bounce.
      if (p.mesh.position.y < 0.1) {
        p.mesh.position.y = 0.1;
        p.vel.y *= -0.45;
      }
      // Fade in 4 hard steps (1, 0.75, 0.5, 0.25) instead of smoothly.
      const alpha = Math.max(0, p.life / p.maxLife);
      p.mesh.material.opacity = Math.ceil(alpha * 4) / 4;
      // Note: this shrink is per frame, not per second, so it's a bit
      // framerate dependent. Good enough for sparks.
      // TODO(team): switch to a dt-based shrink if this looks off on 144Hz screens?
      p.mesh.scale.multiplyScalar(0.97);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      // t goes 0 -> 1 over the ring's life. Cubic ease-out means it blasts
      // outward fast and then slows down near max radius, which feels much
      // punchier than a linear grow.
      const t = 1 - r.life / r.maxLife;
      const radius = 0.5 + (r.maxRadius - 0.5) * (1 - Math.pow(1 - t, 3));
      r.mesh.scale.setScalar(radius);
      r.mesh.material.opacity = 0.9 * (1 - t);
    }
  }

  // Wipe everything (e.g. when a run ends / we go back to the lobby) so
  // stray sparks don't hang around between rounds.
  clear() {
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.mesh.material.dispose();
    }
    this.particles = [];
    this.rings = [];
  }
}
