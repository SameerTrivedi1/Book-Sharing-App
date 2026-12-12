import type { Dictionary } from "@/i18n/dictionaries";

export default function SiteFooter({ dict }: { dict: Dictionary }) {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto max-w-5xl px-4 py-6 text-sm text-muted">
        {dict.brand.name} · {dict.footer.made} · © 2026 {dict.footer.rights}
      </div>
    </footer>
  );
}
