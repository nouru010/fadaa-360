import { nonFunctional } from "@/data/prd";
import { icons } from "@/components/icons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionHeading } from "./section-heading";

export function NonFunctionalSection() {
  return (
    <section id="non-functional">
      <SectionHeading id="non-functional" description="معايير الجودة التي يجب أن يلتزم بها النظام: الأداء والأمان والتوافر وسهولة الاستخدام." />
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {nonFunctional.map((n, idx) => {
          const Icon = icons[n.icon];
          return (
            <Card key={n.category}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Icon className="text-primary size-5" />
                  {n.category}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {n.items.map((item, i) => (
                    <li key={item} className="flex gap-2">
                      <span className="text-muted-foreground font-mono text-xs leading-6">NFR-{idx + 1}.{i + 1}</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
