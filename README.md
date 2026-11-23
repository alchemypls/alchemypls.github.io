# Star-Survey Portfolio

A software engineer's portfolio you can fly: steer a luna moth under the real night sky, tie its stars with silk for fireworks, and read the work in quiet AR readouts over it.

## The concept

- **The site** is the portfolio: about, work, skills, projects and open source, each one or two moves from anywhere. Nothing about the work is locked behind the game.
- **The game** is the dessert: fly the moth through the real autumn sky (HYG catalogue stars, real constellations), tie their stars with the butterfly's silk, and the last knot of a constellation sets off fireworks.
- **C.O-R.I** (Cosmic Operations – Research and Information) is the butterfly, and the guide on the site and in the game.

The rule that holds it together: if it gives off its own light, it's the real sky; everything else is an overlay projected over it.

## Getting started

```bash
npm install
npm run dev      # dev server
npm run build    # static export to out/
npm run lint
```

Dev-only playgrounds (404 in production): `/sandbox` (silk physics) and `/sandbox/nebula` (sky viewer, `?ra=&dec=&fov=&hide=`).

## Stack

Next.js 16 (App Router, static export to GitHub Pages) · React 19 · React Three Fiber for the sky · Zustand · Tailwind CSS v4 · Framer Motion · TypeScript.

## Where things are

- Code layout, the sky layers and the data pipeline: [CLAUDE.md](CLAUDE.md).
- The design (the UI rework in progress) comes from a separate design workspace; build notes go back through `.alchemy/star-survey/`.
- Retired code, kept for reference: `archive/`.
