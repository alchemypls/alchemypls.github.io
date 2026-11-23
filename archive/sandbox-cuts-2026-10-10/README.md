# Sandbox cuts — 2026-10-10

Snapshots (renamed `.txt` so they aren't compiled) of the sandbox files **before** unused options were cut, kept so
nothing is lost (these files had never been committed to git). Not built or
shipped — reference only.

Cut from the live code:
- Moth styles: **origami** (paper luna moth: `MOTH_PAPERS`, faceted geometry,
  `drawOrigamiMoth` — see `fx_origamiMoth.ts`) and the debug **arrow**.
- Butterfly styles: **Panacea regina** (`drawButterfly` in `fx_butterfly.ts`)
  and debug **dots**.
- Fireworks: the **"wild"** generator (`generateWild` in
  `fireworks_fireworkSpec.ts`) and its extra shapes/centres/fill modes.
- Silk tension: the standalone **elastic / reel / swing / none** modes (mixed
  stays) and the **"cross"** knot rule (`silk_silkRope.ts`).
- Speed cap **"thrust"** mode (`physics_movement.ts`).
- Wake **stirring finished fireworks** (wobble + lean: `fx_wake.ts`
  disturbance, `fireworks_drawFirework.ts` reactions).
- The **2D paper star flame** fallback (`drawStarFlame` in `fx_starFlame.ts`).
