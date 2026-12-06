import { X } from "lucide-react";
import { outOfScope } from "@/data/prd";
import { SectionHeading } from "./section-heading";

export function OutOfScopeSection() {
  return (
    <section id="out-of-scope">
      <SectionHeading id="out-of-scope" description="ما لن يُبنى ضمن هذه الوثيقة، لتوضيح الحدود ومنع توسّع النطاق." />
      <ul className="divide-y rounded-xl border">
        {outOfScope.map((o) => (
          <li key={o.item} className="flex gap-3 p-4">
            <span className="bg-destructive/10 text-destructive mt-0.5 grid size-6 shrink-0 place-items-center rounded-full">
              <X className="size-3.5" />
            </span>
            <div>
              <p className="font-medium">{o.item}</p>
              <p className="text-muted-foreground text-sm">{o.note}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
