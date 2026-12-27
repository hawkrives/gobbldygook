import { parseMessage } from "../message.ts"

describe("parseMessage", () => {
  it("splits paragraphs and drops emphasis", () => {
    expect(parseMessage("<p>Take <em>two</em>.</p>\n<p>Then one.</p>")).toEqual(
      [
        { type: "text", content: ["Take two."] },
        { type: "text", content: ["Then one."] },
      ],
    )
  })

  it("reads plain text without tags", () => {
    expect(parseMessage("At least 3  credits\n")).toEqual([
      { type: "text", content: ["At least 3 credits"] },
    ])
  })

  it("keeps lists, and the text around them", () => {
    expect(
      parseMessage(
        "<p>One of: <ul><li>French</li></ul> OR <ol><li>Greek</li><li>Latin</li></ol></p>",
      ),
    ).toEqual([
      { type: "text", content: ["One of:"] },
      { type: "list", ordered: false, items: [["French"]] },
      { type: "text", content: ["OR"] },
      { type: "list", ordered: true, items: [["Greek"], ["Latin"]] },
    ])
  })

  it("keeps https links", () => {
    expect(
      parseMessage(
        'See <a href="https://wp.stolaf.edu/a?b=1&amp;c=2" target="_blank">the <em>rules</em></a>.',
      ),
    ).toEqual([
      {
        type: "text",
        content: [
          "See ",
          { text: "the rules", href: "https://wp.stolaf.edu/a?b=1&c=2" },
          ".",
        ],
      },
    ])
  })

  it.each([
    "javascript:alert(1)",
    "java&#115;cript:alert(1)",
    "http://example.com",
    "//example.com",
    "/student",
    "",
  ])("keeps only the words of a link to %j", (href) => {
    expect(parseMessage(`<a href="${href}">here</a>`)).toEqual([
      { type: "text", content: ["here"] },
    ])
  })

  it("drops scripts, styles and comments with their contents", () => {
    expect(
      parseMessage(
        "Hi<script>alert('<p>x</p>')</script><style>p{}</style><!-- <b>no</b> --> there<img src=x onerror=alert(1)>",
      ),
    ).toEqual([{ type: "text", content: ["Hi there"] }])
  })

  it("keeps stray symbols and decodes entities", () => {
    expect(
      parseMessage(
        "SIS > Forms & Links, x < 3 &amp; y&nbsp;&#39;ok&#x27; &lt;p&gt;",
      ),
    ).toEqual([
      { type: "text", content: ["SIS > Forms & Links, x < 3 & y 'ok' <p>"] },
    ])
  })

  it("does not fail on an impossible character code", () => {
    expect(parseMessage("a &#99999999; b")).toEqual([
      { type: "text", content: ["a &#99999999; b"] },
    ])
  })

  it("returns nothing for an empty message", () => {
    expect(parseMessage(" <p> </p> ")).toEqual([])
  })
})
