import type { WebGLRenderer } from "three";

/** Shared handle so UI WebXR session can attach to the R3F renderer. */
let renderer: WebGLRenderer | null = null;

export function registerXRRenderer(gl: WebGLRenderer | null) {
  renderer = gl;
}

export function getXRRenderer() {
  return renderer;
}
