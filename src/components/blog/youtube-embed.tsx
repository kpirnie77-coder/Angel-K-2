/**
 * A YouTube video in an article, from a link on a line of its own. Uses the
 * privacy-enhanced youtube-nocookie.com player, loads lazily, and keeps the
 * plain link underneath for anyone the player doesn't work for.
 */
export function YouTubeEmbed({ id, title, url }: { id: string; title: string; url: string }) {
  const short = url.includes("/shorts/");
  return (
    <figure className="my-8">
      <div className={short ? "mx-auto aspect-[9/16] w-full max-w-[360px]" : "aspect-video w-full"}>
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}`}
          title={title}
          loading="lazy"
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          className="h-full w-full rounded-lg border-0"
        />
      </div>
      <figcaption className="mt-2 text-center text-base">
        <a href={url} rel="noopener">
          Watch &ldquo;{title}&rdquo; on YouTube<span className="sr-only"> (external site)</span>
        </a>
      </figcaption>
    </figure>
  );
}
