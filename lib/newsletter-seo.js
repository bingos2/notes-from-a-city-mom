const ORIGIN = "https://www.citymomnotes.com";
const BRAND = "Notes from a City Mom";
const escapeHtml = value => String(value)
  .replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export function seoHead(head, published, issue) {
  const {slug, headline, description, datePublished, imagePath} = issue;
  const url = `${ORIGIN}/newsletters/${slug}`;
  const image = `${ORIGIN}${imagePath}`;
  const meta = (key, value, attr = "property") =>
    `<meta ${attr}="${key}" content="${escapeHtml(value)}">`;
  const article = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline, description, datePublished,
    image: [image],
    mainEntityOfPage: {"@type": "WebPage", "@id": url},
    author: {"@type": "Organization", name: BRAND, url: `${ORIGIN}/`},
    publisher: {"@type": "Organization", name: BRAND},
    inLanguage: "en-US"
  };
  const tags = [
    `<link rel="canonical" href="${url}">`,
    meta("og:type", published ? "article" : "website"),
    meta("og:title", headline),
    meta("og:description", description),
    meta("og:image", image),
    meta("og:url", url),
    meta("og:site_name", BRAND),
    meta("twitter:card", "summary_large_image", "name"),
    meta("twitter:title", headline, "name"),
    meta("twitter:description", description, "name"),
    meta("twitter:image", image, "name"),
    published ? `<script type="application/ld+json">${JSON.stringify(article).replace(/</g, "\\u003c")}</script>` : ""
  ].join("\n");
  return head
    .replace(/<link\s+rel="canonical"[^>]*>/gi, "")
    .replace(/<meta\s+property="og:[^"]+"[^>]*>/gi, "")
    .replace(/<\/head>/i, () => tags + "\n</head>");
}
