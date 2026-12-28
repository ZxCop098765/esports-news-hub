const SUPABASE_URL = window.ENV_SUPABASE_URL || "";
const SUPABASE_ANON_KEY = window.ENV_SUPABASE_ANON_KEY || "";
const state = { lang: "en", category: "" };
const $ = (id) => document.getElementById(id);

const copy = {
  en: { line1:"The world of esports,",line2:"all in one hub.",hero:"Breaking updates, tournament stories and competitive insights.",link:"EXPLORE LATEST NEWS ↓",eyebrow:"WHAT'S HAPPENING",title:"Latest news",aboutTitle:"Competitive gaming deserves better coverage.",aboutText:"Esports News Hub brings Bangladesh and global esports updates together, with clear reporting in English and Bangla.",loading:"Loading latest stories…",empty:"No published stories yet. New stories will appear here when the news feed is connected.",error:"Could not load news. Please check the Supabase settings." },
  bn: { line1:"Esports দুনিয়ার খবর,",line2:"এক জায়গায়।",hero:"সর্বশেষ আপডেট, টুর্নামেন্টের খবর এবং প্রতিযোগিতামূলক বিশ্লেষণ।",link:"সর্বশেষ খবর দেখুন ↓",eyebrow:"এখন কী ঘটছে",title:"সর্বশেষ খবর",aboutTitle:"Esports deserves better coverage.",aboutText:"বাংলাদেশ ও আন্তর্জাতিক esports-এর খবর এক জায়গায়, বাংলা ও ইংরেজিতে।",loading:"সর্বশেষ খবর লোড হচ্ছে…",empty:"এখনো কোনো প্রকাশিত খবর নেই। নিউজ ফিড যুক্ত হলে এখানে খবর দেখা যাবে।",error:"খবর লোড করা যায়নি। Supabase সেটিংস পরীক্ষা করুন।" }
};

function applyLanguage() {
  const t = copy[state.lang];
  $("heroLine1").textContent=t.line1; $("heroLine2").textContent=t.line2; $("heroText").textContent=t.hero;
  $("heroLink").textContent=t.link; $("sectionEyebrow").textContent=t.eyebrow; $("sectionTitle").textContent=t.title;
  $("aboutTitle").textContent=t.aboutTitle; $("aboutText").textContent=t.aboutText;
  $("enBtn").classList.toggle("active",state.lang==="en"); $("bnBtn").classList.toggle("active",state.lang==="bn");
  loadNews();
}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function loadNews(){
  const status=$("status"), grid=$("newsGrid"), t=copy[state.lang];
  status.textContent=t.loading; grid.innerHTML="";
  if(!SUPABASE_URL || !SUPABASE_ANON_KEY){status.textContent="Supabase connection settings are not configured yet.";return;}
  try{
    let url=SUPABASE_URL.replace(/\/$/,"")+"/rest/v1/news?select=id,title_en,title_bn,summary_en,summary_bn,source_name,source_url,image_url,category,game,published_at&is_published=eq.true&order=published_at.desc&limit=30";
    if(state.category) url+="&category=eq."+encodeURIComponent(state.category);
    const res=await fetch(url,{headers:{apikey:SUPABASE_ANON_KEY,Authorization:"Bearer "+SUPABASE_ANON_KEY}});
    if(!res.ok) throw new Error("Supabase request failed");
    const rows=await res.json();
    if(!rows.length){status.textContent=t.empty;return;}
    status.textContent="";
    grid.innerHTML=rows.map(n=>{
      const title=state.lang==="bn"?(n.title_bn||n.title_en):(n.title_en||n.title_bn);
      const summary=state.lang==="bn"?(n.summary_bn||n.summary_en):(n.summary_en||n.summary_bn);
      const date=n.published_at?new Date(n.published_at).toLocaleDateString(state.lang==="bn"?"bn-BD":"en-US",{year:"numeric",month:"short",day:"numeric"}):"";
      return `<article class="news-card">${n.image_url?`<img loading="lazy" src="${esc(n.image_url)}" alt="">`:""}<div class="card-body"><div class="tag">${esc(n.game||n.category||"Esports")}</div><h3><a href="${esc(n.source_url)}" target="_blank" rel="noopener noreferrer">${esc(title||"Untitled story")}</a></h3><p>${esc(summary||"")}</p><div class="meta">${esc(n.source_name||"Source")} ${date?" · "+esc(date):""}</div></div></article>`;
    }).join("");
  }catch(e){status.textContent=t.error;}
}
$("enBtn").addEventListener("click",()=>{state.lang="en";applyLanguage();});
$("bnBtn").addEventListener("click",()=>{state.lang="bn";applyLanguage();});
$("category").addEventListener("change",e=>{state.category=e.target.value;loadNews();});
$("year").textContent=new Date().getFullYear();
applyLanguage();
