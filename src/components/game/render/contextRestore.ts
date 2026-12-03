"use client";

import { useEffect, useState } from "react";
import { useThree } from "@react-three/fiber";

/**
 * How many times the sky canvas's WebGL context has come back after a loss
 * (a GPU reset, a driver update, an integrated GPU under pressure). Three.js
 * re-uploads textures that hold their data, but a render target comes back
 * empty, so every layer that bakes into one puts this in its bake's deps and
 * bakes again. (Three.js calls preventDefault on the loss itself, so the
 * browser does restore it.)
 */
export function useContextRestores(): number {
  const gl = useThree((s) => s.gl);
  const [n, setN] = useState(0);
  useEffect(() => {
    const canvas = gl.domElement;
    const restored = () => setN((k) => k + 1);
    canvas.addEventListener("webglcontextrestored", restored);
    return () => canvas.removeEventListener("webglcontextrestored", restored);
  }, [gl]);
  return n;
}

/**
 * The same for a canvas with its own raw WebGL context (the game's flame
 * layer): lets the browser restore it, drops the helper while it's gone, and
 * builds it again once it's back. Returns the cleanup.
 */
export function rebuildOnContextLoss(canvas: HTMLCanvasElement, lost: () => void, restored: () => void): () => void {
  const onLost = (e: Event) => { e.preventDefault(); lost(); };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", restored);
  return () => {
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", restored);
  };
}
