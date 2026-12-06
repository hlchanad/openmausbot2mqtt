import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseStatus } from "../status.js";
const run = promisify(execFile);
/** @param {string} url @param {string} tokenFile */
export function createSource(url, tokenFile) {
  /** @param {string[]} args */
  async function command(args) {
    const { stdout } = await run(
      "openmausbot",
      [...args, "--json", "--url", url, "--token-file", tokenFile],
      { timeout: 20000, maxBuffer: 4 * 1024 * 1024 },
    );
    return stdout;
  }
  return {
    async status() {
      return parseStatus(await command(["status"]));
    },
    /** @param {string} id */
    async messages(id) {
      return JSON.parse(
        await command(["messages", "--bot", id, "--limit", "30"]),
      );
    },
  };
}
