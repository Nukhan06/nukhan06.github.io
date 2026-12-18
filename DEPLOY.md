# Pyser — независимое развёртывание

Этот архив содержит полный код сайта **Pyser** (фронтенд + бэкенд + схема базы данных).

## Что внутри

- `src/` — фронтенд (React + Vite + Tailwind)
- `api/` — бэкенд (Hono + tRPC)
- `db/schema.ts` — схема базы данных (Drizzle ORM, MySQL)
- `db/migrations/` — готовая SQL-миграция (`0000_fixed_genesis.sql`), создаёт все 9 таблиц
- `db/seed.ts` — создание начальных аккаунтов (админ, ученик)
- `.env` — текущая рабочая конфигурация (⚠️ содержит секретные ключи, никому не передавай)

## Требования

- Node.js **20+**
- MySQL **8** (или совместимая: MariaDB 10.5+, TiDB)
- Любой VPS / хостинг с доступом в интернет

## Шаг 1. Распаковать и установить зависимости

```bash
unzip pyser-site.zip
cd app
npm ci
```

## Шаг 2. Создать базу данных

```sql
CREATE DATABASE pyser CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

## Шаг 3. Настроить `.env`

Минимальный набор для независимого запуска:

```env
APP_ID=pyser-local
APP_SECRET=СГЕНЕРИРУЙТЕ_СЛУЧАЙНУЮ_СТРОКУ_64_СИМВОЛА
VITE_APP_ID=pyser-local
DATABASE_URL=mysql://ПОЛЬЗОВАТЕЛЬ:ПАРОЛЬ@ХОСТ:3306/pyser
KIMI_AUTH_URL=https://auth.kimi.ai
KIMI_OPEN_URL=https://open.kimi.ai
OWNER_UNION_ID=email:ВАШ_EMAIL
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
```

- `APP_SECRET` — любая длинная случайная строка (подписывает сессии). Сгенерировать: `openssl rand -hex 32`
- `OWNER_UNION_ID` — email того, кто станет админом (в формате `email:адрес@почта`)
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — см. Шаг 5
- Ключи AI (`PYSER_OPENROUTER_API_KEYS` и т.д.) — уже заполнены в `.env`, можно оставить или заменить на свои

## Шаг 4. Создать таблицы и стартовые аккаунты

```bash
# создать все 9 таблиц в базе
npx drizzle-kit push

# создать аккаунты админа и ученика
PYSER_SEED_ADMIN_PASSWORD='ВашПарольАдмина' \
PYSER_SEED_STUDENT_PASSWORD='ПарольУченика' \
npx tsx db/seed.ts
```

Пароли можно не задавать — seed сгенерирует случайные и покажет один раз.

## Шаг 5. Включить вход через Google (Google OAuth)

Кнопка «Войти через Google» на сайте активируется автоматически, как только заданы `GOOGLE_CLIENT_ID` и `GOOGLE_CLIENT_SECRET`.

1. Откройте [console.cloud.google.com](https://console.cloud.google.com)
2. **APIs & Services → OAuth consent screen** → создайте экран (External), укажите название приложения (например, Pyser) и свой email
3. **APIs & Services → Credentials → Create Credentials → OAuth client ID** → тип **Web application**
4. В поле **Authorized redirect URIs** добавьте:

   ```
   https://ВАШ-ДОМЕН.ru/api/auth/google/callback
   ```

   Для локальной проверки можно добавить и `http://localhost:3000/api/auth/google/callback`
5. Скопируйте **Client ID** и **Client Secret** в `.env`:

   ```env
   GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxx
   ```

⚠️ Google принимает redirect-адреса только по **HTTPS** (кроме localhost). Значит, для боевого домена нужен SSL-сертификат (Let's Encrypt — бесплатно).

## Шаг 6. Сборка и запуск

```bash
npm run build
PORT=3000 npm start
```

Сайт будет доступен на `http://localhost:3000` (в продакшене — за nginx с HTTPS).

## Шаг 7 (опционально). Nginx

```nginx
server {
    listen 80;
    server_name ваш-домен.ru;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
    }
}
```

`X-Forwarded-*` заголовки важны: по ним бэкенд формирует Google redirect URI.

## Перенос существующих данных

Сейчас данные (пользователи, комнаты, прогресс) хранятся в облачной MySQL из `.env` (хост вида `ep-...aliyuncs.com`). Чтобы перенести их на свой сервер:

1. С любой машины, которая имеет доступ к этой БД (обычно это сеть того облака):

   ```bash
   mysqldump -h ep-t4ni387b5e83b7519dc8.epsrv-t4n281l4mrmemi4zls9a.ap-southeast-1.privatelink.aliyuncs.com \
     -P 4000 -u 4QvN5C4s5p4yJ4V.root -p \
     1a247719-2df2-8a6d-8000-09a569e1f8a8 > pyser-dump.sql
   ```

2. Импорт в новую базу (таблицы при этом **не создавать** через drizzle-kit — дамп их уже содержит):

   ```bash
   mysql -u ПОЛЬЗОВАТЕЛЬ -p pyser < pyser-dump.sql
   ```

   Если доступа к текущей облачной БД нет (она в приватной сети Aliyun), данные можно перенести только вручную (заново зарегистрировать пользователей) или попросить публичную точку доступа у провайдера базы.

## Важные замечания

- Не публикуйте `.env` в открытом доступе (GitHub и т.п.) — там лежат ключи AI и доступ к базе.
- Если раздадите кому-то этот архив — смените пароли и ключи.
- У сайта есть PWA: при первом деплое на новый домен manifest пересоберётся автоматически.
