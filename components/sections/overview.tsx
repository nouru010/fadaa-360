import { Eye, Lightbulb, CircleAlert } from "lucide-react";
import { meta, overview } from "@/data/prd";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionHeading } from "./section-heading";

const docMeta = [
  { label: "الإصدار", value: meta.version },
  { label: "الحالة", value: meta.status },
  { label: "آخر تحديث", value: meta.updatedAt },
  { label: "المالك", value: meta.owner },
];

export function OverviewSection() {
  return (
    <section id="overview">
      <div className="from-primary/10 via-accent/40 to-background relative mb-12 overflow-hidden rounded-lg border border-t-4 border-t-primary bg-gradient-to-bl p-8 md:p-10">
        <div className="border-primary/20 pointer-events-none absolute -top-24 -left-24 size-72 rounded-full border-[24px]" />
        <div className="border-primary/10 pointer-events-none absolute -top-10 -left-10 size-44 rounded-full border-[12px]" />
        <p className="text-primary mb-3 text-sm font-semibold">وثيقة متطلبات المنتج (PRD)</p>
        <h1 className="mb-3 text-4xl font-bold tracking-tight md:text-5xl">{meta.productName}</h1>
        <p className="text-muted-foreground max-w-2xl text-lg">{meta.tagline}</p>
        <dl className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
          {docMeta.map((m) => (
            <div key={m.label} className="bg-background/70 rounded-lg border p-3">
              <dt className="text-muted-foreground text-xs">{m.label}</dt>
              <dd className="font-semibold">{m.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <SectionHeading id="overview" description="ملخص المشكلة التي يعالجها المنتج والحل المقترح والرؤية بعيدة المدى." />

      <div className="grid gap-4 md:grid-cols-3">
        {[
          { title: "المشكلة", text: overview.problem, Icon: CircleAlert },
          { title: "الحل", text: overview.solution, Icon: Lightbulb },
          { title: "الرؤية", text: overview.vision, Icon: Eye },
        ].map(({ title, text, Icon }) => (
          <Card key={title}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Icon className="text-primary size-5" />
                {title}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-sm">{text}</CardContent>
          </Card>
        ))}
      </div>

      <h3 className="mt-10 mb-4 text-lg font-semibold">ركائز المنتج</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        {overview.pillars.map((p, i) => (
          <div key={p.title} className="rounded-xl border p-5">
            <span className="text-primary text-2xl font-bold tabular-nums">0{i + 1}</span>
            <p className="mt-2 font-semibold">{p.title}</p>
            <p className="text-muted-foreground mt-1 text-sm">{p.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
