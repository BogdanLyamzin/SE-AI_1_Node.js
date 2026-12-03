# Коло — frontend для lesson-11

Локальное учебное приложение: Next.js App Router, React, TypeScript, Socket.IO Client, Lucide React, обычный CSS и `fetch`. Интерфейс полностью на украинском. Светлая палитра, зелёные акценты, боковое меню, карточки и список контактов, адаптивная вёрстка, доступные модальные диалоги.

Frontend обращается к **существующему Express API**. В рабочем приложении нет демонстрационных аккаунтов, контактов или подставных успешных ответов. Бэкенд и слайды не изменялись. Код Socket.IO на сервере и клиенте преподаватель пишет самостоятельно на занятии.

## Запуск

Нужен Node.js **20.9+** (проверено на 24.21.0) и npm. Из `lesson-11/project-frontend`:

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Открыть **http://localhost:3001**. Production:

```powershell
npm run build
npm start
```

В отдельном терминале из `lesson-11/project-backend`:

```powershell
npm ci
# Если ещё не создан Prisma Client:
npx prisma generate --config prisma7.config.ts
# Для уже подготовленной учебной БД с нужными переменными окружения:
npx prisma migrate deploy --config prisma7.config.ts
npm run dev
```

Миграции запускайте для своей учебной базы. Сервер использует порт **3000**, переменные `DATABASE_URL`, `JWT_SECRET`, настройки Cloudinary (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) и `ALLOWED_ORIGINS`. Для фото нужна доступная для записи папка `project-backend/uploads`. Названия Cloudinary-переменных сверяйте с `project-backend/src/utils/cloudinary.ts`.

При предыдущей проверке с PostgreSQL прошли регистрация, вход, создание контактов, фото, категории, поиск, сортировка, пагинация, refresh и logout. **PATCH/DELETE возвращали 500** из-за отсутствующего middleware `isValidId`; в текущих исходниках это замечание остаётся актуальным. Предлагаемые исправления — [BACKEND-REVIEW.md](BACKEND-REVIEW.md). Frontend показывает серверную ошибку вместо успешного редактирования/удаления. Эта корректировка чата не меняет HTTP-код; реальная база повторно не проверялась.

## Переменные frontend

| Переменная | По умолчанию | Назначение |
| --- | --- | --- |
| `NEXT_PUBLIC_BACKEND_URL` | `http://localhost:3000` | Origin Express для HTTP API, без `/api` |

Значение публичное, встраивается Next.js в браузерную сборку. После изменения перезапустите dev или пересоберите production. Секреты в него не помещайте. Запросы идут напрямую из браузера, без прокси и сессий.

В бэкенде `ALLOWED_ORIGINS` должен включать точный origin `http://localhost:3001`. В имеющемся локальном `.env` он уже включён. Для Socket.IO CORS настраивается отдельно на занятии. Используйте `localhost` последовательно: `127.0.0.1` — другой origin.

## Возможности

- `/register`: username 3–30, name 2–50, email, password от 6 символов. После создания — переход ко входу.
- `/login`: вход по email и паролю, показ/скрытие пароля.
- `/contacts`: карточки/список, **серверные** поиск по имени, `newest/oldest`, пагинация и лимит 9/18/30. Поиск с задержкой 350 мс, устаревшие запросы отменяются.
- `/contacts/[id]`: данные контакта, фото/инициалы, категория и дата. Категории загружаются отдельно: детальный endpoint не включает relation.
- Создание контакта через `FormData`, файл `photo` необязателен. JPG/JPEG/PNG/WebP до 5 МБ, preview и проверка на клиенте.
- Изменение только изменённых полей через JSON PATCH. Смена фотографии не предлагается: сервер её не поддерживает.
- Удаление с подтверждением, корректная обработка 204 без JSON.
- Выбор/создание категорий прямо в форме контакта.
- Загрузка, пустой результат, ошибки и повторные запросы. Ошибки API никогда не заменяются фиктивным успехом.
- `/chat`: защищённая заготовка мессенджера. Форма видна сразу, поле управляется React. Отправка непустого текста очищает поле; сеть и список сообщений ещё не реализованы. Область будущего списка пустая, готовой Socket.IO-логики в исходниках страницы нет.
- `/` перенаправляет на `/contacts`; закрытые страницы перенаправляют на `/login` без показа пользовательских данных.

Учебный чат рассчитан на общий обмен сообщениями; порядок ручного написания клиентского и серверного кода описан в [LESSON.md](LESSON.md).

## JWT

`src/lib/tokens.ts` изолирует хранение Access/Refresh Token в `sessionStorage` под ключом `kolo.tokens`. При перезагрузке `/auth/me` восстанавливает пользователя. Хранилище ограничено вкладкой; после её закрытия потребуется новый вход. Если storage недоступен, токены остаются в памяти до перезагрузки.

`src/lib/api.ts` добавляет `Authorization: Bearer ACCESS_TOKEN`. На 401 выполняется `POST /auth/refresh` с JSON `{ refreshToken }`, оба токена заменяются, исходный запрос повторяется **один раз**. Параллельные и запоздалые 401 используют одну операцию refresh. Ошибки сети не стирают пригодные токены; отклонённый refresh завершает вход. Ответ старого refresh не может восстановить завершённый вход или перезаписать новый аккаунт. Logout вызывает сервер и в любом случае очищает локальные данные; если отзыв сервером не подтверждён, интерфейс сообщает об этом.

`sessionStorage` доступен JavaScript и уязвим при XSS. Это допустимый компромисс только для локального учебного приложения. Для production следует проектировать защищённое хранение refresh в HttpOnly/Secure cookie, CSP, HTTPS, серверный отзыв и защиту от CSRF; это потребует согласованного изменения API. Защита страниц на клиенте не заменяет проверку JWT и владельца данных сервером.

Для последующей самостоятельной JWT-аутентификации Socket.IO сохранены `getTokens()`, `refreshTokens()`, `freshAccessToken()`, `subscribeTokens()` и `BACKEND_URL`. Страница чата их не использует и не создаёт соединений. Типизацию событий, передачу Access Token и определение своего автора преподаватель добавит позже; готовых решений этих шагов нет. Refresh Token через Socket.IO передаваться не должен.

Текущий бэкенд хранит один refresh на пользователя: вход в другом браузере может лишить предыдущий refresh силы. Для двух независимых участников чата удобнее использовать разные аккаунты.

## Контракт REST API

Все пути ниже относительно `${NEXT_PUBLIC_BACKEND_URL}/api`.

| Метод и путь | Тело / ответ |
| --- | --- |
| POST `/auth/register` | `{username,name,email,password}` → `{user}` |
| POST `/auth/login` | `{email,password}` → `{accessToken,refreshToken,user}`; login user не включает name |
| GET `/auth/me` | Bearer → `{user}` |
| POST `/auth/refresh` | `{refreshToken}` → `{accessToken,refreshToken}` |
| POST `/auth/logout` | Bearer, без тела → 204 |
| GET `/contacts?page=1&limit=9&sort=newest&search=…` | `{contacts,pagination:{totalItems,totalPages,page,limit}}` |
| GET `/contacts/:id` | Contact или `null` при отсутствии |
| POST `/contacts` | multipart `name,email,phone,category_id,photo?` → Contact |
| PATCH `/contacts/:id` | JSON с частью `name,email,phone,category_id` → Contact |
| DELETE `/contacts/:id` | → 204 |
| GET `/categories` | Category[]; frontend использует только id и name |
| POST `/categories` | `{name}` → Category |

Contact: `id,name,email,phone,photo,createdAt,category_id,user_id`; в списке дополнительно `category`. Email и phone уникальны **глобально** по текущей Prisma-схеме. `phone` от 7 до 20 символов, `name` от 2. Создание требует положительный `category_id`. Детали серверных проблем, включая публичную выдачу контактов через категории, — [BACKEND-REVIEW.md](BACKEND-REVIEW.md).

## Структура

```text
project-frontend/
  src/app/                 # App Router: login, register, contacts, contacts/[id], chat
  src/components/          # AuthProvider, AppShell, формы, диалоги, карточки
  src/lib/api.ts           # fetch, перевод ошибок, refresh и REST методы
  src/lib/tokens.ts        # sessionStorage и уведомления об изменениях
  src/lib/types.ts         # пользователи, токены, контакты и категории REST
  tests/api.test.ts        # изолированный HTTP-контракт и гонки JWT
  tests/lesson-stages.ts   # добавление кода преподавателя только в тестовые копии
  tests/lesson.test.ts     # заготовка и шаги 3/5/7/8: TS + React + тестовый Socket.IO
  tests/browser.mjs        # Chromium/Edge: реальные формы с тестовым HTTP
  tests/backend-smoke.mts # отдельная проверка настоящего Express API
  LESSON.md               # обновлённый план ручного написания, шаги 1–8
  BACKEND-REVIEW.md        # найденные проблемы и предлагаемые исправления
  VERIFICATION.md         # выполненные проверки и их границы
```

Шрифты системные, внешняя сеть для оформления не нужна. Иллюстрация на странице входа сделана CSS и Lucide.

## Проверки

```powershell
npm run type-check
npm test
npm run build
# В отдельном терминале после build:
npm start
# Затем:
npm run test:browser
npm run test:backend
```

`npm run test:lesson` проверяет исходную React-форму без соединения, затем последовательно добавляет согласованный код преподавателя в отдельные временные копии для шагов 3, 5, 7 и 8. Каждая копия проходит TypeScript и проверку **реально смонтированного React-клиента** на изолированном Socket.IO-сервере. Проверяются подключение/отключение, отправка `{text}`, приём и JSX `ul/li`, а также `socket.emit`, `socket.broadcast.emit` и `io.emit` с неизменным клиентом. Исходный `page.tsx` не изменяется. Strict Mode включён; fixtures никогда не импортируются рабочим приложением.

`test:browser` использует headless Microsoft Edge, установленный в Windows, и перехватывает HTTP только в тестовом browser context. Проверяет сохранённые сценарии авторизации/контактов, видимую форму чата, очистку поля, пустую область сообщений и отсутствие polling/WebSocket-подключений. Можно задать `BROWSER_CHANNEL=chrome` или другой установленный Chromium-канал. `FRONTEND_URL` меняет адрес открываемого frontend. `NEXT_PUBLIC_BACKEND_URL` в тесте должен совпадать с адресом в проверяемой сборке. Скриншоты пишутся в игнорируемую `.test-output/`.

`test:backend` идёт в настоящий API. При исправной базе создаёт отдельные записи с уникальным префиксом, проверяет REST/Cloudinary, затем удаляет **только свои** fixtures через Prisma и своё фото через Cloudinary. Нужны зависимости и `.env` соседнего бэкенда. При неуспешной проверке готовности базы ничего не создаётся. Этот тест сообщает о серверных ошибках; не исправляет и не маскирует их.

Результаты изолированных тестов не означают, что PostgreSQL/Cloudinary и реальный Socket.IO-бэкенд проверены. Текущее состояние зафиксировано в [VERIFICATION.md](VERIFICATION.md).

## Референс

Дизайн адресной книги основан на ранее изученном [MCS_10 lesson-12 frontend](https://github.com/BogdanLyamzin/MCS_10_Node.js/tree/master/lesson-12/project-frontend). HTTP-реализация адаптирована с сессий на JWT, с PUT на PATCH и с клиентского поиска на серверный. Текущая заготовка чата следует обновлённому плану ручного написания кода, полностью приведённому в задании пользователя.

Официальные справочники: [Next.js App Router](https://nextjs.org/docs/app), [Socket.IO Client options](https://socket.io/docs/v4/client-options/).
