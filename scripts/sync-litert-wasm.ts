import { cpSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const sourceDir = resolve(process.cwd(), "node_modules/@litertjs/core/wasm");
const targetDir = resolve(process.cwd(), "public/wasm");

if (!existsSync(sourceDir)) {
  throw new Error(
    `LiteRT WASM directory not found at ${sourceDir}. Run "bun install" first.`
  );
}

mkdirSync(targetDir, { recursive: true });
cpSync(sourceDir, targetDir, { recursive: true, force: true });
console.log(`Synced LiteRT WASM assets to ${targetDir}`);
