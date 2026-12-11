# WS-001 Left Arm Model & Feasibility Specification

## Reference Inventory & Visual Analysis
All 6 uploaded `references/arm/*` images were inspected:
1. `Winter_Soldier_Arm_Concept_Arm_26c8e38a.jpeg`: Lateral, anterior, and posterior views confirming rounded deltoid dome with centered crimson 5-pointed star, horizontal upper-arm plate bands, dark elbow crease, 6 diagonal overlapping forearm plates, and articulated metallic dorsal hand/fingers.
2. `CATWS_Winter_Soldier_concept_art_12_8d423e45.jpeg`: Brushed silver finish, sharp dark seam lines, flush red shoulder star, oblique forearm wrap.
3. `WZcDhf1Mhtm..._2d37f17b.jpg`: Full-arm mannequin shot confirming left-arm handedness, crimson-tinted seam crevices, circular wrist cuff, and segmented ribbed metallic fingers.
4. `bom4didq3ft61_ace32ed1.jpg`: Physical set prop worn on Sebastian Stan's left arm verifying true shoulder-to-elbow (~0.30 m), elbow-to-wrist (~0.26 m), and hand (~0.19 m) proportions.
5. `gbrgftyhnrl31_4b3eafc2.png`: Close-up brushed titanium plate bevels and deep crimson beveled shoulder star.
6. `Marvel_Duel_Card_0267_90a12513.webp`: Bench view of detached left arm confirming horizontal orientation, dorsal hand plate, and internal actuator/cable routing ports.

## Component Feasibility & Pivot Plan

| Component | Source File (Hypothesis) | Status / Action | Reason | Joint-Pivot Plan |
| :--- | :--- | :--- | :--- | :--- |
| Upper Arm | `models/upper-arm-7.stl` | **PENDING STL / ARTICULATED BASELINE** | `.stl` binary not yet in `models/`; sculpted horizontal segmented shell active with live STL slot injector | `WS001-SHOULDER-ROLL-PIVOT` (`X`) |
| Shoulder Cap | `models/upper-arm-7.stl` | **SPLIT / BASELINE** | Needs separation from bicep if fused in STL; hosts star surface | `WS001-SHOULDER-PITCH-PIVOT` (`Z`) |
| Red Star | Procedural Extrusion | **PROCEDURAL** | Extruded 1.5 mm beveled 5-pointed star seated flush on lateral `+Z` deltoid dome | Child of `WS001-SHOULDER-GROUP` |
| Elbow | Procedural + Seam Cover | **PROCEDURAL** | STLs rarely articulate elbow hinge; gunmetal rotary drum + olecranon guard hides gap | `WS001-ELBOW-PIVOT` (`Z`, `-1.95..0.08 rad`) |
| Forearm | `models/lower-arm-7.stl` | **PENDING STL / ARTICULATED BASELINE** | Tapered oblique shingled plates (`0.26 m`) | Child of `WS001-ELBOW-PIVOT` |
| Wrist | Procedural Gimbal Collar | **PROCEDURAL** | Manifest confirms no dedicated wrist STL; 2-DOF bearing ring bridges forearm to palm | `WS001-WRIST-ROTATE-PIVOT` (`X`) -> `WS001-WRIST-FLEX-PIVOT` (`Y`) |
| Palm / Dorsal | `models/glove-top-detail.stl` | **PENDING STL / ARTICULATED BASELINE** | Sculpted left-hand palm + dorsal plate (`0.105 x 0.085 m`), no Iron Man ring | Child of `WS001-WRIST-FLEX-PIVOT` |
| Thumb | `models/fingers-fixed.stl` | **SPLIT / ARTICULATED BASELINE** | Left-hand radial `+Y` thumb requires 3-axis chain | `thumbCmc` -> `thumbMcp` -> `thumbIp` |
| Index / Middle / Ring / Little | `models/fingers-fixed.stl` | **SPLIT / ARTICULATED BASELINE** | Each digit split into 3 phalanges with knuckle hinge cylinders | `Mcp` -> `Pip` -> `Dip` (`Y` curl toward `-Z` palm) |

## Procedural Parts & Rationale
- **Dual-Layer Recessed Gunmetal Sub-Chassis (`WS001-*-SUBCHASSIS`)**: Inset dark anodized gunmetal structural core underlying the shoulder, upper arm, elbow flex crease, forearm, palm, and phalanx cores so real stepped armor gaps cast shadows and expose dark recessed channels.
- **Stepped Anatomical Armor Shingles**: Parametric closed-shell deltoid tiers (with clavicle collar flare and axillary notch), 4 horizontal bicep/tricep shingles, pointed olecranon elbow cap, and 6 sweeping oblique diagonal forearm chevron plates.
- **Curved Red Five-Pointed Star & Frame Plate**: Curvature-conformed beveled `ExtrudeGeometry` star seated flush inside a chamfered lateral deltoid armor panel cut.
- **Gauntlet Hardware & Banded Digits**: Faceted dorsal hand armor shield with 4 corner hex-rivet fasteners, 4 raised trapezoidal MCP knuckle guards, thumb saddle plate, and dual-banded brushed silver dorsal shells over dark gunmetal roller knuckles (`MCP`/`PIP`/`DIP`).
- **Internal Endoskeleton (`WS001-INT-*`)**: Humeral titanium rods, forearm hydraulic piston, internal tendon `TubeGeometry` conduit, wrist gimbal torus, and finger micro-rods. Required exclusively for `X-Ray` and `Internal` visualization modes (hidden in `Exterior` and `Realistic`).

