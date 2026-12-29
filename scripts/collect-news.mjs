
import fs from "node:fs/promises";

// ============================================
// ESPORTS NEWS HUB | NEWS ENGINE 2.1
// RSS SOURCES + ARTICLE IMAGES
// ============================================

const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  throw new Error("Missing Supabase environment secrets.");
}

const feeds = JSON.parse(
  await fs.readFile(new URL("../feeds.json", import.meta.url), "utf8")
);

const MAX_PER_FEED = 12;
const REQUEST_TIMEOUT = 20000;

// ============================================
// XML HELPERS
// ============================================

function decodeEntities(text = "") {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
      String.fromCodePoint(parseInt(n, 16))
    )
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function getValue(block, names) {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(
      `<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`,
      "i"
    );

    const match = block.match(regex);
    if (match) return decodeEntities(match[1]).trim();
  }

  return "";
}

function getAttribute(block, tagNames, attribute) {
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const regex = new RegExp(
      `<${escaped}\\b([^>]*)>`,
      "gi"
    );

    for (const match of block.matchAll(regex)) {
      const attrRegex = new RegExp(
        `\\b${attribute}\\s*=\\s*["']([^"']+)["']`,
        "i"
      );

      const attr = match[1].match(attrRegex);
      if (attr) return decodeEntities(attr[1]).trim();
    }
  }

  return "";
}

function cleanText(text = "") {
  return decodeEntities(text)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function validImageUrl(value) {
  if (!value) return null;

  try {
    const url = new URL(value);

    if (!["http:", "https:"].includes(url.protocol)) {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

// ============================================
// ARTICLE IMAGE EXTRACTION
// ============================================

function extractImage(block) {
  // RSS media:content
  let image = getAttribute(block, ["media:content"], "url");

  // RSS media:thumbnail
  if (!image) {
    image = getAttribute(block, ["media:thumbnail"], "url");
  }

  // RSS enclosure
  if (!image) {
    const enclosure = getAttribute(block, ["enclosure"], "url");
    const type = getAttribute(block, ["enclosure"], "type");

    if (type.startsWith("image/")) {
      image = enclosure;
    }
  }

  // Image embedded inside RSS description/content
  if (!image) {
    const content = [
      getValue(block, ["content:encoded"]),
      getValue(block, ["description"]),
      getValue(block, ["summary"]),
      getValue(block, ["content"])
    ].join(" ");

    const imgMatch = content.match(
      /<img\b[^>]*\bsrc=["']([^"']+)["']/i
    );

    if (imgMatch) {
      image = decodeEntities(imgMatch[1]);
    }
  }

  // Some feeds use a featured image element.
  if (!image) {
    image = getValue(block, [
      "featured_image",
      "image"
    ]);
  }

  return validImageUrl(image);
}

// ============================================
// RSS / ATOM PARSER
// ============================================

function parseFeed(xml) {
  const entries = [
    ...xml.matchAll(
      /<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi
    )
  ];

  return entries.slice(0, MAX_PER_FEED).map(match => {
    const block = match[2];

    let link = getValue(block, ["link"]);

    if (!link) {
      link = getAttribute(block, ["link"], "href");
    }

    const rawDate = getValue(block, [
      "pubDate",
      "published",
      "updated",
      "dc:date"
    ]);

    const date = rawDate ? new Date(rawDate) : new Date();

    const content = [
      getValue(block, ["content:encoded"]),
      getValue(block, ["description"]),
      getValue(block, ["summary"]),
      getValue(block, ["content"])
    ].join(" ");

    return {
      title: cleanText(getValue(block, ["title"])),
      link: link.trim(),
      description: cleanText(content).slice(0, 420),
      image_url: extractImage(block),
      published_at: Number.isNaN(date.getTime())
        ? new Date().toISOString()
        : date.toISOString()
    };
  }).filter(story =>
    story.title &&
    /^https?:\/\//i.test(story.link)
  );
}

// ============================================
// GAME DETECTION
// ============================================

function classify(title, description, sourceName = "") {
  const text = `${title} ${description}`.toLowerCase();
  const source = sourceName.toLowerCase();

  const rules = [
    {
      game: "Free Fire",
      keywords: /\bfree fire\b|\bffws\b|\bffpl\b|\bffwc\b/
    },
    {
      game: "PUBG Mobile",
      keywords: /\bpubg mobile\b|\bpmgc\b|\bpmpl\b|\bpmsc\b/
    },
    {
      game: "Valorant",
      keywords: /\bvalorant\b|\bvct\b/
    },
    {
      game: "Mobile Legends",
      keywords: /\bmobile legends\b|\bmlbb\b/
    },
    {
      game: "Counter-Strike 2",
      keywords: /\bcs2\b|\bcounter[- ]strike(?:\s*2)?\b|\bcs:go\b/
    },
    {
      game: "League of Legends",
      keywords: /\bleague of legends\b|\blol esports\b|\blck\b|\blec\b|\blcs\b|\blpl\b/
    },
    {
      game: "Dota 2",
      keywords: /\bdota\s?2\b|\bthe international\b|\bdpc\b/
    },
    {
      game: "Overwatch 2",
      keywords: /\boverwatch(?:\s?2)?\b|\bowcs\b/
    },
    {
      game: "Rocket League",
      keywords: /\brocket league\b|\brlcs\b/
    },
    {
      game: "Apex Legends",
      keywords: /\bapex legends\b|\balgs\b/
    },
    {
      game: "Rainbow Six Siege",
      keywords: /\brainbow six\b|\br6 esports\b|\bsix invitational\b/
    }
  ];

  for (const rule of rules) {
    if (rule.keywords.test(text)) return rule.game;
  }

  if (source.includes("hltv")) {
    return "Counter-Strike 2";
  }

  if (/\besports?\b|\bcompetitive gaming\b/.test(text)) {
    return "Other";
  }

  return null;
}

// ============================================
// SUPABASE
// ============================================

async function saveStories(rows) {
  if (!rows.length) return;

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/news?on_conflict=source_url`,
    {
      method: "POST",
      headers: {
        apikey: SUPABASE_SECRET_KEY,
        "Content-Type": "application/json",
        Prefer: "resolution=ignore-duplicates,return=minimal"
      },
      body: JSON.stringify(rows),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT)
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(
      `Supabase ${response.status}: ${error.slice(0, 250)}`
    );
  }
}

// ============================================
// COLLECTOR
// ============================================

let attempted = 0;
let filtered = 0;
let failed = 0;
let imagesFound = 0;

const enabledFeeds = feeds.filter(feed => feed.enabled);

console.log("================================");
console.log("ESPORTS NEWS HUB NEWS ENGINE 2.1");
console.log("================================");

for (const feed of enabledFeeds) {
  try {
    console.log(`Checking: ${feed.name}`);

    const response = await fetch(feed.url, {
      headers: {
        "user-agent":
          "EsportsNewsHubBot/2.1 (+https://esports-news-hub.netlify.app)"
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT)
    });

    if (!response.ok) {
      throw new Error(`Feed HTTP ${response.status}`);
    }

    const xml = await response.text();
    const stories = parseFeed(xml);

    if (!stories.length) {
      throw new Error("No RSS/Atom entries found.");
    }

    const rows = [];

    for (const story of stories) {
      const game = classify(
        story.title,
        story.description,
        feed.name
      );

      if (!game) {
        filtered++;
        continue;
      }

      if (story.image_url) imagesFound++;

      rows.push({
        title_en: story.title.slice(0, 300),
        title_bn: null,

        summary_en: story.description || null,
        summary_bn: null,

        content_en: null,
        content_bn: null,

        source_name: feed.name,
        source_url: story.link,

        image_url: story.image_url,

        category: game,
        game,

        published_at: story.published_at,
        is_published: true
      });
    }

    await saveStories(rows);

    attempted += rows.length;

    console.log(
      `${feed.name}: ${stories.length} read, ` +
      `${rows.length} submitted, ` +
      `${rows.filter(story => story.image_url).length} with images.`
    );

  } catch (error) {
    failed++;
    console.error(`${feed.name} failed: ${error.message}`);
  }
}

// ============================================
// FINAL REPORT
// ============================================

console.log("================================");
console.log("COLLECTION COMPLETED");
console.log(`Submitted: ${attempted}`);
console.log(`Filtered: ${filtered}`);
console.log(`Images detected: ${imagesFound}`);
console.log(`Feed errors: ${failed}`);
console.log("================================");

if (
  enabledFeeds.length > 0 &&
  failed === enabledFeeds.length
) {
  throw new Error("All RSS feeds failed.");
}
