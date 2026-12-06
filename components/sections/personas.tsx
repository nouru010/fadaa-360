import { CircleCheck, CircleMinus, Quote } from "lucide-react";
import { personas } from "@/data/prd";
import { icons } from "@/components/icons";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { SectionHeading } from "./section-heading";

export function PersonasSection() {
  return (
    <section id="personas">
      <SectionHeading id="personas" description="من نخدم، وما احتياجاتهم، وما الذي يريدون إنجازه عبر المنصة." />
      <div className="grid gap-6 xl:grid-cols-2">
        {personas.map((p) => {
          const Icon = icons[p.icon];
          return (
            <Card key={p.id}>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <span className="bg-accent text-accent-foreground grid size-11 place-items-center rounded-xl">
                    <Icon className="size-6" />
                  </span>
                  <div>
                    <CardTitle className="text-lg">{p.name}</CardTitle>
                    <CardDescription>مثال: {p.example}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="mb-2 text-sm font-semibold">الاحتياجات</p>
                    <ul className="space-y-1.5 text-sm">
                      {p.needs.map((n) => (
                        <li key={n} className="flex gap-2">
                          <CircleCheck className="text-success mt-1 size-4 shrink-0" />
                          <span>{n}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-semibold">نقاط الألم</p>
                    <ul className="space-y-1.5 text-sm">
                      {p.pains.map((n) => (
                        <li key={n} className="flex gap-2">
                          <CircleMinus className="text-destructive mt-1 size-4 shrink-0" />
                          <span>{n}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <Separator />
                <div>
                  <p className="mb-3 text-sm font-semibold">قصص المستخدمين</p>
                  <ul className="space-y-2">
                    {p.stories.map((s, i) => (
                      <li key={s} className="bg-muted/50 flex gap-3 rounded-lg p-3 text-sm">
                        <Quote className="text-primary mt-1 size-4 shrink-0" />
                        <span>
                          <span className="text-muted-foreground me-1 font-mono text-xs">US-{p.id === "student" ? "S" : "O"}{i + 1}</span>
                          {s}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
