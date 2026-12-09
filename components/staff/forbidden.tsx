import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** 403: مستخدم مسجّل الدخول لكن دوره لا يسمح بهذه الشاشة */
export function Forbidden({ homeHref }: { homeHref: string }) {
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <Card className="w-full max-w-sm text-center">
        <CardHeader className="items-center">
          <span className="bg-destructive/10 text-destructive mb-2 grid size-12 place-items-center rounded-full">
            <ShieldAlert className="size-6" />
          </span>
          <CardTitle>ليست لديك صلاحية لهذه الصفحة</CardTitle>
          <CardDescription>إن كنت موظفًا، اطلب من الإدارة منح حسابك الدور المناسب.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="w-full">
            <Link href={homeHref}>العودة لصفحتي</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
