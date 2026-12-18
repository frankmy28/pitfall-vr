// Entry point: renderer, WebXR session, camera rig and the frame loop.
//
// The camera sits inside a "rig" group. The game moves the rig along the line; in VR the
// headset pose is applied on top of the rig by three.js ('local-floor' reference space), so
// physical head movement still works but the player's game position is the rig's.

import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { AudioEngine } from './audio';
import { CONFIG, runtimeSettings } from './config';
import { Game } from './game';
import { Hud } from './hud';
import { InputManager } from './input';
import { COLORS } from './palette';
import { shadowMaterial, updateSharedUniforms, vignetteMaterial } from './materials';
import { shadowScale } from './physics';
import { LEVEL, World, surfaceHeight, toZ } from './world';

const renderer = new THREE.WebGLRenderer({ antialias: CONFIG.visual.antialias });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);

const audio = new AudioEngine();
const vrButton = VRButton.createButton(renderer);
// Unlock audio inside the click gesture; the 'sessionstart' event fires too late for autoplay rules.
vrButton.addEventListener('click', () => audio.unlock());
document.body.appendChild(vrButton);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, window.innerWidth / window.innerHeight, 0.05, 200);
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);

function setDesktopCamera(): void {
  camera.position.set(0, CONFIG.camera.desktopHeight, 0);
  camera.rotation.set(THREE.MathUtils.degToRad(CONFIG.camera.desktopPitchDeg), 0, 0);
}
setDesktopCamera();
renderer.xr.addEventListener('sessionend', setDesktopCamera);

const world = new World(LEVEL, scene);
const game = new Game(world, audio);
const input = new InputManager(renderer.xr, () => audio.unlock());

// Player shadow: the most important depth cue. Shrinks and thins out with jump height.
const playerShadowMat = shadowMaterial(COLORS.shadow);
const playerShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), playerShadowMat);
playerShadow.rotation.x = -Math.PI / 2;
scene.add(playerShadow);

// HUD hangs ahead of the player, attached to the rig (moves with the player, not with the head).
const hud = new Hud(2.0);
hud.object.position.set(0, 2.3, -3);
hud.object.rotation.x = -0.15;
rig.add(hud.object);

// Comfort vignette, head-locked.
const VIGNETTE_DISTANCE = 0.3;
const vignetteMat = vignetteMaterial(VIGNETTE_DISTANCE);
const vignette = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), vignetteMat);
vignette.position.z = -VIGNETTE_DISTANCE;
vignette.renderOrder = 20;
vignette.frustumCulled = false;
camera.add(vignette);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const cameraWorld = new THREE.Vector3();
let lastTime = -1;

renderer.setAnimationLoop((timeMs: number) => {
  const now = timeMs / 1000;
  // Clamp dt so a stalled frame (tab switch, headset taken off) does not tunnel through hazards.
  const dt = lastTime < 0 ? 0 : Math.min(0.05, now - lastTime);
  lastTime = now;

  const frame = input.poll();
  if (frame.toggleScanlines) runtimeSettings.scanlines = !runtimeSettings.scanlines;
  if (frame.toggleVignette) runtimeSettings.vignette = !runtimeSettings.vignette;
  if (frame.volumeDelta !== 0) audio.changeVolume(frame.volumeDelta);
  updateSharedUniforms();

  game.update(dt, frame);
  const p = game.player;
  const presenting = renderer.xr.isPresenting;

  // Move the rig along the line. Feet height drives it; in VR the tracked head adds real height.
  rig.position.set(0, p.y + (presenting ? CONFIG.camera.vrHeightOffset : 0), toZ(p.x));

  camera.getWorldPosition(cameraWorld);
  world.update(game.time, cameraWorld);

  // Shadow beneath the head (VR) or slightly ahead of the feet (desktop, so it is visible).
  const shadowX = presenting ? -cameraWorld.z : p.x + CONFIG.visual.desktopShadowForward;
  const ground = surfaceHeight(LEVEL, shadowX);
  const height = Math.max(0, p.y - ground);
  const s = shadowScale(height, CONFIG.player.jumpHeight * 2, 0.4);
  playerShadow.position.set(presenting ? cameraWorld.x : 0, ground + 0.015, toZ(shadowX));
  playerShadow.scale.setScalar(s);
  playerShadowMat.uniforms.uOpacity.value = 0.55 + 0.45 * s;
  playerShadow.visible = p.mode !== 'falling';

  const speed = Math.min(1, Math.hypot(p.vx, p.mode === 'vine' ? p.vy : 0) / CONFIG.player.maxSpeed);
  vignetteMat.uniforms.uStrength.value = runtimeSettings.vignette ? speed * CONFIG.comfort.vignetteStrength : 0;

  hud.setLines(game.hudLines());
  renderer.render(scene, camera);
});

// Dev-only handle for inspecting state from the browser console; stripped from production builds.
if (import.meta.env.DEV) {
  (window as unknown as { __game: Game }).__game = game;
}
