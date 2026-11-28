export const CURRENT_FORMAT_VERSION = 2 as const;

type RawObject = Record<string, unknown>;

// steps[n] upgrades a version-n object to n+1.
const steps: Record<number, (raw: RawObject) => RawObject> = {
  // v2 adds the optional Person.clan (marga); v1 data is valid as is.
  1: (raw) => raw,
};

export class FormatError extends Error {
  constructor(
    message: string,
    readonly code: 'format-unknown' | 'format-newer',
  ) {
    super(message);
    this.name = 'FormatError';
  }
}

export function migrate(raw: unknown): RawObject {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new FormatError('Isi file bukan data pohon Silsilah.', 'format-unknown');
  }
  let data = raw as RawObject;
  if (data.format !== 'silsilah') {
    throw new FormatError(
      `Format "${String(data.format ?? '')}" tidak dikenali. File ini bukan ekspor Silsilah.`,
      'format-unknown',
    );
  }
  let version = data.formatVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new FormatError(`formatVersion "${String(version)}" tidak dikenali.`, 'format-unknown');
  }
  if (version > CURRENT_FORMAT_VERSION) {
    throw new FormatError(
      `File dibuat dengan versi Silsilah yang lebih baru (format ${version}). Perbarui aplikasi untuk membukanya.`,
      'format-newer',
    );
  }
  while (version < CURRENT_FORMAT_VERSION) {
    const step = steps[version];
    if (!step) throw new FormatError(`Tidak ada migrasi dari format ${version}.`, 'format-unknown');
    data = step(data);
    version += 1;
    data.formatVersion = version;
  }
  return data;
}
