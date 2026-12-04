import "server-only";

import { execFile, type ExecFileOptions } from "node:child_process";

export function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new DOMException("The operation was aborted", "AbortError");
  }
}

export function execFileAbortable(
  file: string,
  args: string[],
  options: ExecFileOptions,
  signal?: AbortSignal
): Promise<{ stdout: string; stderr: string }> {
  throwIfAborted(signal);
  return new Promise((resolve, reject) => {
    const child = execFile(file, args, options, (error, stdout, stderr) => {
      if (signal?.aborted) {
        reject(new DOMException("The operation was aborted", "AbortError"));
        return;
      }
      if (error) {
        const failed = error as NodeJS.ErrnoException & {
          stdout?: string;
          stderr?: string;
        };
        failed.stdout = String(stdout ?? "");
        failed.stderr = String(stderr ?? "");
        reject(failed);
        return;
      }
      resolve({
        stdout: String(stdout ?? ""),
        stderr: String(stderr ?? ""),
      });
    });
    const onAbort = () => {
      child.kill();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    child.on("close", () => {
      signal?.removeEventListener("abort", onAbort);
    });
  });
}
