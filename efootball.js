
const SUPABASE_URL = window.ENV_SUPABASE_URL || "";
const SUPABASE_ANON_KEY = window.ENV_SUPABASE_ANON_KEY || "";

const $ = (id) => document.getElementById(id);

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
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

async function loadEfootballNews() {
  const status = $("efootballStatus");
  const grid = $("efootballNewsGrid");

  status.textContent = "Loading eFootball stories…";
  grid.innerHTML = "";

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    status.textContent = "News connection is not configured yet.";
    return;
  }

  const endpoint =
    SUPABASE_URL.replace(/\/$/, "") +
    "/rest/v1/news?select=id,title_en,summary_en,source_name,source_url,image_url,game,category,published_at" +
    "&is_published=eq.true" +
    "&game=eq.eFootball" +
    "&order=published_at.desc&limit=40";

  try {
    const response = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: "Bearer " + SUPABASE_ANON_KEY
      }
    });

    if (!response.ok) {
      throw new Error("News request failed");
    }

    const stories = await response.json();

    if (!stories.length) {
      status.textContent =
        "No eFootball stories have been collected yet. Check back after the next news update.";
      return;
    }

    status.textContent =
      `${stories.length} recent eFootball ${stories.length === 1 ? "story" : "stories"}`;

    grid.innerHTML = stories.map((story) => {
      const title = story.title_en || "Untitled story";
      const summary = story.summary_en ||
        "Open the original source to read the full report.";

      const sourceUrl = safeHttpUrl(story.source_url);
      const imageUrl = safeHttpUrl(story.image_url);
      const source = story.source_name || "Original publisher";
      const date = formatDate(story.published_at);

      return `
        <article class="news-card ff-news-card">

          ${
            imageUrl
              ? `<img loading="lazy"
                     src="${esc(imageUrl)}"
                     alt=""
                     referrerpolicy="no-referrer">`
              : `<div class="ff-image-placeholder">eFOOTBALL</div>`
          }

          <div class="card-body">
            <div class="tag">eFOOTBALL · INDEPENDENT REPORT</div>

            <h3>
              ${
                sourceUrl
                  ? `<a href="${esc(sourceUrl)}"
                        target="_blank"
                        rel="noopener noreferrer">${esc(title)}</a>`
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
    status.textContent =
      "Could not load eFootball news. Please try again later.";
  }
}

$("efootballRefresh").addEventListener("click", loadEfootballNews);
$("efootballYear").textContent = new Date().getFullYear();

loadEfootballNews();
