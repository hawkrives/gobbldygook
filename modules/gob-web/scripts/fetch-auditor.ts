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
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, sep } from "node:path"
import { promisify } from "node:util"

import { type AreaFile, buildIndex } from "@gob/auditor"
import * as yaml from "js-yaml"

import sources from "./auditor-sources.json" with { type: "json" }

const run = promisify(execFile)
const output = join(import.meta.dirname, "../static/auditor")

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
  const specs = new Map(files.map(({ path, spec }) => [path, spec]))
  for (const { code, source } of index) {
    const { code: written } = specs.get(source) as { code: unknown }
    if (String(written) !== code) {
      console.warn(`${source} says its code is ${String(written)}`)
    }
  }

  const result = join(temp, "auditor")
  await mkdir(join(result, "areas"), { recursive: true })
  const save = (path: string, data: Readonly<Buffer> | string) =>
    writeFile(join(result, path), data)

  await Promise.all([
    save("index.json", JSON.stringify({ sources, areas: index })),
    save("dp.json", JSON.stringify(Object.fromEntries(python))),
    // Pyodide reads the wheel's name to learn what is in it
    save(new URL(sources.attrs.url).pathname.split("/").at(-1) ?? "", attrs),
    save("LICENSE.txt", await readFile(join(auditor, "LICENSE"))),
    ...index.map(({ file, source }) =>
      save(join("areas", file), JSON.stringify(specs.get(source))),
    ),
  ])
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
