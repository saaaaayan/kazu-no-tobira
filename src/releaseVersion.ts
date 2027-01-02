// User-facing Semantic Versioning. Never stamp a commit SHA into this file.
// Bump once per intended release; retries before publication retain this number.
export const RELEASE_VERSION = '0.2.308';

export function isReleaseVersion(value:unknown):value is string {
  return typeof value==='string' && /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(value);
}
