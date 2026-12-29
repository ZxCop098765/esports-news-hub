
import fs from "node:fs/promises";

// ============================================
// ESPORTS NEWS HUB
// NEWS COLLECTOR 5.0
// ============================================

const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  throw new Error("Missing Supabase environment secrets.");
}

const ALLOWED_GAMES = [
  "Free Fire",
  "PUBG Mobile",
  "eFootball"
];

const MAX_PER_FEED = 12;
const MAX_IMAGE_LOOKUPS_PER_FEED = 5;
const REQUEST_TIMEOUT = 20000;

// ============================================
// LOAD FEEDS
// ============================================

const feedConfig = JSON.parse(
  await fs.readFile(
    new URL("../feeds.json", import.meta.url),
    "utf8"
  )
);

const feeds = Array.isArray(feedConfig)
  ? feedConfig
  : feedConfig.feeds;

if (!Array.isArray(feeds)) {
  throw new Error("Invalid feeds.json: expected a feeds array.");
}

// ============================================
// HELPERS
// ============================================

function decodeEntities(text = "") {
  return String(text)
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

function validUrl(value) {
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
// GOOGLE IMAGE FILTER
// ============================================

function isGoogleImage(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const path = url.pathname.toLowerCase();

    const googleHosts = [
      "google.com",
      "gstatic.com",
      "googleusercontent.com",
      "googleapis.com"
    ];

    const isGoogleDomain = googleHosts.some(domain =>
      host === domain || host.endsWith("." + domain)
    );

    const isGoogleBranding =
      /googlelogo|google-news-logo|google_news_logo|news-logo|favicon|branding/i
        .test(path);

    return isGoogleDomain || isGoogleBranding;

  } catch {
    return true;
  }
}

function isGoogleHost(value) {
  try {
    const host = new URL(value).hostname.toLowerCase();

    return (
      host === "google.com" ||
      host.endsWith(".google.com")
    );

  } catch {
    return false;
  }
}

// ============================================
// RSS IMAGE EXTRACTION
// ============================================

function extractImage(block) {
  let image = getAttribute(
    block,
    ["media:content"],
    "url"
  );

  if (!image) {
    image = getAttribute(
      block,
      ["media:thumbnail"],
      "url"
    );
  }

  if (!image) {
    const enclosure = getAttribute(
      block,
      ["enclosure"],
      "url"
    );

    const type = getAttribute(
      block,
      ["enclosure"],
      "type"
    );

    if (type.startsWith("image/")) {
      image = enclosure;
    }
  }

  if (!image) {
    const content = [
      getValue(block, ["content:encoded"]),
      getValue(block, ["description"]),
      getValue(block, ["summary"]),
      getValue(block, ["content"])
    ].join(" ");

    const match = content.match(
      /<img\b[^>]*\bsrc=["']([^"']+)["']/i
    );

    if (match) image = decodeEntities(match[1]);
  }

  if (!image) {
    image = getValue(block, [
      "featured_image",
      "image"
    ]);
  }

  const safeImage = validUrl(image);

  if (!safeImage || isGoogleImage(safeImage)) {
    return null;
  }

  return safeImage;
}

// ============================================
// ARTICLE PAGE IMAGE EXTRACTION
// ============================================

function getMetaContent(html, wantedNames) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];

  for (const tag of tags) {
    const name =
      tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]
        ?.toLowerCase();

    if (!name || !wantedNames.includes(name)) continue;

    const content =
      tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1];

    if (content) return decodeEntities(content);
  }

  return null;
}

async function extractPageImage(articleUrl) {
  try {
    const response = await fetch(articleUrl, {
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; EsportsNewsHub/5.0)",
        "accept": "text/html,application/xhtml+xml"
      },
      redirect: "follow",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT)
    });

    if (!response.ok) return null;

    // Never extract images from a Google News wrapper page.
    if (isGoogleHost(response.url)) {
      console.log("Skipped Google News wrapper page.");
      return null;
    }

    const contentType =
      response.headers.get("content-type") || "";

    if (!contentType.includes("text/html")) {
      return null;
    }

    const html = (await response.text()).slice(0, 1500000);

    const image = getMetaContent(html, [
      "og:image",
      "og:image:url",
      "twitter:image",
      "twitter:image:src"
    ]);

    if (!image) return null;

    let absoluteImage;

    try {
      absoluteImage = new URL(image, response.url).href;
    } catch {
      return null;
    }

    const safeImage = validUrl(absoluteImage);

    if (!safeImage || isGoogleImage(safeImage)) {
      console.log("Skipped Google branding image.");
      return null;
    }

    return safeImage;

  } catch (error) {
    console.log(`Image lookup skipped: ${error.message}`);
    return null;
  }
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

  return entries
    .slice(0, MAX_PER_FEED)
    .map(match => {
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
        link: validUrl(link),
        description: cleanText(content).slice(0, 420),
        image_url: extractImage(block),
        published_at: Number.isNaN(date.getTime())
          ? new Date().toISOString()
          : date.toISOString()
      };
    })
    .filter(story => story.title && story.link);
}

// ============================================
// GAME CLASSIFICATION
// ============================================

function classify(title, description) {
  const text = `${title} ${description}`.toLowerCase();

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
      game: "eFootball",
      keywords: /\befootball\b|\be-football\b|\bpes esports\b|\bpes league\b/
    }
  ];

  for (const rule of rules) {
    if (rule.keywords.test(text)) return rule.game;
  }

  return null;
}

// ============================================
// SUPABASE INSERT
// ============================================

async function saveStories(rows) {
  if (!rows.length) return;

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/news?on_conflict=source_url`,
    {
      method: "POST",
      headers: {
        apikey: SUPABASE_SECRET_KEY,
        Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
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
      `Supabase insert ${response.status}: ${error.slice(0, 300)}`
    );
  }
}

// ============================================
// UPDATE EXISTING STORY IMAGES
// ============================================

async function updateExistingImages(rows) {
  const imageRows = rows.filter(row =>
    row.image_url && !isGoogleImage(row.image_url)
  );

  let updated = 0;

  for (const row of imageRows) {
    try {
      const url = new URL(`${SUPABASE_URL}/rest/v1/news`);

      url.searchParams.set(
        "source_url",
        `eq.${row.source_url}`
      );

      const response = await fetch(url, {
        method: "PATCH",
        headers: {
          apikey: SUPABASE_SECRET_KEY,
          Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal"
        },
        body: JSON.stringify({
          image_url: row.image_url
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT)
      });

      if (response.ok) {
        updated++;
      } else {
        console.log(`Image update failed: HTTP ${response.status}`);
      }

    } catch (error) {
      console.log(`Image update skipped: ${error.message}`);
    }
  }

  return updated;
}

// ============================================
// SOURCE REGISTRY
// ============================================

const enabledFeeds = feeds.filter(feed => {
  if (!feed.enabled) return false;
  if ((feed.type || "rss") !== "rss") return false;

  if (feed.game) {
    return ALLOWED_GAMES.includes(feed.game);
  }

  return true;
});

const websiteSources = feeds.filter(
  feed => feed.type === "website"
);

const disabledFeeds = feeds.filter(feed =>
  feed.enabled &&
  feed.game &&
  !ALLOWED_GAMES.includes(feed.game)
);

// ============================================
// STATISTICS
// ============================================

let attempted = 0;
let filtered = 0;
let failed = 0;
let imagesFound = 0;
let imagesUpdated = 0;

console.log("================================");
console.log("ESPORTS NEWS HUB NEWS ENGINE 5.0");
console.log("================================");

console.log("Supported games:");

for (const game of ALLOWED_GAMES) {
  console.log(`- ${game}`);
}

console.log(`Registered sources: ${feeds.length}`);
console.log(`Enabled RSS sources: ${enabledFeeds.length}`);
console.log(`Excluded game sources: ${disabledFeeds.length}`);
console.log(`Website adapters pending: ${websiteSources.length}`);

console.log("================================");

// ============================================
// COLLECT NEWS
// ============================================

for (const feed of enabledFeeds) {
  try {
    console.log(`Checking: ${feed.name}`);

    const response = await fetch(feed.url, {
      headers: {
        "user-agent": "EsportsNewsHubBot/5.0",
        "accept": "application/rss+xml, application/xml, text/xml"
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

    // Find genuine publisher thumbnails for stories
    // that do not already have a usable RSS image.
    const missingImages = stories
      .filter(story => !story.image_url)
      .slice(0, MAX_IMAGE_LOOKUPS_PER_FEED);

    for (const story of missingImages) {
      story.image_url = await extractPageImage(story.link);
    }

    const rows = [];

    for (const story of stories) {
      const game = feed.game || classify(
        story.title,
        story.description
      );

      if (!ALLOWED_GAMES.includes(game)) {
        filtered++;
        continue;
      }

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

    const updated = await updateExistingImages(rows);

    attempted += rows.length;

    imagesFound += rows.filter(
      story => story.image_url
    ).length;

    imagesUpdated += updated;

    console.log(
      `${feed.name}: ${stories.length} read, ` +
      `${rows.length} accepted, ` +
      `${rows.filter(story => story.image_url).length} with images, ` +
      `${updated} image records updated.`
    );

  } catch (error) {
    failed++;

    console.error(
      `${feed.name} failed: ${error.message}`
    );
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
console.log(`Existing image records updated: ${imagesUpdated}`);
console.log(`RSS feed errors: ${failed}`);
console.log(`Website adapters pending: ${websiteSources.length}`);
console.log("================================");

if (enabledFeeds.length > 0 && failed === enabledFeeds.length) {
  throw new Error("All enabled RSS feeds failed.");
}
