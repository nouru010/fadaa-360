import { goals, kpis } from "@/data/prd";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SectionHeading } from "./section-heading";

export function GoalsSection() {
  return (
    <section id="goals">
      <SectionHeading id="goals" description="ما الذي نسعى لتحقيقه في النسخة الأولى، وكيف سنقيس النجاح." />
      <div className="grid gap-4 md:grid-cols-3">
        {goals.map((g, i) => (
          <Card key={g.title}>
            <CardHeader>
              <Badge variant="outline" className="mb-1">الهدف {i + 1}</Badge>
              <CardTitle>{g.title}</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-sm">{g.desc}</CardContent>
          </Card>
        ))}
      </div>

      <h3 className="mt-10 mb-4 text-lg font-semibold">مؤشرات النجاح (KPIs)</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>المؤشر</TableHead>
            <TableHead>المستهدف</TableHead>
            <TableHead>الفترة</TableHead>
            <TableHead>الفئة</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {kpis.map((k) => (
            <TableRow key={k.metric}>
              <TableCell className="font-medium">{k.metric}</TableCell>
              <TableCell className="text-primary font-bold" dir="auto">{k.target}</TableCell>
              <TableCell className="text-muted-foreground">{k.period}</TableCell>
              <TableCell><Badge variant="secondary">{k.category}</Badge></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
