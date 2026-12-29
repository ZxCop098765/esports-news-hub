
const SUPABASE_URL = window.ENV_SUPABASE_URL || "";
const SUPABASE_ANON_KEY = window.ENV_SUPABASE_ANON_KEY || "";

const $ = id => document.getElementById(id);

// ============================================
// HELPERS
// ============================================

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function safeHttpUrl(value) {
  try {
    const url = new URL(value);

    return ["http:", "https:"].includes(url.protocol)
      ? url.href
      : "";
  } catch {
    return "";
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

    const googleDomain = googleHosts.some(domain =>
      host === domain || host.endsWith("." + domain)
    );

    const brandingPath =
      /googlelogo|google-news-logo|google_news_logo|news-logo|favicon|branding/i
        .test(path);

    return googleDomain || brandingPath;

  } catch {
    return true;
  }
}

// ============================================
// DATE
// ============================================

function formatDate(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleDateString("en-BD", {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}

// ============================================
// FREE FIRE IMAGE
// ============================================

function createFreeFireImage(value, title) {
  const safeImage = safeHttpUrl(value);

  const image = safeImage && !isGoogleImage(safeImage)
    ? safeImage
    : "";

  const fallback = `
    <div class="ff-image-placeholder">
      <span>FREE FIRE</span>
      <small>ESPORTS NEWS HUB</small>
    </div>
  `;

  if (!image) return fallback;

  return `
    <div class="ff-image-container">
      <img
        src="${esc(image)}"
        alt="${esc(title || "Free Fire news")}"
        loading="lazy"
        referrerpolicy="no-referrer"
        onerror="this.hidden=true;this.nextElementSibling.hidden=false"
      >
      <div class="ff-image-placeholder" hidden>
        <span>FREE FIRE</span>
        <small>ESPORTS NEWS HUB</small>
      </div>
    </div>
  `;
}

// ============================================
// LOAD FREE FIRE NEWS
// ============================================

async function loadFreeFireNews() {
  const status = $("ffStatus");
  const grid = $("ffNewsGrid");

  if (!status || !grid) return;

  status.textContent = "Loading Free Fire stories…";
  grid.innerHTML = "";

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    status.textContent = "News connection is not configured yet.";
    return;
  }

  const endpoint =
    SUPABASE_URL.replace(/\/$/, "") +
    "/rest/v1/news?select=id,title_en,summary_en,source_name,source_url,image_url,game,category,published_at" +
    "&is_published=eq.true" +
    "&game=eq.Free%20Fire" +
    "&order=published_at.desc&limit=40";

  try {
    const response = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: "Bearer " + SUPABASE_ANON_KEY
      },
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("News request failed: " + response.status);
    }

    const stories = await response.json();

    if (!stories.length) {
      status.textContent =
        "No Free Fire stories have been collected yet.";
      return;
    }

    status.textContent =
      `${stories.length} recent Free Fire stories`;

    grid.innerHTML = stories.map(story => {
      const title = story.title_en || "Untitled story";

      const summary = story.summary_en ||
        "Open the original source to read the full report.";

      const sourceUrl = safeHttpUrl(story.source_url);

      const source = story.source_name ||
        "Original publisher";

      const date = formatDate(story.published_at);

      const imageMarkup = createFreeFireImage(
        story.image_url,
        title
      );

      return `
        <article class="news-card ff-news-card">

          ${imageMarkup}

          <div class="card-body">

            <div class="tag">
              FREE FIRE · INDEPENDENT REPORT
            </div>

            <h3>
              ${
                sourceUrl
                  ? `<a href="${esc(sourceUrl)}"
                        target="_blank"
                        rel="noopener noreferrer">
                        ${esc(title)}
                     </a>`
                  : esc(title)
              }
            </h3>

            <p>${esc(summary)}</p>

            <div class="meta">
              Source: ${esc(source)}
              ${date ? " · " + esc(date) : ""}
            </div>

            ${
              sourceUrl
                ? `<a class="ff-read-link"
                      href="${esc(sourceUrl)}"
                      target="_blank"
                      rel="noopener noreferrer">
                      READ ORIGINAL REPORT ↗
                   </a>`
                : ""
            }

          </div>
        </article>
      `;
    }).join("");

  } catch (error) {
    console.error("Free Fire news error:", error);

    status.textContent =
      "Could not load Free Fire news. Please try again later.";
  }
}

// ============================================
// EVENTS
// ============================================

$("ffRefresh")?.addEventListener(
  "click",
  loadFreeFireNews
);

if ($("ffYear")) {
  $("ffYear").textContent = new Date().getFullYear();
}

loadFreeFireNews();
