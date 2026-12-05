import * as THREE from 'three';

// ------------------------------------------------------------
// retro.js — the little "make it look old" toolbox
// ------------------------------------------------------------
// The game used to look like a slick modern 3D brawler, but the vibe we
// actually wanted was "found this on a dusty console at a garage sale".
// Instead of sprinkling magic numbers everywhere, all the retro knobs live
// here so we can tweak the whole look from one place.

// The Harvest jam page palette (yellow / cream / rust / leaf green) plus a
// couple of dark tones so things actually read on screen. The UI in
// style.css uses these exact same hex values.
export const HARVEST = {
  mustard: 0xffbd01,
  cream: 0xffeb87,
  rust: 0xc15212,
  leaf: 0x6e9f16,
  leafDark: 0x3d5a0a,
  bark: 0x2a1a10,
  night: 0x1a1226,
  plum: 0x3b2440,
  berry: 0xd9413a,
  sky: 0x4a7fc1,
  bone: 0xf4ead2,
};

export const RETRO = {
  // How many "real" pixels tall the 3D scene is before we blow it up.
  // ~240 is roughly where a PS1 / late SNES game sat. Lower = chunkier.
  targetHeight: 240,
  // Colour levels per channel in the post shader. 6 levels * 3 channels
  // gives a 216-colour look, which is about what old hardware could do
  // and still keeps faces in the photo sprites recognisable.
  colorLevels: 6,
  // How tall (in texels) we squash sprite PNGs down to. Our sprites are
  // phone photos, so this is what turns them into "pixel art".
  spriteTexelHeight: 56,
};

/**
 * Drop-in replacement for MeshStandardMaterial.
 *
 * Old 3D games didn't have physically-based lighting, they had flat-shaded
 * polygons with simple diffuse light. Lambert + flatShading gets us that
 * faceted look for free. We purposely accept (and ignore) roughness /
 * metalness so we could find-and-replace the old materials without
 * rewriting every call site.
 */
export function retroMat(opts = {}) {
  const {
    color = 0xffffff,
    emissive = 0x000000,
    emissiveIntensity = 1,
    map = null,
    transparent = false,
    opacity = 1,
    side = THREE.FrontSide,
  } = opts;

  return new THREE.MeshLambertMaterial({
    color,
    emissive,
    emissiveIntensity,
    map,
    transparent,
    opacity,
    side,
    flatShading: true,
  });
}
