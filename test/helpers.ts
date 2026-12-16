import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type CliIO, run } from "../src/cli.ts";

export const fixtures = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

export function cli(args: string[], cwd = fixtures): { code: number; out: string; err: string } {
  let out = "";
  let err = "";
  const io: CliIO = {
    stdout: (text) => {
      out += text;
    },
    stderr: (text) => {
      err += text;
    },
    cwd,
  };
  return { code: run(args, io), out, err };
}
