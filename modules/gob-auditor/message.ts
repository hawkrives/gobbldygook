/** A piece of text, or a link. */
export type Inline = string | { readonly text: string; readonly href: string }

export type MessageBlock =
  | { readonly type: "text"; readonly content: readonly Inline[] }
  | {
      readonly type: "list"
      readonly ordered: boolean
      readonly items: readonly (readonly Inline[])[]
    }

export type Message = readonly MessageBlock[]

const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
}

function decodeEntities(text: string): string {
  return text.replace(
    /&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi,
    (whole, decimal?: string, hex?: string, name?: string) => {
      if (name !== undefined) {
        return ENTITIES[name.toLowerCase()] ?? whole
      }
      const code =
        decimal !== undefined ? Number(decimal) : Number.parseInt(hex ?? "", 16)
      return code <= 0x10ffff ? String.fromCodePoint(code) : whole
    },
  )
}

/** The link's address if it is a full https URL, or null. */
function safeHref(attributes: string): string | null {
  const match = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+))/i.exec(
    attributes,
  )
  const href = decodeEntities(match?.[1] ?? match?.[2] ?? match?.[3] ?? "")
  return /^https:\/\//i.test(href) && URL.canParse(href) ? href : null
}

/** Collapse whitespace, join neighbouring text, and trim both ends. */
function tidy(content: readonly Inline[]): Inline[] {
  const result: Inline[] = []
  for (const part of content) {
    const last = result.at(-1)
    if (typeof part === "string" && typeof last === "string") {
      result[result.length - 1] = last + part
    } else {
      result.push(part)
    }
  }

  return result
    .map((part, i): Inline => {
      if (typeof part !== "string") {
        return { ...part, text: part.text.replace(/\s+/g, " ").trim() }
      }
      let text = part.replace(/\s+/g, " ")
      text = i === 0 ? text.trimStart() : text
      return i === result.length - 1 ? text.trimEnd() : text
    })
    .filter((part) => (typeof part === "string" ? part : part.text) !== "")
}

/**
 * Area messages are written as HTML. Keep the text, lists and https links, and
 * drop everything else. This runs in a worker, where there is no DOM. The
 * result is data, not markup, so nothing in it can run as code.
 */
export function parseMessage(html: string): Message {
  const blocks: MessageBlock[] = []
  let content: Inline[] = []
  let list: { type: "list"; ordered: boolean; items: Inline[][] } | null = null
  let link: { text: string; href: string } | null = null

  const finishText = () => {
    const tidied = tidy(content)
    content = []
    link = null
    if (tidied.length === 0) {
      return
    }
    if (list) {
      list.items.push(tidied)
    } else {
      blocks.push({ type: "text", content: tidied })
    }
  }

  const tokens = html
    .replace(/<!--[\s\S]*?(?:-->|$)/g, "")
    .replace(/<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, "")
    .split(/(<\/?[a-z][^<>]*>)/i)

  for (const token of tokens) {
    const tag = /^<(\/?)([a-z][a-z\d]*)([^<>]*)>$/i.exec(token)
    if (!tag) {
      const text = decodeEntities(token)
      if (link) {
        link.text += text
      } else {
        content.push(text)
      }
      continue
    }

    const closing = tag[1] === "/"
    const name = (tag[2] ?? "").toLowerCase()

    if (name === "a") {
      const href = closing ? null : safeHref(tag[3] ?? "")
      link = href === null ? null : { text: "", href }
      if (link) {
        content.push(link)
      }
    } else if (name === "ul" || name === "ol") {
      finishText()
      list = null
      if (!closing) {
        list = { type: "list", ordered: name === "ol", items: [] }
        blocks.push(list)
      }
    } else if (name === "li" || name === "p" || name === "br") {
      finishText()
    }
  }
  finishText()

  return blocks.filter((b) => b.type !== "list" || b.items.length > 0)
}
