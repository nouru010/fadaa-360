import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandIcon } from "@/components/brand-mark";
import { AuthForm } from "@/components/auth/auth-form";
import { currentViewer } from "@/lib/server-session";
import { homeFor, safeNext } from "@/lib/roles";

export const metadata: Metadata = { title: "إنشاء حساب | فضاء 360", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const viewer = await currentViewer();
  // مسجّل الدخول مسبقًا: لا داعي لعرض النموذج
  if (viewer) redirect(safeNext(next) ?? homeFor(viewer.role));
  return (
    <div className="grid min-h-dvh place-items-center gap-6 px-4 py-10">
      <div className="flex w-full flex-col items-center gap-6">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold">
          <BrandIcon />
          فضاء 360
        </Link>
        <AuthForm mode="register" next={next} />
      </div>
    </div>
  );
}
