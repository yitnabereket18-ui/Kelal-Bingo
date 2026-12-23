import { idbGet, idbSet } from './indexedDb';

export interface SavedCartelaFile {
  id: string;
  name: string;
  mimeType: string;
  kind: 'image' | 'pdf';
  size: number;
  dataUrl: string;
  uploadedAt: string;
}

const STORAGE_KEY = 'hb_cartela_media_v1';
const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB per file
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|svg)$/i;
const PDF_EXT_RE = /\.pdf$/i;

export function detectCartelaMediaKind(file: { name: string; type: string }): 'image' | 'pdf' | null {
  const mime = (file.type || '').toLowerCase();
  const name = file.name || '';
  if (mime === 'application/pdf' || PDF_EXT_RE.test(name)) return 'pdf';
  if (mime.startsWith('image/') || IMAGE_EXT_RE.test(name)) return 'image';
  return null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read file contents.'));
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export async function loadSavedCartelaFiles(): Promise<SavedCartelaFile[]> {
  const res = await idbGet<SavedCartelaFile[]>(STORAGE_KEY);
  if (res.found && Array.isArray(res.value)) return res.value;
  return [];
}

export async function saveCartelaFile(
  file: File,
): Promise<{ ok: true; item: SavedCartelaFile; list: SavedCartelaFile[] } | { ok: false; error: string }> {
  const kind = detectCartelaMediaKind(file);
  if (!kind) {
    return {
      ok: false,
      error: 'Unsupported file type. Please choose a PNG, JPG, WebP, image, PDF, or JSON cartela file.',
    };
  }
  if (file.size > MAX_FILE_BYTES) {
    return {
      ok: false,
      error: `File "${file.name}" is too large (${formatFileSize(file.size)}). Max allowed is 15 MB.`,
    };
  }

  try {
    const dataUrl = await readFileAsDataUrl(file);
    const mimeType =
      file.type ||
      (kind === 'pdf'
        ? 'application/pdf'
        : file.name.toLowerCase().endsWith('.png')
          ? 'image/png'
          : file.name.toLowerCase().endsWith('.webp')
            ? 'image/webp'
            : 'image/jpeg');

    const item: SavedCartelaFile = {
      id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      mimeType,
      kind,
      size: file.size,
      dataUrl,
      uploadedAt: new Date().toISOString(),
    };

    const existing = await loadSavedCartelaFiles();
    const list = [item, ...existing];
    const saved = await idbSet(STORAGE_KEY, list);
    if (!saved) {
      return { ok: false, error: 'Could not save file to device storage. Free up space and try again.' };
    }
    return { ok: true, item, list };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save cartela file.',
    };
  }
}

export async function deleteCartelaFile(id: string): Promise<SavedCartelaFile[]> {
  const existing = await loadSavedCartelaFiles();
  const next = existing.filter((item) => item.id !== id);
  await idbSet(STORAGE_KEY, next);
  return next;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
