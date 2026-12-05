import * as THREE from 'three';
import { retroMat } from './retro.js';

// ------------------------------------------------------------
// swords.js — weapon definitions, unlock rules, and fallback 3D models
// ------------------------------------------------------------
// Each weapon has its own stats (damage, speed, reach, knockback) and
// an unlock condition checked against saved progression. When a custom
// PNG exists in assets/manifest.json, sprites.js swaps it in; otherwise
// these low-poly fallback meshes are used.
//
// Retro pass: replaced MeshStandardMaterial with retroMat() and dropped
// cylinder/torus segment counts so even the fallback blades look chunky.

export const SWORDS = [
  {
    id: 'iron_broadsword',
    name: 'Kirkland Bottle',
    subtitle: 'Hydration Starter',
    unlockText: 'Unlocked from start',
    checkUnlock: () => true,
    stats: {
      damageMult: 1.0,
      cooldown: 0.26,
      range: 3.4,
      knockbackBonus: 0,
      speedMult: 1.0,
    },
    slashColor: 0xf4f1ea,
    buildMesh() {
      const group = new THREE.Group();

      // Kirkland-style Water Bottle: clear-blue body, blue label band, blue cap
      const plasticMat = retroMat({ color: 0xbfdbfe, emissive: 0x1d4ed8, emissiveIntensity: 0.15 });
      const capMat = retroMat({ color: 0x1d4ed8 });
      const labelMat = retroMat({ color: 0x2563eb });
      const stripeMat = retroMat({ color: 0xffffff });

      // Bottle base (near hand)
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.25, 8), plasticMat);
      base.rotation.x = Math.PI / 2;
      base.position.z = 0.22;
      group.add(base);

      // Middle blue label band
      const label = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 8), labelMat);
      label.rotation.x = Math.PI / 2;
      label.position.z = 0.56;
      group.add(label);

      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.1, 8), stripeMat);
      stripe.rotation.x = Math.PI / 2;
      stripe.position.z = 0.56;
      group.add(stripe);

      // Upper bottle & tapered neck
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.38, 8), plasticMat);
      upper.rotation.x = Math.PI / 2;
      upper.position.z = 0.96;
      group.add(upper);

      // Blue bottle cap at the tip
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 8), capMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.z = 1.22;
      group.add(cap);

      return group;
    },
  },
  {
    id: 'kinetic_rapier',
    name: 'Pizza Crust',
    subtitle: 'Crispy & Fast',
    unlockText: 'Reach Wave 2 or 1,000 Score',
    checkUnlock: (prog) => prog.bestWave >= 2 || prog.bestScore >= 1000,
    stats: {
      damageMult: 0.95,
      cooldown: 0.17,
      range: 4.15,
      knockbackBonus: -2,
      speedMult: 1.08,
    },
    slashColor: 0x38bdf8,
    buildMesh() {
      const group = new THREE.Group();

      // Giant Crispy Pizza Slice held by the crust!
      const crustMat = retroMat({ color: 0xd97706 });
      const cheeseMat = retroMat({ color: 0xfacc15, emissive: 0x854d0e, emissiveIntensity: 0.2 });
      const pepMat = retroMat({ color: 0xdc2626 });

      // Chunky golden-brown crust handle
      const crust = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.22), crustMat);
      crust.position.z = 0.22;
      group.add(crust);

      // Stepped cheesy triangle slice (built from 3 overlapping blocks for crisp retro pixels)
      const slice1 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.45), cheeseMat);
      slice1.position.z = 0.54;
      group.add(slice1);

      const slice2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.45), cheeseMat);
      slice2.position.z = 0.96;
      group.add(slice2);

      const slice3 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.4), cheeseMat);
      slice3.position.z = 1.34;
      group.add(slice3);

      // Pepperoni slices on top
      const pepGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.04, 6);
      const pep1 = new THREE.Mesh(pepGeo, pepMat);
      pep1.position.set(-0.1, 0.05, 0.55);
      const pep2 = new THREE.Mesh(pepGeo, pepMat);
      pep2.position.set(0.08, 0.05, 0.78);
      const pep3 = new THREE.Mesh(pepGeo, pepMat);
      pep3.position.set(-0.02, 0.05, 1.1);
      group.add(pep1, pep2, pep3);

      return group;
    },
  },
  {
    id: 'bumper_claymore',
    name: 'Cherry Coke Can',
    subtitle: 'Heavy Knockback',
    unlockText: 'Trigger 2 Bounce Backs',
    checkUnlock: (prog) => prog.totalBounces >= 2,
    stats: {
      damageMult: 1.35,
      cooldown: 0.34,
      range: 3.8,
      knockbackBonus: 11,
      speedMult: 0.96,
    },
    slashColor: 0xff4d3d,
    buildMesh() {
      const group = new THREE.Group();

      // Oversized Heavy Cherry Coke Can
      const cherryMat = retroMat({ color: 0x9f1239, emissive: 0x4c0519, emissiveIntensity: 0.3 });
      const stripeMat = retroMat({ color: 0xf43f5e });
      const silverMat = retroMat({ color: 0xd4d4d8 });
      const handleMat = retroMat({ color: 0x27272a });

      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 6), handleMat);
      grip.rotation.x = Math.PI / 2;
      grip.position.z = 0.08;
      group.add(grip);

      // Bottom silver rim
      const rimBot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.1, 8), silverMat);
      rimBot.rotation.x = Math.PI / 2;
      rimBot.position.z = 0.3;
      group.add(rimBot);

      // Cherry-red aluminum body
      const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.95, 8), cherryMat);
      canBody.rotation.x = Math.PI / 2;
      canBody.position.z = 0.82;
      group.add(canBody);

      // Bright cherry-pink & white stripe
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.24, 8), stripeMat);
      band.rotation.x = Math.PI / 2;
      band.position.z = 0.85;
      group.add(band);

      // Top silver rim
      const rimTop = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.1, 8), silverMat);
      rimTop.rotation.x = Math.PI / 2;
      rimTop.position.z = 1.34;
      group.add(rimTop);

      return group;
    },
  },
  {
    id: 'solaris_greatsword',
    name: 'Freedom Flagstaff',
    subtitle: 'Strongest Final Relic',
    unlockText: 'Trigger 5 Bounce Backs or Wave 6',
    checkUnlock: (prog) => prog.totalBounces >= 5 || prog.bestWave >= 6,
    stats: {
      damageMult: 2.0,
      cooldown: 0.2,
      range: 4.8,
      knockbackBonus: 14,
      speedMult: 1.15,
    },
    slashColor: 0xffb82e,
    buildMesh() {
      const group = new THREE.Group();

      // Freedom Flagstaff: long wooden/brass pole, golden finial, and red/white/blue flag
      const poleMat = retroMat({ color: 0xd99b26 });
      const goldMat = retroMat({ color: 0xffbd01, emissive: 0x92400e, emissiveIntensity: 0.5 });
      const redMat = retroMat({ color: 0xdc2626 });
      const whiteMat = retroMat({ color: 0xf8fafc });
      const blueMat = retroMat({ color: 0x1d4ed8 });

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 1.85, 6), poleMat);
      pole.rotation.x = Math.PI / 2;
      pole.position.z = 0.85;
      group.add(pole);

      // Golden spearhead / finial at the tip
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), goldMat);
      finial.position.z = 1.84;
      group.add(finial);

      // Flag banner fluttering off the side of the staff
      const flagBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.72), whiteMat);
      flagBase.position.set(0.32, 0, 1.32);
      group.add(flagBase);

      // Red stripes
      for (let i = 0; i < 3; i++) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.05, 0.12), redMat);
        stripe.position.set(0.32, 0, 1.04 + i * 0.26);
        group.add(stripe);
      }

      // Blue canton corner
      const canton = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.34), blueMat);
      canton.position.set(0.16, 0, 1.5);
      group.add(canton);

      return group;
    },
  },
];

export function getSwordById(id) {
  return SWORDS.find((s) => s.id === id) || SWORDS[0];
}
