// Order matters: the first matching category wins.
// A rule "site.com" matches that domain and its subdomains; "site.com/path" also requires the path prefix.
export const CATEGORIES = [
  { name: "Development", color: "blue", sites: ["github.com","gitlab.com","bitbucket.org","stackoverflow.com","stackexchange.com","developer.android.com","developer.mozilla.org","npmjs.com","pypi.org","kotlinlang.org","arduino.cc","console.firebase.google.com","codepen.io","localhost","127.0.0.1"] },
  { name: "AI Tools", color: "purple", sites: ["claude.ai","chatgpt.com","gemini.google.com","perplexity.ai","copilot.microsoft.com"] },
  { name: "Mail & Chat", color: "red", sites: ["mail.google.com","outlook.live.com","outlook.office.com","web.whatsapp.com","web.telegram.org","slack.com","discord.com","teams.microsoft.com","meet.google.com","zoom.us"] },
  { name: "Docs & Work", color: "cyan", sites: ["docs.google.com","drive.google.com","calendar.google.com","notion.so","office.com","sharepoint.com","trello.com","figma.com","canva.com","dropbox.com"] },
  { name: "Learning", color: "green", sites: ["wikipedia.org","coursera.org","udemy.com","edx.org","nptel.ac.in","khanacademy.org","geeksforgeeks.org","w3schools.com","leetcode.com","hackerrank.com","medium.com"] },
  { name: "Video & Music", color: "pink", sites: ["youtube.com","netflix.com","primevideo.com","hotstar.com","twitch.tv","spotify.com"] },
  { name: "Social", color: "orange", sites: ["facebook.com","instagram.com","x.com","twitter.com","linkedin.com","reddit.com","quora.com","pinterest.com"] },
  { name: "Shopping", color: "yellow", sites: ["amazon.com","amazon.in","flipkart.com","myntra.com","ebay.com","meesho.com","aliexpress.com"] },
  { name: "News", color: "grey", sites: ["news.google.com","bbc.com","cnn.com","thehindu.com","ndtv.com","indiatimes.com","news.ycombinator.com"] }
];
const OTHER = { name: "Other", color: "grey" };

function matches(url, rule) {
  const [domain, ...rest] = rule.toLowerCase().split("/");
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== domain && !host.endsWith("." + domain)) return false;
  return url.pathname.toLowerCase().startsWith("/" + rest.join("/"));
}

// custom: [{ site, category }]. User rules are checked before the built-in ones.
export function categorize(address, custom = []) {
  let url;
  try { url = new URL(address); } catch { return OTHER.name; }
  if (!/^https?:$/.test(url.protocol)) return OTHER.name;
  // The longest matching rule is the most specific one.
  const best = list => list.filter(r => matches(url, r.site)).sort((a, b) => b.site.length - a.site.length)[0];
  const builtIn = CATEGORIES.flatMap(c => c.sites.map(site => ({ site, category: c.name })));
  return (best(custom) || best(builtIn))?.category ?? OTHER.name;
}

export function colorOf(name) {
  return CATEGORIES.find(c => c.name === name)?.color ?? OTHER.color;
}

