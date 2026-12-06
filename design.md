# design.md — فضاء 360 (Tanmia 360 · بنغازي)

> وثيقة التصميم التقني المبنية على وثيقة متطلبات المنتج (`data/prd.ts`).
> الحالة: مسودة للمراجعة قبل Cycle 1 · آخر تحديث: 6 ديسمبر 2026
> سعر التحويل المعتمد: **1 USD = 11.3 LYD** · السقف: **5,000 د.ل للبناء** و**200 د.ل/شهر للتشغيل**

---

## What my PRD adds

| الميزة في الـPRD | المرجع | الجدول / العمود | قاعدة الخادم | الصفحة |
|---|---|---|---|---|
| عارض 360° للمساحات | FR-01 ← FR-05 · FR-23 | `spaces.panorama_url` (الصورة في Cloudflare R2) | `GET /api/spaces/:id` عام للقراءة؛ رفع/تعديل الصورة للأدمن فقط | `/spaces/[id]` |
| خطط الاشتراك | FR-12 | `plans` (`price_lyd`, `duration_days`, `meeting_room_hours`) · `subscriptions` (`user_id`, `plan_id`, `starts_at`, `ends_at`, `status`) | الأدمن وحده ينشئ/يعدّل الخطط؛ لا حجز دون اشتراك `active` | `/plans` · `/admin/plans` |
| ساعات غرف الاجتماعات | FR-10 · FR-12 | `bookings.hours` + `plans.meeting_room_hours` | داخل نفس الـTransaction: مجموع ساعات الفترة + الحجز الجديد ≤ رصيد الخطة، وإلا `409 QUOTA_EXCEEDED` | `/book` |
| حجز المكتب/المقعد دون تضارب | FR-10 · R-1 | `bookings` (`space_id`, `starts_at`, `ends_at`, `status`) · `spaces.capacity` | قفل صف المساحة `SELECT … FOR UPDATE` ثم عدّ الحجوزات المتداخلة < `capacity`، وإلا `409 SLOT_TAKEN` | `/book` |
| الدفع | FR-11 | `subscriptions.status` (`pending` ← `active`) · `subscriptions.paid_via` (`gateway` / `reception`) | تفعيل الاشتراك فقط بعد Webhook موقّع من البوابة أو تأكيد موظف الاستقبال | `/checkout` · `/reception` |
| آلية الـCheck-in | FR-22 | `check_ins` (`booking_id` **UNIQUE**, `checked_in_by`, `checked_in_at`) | الاستقبال فقط؛ الحجز يجب أن يكون لليوم نفسه؛ تكرار الحضور ← `409 ALREADY_CHECKED_IN` | `/reception` |
| صلاحية رؤية رقم الهوية | FR-08 · FR-19 · R-4 | `user.national_id` (مشفّر، `returned: false` في Better Auth) · `user.role` | يُفك التشفير ويُعاد فقط إذا كان `role ∈ {reception, admin}`، وإلا يُعاد مُخفى `••••••1234`؛ كل اطلاع يُسجَّل | `/reception` · `/admin/members` |
| التحقق من المدخلات ومعالجة الأخطاء | FR-20 · FR-21 · R-2 | — | Zod على كل مسار في Hono ← `400` بأخطاء الحقول؛ `500` / `503` بصيغة موحّدة | جميع النماذج |
| تأجيل التعرف على الوجه | FR-15 ← FR-18 · R-3 | **لا جداول** في Cycle 1 | لا مسارات API؛ الحضور يدوي عبر الاستقبال | — (انظر [6. Not built](#6-not-built)) |

---

## 1. Diagram

```mermaid
flowchart LR
    M["📱 المشترك<br/>(متصفح الهاتف)"]
    R["🖥️ موظف الاستقبال / المدير<br/>(متصفح الحاسوب)"]

    subgraph VPS["DigitalOcean Droplet · Frankfurt"]
        direction TB
        N["Next.js<br/>(الصفحات + عارض 360°)"]
        H["Hono API<br/>/api/*<br/>Zod · Better Auth · RBAC"]
        DB[("PostgreSQL<br/>+ Drizzle ORM")]
        N --> H
        H -->|"Transaction + FOR UPDATE"| DB
    end

    S3[("Cloudflare R2<br/>صور 360° + النسخ الاحتياطية")]
    PG["بوابة الدفع المحلية"]

    M -->|"HTTPS: تصفّح · حجز · دفع"| N
    R -->|"HTTPS: Check-in · إدارة المساحات والخطط"| N
    M -.->|"تحميل صور 360° مباشرة"| S3
    H -->|"Webhook موقّع"| PG
    DB -->|"pg_dump يومي (cron)"| S3
```

---

## 2. Stack

| الجزء | أين يعمل | لماذا اخترناه |
|---|---|---|
| **Next.js** (App Router) | الخادم (SSR) + المتصفح | إطار واحد للواجهة والـAPI؛ دعم RTL والخطوط (`next/font`)؛ نفس المشروع الذي بُنيت به صفحة الـPRD |
| **Tailwind CSS** | وقت البناء ← CSS في المتصفح | خصائص منطقية (`ms-*` / `ps-*`) تعمل مع RTL تلقائيًا؛ لا ملفات CSS متضخّمة |
| **shadcn/ui** | المتصفح (مكوّنات داخل الكود) | مكوّنات منسوخة في المشروع نملكها ونعدّلها؛ لا اعتماد على مكتبة مغلقة؛ يدعم الوضع الداكن |
| **Hono** | الخادم، مُركّب داخل Next.js على `app/api/[[...route]]` | API خفيف وسريع بموجّهات واضحة و Middleware للصلاحيات؛ يتكامل مع Zod عبر `@hono/zod-validator` |
| **Zod** | الخادم (إلزامي) + المتصفح (للتجربة) | مخطط واحد مشترك يولّد الأنواع ويرفض المدخلات الخاطئة بـ`400` مع أخطاء كل حقل |
| **Better Auth** | الخادم (جلسات في PostgreSQL) | مجاني ومفتوح المصدر، يخزّن المستخدمين في قاعدتنا (لا كلفة شهرية لكل مستخدم)؛ يدعم حقولًا إضافية مثل `role` و `national_id` |
| **Drizzle ORM** | الخادم | مخطط بـTypeScript وهجرات (migrations) مُدارة؛ يدعم Transactions و `.for("update")` لقفل الصف |
| **PostgreSQL** | نفس الخادم (Docker) | قيود حقيقية (`UNIQUE`, `FOREIGN KEY`) وقفل صفوف؛ مجاني؛ يتجنب كلفة قاعدة مُدارة |
| **Cloudflare R2** | سحابة Cloudflare | تخزين صور 360° والنسخ الاحتياطية؛ 10 GB مجانًا ولا رسوم لنقل البيانات (egress) |

---

## 3. Data

| الجدول | الأعمدة الأساسية | من يكتب فيه | القاعدة التي تحميه |
|---|---|---|---|
| `spaces` | `id`, `name`, `type` (`desk` / `seat` / `meeting_room`), `capacity`, `panorama_url`, `is_active` | **الأدمن فقط** | المساحات والسعات **يديرها الأدمن من لوحة التحكم وليست ثابتة في الكود**؛ `capacity > 0` (CHECK)؛ التعطيل بـ`is_active` بدل الحذف للحفاظ على سجل الحجوزات |
| `plans` | `id`, `name`, `price_lyd`, `duration_days`, `meeting_room_hours` | الأدمن فقط | الأسعار والساعات من قاعدة البيانات لا من الكود؛ لا تُحذف خطة عليها اشتراكات |
| `subscriptions` | `id`, `user_id`, `plan_id`, `starts_at`, `ends_at`, `status`, `paid_via` | النظام (Webhook البوابة) · الاستقبال (دفع نقدي) | لا يتحوّل إلى `active` إلا بدفع مؤكَّد؛ اشتراك نشط واحد لكل مستخدم (فهرس فريد جزئي `WHERE status = 'active'`) |
| `bookings` | `id`, `user_id`, `space_id`, `starts_at`, `ends_at`, `hours`, `status` | المشترك (لنفسه) · الاستقبال | **قفل صف المساحة داخل Transaction** (`SELECT … FOR UPDATE`) ثم عدّ المتداخل < `capacity` لمنع الحجز الزائد ← `409`؛ `ends_at > starts_at` (CHECK)؛ رصيد ساعات غرف الاجتماعات يُفحص في نفس المعاملة |
| `check_ins` | `id`, `booking_id`, `checked_in_by`, `checked_in_at` | **الاستقبال فقط** | **`check_ins.booking_id` فريد (UNIQUE)** لمنع تكرار الحضور ← `409`؛ الحجز يجب أن يكون لليوم نفسه وحالته `confirmed` |
| `user` *(Better Auth)* | `id`, `name`, `email`, `role` (`member` / `reception` / `admin`), `national_id` | Better Auth (التسجيل) · الأدمن (تغيير الدور) | `national_id` مشفّر و`returned: false`؛ لا يظهر كاملًا إلا للاستقبال والإدارة؛ تغيير `role` للأدمن فقط |
| `session` / `account` / `verification` *(Better Auth)* | الجلسات، مزوّدو الدخول، رموز التحقق | Better Auth فقط | لا كتابة يدوية من الكود؛ الجلسات تنتهي تلقائيًا؛ رموز التحقق لمرة واحدة |
| `audit_log` | `actor_id`, `action`, `target_user_id`, `at` | الخادم تلقائيًا | يُسجَّل كل اطلاع على `national_id`؛ إضافة فقط (لا تعديل ولا حذف) |

### Data Diagram

```mermaid
erDiagram
    users ||--o{ bookings : "يحجز"
    spaces ||--o{ bookings : "تُحجز في يوم"
    bookings ||--o| check_ins : "حضور واحد كحد أقصى"
    users ||--o{ check_ins : "يسجّل الحضور (استقبال)"

    users {
        text id PK "معرّف Better Auth"
        text name
        text email UK
        text role "member / reception / admin"
        text national_id "مشفّر · للاستقبال والإدارة فقط"
        timestamptz created_at
    }

    spaces {
        uuid id PK "gen_random_uuid()"
        text name
        text type "desk / seat / meeting_room"
        integer capacity "CHECK capacity > 0"
        text panorama_url "صورة 360°"
        boolean is_active "تعطيل بدل الحذف"
        timestamptz created_at
    }

    bookings {
        uuid id PK "gen_random_uuid()"
        uuid space_id FK "spaces.id · ON DELETE RESTRICT"
        text user_id FK "users.id · بعد إضافة Better Auth"
        text customer_name
        text customer_email
        text customer_phone "اختياري · 09XXXXXXXX"
        date booking_date "فهرس (space_id, booking_date)"
        text notes "اختياري · 500 حرف كحد أقصى"
        text status "confirmed / cancelled"
        timestamptz created_at
    }

    check_ins {
        uuid id PK "gen_random_uuid()"
        uuid booking_id FK, UK "bookings.id · UNIQUE: حضور واحد لكل حجز"
        timestamptz checked_in_at "DEFAULT now()"
        text checked_in_by FK "users.id · حاليًا اسم حساب الموظف"
    }
```

**كيف يُقرأ المخطط:**

- **المفاتيح:** `PK` مفتاح أساسي، و`FK` مفتاح مرجعي، و`UK` قيد فريد (UNIQUE). كل المفاتيح الأساسية من نوع `uuid` (انظر سبب ذلك في `db/schema.ts`)، ما عدا `users.id` الذي يولّده Better Auth نصًّا.
- **`check_ins.booking_id` مفتاح مرجعي وفريد معًا (`FK, UK`).** لذلك العلاقة بين `bookings` و`check_ins` هي «صفر أو واحد» (`||--o|`) وليست «واحد إلى متعدد». قاعدة البيانات نفسها ترفض تسجيل حضور ثانٍ لنفس الحجز، حتى لو سجّله موظفان في اللحظة نفسها (القيد `check_ins_booking_id_unique` في Migration `0002`). الـ API يحوّل هذا الرفض إلى `409 ALREADY_CHECKED_IN`.
- **`ON DELETE RESTRICT`:** لا يمكن حذف مساحة عليها حجوزات، ولا حذف حجز عليه تسجيل حضور، فيبقى سجل الحضور كاملًا للتقارير.
- **ما هو مبني الآن وما هو مخطط:**
  - الجداول `spaces` و`bookings` و`check_ins` موجودة فعلًا (Migrations `0000` إلى `0002`).
  - جدول `users` يأتي مع Better Auth، واسمه الفعلي عنده `user`.
  - عند إضافته يُضاف العمود `bookings.user_id`، ويتحوّل `check_ins.checked_in_by` من اسم حساب الموظف المؤقت إلى مرجع لـ `users.id`.
  - الحجز الحالي يومي (`booking_date`). أما حقول الساعات في الجدول أعلاه (`starts_at` و`ends_at` و`hours`) فتُضاف مع حجز غرف الاجتماعات بالساعة.

---

## 4. Cost

**الاستضافة:** خادم DigitalOcean واحد في فرانكفورت (الأقرب لليبيا) يشغّل Next.js وHono وPostgreSQL، لأن Vercel Hobby لا يسمح بالاستخدام التجاري، وخطة Pro ($20 = 226 د.ل/شهر) **تتجاوز السقف وحدها**.

| البند | الكمية | البناء (د.ل) | شهريًا (د.ل) | مصدر السعر |
|---|---|---|---|---|
| DigitalOcean Basic Droplet (1 vCPU · 2 GB · 50 GB SSD) — $12/شهر | 1 خادم | 271.20 *(شهرا تطوير وتجربة)* | 135.60 | [digitalocean.com/pricing/droplets](https://www.digitalocean.com/pricing/droplets) |
| PostgreSQL (على نفس الخادم) | 1 | 0 | 0 | [postgresql.org](https://www.postgresql.org/about/licence/) — مفتوح المصدر |
| Cloudflare R2 — صور 360° + نسخ احتياطية (ضمن 10 GB المجانية) | ≤ 10 GB | 0 | 0 | [developers.cloudflare.com/r2/pricing](https://developers.cloudflare.com/r2/pricing/) |
| دومين **.ly** — 40 د.ل/سنة | 1 | 40.00 *(السنة الأولى)* | 3.33 *(40 ÷ 12)* | سعر معتمد من الفريق |
| Next.js · Hono · Zod · Better Auth · Drizzle · shadcn/ui | — | 0 | 0 | مكتبات مفتوحة المصدر (MIT) |
| بوابة الدفع المحلية | عمولة لكل عملية | 0 | متغيّرة | ⚠️ لم تُحدَّد البوابة بعد |
| **الإجمالي** | | **311.20** | **138.93** | |
| **المتبقي من السقف** | | **4,688.80** | **61.07** | |

**بدائل الدومين (سنويًا):** `.com.ly` = 15 د.ل (1.25/شهر) · `.ly` = 40 د.ل (3.33/شهر) · `.com` = 140 د.ل (11.67/شهر). كلها ضمن السقف.

**ملاحظات:**
- الهامش الشهري (61.07 د.ل) يغطي عمولات بوابة الدفع، أو نسخ DigitalOcean الاحتياطية الأسبوعية (+20% = $2.40 = 27.12 د.ل) إن احتجناها فوق نسخ R2 اليومية.
- المتبقي من ميزانية البناء (4,688.80 د.ل) مخصّص للتطوير وتصوير محتوى 360°، ولم يُسعَّر في هذا الجدول.
- يُراجَع الإنفاق شهريًا، وينطلق تنبيه عند بلوغ 160 د.ل (80% من السقف).

---

## 5. When it fails

**العطل المخطط له: مشتركان يحجزان آخر مقعد متاح في اللحظة نفسها.**

**ما يحدث في الخادم:**
1. يصل طلبا `POST /api/bookings` لنفس المساحة والفترة في الوقت نفسه.
2. يمر كلاهما بالتحقق من Zod (المدخلات صحيحة).
3. الطلب الأول يفتح Transaction ويقفل صف المساحة (`SELECT … FROM spaces WHERE id = $1 FOR UPDATE`). **الطلب الثاني ينتظر** حتى ينتهي الأول.
4. الأول يجد `3/4` محجوز ← يُدرج الحجز ← `COMMIT` ← `201 Created`.
5. الثاني يحصل على القفل، فيجد `4/4` محجوز ← `ROLLBACK` ← يرد:

```json
HTTP/1.1 409 Conflict
{
  "error": "SLOT_TAKEN",
  "message": "تم حجز آخر مقعد في هذه الفترة قبل لحظات",
  "suggestions": [{ "startsAt": "2026-12-07T13:00:00+02:00", "endsAt": "2026-12-07T17:00:00+02:00" }],
  "requestId": "req_8f3a…"
}
```

**ما يراه المشترك على الهاتف:**
- تنبيه باللون البرتقالي أعلى النموذج: **«تم حجز آخر مقعد في هذه الفترة قبل لحظات. لم يُخصم أي مبلغ من رصيدك.»**
- تُحدَّث شبكة المواعيد تلقائيًا، وتظهر الفترة المحجوزة كـ«ممتلئة».
- زر جاهز: **«احجز 1:00 – 5:00 م بدلًا من ذلك»** (أقرب موعد متاح).
- يبقى ما أدخله في النموذج كما هو، فلا يعيد الإدخال.

> **عطل مرتبط:** إذا تعذّر الاتصال بقاعدة البيانات أصلًا، يرد الخادم بـ`503` ويرى المستخدم: «الخدمة غير متاحة مؤقتًا، حاول بعد دقيقة»، مع زر «إعادة المحاولة». لا يُعرض أي نص خطأ تقني.

---

## 6. Not built

**التعرف على الوجه للتحقق من الهوية وتسجيل الحضور، لا يُبنى ولا يُشترى في الـMVP.**

| السبب | التفصيل |
|---|---|
| **الميزانية** | خدمات التعرف على الوجه السحابية تُحاسب لكل عملية، وتحتاج كاميرا مخصّصة عند الاستقبال. هامشنا الشهري 61 د.ل فقط. |
| **حساسية البيانات** | بصمة الوجه بيانات حيوية أكثر حساسية من رقم الهوية الذي نحميه أصلًا (R-4). تحتاج موافقة صريحة ومراجعة قانونية وسياسة حذف قبل جمعها. |
| **البديل يكفي الآن** | الـCheck-in اليدوي عبر الاستقبال (بحث بالاسم أو رقم الحجز ثم ضغطة واحدة) يستغرق ثوانٍ، ويحمي من التكرار عبر `check_ins.booking_id` الفريد. |
| **متى نعيد النظر** | المرحلة الثانية (FR-15 ← FR-18)، بعد إثبات الإيرادات، وإذا أصبح ازدحام الاستقبال مشكلة فعلية تُقاس. |

---

## 7. Overruled

**الاقتراح الأولي:** حفظ الحجوزات في `localStorage` داخل المتصفح، وإرجاع `200 OK` من الـAPI دائمًا (استجابة وهمية) لتسريع بناء الواجهة.

**لماذا رُفض:**
- **الحجوزات تبقى على جهاز واحد.** الاستقبال والمدير لا يرونها، فلا Check-in ولا تقارير.
- **لا شيء يمنع التضارب.** مشتركان على جهازين يحجزان المقعد نفسه ولا يعلم أي منهما، وهذا هو الخطر R-1 بالضبط.
- **`200` الوهمية تخفي الأعطال.** المستخدم يرى «تم الحجز» بينما لم يُحفظ شيء، ونكتشف المشكلة عند الاستقبال.
- **البيانات تضيع** عند مسح المتصفح أو تغيير الهاتف.

**ما اعتمدناه بدلًا منه:**
- قاعدة بيانات حقيقية (PostgreSQL + Drizzle) من أول Cycle، مع قيود `UNIQUE` وقفل صف داخل Transaction.
- التحقق من كل طلب بـZod على الخادم.
- رموز حالة حقيقية: `201` / `400` / `403` / `409` / `500` / `503`، بصيغة خطأ موحّدة `{ error, message, fieldErrors?, requestId }`.
