import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import {
  compose,
  computeRenderGridSize,
  encodeDocument,
  gridToString,
  LAYOUT_GUIDE,
  postShareDocument,
  prepareDocument,
  ShareClientError,
  validateShareUrl,
} from "@wiretext/engine";
import { layerSchema, wireObjectSchema } from "@wiretext/schemas";
import { z } from "zod";

import {
  CliError,
  DEFAULT_BASE_URL,
  extractValidHash,
  parseArgs,
  parseInput,
  validateBaseUrl,
  validateFilePath,
} from "./core";

// ---------------------------------------------------------------------------
// Machine-readable output
//
// Every command speaks one JSON envelope so agents never have to guess:
//   success  { "ok": true, ... }   (plus a command-specific payload)
//   failure  { "ok": false, "error": string, "code": string }
// Failures exit 1, success exits 0. JSON is forced by --json and also
// auto-selected in any non-TTY context (piped or redirected), so the output is
// human-friendly only at an interactive terminal.
// ---------------------------------------------------------------------------

/** True for Node's ErrnoException (an Error carrying a string `code`). */
const isErrnoException = (value: unknown): value is NodeJS.ErrnoException =>
  value instanceof Error && "code" in value;

type OutputMode = "human" | "json";

/**
 * Pick the output mode: JSON when `--json`/`--output json` is set, or whenever
 * stdout is not a TTY (piped into a file, process, or agent). Only a bare
 * interactive terminal gets human-readable output.
 */
const detectMode = (jsonFlag: boolean): OutputMode => {
  if (jsonFlag) {
    return "json";
  }
  if (!process.stdout.isTTY) {
    return "json";
  }
  return "human";
};

const emitJson = (data: Record<string, unknown>): void => {
  console.log(JSON.stringify(data));
};

/**
 * Report a failure and exit 1 (hence `never`). JSON mode emits the failure
 * envelope `{ ok: false, error, code }`; human mode writes just the message to
 * stderr.
 */
const emitError = (mode: OutputMode, message: string, code: string): never => {
  if (mode === "json") {
    emitJson({ code, error: message, ok: false });
  } else {
    console.error(message);
  }
  process.exit(1);
};

// ---------------------------------------------------------------------------
// Input reading (filesystem / stdin)
// ---------------------------------------------------------------------------

/**
 * Read raw JSON input. A real path is read from disk (after
 * {@link validateFilePath}); an omitted path, empty string, or the
 * conventional `-` all read from stdin (fd 0), so `… | wiretext render` and
 * `wiretext render -` behave identically.
 */
const readInput = (filePath?: string): string => {
  if (filePath !== undefined && filePath !== "" && filePath !== "-") {
    validateFilePath(filePath);
    try {
      return readFileSync(filePath, "utf-8");
    } catch (error) {
      if (isErrnoException(error) && error.code === "ENOENT") {
        throw new CliError(`File not found: ${filePath}`, "FILE_NOT_FOUND");
      }
      throw error;
    }
  }
  return readFileSync(0, "utf-8");
};

// ---------------------------------------------------------------------------
// Shell-injection-safe platform helpers (execFileSync)
// ---------------------------------------------------------------------------

const copyToClipboard = (text: string): boolean => {
  try {
    const { platform } = process;
    if (platform === "darwin") {
      execFileSync("/usr/bin/pbcopy", [], { input: text });
    } else if (platform === "win32") {
      execFileSync("C:\\Windows\\System32\\clip.exe", [], { input: text });
    } else {
      execFileSync("/usr/bin/xclip", ["-selection", "clipboard"], {
        input: text,
      });
    }
    return true;
  } catch {
    return false;
  }
};

const WIN32_CMD_METACHARS_RE = /[&|<>^%"]/u;

const openInBrowser = (url: string): boolean => {
  try {
    const safeUrl = validateShareUrl(url);
    const { platform } = process;
    if (platform === "darwin") {
      execFileSync("/usr/bin/open", [safeUrl]);
    } else if (platform === "win32") {
      if (WIN32_CMD_METACHARS_RE.test(safeUrl)) {
        return false;
      }
      execFileSync("C:\\Windows\\System32\\cmd.exe", [
        "/c",
        "start",
        "",
        safeUrl,
      ]);
    } else {
      execFileSync("/usr/bin/xdg-open", [safeUrl]);
    }
    return true;
  } catch {
    return false;
  }
};

// ---------------------------------------------------------------------------
// Share API client
// ---------------------------------------------------------------------------

const SHARE_ERROR_CODE: Record<ShareClientError["kind"], string> = {
  api: "SHARE_FAILED",
  invalid_url: "INVALID_ARGUMENT",
  malformed: "SHARE_FAILED",
  network: "NETWORK_ERROR",
};

const postShare = async (
  baseUrl: string,
  data: string
): Promise<{ id: string; url: string }> => {
  try {
    return await postShareDocument(baseUrl, data);
  } catch (error) {
    if (error instanceof ShareClientError) {
      throw new CliError(error.message, SHARE_ERROR_CODE[error.kind]);
    }
    throw error;
  }
};

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

interface CommandOptions {
  baseUrl: string;
  copy: boolean;
  mode: OutputMode;
  open: boolean;
}

interface ShareCommandOptions extends CommandOptions {
  dryRun: boolean;
  hash?: string;
}

const emitUrl = (
  mode: OutputMode,
  url: string,
  copyLabel: string,
  options: { copy: boolean; open: boolean }
): void => {
  if (mode === "json") {
    emitJson({ ok: true, url });
    return;
  }
  if (options.copy) {
    if (copyToClipboard(url)) {
      console.log(`${copyLabel} copied to clipboard`);
    } else {
      console.error("Failed to copy to clipboard");
      console.log(url);
    }
  }
  if (options.open) {
    if (openInBrowser(url)) {
      if (!options.copy) {
        console.log("Opened in browser");
      }
    } else {
      console.error("Failed to open browser");
      console.log(url);
    }
  }
  if (!(options.copy || options.open)) {
    console.log(url);
  }
};

const cmdCreate = (
  filePath: string | undefined,
  options: CommandOptions
): void => {
  const raw = readInput(filePath);
  const { objects: minimal, layers: userLayers } = parseInput(raw);
  const { objects, layers } = prepareDocument(minimal, userLayers);
  const encoded = encodeDocument(objects, layers);
  const url = `${options.baseUrl}/#${encoded}`;
  emitUrl(options.mode, url, "URL", options);
};

const resolveSharePayload = (
  filePath: string | undefined,
  hash: string | undefined
): { encoded: string; objectCount: number } => {
  if (hash === undefined) {
    const raw = readInput(filePath);
    const { objects: minimal, layers: userLayers } = parseInput(raw);
    const { objects, layers } = prepareDocument(minimal, userLayers);
    return {
      encoded: encodeDocument(objects, layers),
      objectCount: minimal.length,
    };
  }
  return extractValidHash(hash);
};

const cmdShare = async (
  filePath: string | undefined,
  options: ShareCommandOptions
): Promise<void> => {
  const { encoded, objectCount } = resolveSharePayload(filePath, options.hash);

  // --dry-run runs the full encode/validate pipeline but stops before the POST,
  // reporting encoded byte size and object count so callers can vet input
  // (and estimate URL length) without creating anything.
  if (options.dryRun) {
    if (options.mode === "json") {
      emitJson({
        dryRun: true,
        encodedBytes: encoded.length,
        objectCount,
        ok: true,
        valid: true,
      });
    } else {
      console.log(
        `Dry run: valid input, ${objectCount} object(s), ${encoded.length} bytes encoded. No URL created.`
      );
    }
    return;
  }

  const { url } = await postShare(options.baseUrl, encoded);
  emitUrl(options.mode, url, "Short URL", options);
};

const cmdRender = (
  filePath: string | undefined,
  options: { mode: OutputMode }
): void => {
  const raw = readInput(filePath);
  const { objects: minimal, layers: userLayers } = parseInput(raw);
  const { objects, layers } = prepareDocument(minimal, userLayers);
  const gridSize = computeRenderGridSize(objects);
  const grid = compose(objects, gridSize, layers);
  const ascii = gridToString(grid);

  // structured output includes dimensions for context window awareness
  if (options.mode === "json") {
    emitJson({
      ascii,
      height: gridSize.rows,
      objectCount: minimal.length,
      ok: true,
      width: gridSize.cols,
    });
    return;
  }
  console.log(ascii);
};

// ---------------------------------------------------------------------------
// Schema introspection — runtime JSON Schema from Zod definitions
// ---------------------------------------------------------------------------

const cmdSchema = (): void => {
  const documentSchema = z.object({
    layers: z
      .array(layerSchema)
      .optional()
      .describe(
        "Named layers for organizing objects. Objects reference layers via layerId."
      ),
    objects: z
      .array(wireObjectSchema)
      .describe("Array of wire objects to render"),
  });
  const jsonSchema = z.toJSONSchema(documentSchema);
  console.log(JSON.stringify(jsonSchema, null, 2));
};

// ---------------------------------------------------------------------------
// Agent knowledge packaging — layout guide accessible via CLI
// ---------------------------------------------------------------------------

const cmdContext = (): void => {
  console.log(LAYOUT_GUIDE);
};

// ---------------------------------------------------------------------------
// Help — structured in JSON mode, human-readable otherwise
// ---------------------------------------------------------------------------

const printHelp = (mode: OutputMode): void => {
  if (mode === "json") {
    emitJson({
      commands: {
        context: "Print the layout guide for AI agent use",
        create: "Generate an editable Wiretext URL (hash fragment)",
        render: "Render ASCII art to stdout",
        schema: "Print JSON Schema for the wire object input format",
        share: "Generate a short Wiretext URL via the share API",
      },
      errorCodes: {
        ERROR: "Uncategorized failure",
        FILE_NOT_FOUND: "Input file path does not exist",
        INVALID_ARGUMENT: "A flag or path failed validation",
        INVALID_INPUT: "Malformed JSON or schema-invalid document",
        NETWORK_ERROR: "The share API was unreachable",
        SHARE_FAILED: "The share API returned a non-2xx response",
        UNKNOWN_COMMAND: "Unrecognized command",
      },
      input: '{ "objects": [...], "layers": [...] } or bare [...]',
      ok: true,
      options: {
        "--base-url <url>": `Base URL (default: ${DEFAULT_BASE_URL})`,
        "--copy, -c": "Copy URL to clipboard (create/share)",
        "--dry-run": "Validate without posting (share only)",
        "--hash <url|hash>": "Share an existing hash URL (share only)",
        "--help, -h": "Show this help, on its own or after any command",
        "--json": "Structured JSON output (auto-enabled when piped)",
        "--open, -o": "Open URL in default browser (create/share)",
      },
      outputFormats: {
        error: '{ "ok": false, "error": "...", "code": "..." }',
        success:
          '{ "ok": true, "url": "..." } or { "ok": true, "ascii": "...", "width": N, "height": N }',
      },
    });
    return;
  }

  console.log(`Usage: wiretext <command> [file.json] [options]

Commands:
  create [file.json]    Generate an editable Wiretext URL (hash fragment)
  share  [file.json]    Generate a short Wiretext URL via the share API
  render [file.json]    Render ASCII art to stdout
  schema                Print JSON Schema for the wire object input format
  context               Print the layout guide for AI agent use

Options:
  --json                Structured JSON output (auto-enabled when piped)
  --open, -o            Open the URL in your default browser
  --copy, -c            Copy the URL to clipboard
  --dry-run             (share only) Validate without posting to the API
  --base-url <url>      Base URL (default: ${DEFAULT_BASE_URL})
  --hash <url|hash>     (share only) Share an existing hash URL
  --help, -h            Show this help, on its own or after any command

Input: JSON from file argument or stdin
Format: { "objects": [...], "layers": [...] } or bare [...]
Layers: [{ "id": "ui", "name": "UI Elements" }, ...]

JSON output (auto-enabled in non-TTY / piped contexts):
  Success: { "ok": true, "url": "..." }                        (create/share)
           { "ok": true, "ascii": "...", "width": N, ... }     (render)
           { "ok": true, "dryRun": true, "valid": true, ... }  (share --dry-run)
  Error:   { "ok": false, "error": "...", "code": "..." }

Agent introspection:
  wiretext schema       Full JSON Schema for the input format
  wiretext context      Layout guide with sizing rules and gotchas`);
};

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const main = async (): Promise<void> => {
  const parsed = parseArgs(process.argv.slice(2));
  const mode = detectMode(parsed.jsonFlag);

  if (parsed.help || parsed.cmd === undefined || parsed.cmd === "") {
    printHelp(mode);
    process.exit(0);
  }

  const baseUrl =
    parsed.baseUrl === DEFAULT_BASE_URL
      ? DEFAULT_BASE_URL
      : validateBaseUrl(parsed.baseUrl);

  const cmdOptions: CommandOptions = {
    baseUrl,
    copy: parsed.shouldCopy,
    mode,
    open: parsed.shouldOpen,
  };

  switch (parsed.cmd) {
    case "create": {
      cmdCreate(parsed.filePath, cmdOptions);
      break;
    }
    case "share": {
      await cmdShare(parsed.filePath, {
        ...cmdOptions,
        dryRun: parsed.dryRun,
        hash: parsed.hashValue,
      });
      break;
    }
    case "render": {
      cmdRender(parsed.filePath, { mode });
      break;
    }
    case "schema": {
      cmdSchema();
      break;
    }
    case "context": {
      cmdContext();
      break;
    }
    default: {
      emitError(mode, `Unknown command: ${parsed.cmd}`, "UNKNOWN_COMMAND");
    }
  }
};

// Last-resort handler for anything main() throws (bad input, fs/network errors).
// Mode is re-derived straight from argv because arg parsing may itself have
// failed, and errors must still honor --json / non-TTY output.
try {
  await main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  const code = error instanceof CliError ? error.code : "ERROR";
  const mode = detectMode(process.argv.includes("--json"));
  emitError(mode, message, code);
}
