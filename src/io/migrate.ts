import { t } from '../i18n';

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
    throw new FormatError(t('imp.notSilsilah'), 'format-unknown');
  }
  let data = raw as RawObject;
  if (data.format !== 'silsilah') {
    throw new FormatError(
      t('imp.formatUnknown', { format: String(data.format ?? '') }),
      'format-unknown',
    );
  }
  let version = data.formatVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new FormatError(t('imp.versionUnknown', { version: String(version) }), 'format-unknown');
  }
  if (version > CURRENT_FORMAT_VERSION) {
    throw new FormatError(
      t('imp.versionNewer', { version }),
      'format-newer',
    );
  }
  while (version < CURRENT_FORMAT_VERSION) {
    const step = steps[version];
    if (!step) throw new FormatError(t('imp.noMigration', { version }), 'format-unknown');
    data = step(data);
    version += 1;
    data.formatVersion = version;
  }
  return data;
}
