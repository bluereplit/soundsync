import path from "path";
import fs from "fs/promises";
import { existsSync, mkdirSync } from "fs";

/**
 * Directory where uploaded / locally-stored sound files live.
 * Override with SOUND_DATA_DIR. Defaults to <cwd>/data/sounds.
 */
export const SOUND_DATA_DIR = path.resolve(
  process.env.SOUND_DATA_DIR ?? path.join(process.cwd(), "data", "sounds"),
);

export function ensureSoundDir(): void {
  if (!existsSync(SOUND_DATA_DIR)) {
    mkdirSync(SOUND_DATA_DIR, { recursive: true });
  }
}

export function soundFilePath(relativePath: string): string {
  // Normalize and prevent directory traversal.
  const resolved = path.resolve(SOUND_DATA_DIR, relativePath);
  if (!resolved.startsWith(SOUND_DATA_DIR + path.sep) && resolved !== SOUND_DATA_DIR) {
    throw new Error("Invalid sound file path");
  }
  return resolved;
}

export async function fileExists(absPath: string): Promise<boolean> {
  try {
    await fs.access(absPath);
    return true;
  } catch {
    return false;
  }
}

export const AUDIO_MIME: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".opus": "audio/ogg",
  ".wav": "audio/wav",
  ".flac": "audio/flac",
  ".webm": "audio/webm",
};

export function mimeForExt(ext: string): string {
  return AUDIO_MIME[ext.toLowerCase()] ?? "application/octet-stream";
}
