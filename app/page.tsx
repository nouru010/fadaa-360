import { meta } from "@/data/prd";
import { SiteHeader } from "@/components/site-header";
import { SidebarNav } from "@/components/sidebar-nav";
import { Separator } from "@/components/ui/separator";
import { OverviewSection } from "@/components/sections/overview";
import { GoalsSection } from "@/components/sections/goals";
import { PersonasSection } from "@/components/sections/personas";
import { FunctionalSection } from "@/components/sections/functional";
import { NonFunctionalSection } from "@/components/sections/non-functional";
import { OutOfScopeSection } from "@/components/sections/out-of-scope";
import { RisksSection } from "@/components/sections/risks";

export default function Home() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <div className="flex">
        <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-72 shrink-0 overflow-y-auto border-e p-4 lg:block">
          <SidebarNav />
        </aside>
        <main className="min-w-0 flex-1 px-4 py-8 md:px-8 lg:px-12">
          <div className="mx-auto max-w-6xl space-y-20">
            <OverviewSection />
            <GoalsSection />
            <PersonasSection />
            <FunctionalSection />
            <NonFunctionalSection />
            <OutOfScopeSection />
            <RisksSection />
            <div>
              <Separator className="mb-6" />
              <footer className="text-muted-foreground pb-8 text-center text-sm">
                {meta.productName} · وثيقة متطلبات المنتج · الإصدار {meta.version} · آخر تحديث {meta.updatedAt}
              </footer>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
