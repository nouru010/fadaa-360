import Link from "next/link";
import {
  ArrowLeft,
  Armchair,
  CalendarCheck,
  CalendarPlus,
  Clock,
  MapPin,
  Monitor,
  QrCode,
  ScanLine,
  ServerCrash,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { Space } from "@/lib/api-client";
import { todayInLibya } from "@/lib/dates";
import { formatLongDate } from "@/lib/format";
import { CLOSING_HOUR, OPENING_HOUR, formatSlot } from "@/lib/hours";
import { HeroBackdrop } from "@/components/home/hero-backdrop";
import { currentViewer } from "@/lib/server-session";
import { listPublicSpaces } from "@/server/spaces";
import { listActivePlans } from "@/server/plans";
import { PricingNote, PricingPlans } from "@/components/pricing/pricing-plans";
import { BrandIcon } from "@/components/brand-mark";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

const typeInfo: Record<Space["type"], { label: string; text: string; icon: typeof Monitor }> = {
  desk: { label: "مكتب", text: "مكتب لك وحدك طوال اليوم للعمل المركّز.", icon: Monitor },
  seat: { label: "مقعد مشترك", text: "مقعد في المساحة المشتركة بين روّاد الأعمال والطلاب.", icon: Armchair },
  meeting_room: { label: "غرفة اجتماعات", text: "غرفة لفريقك أو لقاءاتك مع العملاء.", icon: Users },
};

const hours = `${formatSlot(`${String(OPENING_HOUR).padStart(2, "0")}:00`)} – ${formatSlot(`${CLOSING_HOUR}:00`)}`;

async function loadSpaces(date: string) {
  try {
    return { spaces: await listPublicSpaces(date), failed: false };
  } catch (err) {
    console.error("home: failed to load spaces", err);
    return { spaces: [], failed: true };
  }
}

async function loadPlans() {
  try {
    return { plans: await listActivePlans(), plansFailed: false };
  } catch (err) {
    console.error("home: failed to load plans", err);
    return { plans: [], plansFailed: true };
  }
}

export default async function Home() {
  const today = todayInLibya();
  // الجلسة والمساحات معًا؛ الصفحة تُبنى عند كل طلب فالإشغال دائمًا حقيقي
  const [viewer, { spaces, failed }, { plans, plansFailed }] = await Promise.all([
    currentViewer().catch(() => null),
    loadSpaces(today),
    loadPlans(),
  ]);
  const seatsLeft = spaces.reduce((n, s) => n + s.remaining, 0);

  return (
    <div className="min-h-dvh">
      <SiteHeader viewer={viewer} />

      <main>
        {/* ---------- الواجهة ---------- */}
        <section className="relative isolate overflow-hidden border-b">
          <HeroBackdrop />
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-[1.3fr_1fr] md:items-center md:py-24">
            <div className="space-y-6">
              <Badge variant="secondary" className="gap-1.5">
                <MapPin className="size-3.5" />
                تنمية 360 · بنغازي
              </Badge>
              <h1 className="text-4xl leading-tight font-bold text-balance md:text-5xl">
                مساحتك للعمل والتعلّم في <span className="text-brand">فضاء 360</span>
              </h1>
              <p className="text-muted-foreground max-w-xl text-lg leading-relaxed">
                احجز مكتبًا أو مقعدًا أو غرفة اجتماعات في دقيقة، واحصل على رمز QR تبرزه عند الاستقبال لتسجيل حضورك في ثوانٍ.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link href="/book">
                    <CalendarPlus />
                    احجز الآن
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <a href="#pricing">
                    الأسعار والباقات
                    <ArrowLeft />
                  </a>
                </Button>
              </div>
              <ul className="text-muted-foreground flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <li className="flex items-center gap-1.5">
                  <Clock className="size-4" />
                  يوميًا {hours}
                </li>
                <li className="flex items-center gap-1.5">
                  <QrCode className="size-4" />
                  تأكيد فوري برمز QR
                </li>
              </ul>
            </div>

            <Card className="bg-muted/40">
              <CardHeader>
                <CardDescription>المتاح اليوم · {formatLongDate(today)}</CardDescription>
                <CardTitle className="text-5xl tabular-nums">{failed ? "—" : seatsLeft}</CardTitle>
                <CardDescription>
                  {failed ? "تعذّر تحميل الإشغال الآن" : `مقعدًا متاحًا في ${spaces.length} مساحة`}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {spaces.slice(0, 4).map((s) => (
                  <Occupancy key={s.id} name={s.name} booked={s.booked} capacity={s.capacity} />
                ))}
              </CardContent>
            </Card>
          </div>
        </section>

        {/* ---------- المساحات ---------- */}
        <section id="spaces" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-bold">المساحات المتاحة</h2>
              <p className="text-muted-foreground mt-2">الإشغال لليوم مباشرة من نظام الحجز. اختر مساحة واحجز لأي يوم خلال 90 يومًا.</p>
            </div>
          </div>

          {failed ? (
            <Card>
              <CardContent className="text-muted-foreground flex flex-col items-center gap-3 py-12 text-center">
                <ServerCrash className="size-8" />
                <p>تعذّر تحميل المساحات حاليًا. حدّث الصفحة بعد لحظات.</p>
              </CardContent>
            </Card>
          ) : spaces.length === 0 ? (
            <Card>
              <CardContent className="text-muted-foreground py-12 text-center">لا توجد مساحات متاحة للحجز حاليًا.</CardContent>
            </Card>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {spaces.map((s) => {
                const info = typeInfo[s.type];
                const Icon = info.icon;
                const full = s.remaining === 0;
                return (
                  <Card key={s.id} className="flex flex-col">
                    <CardHeader>
                      <div className="flex items-start justify-between gap-3">
                        <span className="bg-primary/10 text-brand grid size-11 place-items-center rounded-lg">
                          <Icon className="size-5" />
                        </span>
                        {full ? (
                          <Badge variant="destructive">ممتلئة اليوم</Badge>
                        ) : s.remaining <= Math.max(1, Math.floor(s.capacity * 0.2)) ? (
                          <Badge variant="warning">متبقٍ {s.remaining} فقط</Badge>
                        ) : (
                          <Badge variant="success">متاحة اليوم</Badge>
                        )}
                      </div>
                      <CardTitle className="pt-2 text-xl">{s.name}</CardTitle>
                      <CardDescription>
                        {info.label} · {info.text}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="mt-auto space-y-2">
                      <Occupancy booked={s.booked} capacity={s.capacity} />
                      <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
                        <Users className="size-4" />
                        السعة اليومية {s.capacity} · متبقٍ اليوم {s.remaining}
                      </p>
                    </CardContent>
                    <CardFooter>
                      <Button asChild className="w-full" variant={full ? "outline" : "default"}>
                        <Link href={`/book?space=${s.id}`}>
                          <CalendarCheck />
                          {full ? "احجز ليوم آخر" : "احجز هذه المساحة"}
                        </Link>
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* ---------- أسعار الاشتراكات (من جدول plans) ---------- */}
        <section id="pricing" className="bg-muted/30 scroll-mt-20 border-y">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-3xl font-bold">أسعار الاشتراكات</h2>
                <p className="text-muted-foreground mt-2">باقات واضحة بلا رسوم خفية — يومية أو شهرية، مع رمز QR للدخول.</p>
              </div>
              <Button asChild variant="ghost">
                <Link href="/pricing">
                  تفاصيل الأسعار
                  <ArrowLeft />
                </Link>
              </Button>
            </div>
            <PricingPlans plans={plans} failed={plansFailed} />
            <PricingNote />
          </div>
        </section>

        {/* ---------- كيف يعمل ---------- */}
        <section id="how" className="scroll-mt-20">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 className="mb-10 text-center text-3xl font-bold">ثلاث خطوات فقط</h2>
            <ol className="grid gap-6 md:grid-cols-3">
              {[
                {
                  icon: CalendarPlus,
                  title: "احجز",
                  text: "أنشئ حسابًا مجانيًا، واختر المساحة والتاريخ ووقت وصولك. يُؤكَّد الحجز فورًا إن وُجد مقعد.",
                },
                {
                  icon: QrCode,
                  title: "احفظ رمزك",
                  text: "تحصل على رمز QR خاص بحجزك. حمّله صورةً أو افتحه من «حجوزاتي» في أي وقت.",
                },
                {
                  icon: ScanLine,
                  title: "امسح عند الوصول",
                  text: "يمسح موظف الاستقبال رمزك فيُسجَّل حضورك في ثوانٍ. نسيت هاتفك؟ يجدك بالاسم أو الهاتف.",
                },
              ].map(({ icon: Icon, title, text }, i) => (
                <li key={title} className="bg-background rounded-xl border p-6">
                  <div className="mb-4 flex items-center gap-3">
                    <span className="bg-primary text-primary-foreground grid size-9 place-items-center rounded-full font-bold">
                      {i + 1}
                    </span>
                    <Icon className="text-brand size-5" />
                  </div>
                  <h3 className="mb-2 text-lg font-semibold">{title}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">{text}</p>
                </li>
              ))}
            </ol>
            <div className="mt-10 text-center">
              <Button asChild size="lg">
                <Link href={viewer ? "/book" : "/register?next=/book"}>
                  {viewer ? "احجز مساحتك" : "أنشئ حسابًا واحجز"}
                  <ArrowLeft />
                </Link>
              </Button>
            </div>
          </div>
        </section>

        {/* ---------- الثقة ---------- */}
        <section className="mx-auto grid max-w-6xl gap-6 px-4 py-16 md:grid-cols-3">
          {[
            { icon: ShieldCheck, title: "بياناتك محمية", text: "لا يرى بيانات حجزك إلا أنت وموظفو الاستقبال والإدارة." },
            { icon: Users, title: "لا حجز مزدوج", text: "النظام يمنع تجاوز سعة أي مساحة حتى لو حجز كثيرون في اللحظة نفسها." },
            { icon: Clock, title: "ألغِ بسهولة", text: "غيّرت خطتك؟ ألغِ حجزك القادم من «حجوزاتي» ليستفيد غيرك من المقعد." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-4">
              <Icon className="text-brand mt-1 size-6 shrink-0" />
              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{text}</p>
              </div>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t">
        <div className="text-muted-foreground mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm">
          <div className="flex items-center gap-2">
            <BrandIcon className="size-6" />
            <span>فضاء 360 · تنمية 360 — بنغازي، ليبيا</span>
          </div>
          <div className="flex gap-4">
            <Link href="/book" className="hover:text-foreground">
              احجز
            </Link>
            <Link href="/pricing" className="hover:text-foreground">
              الأسعار
            </Link>
            <Link href="/my-bookings" className="hover:text-foreground">
              حجوزاتي
            </Link>
            <Link href="/login" className="hover:text-foreground">
              دخول الموظفين
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Occupancy({ name, booked, capacity }: { name?: string; booked: number; capacity: number }) {
  const pct = capacity > 0 ? Math.min(100, Math.round((booked / capacity) * 100)) : 0;
  return (
    <div className="space-y-1.5">
      {name && (
        <div className="flex justify-between text-sm">
          <span className="truncate">{name}</span>
          <span className="text-muted-foreground tabular-nums">
            {booked}/{capacity}
          </span>
        </div>
      )}
      <div
        className="bg-muted h-2 overflow-hidden rounded-full"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`نسبة الإشغال ${pct}%`}
      >
        <div
          className={pct >= 100 ? "bg-destructive h-full" : pct >= 80 ? "h-full bg-amber-500" : "h-full bg-[color:var(--success)]"}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
