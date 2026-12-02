// Bergamot can move an inline HTML tag to a neighbouring word, especially
// where Chinese has no spaces. Keep visible paired boundaries in the same
// inference, and require an unambiguous pair before returning a selection.
const quotes = { open: "“", close: "”", marks: /["“”]/gu, pairs: ['""', "“”"] };
const bars = { open: "| ", close: " |", marks: /[|｜]/gu, pairs: ["||", "｜｜"] };
const brackets = { open: "[", close: "]", marks: /[\[\]［］【】]/gu, pairs: ["[]", "［］", "【】"] };

function excerpt(value, limit, fromEnd = false) {
  if (!value) return "";
  if (typeof value !== "string") throw new TypeError("Translation context must be text.");
  const chars = Array.from(value.trim());
  const part = fromEnd ? chars.slice(-limit) : chars.slice(0, limit);
  // Keep nearby sentences together for the sentence-based translation model.
  return part.join("").replace(/[。！？]+|[.!?]+(?=\s|$)/gu, ",")
    .replace(/\s+/gu, " ").replace(/^[\s,，]+|[\s,，]+$/gu, "");
}

function escapeText(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function extractSelection(html, boundary) {
  // Template contents are inert. No returned markup enters the visible page.
  const template = document.createElement("template");
  template.innerHTML = html;
  const elements = [...template.content.querySelectorAll("*")];
  if (!elements.length || elements.some(el => !el.matches('span[data-ghe-focus="1"]'))) return;
  const output = template.content.textContent;
  const marks = [...output.matchAll(boundary.marks)];
  if (marks.length !== 2 || !boundary.pairs.includes(marks[0][0] + marks[1][0])) return;
  const selected = output.slice(marks[0].index + marks[0][0].length, marks[1].index).trim();
  return selected || undefined;
}

export async function translateWithContext(text, context, run, sourceLanguage) {
  const page = excerpt(context?.pageType, 48);
  const domain = excerpt(context?.domain, 72);
  const before = excerpt(context?.before, 112, true);
  const after = excerpt(context?.after, 112);
  const prefix = [page, domain, before].filter(Boolean).join(", ");
  if (!prefix && !after) return run(text);
  const frame = focus => [prefix, focus, after].filter(Boolean).join(" ");
  const contents = frame(text);
  const full = (await run(contents)).trim();
  // A surviving placeholder can locate the selection even after the neural
  // model reorders the sentence. Accept it only if both flanks still match.
  const marker = ["X", "Z"].find(char => !contents.includes(char) && !full.includes(char));
  if (marker) {
    const masked = await run(frame(marker));
    const flanks = masked.trim().split(marker);
    if (flanks.length === 2) {
      const [left, right] = flanks.map(part => part.trim());
      if ((left || right) && full.startsWith(left) && full.endsWith(right)) {
        const aligned = full.slice(left.length, full.length - right.length).trim();
        if (aligned) return aligned;
      }
    }
  }
  const boundaries = sourceLanguage === "zh" ? [bars, quotes, brackets] : [quotes, bars, brackets];
  for (const boundary of boundaries) {
    if (contents.search(boundary.marks) !== -1) continue;
    const focus = boundary.open + '<span data-ghe-focus="1">' + escapeText(text) + "</span>" + boundary.close;
    const input = [escapeText(prefix), focus, escapeText(after)].filter(Boolean).join(" ");
    const selected = extractSelection(await run(input, true), boundary);
    if (selected && full.toLowerCase().includes(selected.toLowerCase())) return selected;
  }
  throw new DOMException("The model could not isolate the contextual translation.", "DataError");
}
