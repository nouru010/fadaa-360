-- 0009: حجز مؤكد واحد لكل (مستخدم، مساحة، يوم) + جدولا تحديد المعدل (Better Auth والـAPI).
-- تنبيه: إنشاء الفهرس الفريد يفشل (فيتوقف النشر ولا يُطبَّق شيء) إن وُجدت حجوزات مكررة مؤكدة.
-- افحص قبل النشر، والنتيجة يجب أن تكون فارغة:
--   SELECT user_id, space_id, booking_date, count(*) FROM bookings
--   WHERE status = 'confirmed' AND user_id IS NOT NULL
--   GROUP BY 1, 2, 3 HAVING count(*) > 1;
CREATE TABLE "api_rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"window_start" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE INDEX "api_rate_limits_window_start_idx" ON "api_rate_limits" USING btree ("window_start");--> statement-breakpoint
CREATE INDEX "rate_limit_last_request_idx" ON "rate_limit" USING btree ("last_request");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_user_space_date_confirmed_unique" ON "bookings" USING btree ("user_id","space_id","booking_date") WHERE "bookings"."status" = 'confirmed';