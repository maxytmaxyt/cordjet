export interface BackupResult {
  archivePath: string;
  fileName: string;
  fileCount: number;
  encrypted: boolean;
  uncompressedBytes: number;
  compressedBytes: number;
  compressedFormatted: string;
  pruned: string[];
}

export function createBackup(options: { sources: string | string[]; baseDir?: string; outputDir?: string; prefix?: string; encryptKey?: string; retentionCount?: number }): BackupResult;
export function verifyBackup(backupPath: string, options?: { encryptKey?: string }): { ok: boolean; createdAt: string; fileCount: number; totalUncompressedBytes: number; corrupted: Array<{ path: string; expected: string; actual: string }>; files: Array<{ path: string; size: number; sha256: string }> };
export function restoreBackup(backupPath: string, options?: { targetDir?: string; overwrite?: boolean; encryptKey?: string }): { targetDir: string; restored: string[]; skipped: string[] };
export function listBackups(outputDir: string, options?: { prefix?: string }): Array<{ fileName: string; path: string; sizeBytes: number; sizeFormatted: string; createdAt: string; mtimeMs: number }>;
export function pruneBackups(outputDir: string, options?: { keepLast?: number; prefix?: string }): string[];

declare const backup: {
  createBackup: typeof createBackup;
  verifyBackup: typeof verifyBackup;
  restoreBackup: typeof restoreBackup;
  listBackups: typeof listBackups;
  pruneBackups: typeof pruneBackups;
};
export default backup;
