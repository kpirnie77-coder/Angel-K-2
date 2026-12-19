/** Share links for one article. Each network builds its preview from the page's Open Graph tags. */
export function shareLinks({ url, title, summary }: { url: string; title: string; summary?: string | null }) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const body = encodeURIComponent(`${summary ? `${summary}\n\n` : ""}Read it on IdahoLegal.org: ${url}`);
  return {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${u}`,
    x: `https://x.com/intent/post?text=${t}&url=${u}`,
    reddit: `https://www.reddit.com/submit?url=${u}&title=${t}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`,
    email: `mailto:?subject=${t}&body=${body}`,
  };
}
