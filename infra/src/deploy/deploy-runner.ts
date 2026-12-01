export { findRepoRoot } from "@webpresso/app-config/repo-root";

export function buildChildEnv(
  root: string,
  env: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const localBin = `${root}/node_modules/.bin`;
  const nextPath = env.PATH ? `${localBin}:${env.PATH}` : localBin;
  return {
    ...env,
    PATH: nextPath,
  };
}
