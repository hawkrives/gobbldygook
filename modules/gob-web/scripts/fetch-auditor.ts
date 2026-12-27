// Collects the Degreepath auditor and the St. Olaf area rules into
// static/auditor, at the versions pinned in auditor-sources.json.
//
//   mise run fetch-auditor
//
// To update the rules, change the commit under "areas" and run it again.

import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { basename, join, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

import { type AreaFile, buildIndex } from "@gob/auditor"
import * as yaml from "js-yaml"
import { version as pyodideVersion } from "pyodide"

import pinned from "./auditor-sources.json" with { type: "json" }

// Python itself comes from npm, so package.json pins it
const sources = { ...pinned, pyodide: pyodideVersion }

const run = promisify(execFile)
const output = join(import.meta.dirname, "../static/auditor")

/** What Pyodide needs to run Python. The rest is documentation. */
const PYODIDE_FILES = [
  "pyodide-lock.json",
  "pyodide.asm.mjs",
  "pyodide.asm.wasm",
  "python_stdlib.zip",
]

/** Parts of the auditor that only its server and command line use. */
const UNUSED = /^(bin|dotenv|fixtures|server|testbed)\/|^__main__\.py$/

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`)
  }
  return Buffer.from(await response.arrayBuffer())
}

/** Download a repository at a commit, and return the folder it is in. */
async function downloadRepo(
  { repo, commit }: Readonly<{ repo: string; commit: string }>,
  temp: string,
): Promise<string> {
  const folder = join(temp, repo.replace("/", "-"))
  const archive = `${folder}.tar.gz`
  await mkdir(folder)
  await writeFile(
    archive,
    await download(`https://codeload.github.com/${repo}/tar.gz/${commit}`),
  )
  await run("tar", ["-xzf", archive, "-C", folder, "--strip-components=1"])
  return folder
}

/** Every file in a folder with an extension, by path, in a stable order. */
async function readAll(
  folder: string,
  extension: string,
): Promise<[path: string, text: string][]> {
  const names = await readdir(folder, { recursive: true })
  const wanted = names.filter((name) => name.endsWith(extension)).sort()
  return Promise.all(
    wanted.map(async (name): Promise<[string, string]> => [
      name.split(sep).join("/"),
      await readFile(join(folder, name), "utf8"),
    ]),
  )
}

async function isCurrent(): Promise<boolean> {
  try {
    const index = JSON.parse(
      await readFile(join(output, "index.json"), "utf8"),
    ) as { sources?: unknown }
    return JSON.stringify(index.sources) === JSON.stringify(sources)
  } catch {
    return false
  }
}

async function build(temp: string): Promise<string> {
  const [auditor, areas, attrs] = await Promise.all([
    downloadRepo(sources.auditor, temp),
    downloadRepo(sources.areas, temp),
    download(sources.attrs.url),
  ])

  const digest = createHash("sha256").update(attrs).digest("hex")
  if (digest !== sources.attrs.sha256) {
    throw new Error(`${sources.attrs.url} has an unexpected checksum`)
  }

  const python = (await readAll(join(auditor, "dp"), ".py")).filter(
    ([path]) => !UNUSED.test(path),
  )
  const files = (await readAll(areas, ".yaml")).map(
    ([path, text]): AreaFile => ({
      path,
      spec: yaml.load(text, { filename: path }),
    }),
  )
  const index = buildIndex(files)
  const specs = new Map(
    files.map(({ path, spec }) => [path, spec as { code: unknown }]),
  )
  for (const { code, source } of index) {
    const spec = specs.get(source)
    if (spec && String(spec.code) !== code) {
      console.warn(`${source} says its code is ${String(spec.code)}`)
      spec.code = code
    }
  }

  const result = join(temp, "auditor")
  await mkdir(join(result, "areas"), { recursive: true })
  await mkdir(join(result, "pyodide"))
  const save = (path: string, data: Readonly<Buffer> | string) =>
    writeFile(join(result, path), data)

  // Pyodide reads the wheel's name to learn what is in it
  const wheel = basename(new URL(sources.attrs.url).pathname)
  const pyodide = fileURLToPath(new URL(".", import.meta.resolve("pyodide")))

  await Promise.all([
    save("dp.json", JSON.stringify(Object.fromEntries(python))),
    save(wheel, attrs),
    ...PYODIDE_FILES.map((name) =>
      cp(join(pyodide, name), join(result, "pyodide", name)),
    ),
    save("LICENSE.txt", await readFile(join(auditor, "LICENSE"))),
    ...index.map(({ file, source }) =>
      save(join("areas", file), JSON.stringify(specs.get(source))),
    ),
  ])

  // Written last, so an index means everything else is there. The app uses the
  // size to show how much of the download is left.
  const downloads = ["dp.json", wheel].concat(
    PYODIDE_FILES.map((name) => `pyodide/${name}`),
  )
  const sizes = await Promise.all(
    // Pyodide imports its script, so the app can't see how that is going
    downloads
      .filter((path) => !path.endsWith(".mjs"))
      .map(async (path) => (await stat(join(result, path))).size),
  )
  const downloadSize = sizes.reduce((a, b) => a + b, 0)
  await save(
    "index.json",
    JSON.stringify({ sources, wheel, downloadSize, areas: index }),
  )

  console.log(`Saved ${python.length} Python files and ${index.length} areas`)
  return result
}

if (!process.argv.includes("--force") && (await isCurrent())) {
  console.log("The auditor is already up to date")
} else {
  const temp = await mkdtemp(join(tmpdir(), "gob-auditor-"))
  try {
    const result = await build(temp)
    await rm(output, { recursive: true, force: true })
    await cp(result, output, { recursive: true })
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}
