/**
 * Copy MediaPipe WASM runtime and face_landmarker model to public/ for bundling.
 * Runs as prebuild step.
 *
 * Also patches the WASM JS loaders so they can be loaded as ES modules
 * in Chrome extension content scripts (isolated world).
 */
import { cpSync, mkdirSync, existsSync, readFileSync, writeFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

const wasmSrc = resolve(root, "node_modules/@mediapipe/tasks-vision/wasm");
const wasmDest = resolve(root, "public/wasm");
const modelDest = resolve(root, "public/models");

// Copy WASM files
if (existsSync(wasmSrc)) {
  mkdirSync(wasmDest, { recursive: true });
  const files = [
    "vision_wasm_internal.js",
    "vision_wasm_internal.wasm",
    "vision_wasm_nosimd_internal.js",
    "vision_wasm_nosimd_internal.wasm",
  ];
  for (const file of files) {
    const src = resolve(wasmSrc, file);
    const dest = resolve(wasmDest, file);
    if (existsSync(src)) {
      cpSync(src, dest);
      console.log(`  ✓ Copied ${file}`);
    }
  }

  // Patch JS loaders for classic script injection via chrome.scripting.executeScript.
  //
  // When injected as a classic (non-module) script into the content script's
  // isolated world, `var ModuleFactory` becomes a global variable on `self`.
  // No self.ModuleFactory patch is needed (var at top-level IS global in classic scripts).
  //
  // However, we do still need the custom_dbg fix because even in non-strict mode,
  // V8's block-scoped function declarations inside `if` have quirky hoisting
  // behavior. Defining it upfront avoids any edge cases.
  const jsFiles = ["vision_wasm_internal.js", "vision_wasm_nosimd_internal.js"];
  for (const file of jsFiles) {
    const dest = resolve(wasmDest, file);
    if (existsSync(dest)) {
      let content = readFileSync(dest, "utf8");
      let patched = false;

      // Prepend custom_dbg declaration as a safety measure
      if (!content.startsWith("var custom_dbg")) {
        content =
          "var custom_dbg = function() { console.warn.apply(console, arguments); };\n" +
          content;
        patched = true;
      }

      if (patched) {
        writeFileSync(dest, content, "utf8");
        console.log(`  ✓ Patched ${file}`);
      }
    }
  }
} else {
  console.warn("  ⚠ MediaPipe WASM source not found. Run pnpm install first.");
}

// Ensure models dir exists
mkdirSync(modelDest, { recursive: true });
const modelFile = resolve(modelDest, "face_landmarker.task");
if (!existsSync(modelFile)) {
  console.log("  ⚠ face_landmarker.task not found in public/models/");
  console.log("    Download: curl -L -o public/models/face_landmarker.task https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task");
} else {
  console.log("  ✓ face_landmarker.task present");
}

console.log("WASM copy complete.");
