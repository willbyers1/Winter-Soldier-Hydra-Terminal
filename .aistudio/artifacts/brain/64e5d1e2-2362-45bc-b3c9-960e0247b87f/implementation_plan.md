# Winter Soldier Cybernetic Arm — GLB Asset Migration & Articulation Plan

Replace the procedural 3D arm exterior meshes with the real multi-part GLB model (`winter-soldier-arm.glb`) loaded via Three.js `GLTFLoader`, normalized horizontally in meters with automatic bounding-box joint pivots, a curved shader-etched Red HYDRA Star emblem on the shoulder, fitted internal robotics, and full support across all five diagnostic render modes.

## User Review & Critical Decisions

> [!IMPORTANT]
> Confirmed design choices from clarification plus an automatic handling strategy for the 15 finger phalanx nodes discovered inside the GLB asset.

- **Confirmed Decision 1 — Orientation & Scale**: Normalize the millimeter-scale GLB model (`0.001x`) and rotate/center it horizontally along the longitudinal shoulder-to-hand axis (`+X` shoulder to `-X` fingertips, dorsal surface toward the camera).
- **Confirmed Decision 2 — Red HYDRA Star Emblem**: Project a crisp, curved five-pointed crimson star decal directly onto the outer deltoid surface of `UpperArm` via a PBR material `onBeforeCompile` GLSL shader hook so it conforms cleanly to the real mesh curvature with studio lighting and zero extra floating geometry.
- **Confirmed Decision 3 — Internal Structure Mode**: Fit the articulated internal robotic endoskeleton (shoulder planetary drive, upper-arm hydraulic pistons, rotary elbow gear, forearm tendon conduits, wrist gimbal, palm rails, and digit linkages) directly inside the aligned GLB node bounding boxes beneath a translucent ghost shell.
- **GLB Node Mapping Note**: Inspection of `winter-soldier-arm.glb` shows 18 nodes: `UpperArm`, `LowerArm`, `GloveDetail`, and 15 articulated finger segment meshes (`Finger_0` through `Finger_14`, representing thumb proximal/distal plus 3–4 segments per remaining digit) using two PBR materials (`BrushedTitanium` and `TacticalGlove`). The loader will automatically detect and cluster `Finger_0`..`Finger_14` by lateral position and longitudinal depth into the 5 digit chains (and also handle 5-node `Finger_0`..`Finger_4` layouts if a different GLB is injected).

---

## 1. Overview & Core Concept

- **What It Does**: Streams the local binary GLB assembly into the 3D viewport, computes anatomical shoulder, elbow, wrist, and multi-phalanx digit pivots directly from mesh bounding boxes and seam overlaps, and drives real-time kinematic articulation from the existing telemetry simulation engine, pose presets, and manual joint sliders.
- **Target Audience / Persona**: Engineers and operators inspecting the Winter Soldier cybernetic prosthetic arm across exterior finish, anatomical proportions, X-ray transparency, internal robotics, and CAD wireframe views.
- **Key Value**: Replaces synthetic shell approximations with the exact 18-mesh sculpted GLB assembly while keeping 20-DOF pose articulation, component selection, explode separation, camera presets, and all five diagnostic render modes fully operational.

---

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. On scene mount, the viewport loads `winter-soldier-arm.glb` via `GLTFLoader` with an unobtrusive loading indicator in the viewport HUD if needed, normalizes all 18 meshes horizontally in meters, and displays the arm centered in `Exterior` brushed titanium finish with the crimson star decal on the outer deltoid.
  2. Clicking any POSE button (`RELAX`, `OPEN`, `CLOSE`, `FIST`, `POINT`, `THUMBS UP`) or dragging joint sliders smoothly rotates `UpperArm`, `LowerArm`, `GloveDetail`, and all 5 clustered finger chains around their computed `Box3` pivots.
  3. Switching right-side mode tabs (`EXTERIOR`, `REALISTIC`, `X-RAY`, `INTERNAL`, `WIREFRAME`) dynamically swaps materials and overlays across every GLB mesh, while `Explode Separation` translates the major assemblies apart along the arm axis and clicking meshes inspects/isolates individual components.
- **Visual Identity & Theme**:
  - Preserves the existing Stark-inspired dark-navy diagnostic HUD (`#020712` / `#06122E` panels, `#39C5F5` cyan telemetry accents, `#C9BC4A` active amber/gold highlights) without altering the layout.
  - Preserves the GLB's `BrushedTitanium` metallic sheen and matte `TacticalGlove` finish in `Exterior`, enhances anisotropic metallic contrast with subtle studio micro-brushing in `Realistic`, applies additive Fresnel blue/gold/crimson glow plus crease edges in `X-Ray`, reveals the fitted robotic endoskeleton inside translucent GLB hulls in `Internal`, and renders crisp CAD silhouette/seam edges in `Wireframe`.
- **Interactive Feedback & Motion**:
  - Smooth exponential damping (`THREE.MathUtils.damp`) on explode separation, camera preset transitions, and kinematic joint targets.
  - Graceful fallback UI with retry action if GLB fetching/parsing fails, and proper GPU resource disposal on unmount or reload.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Hierarchical Pivot Reparenting of GLB Nodes**
  - *Chosen Approach*: After normalizing all GLB mesh geometries into the common meter-scale arm frame, derive seam-based pivots (`shoulderPivot`, `elbowPivot`, `wristPivot`, and per-finger MCP/PIP/DIP pivots) from `Box3` bounds, and offset each mesh geometry relative to its parent joint pivot inside a nested `THREE.Group` rig.
  - *Why*: Translating vertex buffers into joint-local coordinates guarantees zero pivot offset drift during elbow flexion, wrist pronation/flexion, finger curling, and exploded-view separation.
  - *Alternatives Considered*: Rotating GLB nodes around world origin `[0, 0, 0]` would tear limbs apart whenever a joint rotates.

- **Decision 2 — Shader-Injected Curved Star Decal (`onBeforeCompile`)**
  - *Chosen Approach*: Inject a 3D spherical/planar-projected five-pointed star signed distance field (SDF) into `UpperArm`'s PBR fragment shader (`onBeforeCompile`) anchored to the outer deltoid surface normal and bounding center.
  - *Why*: Matches the user's choice of a curved shader decal without intersecting triangles or adding artificial 3D meshes, while automatically receiving environment reflections, directional shadows, and mode-aware coloring (bright crimson star in `Exterior`/`Realistic`, glowing red highlight in `X-Ray`).
  - *Alternatives Considered*: UV texture decals require clean cylindrical UV unwrapping absent from raw triangulated CAD exports.

- **Decision 3 — Bounding-Box Fitted Internal Endoskeleton**
  - *Chosen Approach*: Keep the procedural internal robotic assemblies (`internalRobotics`) and calibrate/scale each segment's placement and span to match the real `Box3` bounds of `UpperArm`, `LowerArm`, `GloveDetail`, and the clustered digit chains inside the GLB.
  - *Why*: Provides dense mechanical detail (harmonic gears, hydraulic pistons, copper windings, tendon conduits, optical sensors) in `Internal Structure` and `X-Ray` modes even though the GLB file itself only stores exterior surface shells.
  - *Alternatives Considered*: Cutaway shader alone would reveal empty hollow space inside the surface-only GLB meshes.

---

## 4. Technical Architecture & Data Strategy

- **Architecture & Component Diagram**:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    GLB Asset & Kinematic Rig Pipeline                   │
│                                                                         │
│  [winter-soldier-arm.glb]                                               │
│         │  GLTFLoader (async load + cache + local upload override)      │
│         ▼                                                               │
│  [GLB Assembly Normalizer]                                              │
│   ├─ Measure raw millimeter Box3 across all 18 nodes                    │
│   ├─ Align shoulder→hand axis horizontally along X, scale 0.001x to m   │
│   ├─ Compute crease-aware smooth normals & fast CAD edge geometries     │
│   └─ Cluster Finger_0..Finger_14 (or 0..4) into 5 articulated digits    │
│         │                                                               │
│         ├──► [Hierarchical Joint Pivot Rig]                             │
│         │      Shoulder ─► UpperArm (+ Shader Red Star Decal)           │
│         │                    └─► Elbow ─► LowerArm                      │
│         │                                   └─► Wrist ─► GloveDetail    │
│         │                                                 └─► 5 Digits  │
│         │                                                               │
│         ├──► [Fitted Internal Robotics Overlay]                         │
│         │      Scaled/positioned inside aligned GLB node Box3 bounds    │
│         │                                                               │
│         └──► [5-Mode Material Router + Simulation Loop]                 │
│                Exterior | Realistic | X-Ray | Internal | Wireframe      │
│                Driven by 20-DOF simEngine angles, poses & click pick    │
└─────────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - Track GLB loading progress, error state, and measured node bounds in the central store so the viewport HUD and Mechanical inspector display live triangle counts and bounding dimensions from the loaded GLB.
  - Support local `.glb` upload override alongside the default `winter-soldier-arm.glb` asset while removing legacy procedural shell builder dependencies.
- **Interactive Component & State Mapping**:
  - **Component Selection & Isolation**: Clicking any GLB mesh maps node identity (`UpperArm` -> shoulder/upper-arm, `LowerArm` -> elbow/forearm, `GloveDetail` -> hand palm, `Finger_*` -> thumb/index/middle/ring/little) to `selectedComponent` and highlights/isolates matching nodes and callout tags.
  - **Pose & Joint Controls**: `applyPose` and `setJointTarget` continue driving `simEngine`, whose per-frame angles rotate the hierarchical GLB pivot groups (`shoulderPitch`, `shoulderRoll`, `elbowFlex`, `wristRotate`, `wristFlex`, and per-digit `MCP/PIP/DIP` or `CMC/MCP/IP` chains).
  - **Render Mode & Tactical Glove Controls**: `setRenderMode` switches every GLB node and the `UpperArm` star decal cleanly across `Exterior`, `Realistic`, `X-Ray`, `Internal`, and `Wireframe`; `tacticalGloveVisible` toggles visibility of the `GloveDetail` tactical overlay when inspecting bare metal or internal structure.
