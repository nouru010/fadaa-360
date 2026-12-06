"use client";

import { navSections } from "@/data/prd";
import { icons } from "@/components/icons";
import { useActiveSection } from "@/components/use-active-section";
import { cn } from "@/lib/utils";

const ids = navSections.map((s) => s.id);

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const active = useActiveSection(ids);
  return (
    <nav aria-label="أقسام الوثيقة" className="flex flex-col gap-1">
      <p className="text-muted-foreground mb-2 px-3 text-xs font-semibold tracking-wide">محتويات الوثيقة</p>
      {navSections.map((s, i) => {
        const Icon = icons[s.icon];
        const isActive = active === s.id;
        return (
          <a
            key={s.id}
            href={`#${s.id}`}
            onClick={onNavigate}
            aria-current={isActive ? "true" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-lg border-s-2 px-3 py-2 text-sm transition-colors",
              isActive
                ? "border-primary bg-accent text-accent-foreground font-semibold"
                : "text-muted-foreground hover:bg-muted hover:text-foreground border-transparent"
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span className="flex-1">{s.title}</span>
            <span className="text-muted-foreground/70 text-xs tabular-nums">{String(i + 1).padStart(2, "0")}</span>
          </a>
        );
      })}
    </nav>
  );
}
