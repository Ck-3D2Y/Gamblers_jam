import * as THREE from 'three';
import { RETRO } from './retro.js';

// ------------------------------------------------------------
// sprites.js — swapping our placeholder shapes for real art
// ------------------------------------------------------------
// The idea: every character starts out as a little box-person built from
// Three.js primitives, so the game is playable even with zero art. If a
// matching PNG is listed in assets/manifest.json we load it, hide the
// boxes, and show the picture instead. That let us work on gameplay and
// art at the same time without breaking each other's stuff.
//
// Retro pass: our sprites are photos, which looked really out of place
// next to the chunky pixel look. So now every image gets squished down to
// a tiny resolution and colour-crushed on load (see pixelateImage below).
// The original files on disk aren't touched.

const loader = new THREE.TextureLoader();
let manifestFiles = null;

// We only fetch the manifest once and cache it. `no-store` is there so
// adding a new PNG during dev shows up on refresh without fighting the cache.
async function loadManifest() {
  if (manifestFiles !== null) return manifestFiles;
  try {
    const res = await fetch('assets/manifest.json', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      manifestFiles = new Set(Array.isArray(data.sprites) ? data.sprites : []);
    } else {
      manifestFiles = new Set();
    }
  } catch {
    manifestFiles = new Set();
  }
  return manifestFiles;
}

/**
 * Turns any image into a low-res, low-colour "pixel art" texture.
 *
 * How it works: draw the image onto a tiny canvas (browser does the
 * downscaling for us), then snap every pixel's RGB to a few levels and
 * make alpha either fully on or fully off. Old consoles didn't do
 * semi-transparent edges, so the hard alpha matters a lot for the look.
 */
function pixelateImage(img, texelHeight = RETRO.spriteTexelHeight) {
  const aspect = img.width / Math.max(1, img.height);
  const h = Math.max(8, Math.round(texelHeight));
  const w = Math.max(4, Math.round(h * aspect));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true; // smooth on the way DOWN so faces don't turn into noise
  ctx.drawImage(img, 0, 0, w, h);

  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  const levels = 5; // fewer levels than the 3D scene so sprites read as "drawn"
  const step = 255 / (levels - 1);
  for (let i = 0; i < px.length; i += 4) {
    px[i] = Math.round(px[i] / step) * step;
    px[i + 1] = Math.round(px[i + 1] / step) * step;
    px[i + 2] = Math.round(px[i + 2] / step) * step;
    px[i + 3] = px[i + 3] > 128 ? 255 : 0;
  }
  ctx.putImageData(data, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  // Nearest on both filters + no mipmaps = big crunchy square pixels
  // instead of a blurry upscale.
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return { tex, aspect };
}

/**
 * If `<filename>` is listed in `assets/manifest.json`, loads `assets/<filename>`
 * as a crisp floating PNG billboard sprite inside `containerGroup` and hides `fallbackGroup`.
 */
export async function attachCustomPngIfPresent(filename, containerGroup, targetHeight, fallbackGroup, yOffset = 0) {
  const files = await loadManifest();
  if (!files.has(filename)) return null;

  return new Promise((resolve) => {
    loader.load(
      `assets/${filename}`,
      (rawTex) => {
        // Bigger things (bosses) get a few more texels so they don't look
        // like a smudge, but everything stays chunky.
        const texels = RETRO.spriteTexelHeight * Math.min(1.6, Math.max(0.8, targetHeight / 2.2));
        const { tex, aspect } = pixelateImage(rawTex.image, texels);
        rawTex.dispose();
        const w = targetHeight * aspect;

        // Sprites always face the camera, which is exactly how Doom-era
        // games did characters in 3D. Happy accident that it fits the theme.
        const mat = new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.5,
        });
        const sprite = new THREE.Sprite(mat);
        sprite.scale.set(w, targetHeight, 1);
        sprite.position.y = targetHeight * 0.5 + yOffset;

        if (fallbackGroup) fallbackGroup.visible = false;
        containerGroup.add(sprite);
        resolve(sprite);
      },
      undefined,
      () => resolve(null) // missing/broken file? just keep the box model, no crash
    );
  });
}

/**
 * Loads a custom sword PNG as a 3D double-sided plane attached to the player's hand.
 */
export async function attachCustomSwordPngIfPresent(filename, weaponPivot, length = 1.65, fallbackMesh) {
  const files = await loadManifest();
  if (!files.has(filename)) return null;

  return new Promise((resolve) => {
    loader.load(
      `assets/${filename}`,
      (rawTex) => {
        // Swords are small on screen, so they get even fewer texels.
        const { tex, aspect } = pixelateImage(rawTex.image, 32);
        rawTex.dispose();
        // A flat plane (not a billboard) so the sword actually rotates
        // with the swing animation instead of always facing the camera.
        const geo = new THREE.PlaneGeometry(length * aspect, length);
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.5,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = Math.PI / 2;
        mesh.position.z = length * 0.52;

        if (fallbackMesh) fallbackMesh.visible = false;
        weaponPivot.add(mesh);
        resolve(mesh);
      },
      undefined,
      () => resolve(null)
    );
  });
}
