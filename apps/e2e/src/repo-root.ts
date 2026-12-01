import { findRepoRoot as findAppRepoRoot } from "@webpresso/app-config/repo-root";

export function findRepoRoot(startDir = import.meta.dirname): string {
  return findAppRepoRoot(startDir);
}

export default findRepoRoot;
