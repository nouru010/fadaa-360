import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Download, GraduationCap, Mail, MapPin, Phone } from "lucide-react";
import { BrandIcon } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "About me | Nordin Alsalik Alazraq",
  description: "CV of Nordin Alsalik Alazraq and the Fadaa 360 training project from the Development360 course.",
};

const CV_PDF = "/Nordin-Alsalik-CV.pdf";

const fadaaWork = [
  {
    title: "Product requirements (PRD)",
    text: "Learned to write a requirements document, the home page of this site: goals, user types, requirements, scope and risks.",
  },
  {
    title: "System planning",
    text: "Practised planning a web system: Next.js pages, an API, and a PostgreSQL database, and how each requirement turns into tables and pages.",
  },
  {
    title: "Booking without double-booking",
    text: "Worked on the booking page for desks, seats and meeting rooms, and learned how to stop two people from booking the same last seat at the same moment.",
  },
  {
    title: "Reception check-in and attendance",
    text: "Worked on the staff screens for checking members in and viewing daily attendance.",
  },
  {
    title: "Staff login and permissions",
    text: "Learned how separate reception and admin logins keep each role to what it is allowed to see and do.",
  },
  {
    title: "Brand and deployment",
    text: "Applied the brand colours with light and dark modes, and put the website online with Vercel.",
  },
];

const stack = ["Next.js", "React", "TypeScript", "Tailwind CSS", "Hono", "PostgreSQL", "Drizzle ORM", "Zod", "Vercel"];
const skills = ["HTML", "Java (fundamentals)", "Databases", "Problem solving", "Teamwork", "Fast learner"];

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-primary mb-4 text-sm font-semibold tracking-widest uppercase">{children}</h2>;
}

export default function AboutPage() {
  return (
    <div lang="en" dir="ltr" className="min-h-dvh">
      <header className="bg-background/80 sticky top-0 z-40 border-b backdrop-blur">
        <div className="mx-auto flex h-16 max-w-4xl items-center gap-3 px-4">
          <Link href="/" className="flex items-center gap-2 font-bold">
            <BrandIcon />
            Fadaa 360
          </Link>
          <div className="ms-auto flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/">
                <ArrowLeft />
                Back to the site
              </Link>
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-14 px-4 py-10">
        {/* Intro */}
        <section className="space-y-4">
          <Badge variant="secondary">About me</Badge>
          <h1 className="text-4xl font-bold tracking-tight md:text-5xl">Nordin Alsalik Alazraq</h1>
          <p className="text-muted-foreground text-lg">Information Technology student · Development360 trainee</p>
          <ul className="text-muted-foreground flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <li className="flex items-center gap-1.5">
              <MapPin className="size-4" /> Zliten, Libya
            </li>
            <li>
              <a href="mailto:nourualsalik@gmail.com" className="hover:text-foreground flex items-center gap-1.5">
                <Mail className="size-4" /> nourualsalik@gmail.com
              </a>
            </li>
            <li>
              <a href="tel:+218912914039" className="hover:text-foreground flex items-center gap-1.5">
                <Phone className="size-4" /> +218 91 291 4039
              </a>
            </li>
          </ul>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild>
              <a href={CV_PDF} download>
                <Download />
                Download my CV (PDF)
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href="#fadaa-360">My Fadaa 360 training project</a>
            </Button>
          </div>
        </section>

        {/* Profile */}
        <section>
          <SectionTitle>Profile</SectionTitle>
          <p className="max-w-prose leading-relaxed">
            Motivated Information Technology student at Al-Asmariya Islamic University with hands-on experience
            building web pages and a foundation in Java programming and databases. As a trainee in the Development360
            course, run by Museb, I worked on Fadaa 360, a training project, with guidance from the course instructors.
            I enjoy learning, working in a team, and gaining practical experience in software development and IT.
          </p>
        </section>

        {/* Fadaa 360 */}
        <section id="fadaa-360" className="scroll-mt-20">
          <SectionTitle>Fadaa 360 · Training project</SectionTitle>
          <p className="text-muted-foreground mb-6 max-w-prose">
            Fadaa 360 is a training project from the Development360 course, run by Museb. The brief was a booking and
            reception system for the TANMIA 360 coworking space in Benghazi: members book desks, seats and meeting
            rooms, and reception staff check them in and track attendance. I built it step by step with guidance from
            the course instructors, from requirements to a live website. Here is what I worked on and learned.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {fadaaWork.map((w) => (
              <Card key={w.title}>
                <CardHeader>
                  <CardTitle>{w.title}</CardTitle>
                  <CardDescription className="leading-relaxed">{w.text}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            {stack.map((s) => (
              <Badge key={s} variant="outline">
                {s}
              </Badge>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild variant="outline" size="sm">
              <Link href="/">Read the requirements</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/book">Try the booking page</Link>
            </Button>
          </div>
        </section>

        {/* Education */}
        <section>
          <SectionTitle>Education</SectionTitle>
          <Card>
            <CardContent className="space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="flex items-center gap-2 font-semibold">
                  <GraduationCap className="text-primary size-5" />
                  Bachelor of Information Technology (in progress)
                </p>
                <span className="text-muted-foreground text-sm tabular-nums">2022 – Present</span>
              </div>
              <p className="text-muted-foreground text-sm">
                Faculty of Information Technology, Al-Asmariya Islamic University, Zliten
              </p>
              <p className="pt-2 text-sm">Relevant coursework: Java Programming, Databases, Web Development</p>
            </CardContent>
          </Card>
        </section>

        {/* Other projects */}
        <section>
          <SectionTitle>Other projects</SectionTitle>
          <p className="font-semibold">HTML Web Project</p>
          <ul className="text-muted-foreground mt-2 list-disc space-y-1 ps-5">
            <li>Built a website using HTML, with structured and easy-to-navigate pages.</li>
            <li>Organized content with headings, links, lists, images and tables.</li>
          </ul>
        </section>

        {/* Skills + languages */}
        <section className="grid gap-10 sm:grid-cols-2">
          <div>
            <SectionTitle>Skills</SectionTitle>
            <div className="flex flex-wrap gap-2">
              {skills.map((s) => (
                <Badge key={s} variant="secondary">
                  {s}
                </Badge>
              ))}
            </div>
          </div>
          <div>
            <SectionTitle>Languages</SectionTitle>
            <ul className="space-y-1">
              <li>
                <span className="font-semibold">Arabic</span> — Native
              </li>
              <li>
                <span className="font-semibold">English</span>
              </li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="text-muted-foreground border-t py-6 text-center text-sm">
        © 2026 Nordin Alsalik Alazraq
      </footer>
    </div>
  );
}
