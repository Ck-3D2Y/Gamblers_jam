import * as THREE from 'three';
import { ARENA_RADIUS } from './arena.js';
import { sfx } from './audio.js';
import { getSwordById } from './swords.js';
import { attachCustomPngIfPresent, attachCustomSwordPngIfPresent } from './sprites.js';
import { retroMat } from './retro.js';

// ------------------------------------------------------------
// player.js — you!
// ------------------------------------------------------------
// Everything about the player character lives here: the blocky body we build
// out of boxes, movement (run / double jump / dash), the sword swing, the
// [E] Bounce Slam, taking damage, and the "Bounce Back" revive that the game
// is named after. Physics is simple hand-rolled stuff (velocity + gravity +
// a few collision checks) rather than a physics engine, which keeps it
// predictable and easy to tune.
//
// Retro pass: all lit materials now go through retroMat (flat Lambert) and
// the few round shapes (slash arc, dive cone) have fewer segments. The body
// was already made of boxes, so it fit the low-poly look as-is.

export class Player {
  constructor(scene, particles) {
    this.scene = scene;
    this.particles = particles;

    this.pos = new THREE.Vector3(0, 0, 0);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.facingYaw = 0;
    // Collision radius on the XZ plane. Used for bumpers, pads and the rim.
    this.radius = 0.65;

    // Base stats
    // These are the starting values; upgrades in main.js bump them during a
    // run, and reset() puts them back. If you change one here, change it in
    // reset() too or the second run will play differently from the first.
    this.maxHp = 100;
    this.hp = 100;
    this.moveSpeed = 12;
    this.attackDamage = 28;
    this.attackRange = 3.4;
    this.knockbackForce = 16;
    this.lifesteal = 0;
    this.slamRadius = 6.8;
    this.slamDamage = 52;
    this.bounceCount = 0;

    // MFG Gambler's Jam ("CRANKED TO 11!"): dial goes from 1 up to 11 on hits,
    // slams, and Bounce Backs. At 11 you get max speed, damage, and knockback!
    this.crankLevel = 1;
    this.crankDecayTimer = 0;

    // Movement & Action state
    this.onGround = true;
    // Double jump. Refilled whenever we land.
    this.jumpsLeft = 2;
    this.dashCooldown = 0;
    this.dashMaxCooldown = 1.1;
    this.dashTimer = 0;
    this.dashDir = new THREE.Vector3();

    this.attackCooldown = 0;
    this.attackAnimTimer = 0;

    // E-Move (Bounce Slam) state
    this.slamCooldown = 0;
    this.slamMaxCooldown = 4.2;
    this.isSlamming = false;
    // The slam is a tiny state machine: rise (flip upward) -> hang (brief
    // freeze at the top so you can see it coming) -> dive (fast drop) ->
    // impact on landing. See update() for each phase.
    this.slamPhase = 'none'; // 'rise', 'hang', 'dive'
    this.slamTimer = 0;
    this.slamSpin = 0;
    this.slamImpactFlash = 0;

    this.invulnTimer = 0;
    // Squash-and-stretch factor. 1 = normal, >1 = stretched tall, <1 = squished.
    // Lots of actions poke this and update() eases it back to 1.
    this.squash = 1;
    this.walkCycle = 0;
    this.sword = getSwordById('iron_broadsword');

    this.buildMesh();
  }

  buildMesh() {
    this.group = new THREE.Group();
    // Two-level setup: `group` sits at the player's feet and handles
    // position/facing/squash, while `bodyPivot` sits at hip height so the
    // slam front-flip rotates around the middle of the body, not the feet.
    this.bodyPivot = new THREE.Group();
    this.bodyPivot.position.y = 0.82;
    this.group.add(this.bodyPivot);

    // Card-Shark Mobster palette matched to the MFG Gambler's Jam banner!
    // `bodyMat` is kept on `this` so invulnerability frames can flash it.
    this.bodyMat = retroMat({
      color: 0xf5f2eb,
      emissive: 0x3a3248,
      emissiveIntensity: 0.12,
    });
    const hatMat = retroMat({ color: 0x4b4e57 });
    const hatBandMat = retroMat({ color: 0x1e1f24 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111116 });
    const cigarMat = retroMat({ color: 0x6e3d24 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff6b2b });
    const cardMat = retroMat({ color: 0xd9384a });

    // Left & Right White Stubby Legs (pivoted at hip so they swing when running)
    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.24, -0.44, 0);

      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.3), this.bodyMat);
      leg.position.set(0, -0.18, 0.03);
      leg.castShadow = true;
      hip.add(leg);

      this.bodyPivot.add(hip);
      return hip;
    };

    this.leftLeg = buildLeg(-1);
    this.rightLeg = buildLeg(1);

    // Chunky White Bean Torso & Head (8-sided cylinder + dome so he matches the banner!)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.96, 8), this.bodyMat);
    torso.position.y = 0.04;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Head Group (seamless white bean top + fedora hat + stern brows)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.52, 0);

    const headDome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 8, 6), this.bodyMat);
    headDome.scale.set(1, 0.95, 0.96);
    headDome.castShadow = true;
    this.headGroup.add(headDome);

    // Dark Grey Fedora Hat (wide brim + dark band + creased crown)
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.76, 0.08, 8), hatMat);
    brim.position.set(0, 0.3, 0.02);
    brim.rotation.z = 0.06;
    brim.castShadow = true;
    this.headGroup.add(brim);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.49, 0.1, 8), hatBandMat);
    band.position.set(0, 0.38, 0.02);
    band.rotation.z = 0.06;
    this.headGroup.add(band);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.34, 8), hatMat);
    crown.position.set(0, 0.56, 0.02);
    crown.rotation.z = 0.06;
    crown.castShadow = true;
    this.headGroup.add(crown);

    // Stern Angry Eyebrows + Sharp Eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.05), eyeMat);
      eye.position.set(side * 0.16, 0.08, 0.43);
      this.headGroup.add(eye);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.06), eyeMat);
      brow.position.set(side * 0.16, 0.14, 0.44);
      brow.rotation.z = side * -0.28;
      this.headGroup.add(brow);
    }

    // Little Cigar Stub in the corner of his mouth
    const cigar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.28, 6), cigarMat);
    cigar.rotation.x = Math.PI / 2;
    cigar.rotation.z = -0.35;
    cigar.position.set(-0.22, -0.08, 0.48);
    this.headGroup.add(cigar);

    const ember = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.05), emberMat);
    ember.position.set(-0.27, -0.1, 0.61);
    this.headGroup.add(ember);

    this.bodyPivot.add(this.headGroup);

    // Left Arm holding a fan of Red Playing Cards!
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.54, 0.2, 0.08);
    const lArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.48, 0.2), this.bodyMat);
    lArmMesh.position.y = -0.2;
    lArmMesh.castShadow = true;
    this.leftArm.add(lArmMesh);

    for (let i = -1; i <= 1; i++) {
      const card = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.03), cardMat);
      card.position.set(i * 0.06, -0.44, 0.12);
      card.rotation.z = i * -0.22;
      this.leftArm.add(card);
    }
    this.bodyPivot.add(this.leftArm);

    // Right Arm + Weapon Hand
    // Rotation order YXZ so the swing (Y) happens around the body first and
    // the raise (X) is applied on top. With the default XYZ the swing arc
    // tilts weirdly when the arm is raised.
    this.rightArm = new THREE.Group();
    this.rightArm.rotation.order = 'YXZ';
    this.rightArm.position.set(0.54, 0.2, 0.08);
    const rArmMesh = lArmMesh.clone();
    this.rightArm.add(rArmMesh);

    // Weapon Pivot attached to Right Hand
    this.weaponPivot = new THREE.Group();
    this.weaponPivot.position.set(0, -0.42, 0.1);
    this.rightArm.add(this.weaponPivot);
    this.bodyPivot.add(this.rightArm);

    // Slash Arc visual
    // A partial ring (about 160 degrees) in front of the player that flashes
    // during a swing. 8 segments makes it a chunky fan instead of a smooth
    // crescent, which matches the retro look. Its size roughly matches the
    // base attack range so it shows you what you can actually hit.
    const slashGeo = new THREE.RingGeometry(1.4, 3.1, 8, 1, -Math.PI * 0.45, Math.PI * 0.9);
    slashGeo.rotateX(-Math.PI / 2);
    this.slashMat = new THREE.MeshBasicMaterial({
      color: this.sword.slashColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    this.slashMesh = new THREE.Mesh(slashGeo, this.slashMat);
    this.slashMesh.position.y = 0.9;
    this.slashMesh.rotation.y = Math.PI / 2;
    this.group.add(this.slashMesh);

    // Slam Dive Cone & Impact Spikes (for the [E] move animation!)
    // Open-ended cone (no cap) that wraps the player during the dive.
    // Down from 16 to 8 sides for the low-poly look; it spins fast, so the
    // facets actually make the spin easier to see.
    const diveConeGeo = new THREE.ConeGeometry(1.35, 3.2, 8, 1, true);
    this.diveConeMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    this.diveCone = new THREE.Mesh(diveConeGeo, this.diveConeMat);
    this.diveCone.position.y = 1.2;
    this.group.add(this.diveCone);

    this.equipSword(this.sword.id);
    // If a custom player.png exists, sprites.js hides the 3D body (bodyPivot)
    // and shows the PNG instead. The problem is the sword lives inside
    // bodyPivot (via the right arm), so it'd vanish too...
    attachCustomPngIfPresent('player.png', this.group, 2.1, this.bodyPivot).then((sprite) => {
      if (sprite) {
        // Keep weapon hand visible in front of custom PNG
        // ...so we re-parent the weapon pivot onto the outer group and park
        // it roughly where the hand would be on the sprite.
        this.group.add(this.weaponPivot);
        this.weaponPivot.position.set(0.46, 0.95, 0.16);
      }
    });
    this.scene.add(this.group);
  }

  // Swaps the sword model + stats. Safe to call any time (lobby or mid-run).
  equipSword(swordId) {
    this.sword = getSwordById(swordId);
    while (this.weaponPivot.children.length > 0) {
      this.weaponPivot.remove(this.weaponPivot.children[0]);
    }
    this.bladeMesh = this.sword.buildMesh();
    this.weaponPivot.add(this.bladeMesh);
    attachCustomSwordPngIfPresent(`sword_${this.sword.id}.png`, this.weaponPivot, 1.65, this.bladeMesh);
    if (this.slashMat) {
      this.slashMat.color.setHex(this.sword.slashColor);
    }
  }

  // Lobby / sword-select screen: we pin the player at the origin and pose
  // them so the currently selected sword is clearly on show. Overrides
  // anything the gameplay update would normally do.
  updateLobbyPose(dt, time) {
    this.pos.set(0, 0, 0);
    this.group.position.set(0, 0, 0);
    this.group.scale.set(1, 1, 1);
    this.bodyPivot.rotation.set(0, 0, 0);
    this.bodyPivot.position.y = 0.82 + Math.sin(time * 2.6) * 0.03;

    // Cheerful hedgehog stance: left paw raised up like the drawing, right paw holding the sword!
    this.leftLeg.rotation.x = 0.06;
    this.leftLeg.rotation.z = -0.08;
    this.rightLeg.rotation.x = -0.06;
    this.rightLeg.rotation.z = 0.08;

    // Cool card-shark lobby stance: left hand holds the red cards out, right hand holds the weapon
    this.leftArm.rotation.x = -0.45;
    this.leftArm.rotation.z = 0.22 + Math.sin(time * 2.6) * 0.05;

    // Right arm holds the sword angled up & out so the entire blade is framed on screen
    this.rightArm.rotation.x = -0.65 + Math.sin(time * 2.2) * 0.04;
    this.rightArm.rotation.y = -0.35;
    this.rightArm.rotation.z = -0.45;

    this.weaponPivot.rotation.set(-1.12, 0, -0.22);
    this.weaponPivot.scale.setScalar(0.68);
    this.slashMat.opacity = 0;
    this.diveConeMat.opacity = 0;
  }

  // Start-of-run reset. Needs to mirror the constructor's base stats.
  reset() {
    this.pos.set(0, 0, 0);
    this.vel.set(0, 0, 0);
    this.maxHp = 100;
    this.hp = 100;
    this.moveSpeed = 12;
    this.attackDamage = 28;
    this.attackRange = 3.4;
    this.knockbackForce = 16;
    this.lifesteal = 0;
    this.slamRadius = 6.8;
    this.slamDamage = 52;
    this.bounceCount = 0;
    this.crankLevel = 1;
    this.crankDecayTimer = 0;
    this.dashCooldown = 0;
    this.slamCooldown = 0;
    this.invulnTimer = 0;
    this.isSlamming = false;
    this.slamPhase = 'none';
    this.slamSpin = 0;
    this.bodyPivot.rotation.set(0, 0, 0);
    this.diveConeMat.opacity = 0;
    this.group.position.copy(this.pos);
  }

  jump() {
    if (this.isSlamming) return;
    if (this.jumpsLeft > 0) {
      // The air jump is slightly weaker than the ground jump, so double
      // jumping gives you extra height without being a second full jump.
      this.vel.y = this.onGround ? 12.5 : 11.5;
      this.onGround = false;
      this.jumpsLeft--;
      this.squash = 1.3;
      sfx.jump();
      this.particles.burst(this.pos, 0x38bdf8, 8, 4, 0.7);
    }
  }

  dash(moveDir) {
    if (this.dashCooldown > 0 || this.dashTimer > 0) return;
    this.dashCooldown = this.dashMaxCooldown;
    // Short burst (0.18s) with i-frames that last a little longer than the
    // dash itself, so you can dash *through* attacks, not just away from them.
    // Math.max so a dash never shortens i-frames you already had.
    this.dashTimer = 0.18;
    this.invulnTimer = Math.max(this.invulnTimer, 0.22);

    // Dash where you're steering; if you're not pressing anything, dash
    // the way you're facing.
    if (moveDir.lengthSq() > 0.01) {
      this.dashDir.copy(moveDir).normalize();
    } else {
      this.dashDir.set(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
    }
    this.facingYaw = Math.atan2(this.dashDir.x, this.dashDir.z);
    this.squash = 0.75;
    sfx.dash();
    this.particles.burst(this.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 0x38bdf8, 12, 6, 0.8);
  }

  // [E] Bounce Slam kick-off. Returns true if it actually fired so main.js
  // can react (UI cooldown etc). The rest of the slam runs in update().
  triggerSlam() {
    if (this.slamCooldown > 0 || this.isSlamming) return false;
    this.slamCooldown = this.slamMaxCooldown;
    this.isSlamming = true;
    this.slamPhase = 'rise';
    this.slamTimer = 0.34;
    this.slamSpin = 0;
    // ~0.85s of invulnerability covers basically the whole rise/hang/dive,
    // so committing to the big move doesn't get you punished mid-air.
    this.invulnTimer = Math.max(this.invulnTimer, 0.85);
    this.vel.y = 17.5;
    this.onGround = false;
    this.squash = 1.38;
    sfx.jump();
    this.particles.shockwave(this.pos, 0x38bdf8, 3.5, 0.25);
    this.particles.burst(this.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xfacc15, 16, 7, 0.9);
    return true;
  }

  isCrankedTo11() {
    return this.crankLevel >= 11;
  }

  /**
   * Turns the overdrive dial up (capped at 11). Returns true the instant
   * we hit 11 so main.js can fire the "CRANKED TO 11!" banner.
   */
  addCrank(amount = 1) {
    const was11 = this.crankLevel >= 11;
    this.crankLevel = Math.min(11, this.crankLevel + amount);
    this.crankDecayTimer = 4.8;
    return !was11 && this.crankLevel >= 11;
  }

  attack(enemies, onHitCallback) {
    if (this.attackCooldown > 0 || this.isSlamming) return;
    const stats = this.sword.stats;
    const cranked11 = this.isCrankedTo11();
    this.attackCooldown = stats.cooldown * (cranked11 ? 0.72 : 1);
    this.attackAnimTimer = 0.22;
    sfx.swing();

    // Facing direction from yaw (yaw 0 = +Z, matching atan2(x, z) elsewhere).
    const forward = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
    let hitAny = false;
    // Final numbers = player stats + sword modifiers + Cranked-to-11 overdrive!
    const crankMult = 1 + (this.crankLevel - 1) * 0.06;
    const effectiveRange = stats.range * (cranked11 ? 1.2 : 1);
    const effectiveDamage = Math.round(this.attackDamage * stats.damageMult * crankMult);
    const effectiveKnockback = this.knockbackForce + stats.knockbackBonus + (this.crankLevel - 1) * 1.1;
    if (this.slashMesh) {
      this.slashMesh.scale.setScalar(cranked11 ? 1.35 : 1);
    }

    for (const enemy of enemies) {
      if (enemy.dead) continue;
      const toEnemy = new THREE.Vector3().subVectors(enemy.pos, this.pos);
      toEnemy.y = 0;
      const dist = toEnemy.length();
      if (dist <= effectiveRange + enemy.radius) {
        const dir = dist > 0.01 ? toEnemy.clone().normalize() : forward.clone();
        const dot = forward.dot(dir);
        // Hit anything in front of us, with a wide cone (dot > -0.2 is a bit
        // more than a half-circle). Anything hugging you (< 1.6) gets hit no
        // matter where it is, so enemies right behind you can't just sit
        // there safely.
        if (dot > -0.2 || dist < 1.6) {
          enemy.takeDamage(effectiveDamage, dir, effectiveKnockback);
          hitAny = true;
          if (this.lifesteal > 0) {
            this.hp = Math.min(this.maxHp, this.hp + this.lifesteal);
          }
          onHitCallback(enemy, effectiveDamage);
        }
      }
    }

    if (hitAny) {
      sfx.hit();
    }
  }

  // Returns false if the hit was ignored (i-frames), so callers know
  // whether to count it.
  takeDamage(amount, knockDir) {
    if (this.invulnTimer > 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    // Short grace period so a crowd of enemies can't all hit you on the
    // same frame and delete your HP bar instantly.
    this.invulnTimer = 0.45;
    if (knockDir) {
      // Shove + small hop so getting hit is clearly readable.
      this.vel.x += knockDir.x * 10;
      this.vel.z += knockDir.z * 10;
      this.vel.y = Math.max(this.vel.y, 4.5);
    }
    this.squash = 0.72;
    sfx.playerHurt();
    this.particles.burst(this.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 0xf43f5e, 14, 6, 0.9);
    return true;
  }

  // The namesake mechanic: instead of dying, you "bounce back" with full HP,
  // a big launch and a long invuln window so you aren't instantly killed
  // again by whatever got you. bounceCount is tracked so main.js can
  // limit/score it.
  // TODO(team): confirm how bounceCount is used in main.js and update this note.
  bounceBackRevive() {
    this.bounceCount++;
    this.hp = this.maxHp;
    this.invulnTimer = 1.6;
    this.vel.set(0, 11, 0);
    this.onGround = false;
    this.squash = 1.4;
    this.particles.shockwave(this.pos, 0xfacc15, 11, 0.55);
    this.particles.burst(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xfacc15, 32, 11, 1.2);
    sfx.bounceBack();
  }

  update(dt, moveInput, arena, enemies, onSlamImpact) {
    this.weaponPivot.scale.setScalar(1);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.slamCooldown = Math.max(0, this.slamCooldown - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.slamImpactFlash = Math.max(0, this.slamImpactFlash - dt);

    // Slowly cool the Crank dial down if you haven't landed a hit in a bit.
    if (this.crankLevel > 1) {
      this.crankDecayTimer -= dt;
      if (this.crankDecayTimer <= 0) {
        this.crankLevel--;
        this.crankDecayTimer = 2.6;
      }
    }

    // Horizontal movement
    // During a dash we just override velocity (no steering). Otherwise we
    // lerp toward the target velocity, which gives a bit of
    // acceleration/momentum. Less control in the air (8 vs 14) so jumps
    // feel committed but still steerable.
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.vel.x = this.dashDir.x * 28;
      this.vel.z = this.dashDir.z * 28;
    } else {
      const crankSpeed = this.isCrankedTo11() ? 1.22 : 1;
      const effectiveSpeed = this.moveSpeed * this.sword.stats.speedMult * crankSpeed * (this.isSlamming ? 1.25 : 1);
      const targetVx = moveInput.x * effectiveSpeed;
      const targetVz = moveInput.z * effectiveSpeed;
      const accel = this.onGround ? 14 : 8;
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, targetVx, Math.min(1, accel * dt));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, targetVz, Math.min(1, accel * dt));

      if (moveInput.lengthSq() > 0.01) {
        const targetYaw = Math.atan2(moveInput.x, moveInput.z);
        // Wrap the angle difference into [-PI, PI] so we always turn the
        // short way round instead of spinning 350 degrees.
        let diff = targetYaw - this.facingYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.facingYaw += diff * Math.min(1, 14 * dt);
      }
    }

    // Multi-Phase [E] Bounce Slam Animation & Physics!
    // Note the slam ignores normal gravity entirely and sets its own
    // vertical velocity per phase, so the timing is always the same.
    if (this.isSlamming) {
      if (this.slamPhase === 'rise') {
        this.slamTimer -= dt;
        // Fast aerial front-flip spin while rising!
        this.slamSpin += dt * Math.PI * 6.2;
        this.bodyPivot.rotation.x = this.slamSpin;
        this.rightArm.rotation.x = -2.4;
        this.leftArm.rotation.x = -2.2;
        this.vel.y -= 26 * dt;

        // Golden spiral trail while flipping
        if (Math.random() < 0.75) {
          this.particles.burst(
            this.pos.clone().add(new THREE.Vector3(0, 1.1, 0)),
            this.sword.slashColor,
            2,
            3,
            0.65
          );
        }

        // Move on to the hang either when the timer runs out or when we've
        // basically stopped going up, whichever comes first.
        if (this.slamTimer <= 0 || this.vel.y <= 1.5) {
          this.slamPhase = 'hang';
          this.slamTimer = 0.11; // Dramatic mid-air hang frame!
          this.vel.y = 0;
          this.bodyPivot.rotation.x = 0;
        }
      } else if (this.slamPhase === 'hang') {
        this.slamTimer -= dt;
        this.vel.y = 0;
        // Raise sword straight overhead with both arms before meteor drop
        this.rightArm.rotation.x = -2.85;
        this.leftArm.rotation.x = -2.6;
        this.weaponPivot.rotation.x = -0.9;
        if (this.slamTimer <= 0) {
          // Kick into the dive; the dive phase then holds it at a constant
          // -42 so the drop is fast and doesn't depend on height.
          this.vel.y = -38;
          sfx.swing();
        }
      } else if (this.slamPhase === 'dive') {
        this.vel.y = -42;
        // Plunge sword downward with glowing dive vortex cone!
        this.bodyPivot.rotation.x = 0.38;
        this.rightArm.rotation.x = -1.65;
        this.weaponPivot.rotation.x = 1.1;
        this.diveConeMat.color.setHex(this.sword.slashColor);
        this.diveConeMat.opacity = 0.65;
        this.diveCone.rotation.y += dt * 18;
        this.particles.burst(
          this.pos.clone().add(new THREE.Vector3(0, 1.0, 0)),
          0xfacc15,
          3,
          5,
          0.8
        );
      }
    } else {
      // Normal gravity. It's pretty strong (30) so jumps feel snappy
      // rather than floaty.
      this.vel.y -= 30 * dt;
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, 0, Math.min(1, 14 * dt));
      this.diveConeMat.opacity = 0;
    }

    this.pos.addScaledVector(this.vel, dt);

    // Ground collision
    // The floor is just y = 0. Landing while slamming is the slam impact;
    // the actual damage to enemies is handled by main.js via onSlamImpact.
    if (this.pos.y <= 0) {
      const wasAirborne = !this.onGround;
      this.pos.y = 0;
      if (this.isSlamming) {
        this.isSlamming = false;
        this.slamPhase = 'none';
        this.slamImpactFlash = 0.28;
        this.bodyPivot.rotation.x = 0.25;
        this.diveConeMat.opacity = 0;
        this.squash = 0.52;
        sfx.slam();
        // Triple concentric shockwave + sword color burst!
        this.particles.shockwave(this.pos, 0xfacc15, this.slamRadius, 0.45);
        this.particles.shockwave(this.pos, this.sword.slashColor, this.slamRadius * 0.72, 0.35);
        this.particles.burst(this.pos, 0xfacc15, 28, 11, 1.25);
        this.particles.burst(this.pos, this.sword.slashColor, 18, 8, 1.0);
        if (onSlamImpact) onSlamImpact(this.pos, this.slamRadius, this.slamDamage);
      } else if (wasAirborne && this.vel.y < -6) {
        // Little landing squish, but only for real falls, not tiny hops.
        this.squash = 0.78;
      }
      this.vel.y = 0;
      this.onGround = true;
      this.jumpsLeft = 2;
    }

    // Bounce Pads
    // Only trigger when you're low and not already flying upward fast,
    // otherwise the pad would keep re-firing every frame while you rise
    // through it. You get one air jump back after a pad launch (not two).
    for (const pad of arena.bouncePads) {
      const dx = this.pos.x - pad.pos.x;
      const dz = this.pos.z - pad.pos.z;
      if (dx * dx + dz * dz < (pad.radius + this.radius) ** 2 && this.pos.y < 0.7 && this.vel.y <= 2) {
        this.vel.y = 19.5;
        this.onGround = false;
        this.jumpsLeft = 1;
        this.squash = 1.45;
        pad.pulse = 1;
        sfx.bumper();
        this.particles.burst(pad.pos, 0xb8f342, 14, 7, 0.9);
      }
    }

    // Bouncy Bumpers
    // Circle-vs-circle on the XZ plane. On overlap we push the player out
    // to the edge (so you never get stuck inside) and then fling them
    // straight away from the bumper with a small hop. Jumping high enough
    // (y >= 2.2) lets you clear them.
    for (const b of arena.bumpers) {
      const dx = this.pos.x - b.pos.x;
      const dz = this.pos.z - b.pos.z;
      const distSq = dx * dx + dz * dz;
      const minDist = b.radius + this.radius;
      if (distSq < minDist * minDist && this.pos.y < 2.2) {
        const dist = Math.sqrt(distSq) || 0.01;
        const nx = dx / dist;
        const nz = dz / dist;
        this.pos.x = b.pos.x + nx * minDist;
        this.pos.z = b.pos.z + nz * minDist;
        this.vel.x = nx * 18;
        this.vel.z = nz * 18;
        this.vel.y = Math.max(this.vel.y, 6);
        b.pulse = 1;
        sfx.bumper();
        this.particles.burst(b.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xff4d3d, 10, 6, 0.8);
      }
    }

    // Arena rim keep-in
    // The player can't fall off: hitting the edge clamps you back inside
    // and bounces you toward the centre.
    const horizDist = Math.hypot(this.pos.x, this.pos.z);
    const maxR = ARENA_RADIUS - this.radius - 0.3;
    if (horizDist > maxR) {
      const nx = this.pos.x / horizDist;
      const nz = this.pos.z / horizDist;
      this.pos.x = nx * maxR;
      this.pos.z = nz * maxR;
      this.vel.x = -nx * 12;
      this.vel.z = -nz * 12;
    }

    // Limb Walk/Run Animations
    // Walk cycle speed scales with how fast you're moving, so legs don't
    // look like they're sliding. Right arm is left alone here because it's
    // busy holding the sword (handled at the bottom).
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && horizSpeed > 0.5 && !this.isSlamming) {
      this.walkCycle += dt * horizSpeed * 1.15;
      const swing = Math.sin(this.walkCycle) * 0.65;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.7;
    } else if (!this.onGround && !this.isSlamming) {
      this.leftLeg.rotation.x = -0.35;
      this.rightLeg.rotation.x = 0.25;
      this.leftArm.rotation.x = -0.5;
    } else if (!this.isSlamming) {
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, Math.min(1, 10 * dt));
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, Math.min(1, 10 * dt));
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0, Math.min(1, 10 * dt));
    }
    this.leftLeg.rotation.z = 0;
    this.rightLeg.rotation.z = 0;
    this.leftArm.rotation.z = 0.1;

    // Visuals & squash
    // Ease squash back to 1, and scale X/Z by 1/sqrt(squash) so the body
    // roughly keeps its volume (tall = thinner, squished = wider).
    this.squash = THREE.MathUtils.lerp(this.squash, 1, Math.min(1, 12 * dt));
    const xzScale = 1 / Math.sqrt(this.squash);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.facingYaw;
    this.group.scale.set(xzScale, this.squash, xzScale);

    // Invulnerability flash
    // Hard on/off blink (not a smooth pulse), which is the classic "you
    // can't be hurt right now" signal from old games anyway.
    if (this.invulnTimer > 0) {
      this.bodyMat.emissive.setHex(0xfacc15);
      this.bodyMat.emissiveIntensity = Math.sin(performance.now() * 0.03) > 0 ? 0.85 : 0.25;
    } else {
      this.bodyMat.emissive.setHex(0x3a3248);
      this.bodyMat.emissiveIntensity = 0.12;
    }

    // Right Arm & Sword Swing Animation
    if (!this.isSlamming) {
      if (this.attackAnimTimer > 0) {
        this.attackAnimTimer -= dt;
        // p goes 0 -> 1 over the 0.22s swing: the arm sweeps right to left
        // and the slash arc fades in and out (peaks halfway through).
        const p = 1 - this.attackAnimTimer / 0.22;
        this.rightArm.rotation.x = -1.25;
        this.rightArm.rotation.y = THREE.MathUtils.lerp(-1.35, 1.35, p);
        this.rightArm.rotation.z = 0;
        this.weaponPivot.rotation.set(0.38, 0, 0);
        this.slashMat.opacity = Math.sin(p * Math.PI) * 0.88;
        this.slashMesh.rotation.y = Math.PI / 2 + (p - 0.5) * 0.95;
      } else if (this.slamImpactFlash > 0) {
        // Post-slam ground cleave pose!
        this.rightArm.rotation.set(-0.45, 0, 0);
        this.weaponPivot.rotation.set(0.85, 0, 0);
        this.slashMat.opacity = 0;
      } else {
        this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.35, Math.min(1, 12 * dt));
        this.rightArm.rotation.y = THREE.MathUtils.lerp(this.rightArm.rotation.y, 0, Math.min(1, 12 * dt));
        this.rightArm.rotation.z = -0.15;
        this.weaponPivot.rotation.x = THREE.MathUtils.lerp(this.weaponPivot.rotation.x, 0, Math.min(1, 12 * dt));
        this.weaponPivot.rotation.y = 0;
        this.weaponPivot.rotation.z = 0;
        this.slashMat.opacity = 0;
      }
    }
  }
}
