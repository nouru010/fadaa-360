"use client";

import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { functionalRequirements, type Phase, type Priority } from "@/data/prd";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./section-heading";

type PhaseFilter = "all" | Phase;

const priorityVariant: Record<Priority, "destructive" | "warning" | "default" | "secondary"> = {
  حرجة: "destructive",
  عالية: "warning",
  متوسطة: "default",
  منخفضة: "secondary",
};
const priorities: Priority[] = ["حرجة", "عالية", "متوسطة", "منخفضة"];

export function FunctionalSection() {
  const [phase, setPhase] = useState<PhaseFilter>("all");
  const [priority, setPriority] = useState<Priority | "all">("all");

  const counts = useMemo(
    () => ({
      all: functionalRequirements.length,
      MVP: functionalRequirements.filter((r) => r.phase === "MVP").length,
      "Phase 2": functionalRequirements.filter((r) => r.phase === "Phase 2").length,
    }),
    []
  );

  const grouped = useMemo(() => {
    const list = functionalRequirements.filter(
      (r) => (phase === "all" || r.phase === phase) && (priority === "all" || r.priority === priority)
    );
    const map = new Map<string, typeof list>();
    list.forEach((r) => map.set(r.module, [...(map.get(r.module) ?? []), r]));
    return { total: list.length, modules: [...map.entries()] };
  }, [phase, priority]);

  const phaseOptions: { value: PhaseFilter; label: string }[] = [
    { value: "all", label: "الكل" },
    { value: "MVP", label: "النسخة الأولى (MVP)" },
    { value: "Phase 2", label: "المرحلة الثانية" },
  ];

  return (
    <section id="functional">
      <SectionHeading id="functional" description="ما يجب أن يفعله النظام، مقسّمًا حسب الوحدة والمرحلة والأولوية. استخدم أزرار التصفية لعرض مرحلة محددة." />

      <div className="bg-card sticky top-16 z-10 mb-6 flex flex-col gap-3 rounded-xl border p-3 shadow-sm md:flex-row md:items-center md:justify-between">
        <div role="group" aria-label="تصفية حسب المرحلة" className="bg-muted inline-flex flex-wrap gap-1 rounded-lg p-1">
          {phaseOptions.map((o) => (
            <Button
              key={o.value}
              size="sm"
              variant={phase === o.value ? "default" : "ghost"}
              aria-pressed={phase === o.value}
              onClick={() => setPhase(o.value)}
            >
              {o.label}
              <span className={cn("rounded px-1.5 text-xs tabular-nums", phase === o.value ? "bg-primary-foreground/20" : "bg-background")}>
                {counts[o.value]}
              </span>
            </Button>
          ))}
        </div>
        <div role="group" aria-label="تصفية حسب الأولوية" className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground me-1 text-xs">الأولوية:</span>
          {(["all", ...priorities] as const).map((p) => (
            <button
              key={p}
              aria-pressed={priority === p}
              onClick={() => setPriority(p)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                priority === p ? "border-primary bg-primary/10 text-primary font-semibold" : "hover:bg-muted"
              )}
            >
              {p === "all" ? "الكل" : p}
            </button>
          ))}
        </div>
      </div>

      <p className="text-muted-foreground mb-4 text-sm">
        عدد المتطلبات المعروضة: <span className="text-foreground font-semibold">{grouped.total}</span>
      </p>

      {grouped.total === 0 && (
        <div className="text-muted-foreground rounded-xl border border-dashed p-10 text-center">لا توجد متطلبات تطابق التصفية الحالية.</div>
      )}

      <div className="space-y-8">
        {grouped.modules.map(([module, reqs]) => (
          <div key={module}>
            <h3 className="mb-3 flex items-center gap-2 text-lg font-semibold">
              {module}
              <Badge variant="outline">{reqs.length}</Badge>
            </h3>
            <div className="grid gap-4 lg:grid-cols-2">
              {reqs.map((r) => (
                <Card key={r.id} className={cn("gap-3", r.phase === "Phase 2" && "border-dashed")}>
                  <CardHeader>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-muted-foreground font-mono text-xs">{r.id}</span>
                      <Badge variant={r.phase === "MVP" ? "success" : "outline"}>{r.phase === "MVP" ? "MVP" : "المرحلة الثانية"}</Badge>
                      <Badge variant={priorityVariant[r.priority]}>أولوية {r.priority}</Badge>
                    </div>
                    <CardTitle>{r.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <p className="text-muted-foreground">{r.description}</p>
                    <div>
                      <p className="mb-1.5 text-xs font-semibold">معايير القبول</p>
                      <ul className="space-y-1">
                        {r.criteria.map((c) => (
                          <li key={c} className="flex gap-2">
                            <Check className="text-primary mt-1 size-3.5 shrink-0" />
                            <span>{c}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
