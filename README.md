# Anemia Check — الفرونت والباك والموديل

| المجلد | المحتوى |
| --- | --- |
| `backend/` | الـ API، ومعاه ربط موديل fix4 المحلي |
| `frontend/` | واجهة الويب بـ React (عربي / إنجليزي) مربوطة بـ `/api/v2` |
| `ml/` | موديل fix4 كسيرفر Python صغير على `127.0.0.1:5000` |

## التشغيل على جهازك

تحتاج **Python من 3.10 لـ 3.13**، و **Node.js 22.12 أو أحدث**، و **MongoDB** (محلي أو Atlas)، وإنترنت للتسطيب والخطوط.
شغّل 3 Terminals بالترتيب، وسيبهم مفتوحين.

### 1) الموديل (Terminal أول)

على ويندوز:

```bash
cd ml
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python server.py
```

على ماك أو لينكس:

```bash
cd ml
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python server.py
```

للتأكد افتح http://127.0.0.1:5000/health ولازم يظهر `{"ok": true}`.

### 2) الباك (Terminal تاني)

```bash
cd backend
npm ci
copy .env.example .env
```

(على ماك أو لينكس استخدم `cp` بدل `copy`.)

افتح `.env` وغيّر `JWT_ACCESS_SECRET` لقيمة عشوائية. تقدر تطلّع واحدة بالأمر ده:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

وبعدين:

```bash
npm run db:seed             # حسابات وبيانات تجريبية
npm run dev                 # http://localhost:3000
```

- لو عندك `.env` من قبل كده، ما تكتبش فوقه؛ ضيف `MODEL_PROVIDER=local` و `LOCAL_MODEL_URL=http://127.0.0.1:5000` وخلّي `ROBOFLOW_MOCK=false`.
- لو MongoDB مش محلي، غيّر `MONGODB_URI`.

### 3) الفرونت (Terminal تالت)

```bash
cd frontend
npm install
npm run dev
```

افتح **http://localhost:5173** (استخدم `localhost` وليس `127.0.0.1`، وإلا تجديد الجلسة هيترفض).

### حسابات التجربة

| الإيميل | الباسورد | الحالة |
| --- | --- | --- |
| `demo.user@example.com` | `DemoUser1` | مستخدم عنده سجل فحوصات |
| `demo.new@example.com` | `DemoUser1` | مستخدم جديد |
| `demo.legacy@example.com` | `DemoUser1` | لم يوافق على إخلاء المسؤولية |
| `demo.admin@example.com` | يُطبع مع `npm run db:seed` | أدمن |

## ملاحظات

- **الإيميلات** (التفعيل وكود الباسورد): بدون SMTP تظهر في Terminal الباك.
- **نتائج الفحص من موديل fix4.** لازم سيرفر `ml` يكون شغال، وإلا الفحص يرجع خطأ 502.
  لو ظهرت علامة Demo result يبقى `ROBOFLOW_MOCK=true` في `.env`.
- للتجربة بنتائج محاكاة: `ROBOFLOW_MOCK=true` وافتح `/scan?mock=1`.
- **صورة البروفايل** تحتاج مفاتيح Cloudinary.
- **الموبايل:** الكاميرا من داخل الصفحة تعمل على `localhost` أو HTTPS فقط؛ غير ذلك استخدم رفع الصورة.
- لو الباك على عنوان آخر: انسخ `frontend/.env.example` إلى `frontend/.env` وعدّل `API_URL`.

## الأمان وحدود الموديل

- **للتشغيل المحلي والتعليم فقط.** ما تنشروش على الإنترنت بالإعدادات دي.
- سيرفر الموديل من غير تسجيل دخول: سيبه على `127.0.0.1` وما تغيّرش `ML_HOST`.
- الباك بيستقبل على كل واجهات الشبكة: ما تسمحلوش في الـ Firewall على الشبكات العامة، لأن حسابات التجربة باسورداتها معروفة.
- ملفات `.joblib` بتشغّل كود وقت تحميلها: ما تستبدلهاش بملفات من مصدر مش موثوق.
- `db:seed` للبيانات التجريبية بس.
- **الموديل مش تشخيص.** من ملفات نتائجه عند الـ threshold المستخدم (0.4): دقة 81% تقريباً، ومن كل 100 سليم حوالي 27 بيتقال عليهم أنيميا
  (وفي عينة الهند 22 من 27). لما اتدرب على بلد واتجرب على التانية (عند 0.5) الدقة كانت 68% و 50%.
- **فحص "هل دي صورة جفن" ضعيف:** أشكال حمرا مش عين ممكن تتقبل وتطلع لها نتيجة.
- بين 0.4 و 0.5 ممكن النتيجة تقول "علامات أنيميا" ونسبة الثقة أقل من 50%.

## اللغة (عربي / إنجليزي)

- زرار **العربية / English** موجود في أعلى الصفحات وفي القائمة الجانبية، والاختيار بيتحفظ في المتصفح.
- أول زيارة بتتبع لغة المتصفح. العربي بيقلب التصميم كله من اليمين للشمال.
- تغيير **Language preference** من تعديل البروفايل بيغيّر لغة الموقع والإيميلات.
- **لتعديل ترجمة:** افتح `frontend/src/i18n/ar.js`؛ المفتاح هو النص الإنجليزي والقيمة هي العربي.
- **لإضافة نص جديد:** اكتبه `t('My text')` في الصفحة وضيف ترجمته في `ar.js` (لو مفيش ترجمة هيظهر بالإنجليزي).
- البيانات اللي بيكتبها المستخدم (الاسم، الأمراض، الأدوية) بتظهر زي ما اتكتبت.

## النشر

```bash
cd frontend
npm run build               # الناتج في dist/
npm start                   # يقدّم dist ويمرّر /api للباك (API_URL)
```

في الباك اضبط `FRONTEND_URL` على رابط الفرونت (https) و `TRUST_PROXY` حسب عدد الـ proxies أمامه
(الفرونت واحد منها). راجع `backend/README.md`.

## تنظيم كود الفرونت (`frontend/src`)

| المكان | المحتوى |
| --- | --- |
| `App.jsx` | كل المسارات (Routes) |
| `i18n/` | تبديل اللغة (`index.jsx`) والترجمة العربية (`ar.js`) |
| `api/client.js` | كل الاتصال بالباك وتجديد التوكن |
| `auth/AuthContext.jsx` | المستخدم الحالي والدخول والخروج |
| `routes/guards.jsx` | حماية الصفحات (زائر / مستخدم / أدمن) |
| `layouts/` | شكل الصفحات (الشريط الجانبي والهيدر) |
| `pages/` | صفحة لكل مسار |
| `components/` | مكونات مشتركة |
| `hooks/` | `useAsync` للتحميل، `useAction` للأزرار والفورمات، الكاميرا |
| `lib/` | دوال مساعدة |

## خريطة الربط

| الصفحة | الـ API |
| --- | --- |
| `/register`, `/check-email`, `/confirm-email` | `auth/register`, `auth/resend-activation`, `auth/confirm-email`, `users/disclaimer` |
| `/login` | `auth/login`, `auth/refresh`, `auth/logout` |
| `/forgot-password`, `/reset-password` | `auth/forgot-password`, `auth/reset-password` |
| `/onboarding/*`, `/settings/health` | `users/me/health-profile` |
| `/scan` | `scans`, `users/me/consent` |
| `/dashboard`, `/history`, `/results/:id` | `scans`, `scans/summary`, `scans/trend`, `scans/:id` |
| `/profile`, `/profile/edit` | `users/me`, `users/me/avatar` |
| `/settings/password`, `/settings/email`, `/confirm-email-change` | `users/me/password`, `users/me/email-change`, `auth/confirm-email-change` |
| `/settings/devices` | `auth/sessions`, `auth/logout-all`, `DELETE users/me` |
| `/admin`, `/admin/users` | `admin/stats`, `admin/users` |
