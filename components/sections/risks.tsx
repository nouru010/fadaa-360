import { ShieldCheck } from "lucide-react";
import { risks, type Risk } from "@/data/prd";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionHeading } from "./section-heading";

const level: Record<Risk["impact"], "destructive" | "warning" | "secondary"> = {
  "عالٍ": "destructive",
  متوسط: "warning",
  منخفض: "secondary",
};

export function RisksSection() {
  return (
    <section id="risks">
      <SectionHeading id="risks" description="المخاطر الواقعية للمشروع، ومدى تأثيرها واحتماليتها، وخطة المعالجة التنفيذية لكل منها." />
      <div className="grid gap-4 lg:grid-cols-2">
        {risks.map((r, i) => (
          <Card key={r.title} className="gap-3">
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground font-mono text-xs">R-{i + 1}</span>
                <Badge variant={level[r.impact]}>التأثير: {r.impact}</Badge>
                <Badge variant={level[r.likelihood]}>الاحتمالية: {r.likelihood}</Badge>
              </div>
              <CardTitle>{r.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">{r.mitigation}</p>
              {r.details && (
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="mb-1.5 text-xs font-semibold">خطة المعالجة</p>
                  <ul className="space-y-1">
                    {r.details.map((d) => (
                      <li key={d} className="flex gap-2">
                        <ShieldCheck className="text-primary mt-1 size-3.5 shrink-0" />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
