# نشر Anemia Check على سيرفر مجاني (Render + MongoDB Atlas)

الخطة: المشروع كله (فرونت + باك + موديل) بيترفع في خدمة واحدة على **Render** (مجاني)
عن طريق ملف `Dockerfile` الموجود في جذر المشروع، وقاعدة البيانات على **MongoDB Atlas M0** (مجاني).

الوقت المتوقع: حوالي 30 دقيقة.

---

## 1) قاعدة البيانات — MongoDB Atlas (مجاني)

1. ادخل على https://cloud.mongodb.com واعمل حساب.
2. اعمل **Cluster** جديد واختار **M0 (Free)** وأي Region قريبة.
3. من **Database Access**: اعمل مستخدم باسورد قوي (احفظهم).
4. من **Network Access**: اختار **Allow Access from Anywhere** (0.0.0.0/0) — لازم لأن Render بيغيّر الـ IP بتاعه.
5. من **Connect → Drivers → Node.js**: انسخ رابط الاتصال، شكله كده:
   `mongodb+srv://USER:PASS@cluster0.xxxxx.mongodb.net/anemia`
   (حط الباسورد مكان PASS واسم القاعدة `anemia` في الآخر.)

## 2) GitHub

1. اعمل Repository جديد (private أحسن).
2. ارفع المشروع كله (النسخة دي اللي فيها Dockerfile وstart.sh في الجذر):

```bash
cd anemia-check
git init
git add .
git commit -m "Anemia Check: full stack app with fix4 model"
git branch -M main
git remote add origin https://github.com/72tommy72/anemia-check.git
git push -u origin main
```

> متأكد إن مفيش أي ملف `.env` بيترفع — `.dockerignore` و`.gitignore` بيمنعوه.

## 3) الإيميل — Gmail App Password

الباك في وضع production لازم يبعت إيميلات (تأكيد الحساب وكود الباسورد):

1. ادخل https://myaccount.google.com/apppasswords (لازم 2FA يكون شغال على الإيميل).
2. اعمل App Password اسمها مثلا "anemia-check" وانسخ الكود (16 حرف).

## 4) Render (السيرفر المجاني)

1. ادخل https://render.com واعمل حساب (بالـ GitHub أسرع).
2. **New → Web Service** → اختار repo بتاع `anemia-check`.
3. الإعدادات:
   - **Runtime: Docker** (هيلاقي الـ Dockerfile لوحده)
   - **Instance Type: Free**
4. في قسم **Environment Variables** ضيف دول:

| المفتاح | القيمة |
| --- | --- |
| `MONGODB_URI` | رابط Atlas من خطوة 1 |
| `JWT_ACCESS_SECRET` | نص عشوائي طويل (شوف تحت) |
| `PUBLIC_BASE_URL` | `https://anemia-check.onrender.com` (الرابط اللي Render هيدهولك — لو مش عارفه لسه، سيبها وعدّلها بعد أول deploy) |
| `FRONTEND_URL` | نفس الرابط |
| `TRUST_PROXY` | `1` |
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `465` |
| `SMTP_SECURE` | `true` |
| `SMTP_USER` | إيميل الجيميل بتاعك |
| `SMTP_PASS` | الـ App Password من خطوة 3 |
| `MAIL_FROM` | `Anemia Check <إيميلك@gmail.com>` |
| `ENABLE_API_DOCS` | `true` |
| `RATE_LIMIT_ENABLED` | `true` |

طلّع الـ JWT_SECRET بالأمر ده على جهازك:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

5. دوس **Deploy Web Service** واستنى (أول build ممكن ياخد 5–10 دقايق).
6. لو غيّرت `PUBLIC_BASE_URL` و`FRONTEND_URL` بعد أول deploy، اعمل **Manual Deploy** تاني.

> **ممنوع** تشغّل `npm run db:seed` على النسخة المنشورة — حسابات التجربة باسورداتها معروفة للكل.

## 5) التجربة بعد النشر

1. افتح رابط Render. أول فتحة ممكن تاخد دقيقة (السيرفر المجاني بينام بعد 15 دقيقة خمول، ده طبيعي).
2. اعمل حساب جديد بإيميلك الحقيقي → هيوصلك إيميل تأكيد → أكّده.
3. ارفع صورة جفن من موبايلك وشوف النتيجة جاية من الموديل (من غير علامة Demo result).
4. جرّب تبديل اللغة عربي/إنجليزي.

## 6) حطه في البورتفوليو

- ضيف الرابط على LinkedIn في قسم Projects مع رابط الـ GitHub repo.
- اكتب في الوصف: React + Node.js (Express 5) + MongoDB + موديل ML بايثون (scikit-learn) مرفوعين في Docker container واحد.

## ملاحظات مهمة

- **الموديل مش تشخيص طبي**: دقته حوالي 80% والموقع نفسه فيه إخلاء مسؤولية. ده مشروع تعليمي للبورتفوليو.
- **الخطة المجانية في Render فيها 512MB رام.** لو الـ deploy اتكرش بـ out of memory (هيبان في اللوجز)، قولّي وهنفصل الموديل في خدمة تانية لوحده.
- لو عايز دومين خاص بعدين، Render بيديك CNAME مجاني للـ custom domain.
