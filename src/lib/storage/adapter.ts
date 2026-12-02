import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

export interface StoredFileResult {
  storageKey: string;
  sizeBytes: number;
}

export interface StorageAdapter {
  saveBuffer(buffer: Buffer, originalName: string): Promise<StoredFileResult>;
  readBuffer(storageKey: string): Promise<Buffer>;
  delete(storageKey: string): Promise<void>;
}

const UPLOADS_ROOT = path.join(process.cwd(), "uploads");

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
}

/**
 * Implementação local em disco (pasta ./uploads).
 * Para migração futura ao Supabase, basta criar SupabaseStorageAdapter implementando StorageAdapter.
 */
export class LocalDiskStorageAdapter implements StorageAdapter {
  async saveBuffer(buffer: Buffer, originalName: string): Promise<StoredFileResult> {
    await fs.mkdir(UPLOADS_ROOT, { recursive: true });
    const uniquePrefix = crypto.randomBytes(8).toString("hex");
    const safeName = sanitizeFileName(originalName || "documento.pdf");
    const storageKey = `${uniquePrefix}-${safeName}`;
    const fullPath = path.join(UPLOADS_ROOT, storageKey);
    await fs.writeFile(fullPath, buffer);
    return {
      storageKey,
      sizeBytes: buffer.byteLength,
    };
  }

  async readBuffer(storageKey: string): Promise<Buffer> {
    const safeKey = path.basename(storageKey);
    const fullPath = path.join(UPLOADS_ROOT, safeKey);
    return fs.readFile(fullPath);
  }

  async delete(storageKey: string): Promise<void> {
    const safeKey = path.basename(storageKey);
    const fullPath = path.join(UPLOADS_ROOT, safeKey);
    await fs.unlink(fullPath).catch(() => {});
  }
}

export const storageAdapter: StorageAdapter = new LocalDiskStorageAdapter();
