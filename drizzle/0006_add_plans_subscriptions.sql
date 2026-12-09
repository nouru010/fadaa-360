CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"price" numeric(10, 2) NOT NULL,
	"billing" text NOT NULL,
	"space_type" text,
	"features" text[] DEFAULT '{}'::text[] NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"highlighted" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plans_price_non_negative" CHECK ("plans"."price" >= 0),
	CONSTRAINT "plans_billing_valid" CHECK ("plans"."billing" in ('per_day', 'monthly')),
	CONSTRAINT "plans_space_type_valid" CHECK ("plans"."space_type" in ('desk', 'seat', 'meeting_room'))
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"plan_id" uuid NOT NULL,
	"customer_name" text NOT NULL,
	"customer_phone" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"price" numeric(10, 2) NOT NULL,
	"start_date" date,
	"end_date" date,
	"qr_token" text DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') NOT NULL,
	"activated_at" timestamp with time zone,
	"activated_by" text,
	"activated_by_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscriptions_qr_token_unique" UNIQUE("qr_token"),
	CONSTRAINT "subscriptions_status_valid" CHECK ("subscriptions"."status" in ('pending', 'active', 'cancelled')),
	CONSTRAINT "subscriptions_phone_format" CHECK ("subscriptions"."customer_phone" ~ '^09[1-5][0-9]{7}$'),
	CONSTRAINT "subscriptions_active_has_period" CHECK ("subscriptions"."status" <> 'active' or ("subscriptions"."start_date" is not null and "subscriptions"."end_date" >= "subscriptions"."start_date"))
);
--> statement-breakpoint
ALTER TABLE "check_ins" ALTER COLUMN "booking_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "plan_id" uuid;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "price_at_booking" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "check_ins" ADD COLUMN "subscription_id" uuid;--> statement-breakpoint
ALTER TABLE "check_ins" ADD COLUMN "check_in_date" date DEFAULT (now() at time zone 'Africa/Tripoli')::date NOT NULL;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_activated_by_id_user_id_fk" FOREIGN KEY ("activated_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "subscriptions_user_idx" ON "subscriptions" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_subscription_id_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."subscriptions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_subscription_day_unique" UNIQUE("subscription_id","check_in_date");--> statement-breakpoint
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_one_target" CHECK (num_nonnulls("check_ins"."booking_id", "check_ins"."subscription_id") = 1);--> statement-breakpoint
-- سجلات الحضور السابقة: يوم الحضور الفعلي بتوقيت ليبيا بدل يوم تطبيق الترحيل
UPDATE "check_ins" SET "check_in_date" = ("checked_in_at" at time zone 'Africa/Tripoli')::date;--> statement-breakpoint
-- باقات مبدئية (الأسعار أمثلة تُعدَّل من /admin/plans)
INSERT INTO "plans" ("name", "description", "price", "billing", "space_type", "features", "sort_order", "highlighted") VALUES
('الاشتراك اليومي', 'مقعد في المساحة المشتركة ليوم كامل', 15, 'per_day', 'seat', ARRAY['مقعد مشترك طوال ساعات العمل', 'إنترنت عالي السرعة', 'مشروبات ساخنة', 'رمز QR للدخول السريع'], 10, false),
('الاشتراك الشهري', '30 يومًا من الدخول غير المحدود للمساحة المشتركة', 250, 'monthly', NULL, ARRAY['دخول يومي غير محدود لمدة 30 يومًا', 'رمز QR شخصي ثابت طوال الاشتراك', 'إنترنت عالي السرعة ومشروبات', 'أولوية في حجز غرف الاجتماعات'], 20, true),
('مكتب خاص', 'مكتب مخصص لك ليوم عمل كامل', 25, 'per_day', 'desk', ARRAY['مكتب مخصص هادئ', 'إنترنت عالي السرعة', 'خزانة لحفظ أغراضك', 'رمز QR للدخول السريع'], 30, false),
('غرفة اجتماعات', 'غرفة مجهزة لاجتماعات الفرق والعملاء', 60, 'per_day', 'meeting_room', ARRAY['شاشة عرض ولوح كتابة', 'تتسع لفريقك', 'إنترنت عالي السرعة', 'ضيافة أساسية'], 40, false);
