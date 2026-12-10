import { formatPhone } from "@/lib/normalize";
import { LANDING_PAGES } from "@/data/landing-pages";

/** Message-matched block for Google Ads landing pages; renders nothing on other paths. */
export function LandingBlock({ path }: { path: string }) {
  const lp = LANDING_PAGES[path];
  if (!lp) return null;
  const phone = process.env.LANDING_PHONE;
  return (
    <section aria-labelledby="landing-h" className="mt-6 max-w-3xl rounded-lg border-2 border-primary p-5">
      <h2 id="landing-h" className="text-2xl font-bold">
        {lp.headline}
      </h2>
      <ul className="mt-3 list-disc space-y-1 pl-6 text-lg">
        {lp.points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <a href="#results-heading" data-gtag="landing_cta" className="inline-flex min-h-12 items-center rounded-md bg-primary px-6 text-lg font-semibold text-primary-foreground hover:bg-primary-hover">
          {lp.cta}
        </a>
        {phone ? (
          <p className="text-lg">
            Questions about the directory?{" "}
            <a href={`tel:${phone}`} className="link font-semibold" data-gtag="call_click">
              {formatPhone(phone) ?? phone}
            </a>
          </p>
        ) : null}
      </div>
    </section>
  );
}
