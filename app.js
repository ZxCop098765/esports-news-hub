
const SUPABASE_URL = "https://khvrlgxbbvquextteggp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_GG6Jvfvgd3X0TDdjEPwaIw_tEHpvkVy";

const state = {
  lang: "bn",
  game: ""
};

const $ = id => document.getElementById(id);

const translations = {
  bn: {
    heroLine1: "বাংলাদেশের esports খবর,",
    heroLine2: "এক জায়গায়।",
    heroText: "Free Fire, PUBG Mobile ও eFootball-এর সর্বশেষ খবর, টুর্নামেন্ট আপডেট এবং প্রতিযোগিতার গল্প।",
    heroLink: "গেমগুলো দেখুন ↓",
    navLatest: "সর্বশেষ",
    gamesEyebrow: "তোমার পছন্দের গেম",
    gamesTitle: "GAME HUBS",
    gamesDescription: "তিনটি গেম। এক জায়গায় সব গুরুত্বপূর্ণ esports আপডেট।",
    ffCardText: "বাংলাদেশের Free Fire esports, দল ও টুর্নামেন্টের খবর।",
    pubgCardText: "PUBG Mobile-এর প্রতিযোগিতা, দল ও টুর্নামেন্ট।",
    efootballCardText: "eFootball প্রতিযোগিতা, কমিউনিটি ও আপডেট।",
    cardAction: "হাব দেখুন →",
    sectionEyebrow: "সর্বশেষ আপডেট",
    sectionTitle: "সর্বশেষ খবর",
    allGames: "সব গেম",
    aboutEyebrow: "আমাদের লক্ষ্য",
    aboutTitle: "বাংলাদেশের esports কমিউনিটির জন্য।",
    aboutText: "Free Fire, PUBG Mobile ও eFootball নিয়ে নির্ভরযোগ্য খবর, টুর্নামেন্ট আপডেট এবং কমিউনিটির গুরুত্বপূর্ণ গল্প এক জায়গায় তুলে ধরাই আমাদের লক্ষ্য।",
    loading: "সর্বশেষ খবর লোড হচ্ছে…",
    empty: "এখনো কোনো প্রকাশিত খবর পাওয়া যায়নি।",
    error: "খবর লোড করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করো।",
    source: "সূত্র",
    readMore: "খবরটি পড়ুন →"
  },

  en: {
    heroLine1: "Bangladesh esports news,",
    heroLine2: "all in one place.",
    heroText: "The latest news, tournament updates and competitive stories from Free Fire, PUBG Mobile and eFootball.",
    heroLink: "EXPLORE THE GAMES ↓",
    navLatest: "Latest",
    gamesEyebrow: "CHOOSE YOUR GAME",
    gamesTitle: "GAME HUBS",
    gamesDescription: "Three games. One place for the stories that matter.",
    ffCardText: "Bangladesh Free Fire esports, teams and tournament coverage.",
    pubgCardText: "PUBG Mobile competitions, teams and tournaments.",
    efootballCardText: "eFootball competitions, community stories and updates.",
    cardAction: "EXPLORE HUB →",
    sectionEyebrow: "WHAT'S HAPPENING",
    sectionTitle: "Latest news",
    allGames: "All games",
    aboutEyebrow: "OUR MISSION",
    aboutTitle: "Built for Bangladesh's esports community.",
    aboutText: "Our goal is to bring reliable news, tournament updates and important community stories from Free Fire, PUBG Mobile and eFootball together in one place.",
    loading: "Loading latest stories…",
    empty: "No published stories yet.",
    error: "Could not load news. Please try again shortly.",
    source: "Source",
    readMore: "READ STORY →"
  }
};

// ============================================
// LANGUAGE SYSTEM
// ============================================

function applyLanguage() {
  const t = translations[state.lang];

  document.documentElement.lang = state.lang;

  const fields = [
    "heroLine1",
    "heroLine2",
    "heroText",
    "heroLink",
    "navLatest",
    "gamesEyebrow",
    "gamesTitle",
    "gamesDescription",
    "ffCardText",
    "pubgCardText",
    "efootballCardText",
    "sectionEyebrow",
    "sectionTitle",
    "aboutEyebrow",
    "aboutTitle",
    "aboutText"
  ];

  fields.forEach(id => {
    const element = $(id);
    if (element) element.textContent = t[id];
  });

  [
    "ffCardAction",
    "pubgCardAction",
    "efootballCardAction"
  ].forEach(id => {
    const element = $(id);
    if (element) element.textContent = t.cardAction;
  });

  const filter = $("gameFilter");

  if (filter && filter.options.length) {
    filter.options[0].textContent = t.allGames;
  }

  $("bnBtn")?.classList.toggle("active", state.lang === "bn");
  $("enBtn")?.classList.toggle("active", state.lang === "en");

  $("bnBtn")?.setAttribute("aria-pressed", String(state.lang === "bn"));
  $("enBtn")?.setAttribute("aria-pressed", String(state.lang === "en"));

  loadNews();
}

// ============================================
// SECURITY HELPERS
// ============================================

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function safeURL(value) {
  try {
    const url = new URL(value);

    if (url.protocol === "https:" || url.protocol === "http:") {
      return url.href;
    }

    return "";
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

// ============================================
// GAME IMAGE FALLBACKS
// ============================================

const gameVisuals = {
  "Free Fire": {
    short: "FF",
    className: "visual-free-fire"
  },

  "PUBG Mobile": {
    short: "PUBG",
    className: "visual-pubg"
  },

  "eFootball": {
    short: "eF",
    className: "visual-efootball"
  }
};

function createNewsImage(item, title) {
  const game = gameVisuals[item.game] || {
    short: "ESPORTS",
    className: "visual-esports"
  };

  const rawImage = safeURL(item.image_url);

  // Ignore old Google logo URLs already stored in Supabase.
  const image = rawImage && !isGoogleImage(rawImage)
    ? rawImage
    : "";

  const fallback = `
    <div class="news-image-fallback ${game.className}" hidden>
      <span>${escapeHTML(game.short)}</span>
      <small>ESPORTS NEWS</small>
    </div>
  `;

  if (!image) {
    return `
      <div class="news-image-wrap">
        <div class="news-image-fallback ${game.className}">
          <span>${escapeHTML(game.short)}</span>
          <small>ESPORTS NEWS</small>
        </div>
      </div>
    `;
  }

  return `
    <div class="news-image-wrap">
      <img
        loading="lazy"
        src="${escapeHTML(image)}"
        alt="${escapeHTML(title || "Esports news")}"
        onerror="this.hidden=true;this.nextElementSibling.hidden=false"
      >
      ${fallback}
    </div>
  `;
}

// ============================================
// LOAD NEWS FROM SUPABASE
// ============================================

async function loadNews() {
  const status = $("status");
  const grid = $("newsGrid");

  if (!status || !grid) return;

  const t = translations[state.lang];

  status.textContent = t.loading;
  grid.innerHTML = "";

  try {
    let endpoint =
      SUPABASE_URL +
      "/rest/v1/news?select=id,title_en,title_bn,summary_en,summary_bn,source_name,source_url,image_url,game,category,published_at" +
      "&is_published=eq.true" +
      "&order=published_at.desc" +
      "&limit=30";

    const allowedGames = [
      "Free Fire",
      "PUBG Mobile",
      "eFootball"
    ];

    if (state.game && allowedGames.includes(state.game)) {
      endpoint += "&game=eq." + encodeURIComponent(state.game);
    } else {
      endpoint += "&game=in.(Free%20Fire,PUBG%20Mobile,eFootball)";
    }

    const response = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: "Bearer " + SUPABASE_ANON_KEY
      }
    });

    if (!response.ok) {
      throw new Error("Supabase request failed: " + response.status);
    }

    const news = await response.json();

    if (!news.length) {
      status.textContent = t.empty;
      return;
    }

    status.textContent = "";

    grid.innerHTML = news.map(item => {
      const title = state.lang === "bn"
        ? item.title_bn || item.title_en
        : item.title_en || item.title_bn;

      const summary = state.lang === "bn"
        ? item.summary_bn || item.summary_en
        : item.summary_en || item.summary_bn;

      const source = safeURL(item.source_url);

      const date = item.published_at
        ? new Date(item.published_at).toLocaleDateString(
            state.lang === "bn" ? "bn-BD" : "en-US",
            {
              year: "numeric",
              month: "short",
              day: "numeric"
            }
          )
        : "";

      const imageMarkup = createNewsImage(item, title);

      return `
        <article class="news-card">

          ${imageMarkup}

          <div class="card-body">

            <div class="tag">
              ${escapeHTML(item.game || item.category || "Esports")}
            </div>

            <h3>
              ${source ? `
                <a
                  href="${escapeHTML(source)}"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  ${escapeHTML(title || "Untitled story")}
                </a>
              ` : escapeHTML(title || "Untitled story")}
            </h3>

            <p>${escapeHTML(summary || "")}</p>

            <div class="meta">
              ${escapeHTML(item.source_name || t.source)}
              ${date ? " · " + escapeHTML(date) : ""}
            </div>

            ${source ? `
              <a
                class="news-read-link"
                href="${escapeHTML(source)}"
                target="_blank"
                rel="noopener noreferrer"
              >
                ${escapeHTML(t.readMore)}
              </a>
            ` : ""}

          </div>
        </article>
      `;
    }).join("");

  } catch (error) {
    console.error("News loading error:", error);
    status.textContent = t.error;
  }
}

// ============================================
// EVENT LISTENERS
// ============================================

$("bnBtn")?.addEventListener("click", () => {
  state.lang = "bn";
  applyLanguage();
});

$("enBtn")?.addEventListener("click", () => {
  state.lang = "en";
  applyLanguage();
});

$("gameFilter")?.addEventListener("change", event => {
  state.game = event.target.value;
  loadNews();
});

if ($("year")) {
  $("year").textContent = new Date().getFullYear();
}

// ============================================
// START WEBSITE
// ============================================

applyLanguage();
