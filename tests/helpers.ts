/** يضبط متغيرات بيئة لاختبار واحد ثم يعيدها كما كانت (undefined = حذف المتغير) */
export async function withEnv<T>(vars: Record<string, string | undefined>, fn: () => T | Promise<T>): Promise<T> {
  const saved: Record<string, string | undefined> = {};
  const env = process.env as Record<string, string | undefined>;
  for (const [key, value] of Object.entries(vars)) {
    saved[key] = env[key];
    if (value === undefined) delete env[key];
    else env[key] = value;
  }
  try {
    return await fn();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
  }
}

/** بيئة «محلية نظيفة»: لا Vercel ولا مفاتيح دفع */
export const LOCAL_DEV = {
  NODE_ENV: "development",
  VERCEL: undefined,
  VERCEL_ENV: undefined,
  DAFA_MOCK: undefined,
  DAFA_API_KEY: undefined,
} as const;
