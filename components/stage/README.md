# components/stage

Rendering modules for the underwater stage: dark water, light from above, marine snow, the bronze trident, and a filmic finish. Each module is self-contained. All of them share one set of water uniforms (by reference), so everything fades into the same water.

| Module | Gives you | Draws |
| --- | --- | --- |
| `water.ts` | `createWaterUniforms`, `WATER_GLSL`, `applyWaterFog`, `WaterBackdrop`, grade uniforms | backdrop: 1 full-screen triangle |
| `bronze.ts` | `loadTrident`, `Bronze`, `computeCavity`, `createUnderwaterEnvironment` | 1 (the trident) |
| `shafts.ts` | `LightShafts` | 1 (all shafts merged) |
| `snow.ts` | `MarineSnow` | 1 (points) |
| `post.ts` | `PostPipeline`, `displayToScene` | scene to an HDR target, 3–5 small bloom passes, 1 full-res composite |

## Scale

The defaults are tuned for a hero about **6 units tall, framed from 10–12 units**. This covers the water density (0.035), the snow cube (22) and speck sizes, and the shaft layout. `loadTrident` scales the trident to that height by default.

Further out, the water eats the light. At 35 units only 29% gets through, and the gold reads olive. If you need a bigger world, scale the density down by the same factor you scale distances up.

## Setup

```ts
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false });
renderer.outputColorSpace = THREE.SRGBColorSpace; // the composite encodes to sRGB
renderer.toneMapping = THREE.NoToneMapping;       // the composite owns tone mapping
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * renderScale); // ~0.65 on weak GPUs

const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 140); // the fog has hidden everything well before 140
camera.position.set(0, 0.5, 11);
camera.lookAt(0, 0.3, 0);

const water = createWaterUniforms();              // pass this same object to everything
const backdrop = new WaterBackdrop(water);        // instead of scene.background
scene.add(backdrop.mesh);
scene.add(new THREE.DirectionalLight("#bfe9f0", 2.5).translateY(10)); // sun from above (no shadows)

const env = createUnderwaterEnvironment(renderer); // one-off, tens of ms: do it behind the loader
const trident = await loadTrident({ water, envMap: env?.texture ?? null }); // 6 units tall, centred on the origin
scene.add(trident.mesh);

const shafts = new LightShafts({ water });
const snow = new MarineSnow({ water });
scene.add(shafts.mesh, snow.points);

const post = new PostPipeline(renderer);          // { forceLDR: true } to test the 8-bit path
```

## Each frame, in this order

1. Move the camera.
2. Update the modules: `shafts.update(t)` and `snow.update(t, camera)`, plus `snow.setStir(point, strength)` if the pointer is stirring. Stir is stateless, so ease its strength yourself.
3. Drive the story: `trident.bronze.setFillProgress(p)` and `trident.bronze.glow = 5` once healed.
4. Draw: `post.render(scene, camera)`. This replaces `renderer.render`.

## On resize, or when the adaptive render scale changes

```ts
renderer.setSize(w, h, false);
const buf = renderer.getDrawingBufferSize(new THREE.Vector2()); // pixels after the render scale
post.setSize(buf.x, buf.y);
snow.setSize(buf.y);
camera.aspect = w / h; camera.updateProjectionMatrix();
```

## Notes

- **Colours.** Water colours are scene-linear, i.e. what goes in before the tone curve. To author one by its on-screen hex, use `displayToScene("#020a10")`. Do this for darks only. Author gold and the shafts as a colour times an intensity.
- **Flute phase.** The trident's gold uses the film's pattern by default (`flutePhase: 0`). `TRIDENT_REFERENCE.valleyPhase` moves the lines into the modelled flute valleys. It is a uniform: `bronze.uniforms.uBzFlutePhase.value`.
- **Other materials.** To put any other lit material in the same water, call `applyWaterFog(material, water)`.
- **Clean-up.** Dispose everything you created: `post`, `backdrop`, `shafts`, `snow`, `trident.dispose()`, and `env?.dispose()`.
