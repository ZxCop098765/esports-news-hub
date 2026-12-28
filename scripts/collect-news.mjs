import fs from "node:fs/promises";

const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SECRET_KEY GitHub Actions secret.");
}

const feeds = JSON.parse(await fs.readFile(new URL("../feeds.json", import.meta.url), "utf8"));
const MAX_PER_FEED = 12;

function decodeEntities(s = "") {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}
function value(block, names) {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = block.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i"));
    if (m) return decodeEntities(m[1]).trim();
  }
  return "";
}
function clean(s = "") {
  return decodeEntities(s).replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ").trim();
}
function parse(xml) {
  return [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .slice(0, MAX_PER_FEED).map(m => {
      const b = m[2];
      let link = value(b, ["link"]);
      if (!link) link = b.match(/<link\b[^>]*href=["']([^"']+)["']/i)?.[1] || "";
      const rawDate = value(b, ["pubDate","published","updated","dc:date"]);
      const d = rawDate ? new Date(rawDate) : new Date();
      return {
        title: clean(value(b, ["title"])),
        link: link.trim(),
        description: clean(value(b, ["description","summary","content:encoded","content"])).slice(0, 420),
        published_at: Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
      };
    }).filter(x => x.title && /^https?:\/\//i.test(x.link));
}
function classify(title, description) {
  const t = `${title} ${description}`.toLowerCase();
  const rules = [
    ["Free Fire", /\bfree fire\b|\bffws\b|\bffpl\b/],
    ["PUBG Mobile", /\bpubg mobile\b|\bpmgc\b|\bpmpl\b/],
    ["Valorant", /\bvalorant\b|\bvct\b/],
    ["Mobile Legends", /\bmobile legends\b|\bmlbb\b|\bmpl\b/],
    ["Other", /\besports?\b|\bcompetitive gaming\b|\bcs2\b|\bcounter-strike\b|\bdota 2\b|\bleague of legends\b|\boverwatch\b|\brocket league\b|\btekken\b/]
  ];
  return rules.find(([, re]) => re.test(t))?.[0] || null;
}

let submitted = 0, skipped = 0, failed = 0;
for (const feed of feeds.filter(f => f.enabled)) {
  try {
    const res = await fetch(feed.url, {
      headers: {"user-agent":"EsportsNewsHubBot/1.0 (+https://esports-news-hub.netlify.app)"},
      signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const stories = parse(await res.text());
    if (!stories.length) throw new Error("No RSS/Atom entries found.");
    const rows = [];
    for (const s of stories) {
      const game = classify(s.title, s.description);
      if (!game) { skipped++; continue; }
      rows.push({
        title_en:s.title.slice(0,300), title_bn:null,
        summary_en:s.description || null, summary_bn:null,
        content_en:null, content_bn:null, source_name:feed.name,
        source_url:s.link, image_url:null, category:game, game,
        published_at:s.published_at, is_published:true
      });
    }
    if (rows.length) {
      const saved = await fetch(`${SUPABASE_URL}/rest/v1/news?on_conflict=source_url`, {
        method:"POST",
        headers:{
          "apikey":SUPABASE_SECRET_KEY,
          "Content-Type":"application/json",
          "Prefer":"resolution=ignore-duplicates,return=minimal"
        },
        body:JSON.stringify(rows),
        signal:AbortSignal.timeout(20000)
      });
      if (!saved.ok) throw new Error(`Supabase ${saved.status}: ${(await saved.text()).slice(0,250)}`);
      submitted += rows.length;
    }
    console.log(`${feed.name}: read ${stories.length}; submitted ${rows.length} matching items.`);
  } catch (e) {
    failed++;
    console.error(`${feed.name}: ${e.message}`);
  }
}
console.log(`Finished: ${submitted} submitted, ${skipped} filtered, ${failed} feed errors.`);
if (failed === feeds.filter(f => f.enabled).length) throw new Error("All RSS feeds failed.");
