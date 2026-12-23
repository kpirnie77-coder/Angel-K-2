import Image from "next/image";
import { avatarHue, initials } from "@/lib/avatar";

/** Logo when we have one; otherwise deterministic initials. Decorative: the name is always shown as text beside it. */
export function Avatar({ name, src, size = 64, eager = false }: { name: string; src?: string | null; size?: number; eager?: boolean }) {
  if (src) {
    return <Image src={src} alt="" width={size} height={size} sizes={`${size}px`} loading={eager ? "eager" : undefined} className="rounded-md border border-border bg-white object-contain" style={{ width: size, height: size }} />;
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-md font-bold text-white"
      style={{ width: size, height: size, background: `hsl(${avatarHue(name)} 55% 30%)`, fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  );
}
