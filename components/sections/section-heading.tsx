import { icons } from "@/components/icons";
import { navSections } from "@/data/prd";

export function SectionHeading({ id, description }: { id: (typeof navSections)[number]["id"]; description?: string }) {
  const index = navSections.findIndex((s) => s.id === id);
  const section = navSections[index];
  const Icon = icons[section.icon];
  return (
    <div className="mb-8">
      <div className="text-primary mb-2 flex items-center gap-2 text-sm font-semibold">
        <Icon className="size-4" />
        <span>القسم {index + 1}</span>
      </div>
      <h2 className="text-2xl font-bold tracking-tight md:text-3xl">{section.title}</h2>
      {description && <p className="text-muted-foreground mt-2 max-w-3xl">{description}</p>}
    </div>
  );
}
