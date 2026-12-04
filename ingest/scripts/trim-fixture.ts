/**
 * Shrink a saved VLR page to what the parsers need (drops scripts, styles, ads, betting,
 * nav, comments/forum threads, SVG icons, round-by-round strips). Keeps fixtures small and
 * avoids committing more third-party page content than tests require.
 *   npx tsx scripts/trim-fixture.ts <in.html> <out.html>
 */
import { readFileSync, writeFileSync } from "node:fs";
import * as cheerio from "cheerio";

const [inFile, outFile] = process.argv.slice(2);
if (!inFile || !outFile) throw new Error("usage: trim-fixture.ts <in.html> <out.html>");
const $ = cheerio.load(readFileSync(inFile, "utf8"));
$("head").children().not('link[rel="canonical"], title, meta[charset]').remove();
$("script, style, noscript, iframe, svg, header, footer, .header, #header").remove();
$("img").not(".ovw-agents img, td.mod-agents img").remove();
$(".match-bet-item, .wf-card.mod-dark.match-bet-item, .post-container, .threading, #thread-container").remove();
$(".vlr-rounds-row-col:not(.mod-teams), .match-h2h, .match-histories, .wf-sidebar, .js-home-stickied").remove();
// Event lists: keep the Playoffs stage plus the first 3 other matches (enough to test stage filtering).
let others = 0;
$("a.match-item").each((_, a) => {
  if (/Playoffs/.test($(a).find(".match-item-event").text())) return;
  if (others++ >= 3) $(a).remove();
});
if ($("a.match-item").length) $(".wf-card").filter((_, c) => $(c).find("a.match-item").length === 0 && $(c).prev(".wf-label").length > 0).each((_, c) => {
  $(c).prev(".wf-label").remove();
  $(c).remove();
});
$("[style]").removeAttr("style");
$("*").contents().filter((_, n) => n.type === "comment").remove();
const html = $.html().replace(/\n\s*\n+/g, "\n").replace(/[ \t]{2,}/g, " ");
writeFileSync(outFile, html);
console.log(`${inFile}: ${readFileSync(inFile).length} -> ${html.length} bytes`);
