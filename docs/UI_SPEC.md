# WINTER-01 UI Specification

- **Palette Tokens (`src/styles/tokens.css`)**:
  - Void `#020712`, Panel `#06122E`, Panel-2 `#0A1B45`, Royal Glow `#0F3FA8`, Electric `#1F56E6`, Cyan `#39C5F5` / `#72DFFF`, Selection Olive `#C9BC4A` (`#5E5A1C`), Alert Red `#B01E1E`, Text `#CFE0FF`, Dim Text `#6F8BC4`.
- **Typography**: `Rajdhani` (headings), `IBM Plex Mono` (`tabular-nums` for IDs, coordinates, logs, metrics), `Plus Jakarta Sans` (body prose).
- **Layout Zones**:
  1. `SystemBar` (`56px`): Applications switcher, `SRC` / `MT` / `PARAM` cells, display/operator/uplink cells, `TELEMETRY > ACTIVE` toggle.
  2. `PortalBar` (`34px`): Active module breadcrumb, quick pose controls, mesh provenance badge.
  3. `Main Row`: `LeftToolRail` staircase tiles (`SELECT`, `ISOLATE`, `VIEW`, `MEASURE`, `EXPLODE`, `RESET CAM`, `LOCK`, `GRID`, `DATA LOG`, `INPUT`, `E-STOP`), collapsible `ModulePanelHost`, unobstructed `WinterArmViewport`, `RightModeTabs` (`X-RAY`, `EXTERIOR`, `REALISTIC`, `INTERNAL`, `WIREFRAME`), and `SubjectAnalysisDock`.
  4. `BottomMonitor`: Collapsible/resizable dual-pane Component Registry & `ADMIN.LOG` table with search, severity filters, and CSV/JSON export.
  5. `BottomBar` (`56px`): `ALL PROGRAMS` olive drawer, telemetry/autoscroll toggles, socket tabs, terminal ID footer.
