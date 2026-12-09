"use client";

import { useEffect, useRef } from "react";
import { useOpening } from "./openingStore";

/**
 * The bumper (owner, 2026-12-09: the Alchemy mark's transition bumper,
 * replacing the transmitter's spinning parts): ported from the design
 * workspace's study (~/Desktop/code/alchemy/design/alchemy/bumper-study.html,
 * "Transition bumper"), in the site's palette (signal · gold · ember).
 *
 * A tesseract and a triangle charge with neon liquid and send three circles
 * to the triangle's corners; they drift back and merge into the inner orb,
 * the ring becomes an eye, it blinks, and it opens on the orb itself (the
 * real one, OrbStick, kept as it is): the eye's opening is the orb's clip
 * (`--orb-reveal` on <html>, read by OrbStick while the Opening runs).
 *
 * Its geometry is the study's 400-unit box, sized so the orb's ring (108
 * units there) is the transmitter's (the orb at 150%).
 */

/** The study's timings (s). The eye is open at REOPEN_END; the lids are gone by DONE. */
const REOPEN_START = 7.72;
const REOPEN_END = 8.46;
const DONE = 8.8;
const CORNER_R = 18;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const progress = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (v: number) => v * v * (3 - 2 * v);

const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
// Two projected cubes, each with a front and back face
const FACES = [[194, 218, 33], [206, 206, 33], [197, 215, 16], [203, 209, 16]] as const;
const VERTICES = FACES.flatMap(([x, y, s]) => CORNERS.map(([dx, dy]) => [x + dx * s, y + dy * s]));
const SQUARE = CORNERS.map(([x, y]) => [200 + x * 34, 212 + y * 34]);
const faceEdges = (f: number) => [0, 2, 1, 3].map((i) => [f * 4 + i, f * 4 + ((i + 1) % 4)]);
const connectors = (a: number, b: number) => [0, 2, 1, 3].map((i) => [a * 4 + i, b * 4 + i]);
const EDGES = [
  ...faceEdges(0), ...faceEdges(1), ...connectors(0, 1),
  ...connectors(0, 2), ...connectors(1, 3),
  ...faceEdges(2), ...faceEdges(3), ...connectors(2, 3),
];
const TRIANGLE = [[200, 52], [328, 274], [72, 274]] as const;
const lidCurve = (inset: number, lift: number) => `M52 200 C${52 + inset} ${200 - lift} ${348 - inset} ${200 - lift} 348 200`;

/** The orb's clip, from the eye's opening (0 shut … 1 open); past 1 it's off. */
function setReveal(v: number) {
  document.documentElement.style.setProperty("--orb-reveal", String(v));
}

export default function Bumper() {
  const svgRef = useRef<SVGSVGElement>(null);
  const setBumped = useOpening((s) => s.setBumped);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const $ = (id: string) => svg.querySelector<SVGElement>(`#bmp-${id}`)!;
    const NS = "http://www.w3.org/2000/svg";
    const lines = EDGES.map(([from, to]) => {
      const l = document.createElementNS(NS, "line");
      $("battery").append(l);
      return { from, to, l };
    });
    const lights = TRIANGLE.map(() => {
      const g = document.createElementNS(NS, "g");
      const ring = document.createElementNS(NS, "circle");
      ring.setAttribute("stroke", "var(--liquid-light)");
      g.append(ring);
      $("corners").append(g);
      return { g, ring };
    });
    const stroke = (id: string, f: number, len: number) => {
      const s = $(id).style;
      s.strokeDasharray = String(len);
      s.strokeDashoffset = String(len * (1 - f));
      s.visibility = f > 0 ? "visible" : "hidden";
    };
    const op = (id: string, v: number) => { $(id).style.opacity = String(v); };

    const render = (t: number) => {
      const chargedAt = 2.1, launchAt = 3.65, arriveAt = 4.15, returnAt = arriveAt + 1, mergeAt = 6.1;
      const charge = progress(t, 0.1, chargedAt);
      const launch = 1 - (1 - progress(t, launchAt, arriveAt)) ** 3;
      const drift = smooth(progress(t, returnAt, mergeAt));
      const flatten = smooth(progress(t, returnAt, 5.8));
      const merge = smooth(progress(t, mergeAt, 6.45));
      const spin = smooth(progress(t, chargedAt, launchAt));
      const points = VERTICES.map((p, i) => p.map((v, axis) => v + (SQUARE[i % 4][axis] - v) * flatten));
      lines.forEach(({ from, to, l }, i) => {
        const fill = clamp(charge * (lines.length / 2) - Math.floor(i / 2));
        l.style.visibility = fill > 0 ? "visible" : "hidden";
        const a = points[from], b = points[to];
        l.setAttribute("x1", String(a[0])); l.setAttribute("y1", String(a[1]));
        l.setAttribute("x2", String(a[0] + (b[0] - a[0]) * fill)); l.setAttribute("y2", String(a[1] + (b[1] - a[1]) * fill));
      });
      op("battery", 1 - flatten);
      op("square", flatten);
      $("erase").setAttribute("r", String(152 * drift));
      stroke("emitter", progress(charge, 0.35, 1), 256 + 2 * Math.hypot(128, 222));
      $("rotor").setAttribute("transform", `rotate(${360 * spin} 200 200)`);
      stroke("outer", spin, 2 * Math.PI * 148);
      lights.forEach(({ g, ring }, k) => {
        const [cx, cy] = TRIANGLE[k];
        const x = (200 + (cx - 200) * launch) * (1 - drift) + 200 * drift;
        const y = (212 + (cy - 212) * launch) * (1 - drift) + 200 * drift;
        g.setAttribute("transform", `translate(${x} ${y})`);
        ring.setAttribute("r", String(CORNER_R * smooth(progress(t, launchAt, launchAt + 0.16))));
        g.style.opacity = String(t > launchAt ? 1 - merge : 0);
      });
      $("inner").setAttribute("r", String(CORNER_R + (48 - CORNER_R) * merge));
      const eye = smooth(progress(t, 6.7, 7.2));
      const blink = smooth(progress(t, 7.3, 7.62));
      const lid = (197.33 - 79 * eye) * (1 - blink);
      op("outer", t <= 6.7 ? 1 : 0);
      $("orb").setAttribute("transform", `translate(200 200) scale(1 ${1 - 0.98 * blink}) translate(-200 -200)`);
      op("orb", merge * (1 - blink));
      // The eye opens on the orb: flat lids slide apart, the orb's clip with them
      const reopen = smooth(progress(t, REOPEN_START, REOPEN_END));
      const upperY = 200 - 110 * reopen, lowerY = 200 + 113 * reopen;
      $("upper").setAttribute("d", t < REOPEN_START ? lidCurve(72 * eye, lid) : `M52 ${upperY}H348`);
      $("lower").setAttribute("d", t < REOPEN_START ? lidCurve(72 * eye, -lid) : `M52 ${lowerY}H348`);
      const lids = t > 6.7 ? 1 - smooth(progress(t, REOPEN_END, 8.77)) : 0;
      op("upper", lids);
      op("lower", lids);
      setReveal(t < REOPEN_END ? reopen : 3);
      // The liquid's slow drift
      const mt = t, gt = t * 2;
      $("cloud").setAttribute("dx", String(5 * Math.sin(mt * 0.52)));
      $("cloud").setAttribute("dy", String(2.1 * mt));
      $("glitter").setAttribute("dx", String(7 * Math.sin(gt * 1.05)));
      $("glitter").setAttribute("dy", String(5.4 * gt + 2.2 * Math.sin(gt * 0.9)));
      $("fine").setAttribute("dx", String(31 + 8 * Math.sin(gt * 0.83 + 1.6)));
      $("fine").setAttribute("dy", String(17 + 4.2 * gt + 2.5 * Math.sin(gt * 0.8 + 1.2)));
      $("dust").setAttribute("dx", String(-23 + 6 * Math.sin(gt * 0.92 + 2.7)));
      $("dust").setAttribute("dy", String(41 + 3.5 * gt + 1.8 * Math.sin(gt * 0.73 + 2.1)));
    };

    // Its own clock: it moves only on frames it draws, at most a 30th of a second each, so a busy page
    // (the sky loading) slows it rather than skipping its steps
    let raf = 0, t = 0, last = -1;
    const tick = (now: number) => {
      if (last >= 0) t += Math.min(1 / 30, Math.max(0, (now - last) / 1000));
      last = now;
      render(Math.min(t, DONE));
      svg.style.opacity = "1";
      if (t < DONE) raf = requestAnimationFrame(tick);
      else setBumped();
    };
    setReveal(0);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      // Skipped (or done): the orb whole
      setReveal(3);
    };
  }, [setBumped]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[55] grid place-items-center">
      <svg
        ref={svgRef}
        viewBox="0 0 400 400"
        className="w-[378px] tablet:w-[467px] desktop:w-[556px] overflow-visible"
        style={{
          // Hidden until its first frame is drawn (the markup alone is its last pose)
          opacity: 0,
          // The site's palette, three tones: signal, gold, ember (owner)
          ["--liquid-body" as string]: "var(--color-signal)",
          ["--liquid-second" as string]: "var(--color-gold)",
          ["--liquid-third" as string]: "var(--color-ember)",
          ["--liquid-ink" as string]: "color-mix(in srgb, var(--liquid-body) 57%, white)",
          ["--liquid-light" as string]: "color-mix(in srgb, var(--liquid-body) 25%, white)",
        }}
      >
        <defs>
          <path id="bmp-frame" d="M166 178H234V246H166Z" />
          <path id="bmp-triangle" d="M200 52L328 274H72Z" />
          <filter id="bmp-liquid" filterUnits="userSpaceOnUse" x="0" y="0" width="400" height="400" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency=".012 .071" numOctaves={2} seed={12} result="noise" />
            <feOffset id="bmp-cloud" in="noise" dx="0" dy="0" result="flow" />
            <feTurbulence type="fractalNoise" baseFrequency=".018 .023" numOctaves={2} seed={43} result="swirlField" />
            <feDisplacementMap in="flow" in2="swirlField" scale={24} xChannelSelector="R" yChannelSelector="G" result="pearlescence" />
            <feGaussianBlur in="SourceAlpha" stdDeviation={1.6} result="softEdge" />
            <feFlood floodColor="var(--liquid-body)" floodOpacity={0.19} result="vaporColor" />
            <feComposite in="vaporColor" in2="softEdge" operator="in" result="vapor" />
            <feFlood floodColor="var(--liquid-ink)" floodOpacity={0.64} result="glassColor" />
            <feComposite in="glassColor" in2="SourceAlpha" operator="in" result="glass" />
            <feMorphology in="SourceAlpha" operator="erode" radius={0.7} result="bore" />
            <feFlood style={{ floodColor: "color-mix(in srgb, var(--liquid-body) 42%, #10141a)" }} result="fluidColor" />
            <feComposite in="fluidColor" in2="bore" operator="in" result="fluid" />
            <feColorMatrix in="pearlescence" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 2.2 0 0 -.85" result="clouds" />
            <feComposite in="clouds" in2="bore" operator="in" result="cloudFill" />
            <feFlood floodColor="var(--liquid-light)" floodOpacity={0.26} result="highlightColor" />
            <feComposite in="highlightColor" in2="cloudFill" operator="in" result="highlights" />
            <feColorMatrix in="pearlescence" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  3 0 0 0 -1.15" result="secondSwirl" />
            <feComposite in="secondSwirl" in2="bore" operator="in" result="secondMask" />
            <feFlood floodColor="var(--liquid-second)" floodOpacity={0.64} result="secondColor" />
            <feComposite in="secondColor" in2="secondMask" operator="in" result="secondRibbon" />
            <feColorMatrix in="pearlescence" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 3 0 -1.25" result="thirdSwirl" />
            <feComposite in="thirdSwirl" in2="bore" operator="in" result="thirdMask" />
            <feFlood floodColor="var(--liquid-third)" floodOpacity={0.6} result="thirdColor" />
            <feComposite in="thirdColor" in2="thirdMask" operator="in" result="thirdRibbon" />
            <feTurbulence type="fractalNoise" baseFrequency=".947 1.04" numOctaves={1} seed={29} result="fineGrain" />
            <feColorMatrix in="fineGrain" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 6.8 0 0 -4.56" result="flecks" />
            <feDisplacementMap in="flecks" in2="swirlField" scale={8} xChannelSelector="R" yChannelSelector="G" result="curvedFlecks" />
            <feOffset id="bmp-glitter" in="curvedFlecks" dx="0" dy="0" result="driftingFlecks" />
            <feComposite in="driftingFlecks" in2="bore" operator="in" result="glitterMask" />
            <feFlood style={{ floodColor: "color-mix(in srgb, var(--liquid-light) 72%, var(--liquid-body))" }} floodOpacity={0.51} result="glitterColor" />
            <feComposite in="glitterColor" in2="glitterMask" operator="in" result="glitter" />
            <feOffset id="bmp-fine" in="curvedFlecks" dx="31" dy="17" result="driftingFineFlecks" />
            <feComposite in="driftingFineFlecks" in2="bore" operator="in" result="fineMask" />
            <feFlood style={{ floodColor: "color-mix(in srgb, var(--liquid-ink) 78%, var(--liquid-body))" }} floodOpacity={0.46} result="fineColor" />
            <feComposite in="fineColor" in2="fineMask" operator="in" result="fineGlitter" />
            <feOffset id="bmp-dust" in="curvedFlecks" dx="-23" dy="41" result="driftingDust" />
            <feComposite in="driftingDust" in2="bore" operator="in" result="dustMask" />
            <feFlood style={{ floodColor: "color-mix(in srgb, var(--liquid-light) 62%, var(--liquid-body))" }} floodOpacity={0.32} result="dustColor" />
            <feComposite in="dustColor" in2="dustMask" operator="in" result="glitterDust" />
            <feMerge>
              {["vapor", "glass", "fluid", "secondRibbon", "thirdRibbon", "highlights", "glitter", "fineGlitter", "glitterDust"].map((n) => <feMergeNode key={n} in={n} />)}
            </feMerge>
          </filter>
          <mask id="bmp-converge" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="400">
            <rect width="400" height="400" fill="white" stroke="none" />
            <circle id="bmp-erase" cx="200" cy="200" r="0" fill="black" stroke="none" />
          </mask>
        </defs>
        <g fill="none" stroke="var(--liquid-ink)" strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round" filter="url(#bmp-liquid)">
          <path id="bmp-upper" vectorEffect="non-scaling-stroke" />
          <path id="bmp-lower" vectorEffect="non-scaling-stroke" />
          <circle id="bmp-outer" cx="200" cy="200" r="148" transform="rotate(-90 200 200)" />
          <g mask="url(#bmp-converge)">
            <g id="bmp-rotor">
              <use id="bmp-emitter" href="#bmp-triangle" stroke="var(--liquid-light)" />
            </g>
            <g id="bmp-battery" />
            <use id="bmp-square" href="#bmp-frame" stroke="var(--liquid-light)" />
          </g>
          <g id="bmp-corners" />
          <g id="bmp-orb" transform="rotate(-90 200 200)">
            <circle id="bmp-inner" cx="200" cy="200" r="48" fill="var(--liquid-body)" stroke="var(--liquid-light)" />
          </g>
        </g>
      </svg>
    </div>
  );
}
