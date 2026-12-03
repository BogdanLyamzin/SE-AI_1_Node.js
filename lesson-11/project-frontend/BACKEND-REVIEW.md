# Проверка существующего бэкенда

Проверен локальный `lesson-11/project-backend`: маршруты, контроллеры, Zod, Prisma, JWT, multer и CORS. **Файлы бэкенда не изменены.** Ниже предлагаемый код для отдельного внесения преподавателем.

После запуска пользователем PostgreSQL выполнена реальная проверка API и Cloudinary. PATCH и DELETE действительно вернули 500. Остальные перечисленные ниже замечания основаны на исходном коде; они не выдаются за исправленные ошибки.

## 1. PATCH и DELETE: отсутствует isValidId — блокирует работу

Файл: `project-backend/src/routes/contactRouter.ts`.

Контроллеры читают `res.locals.id`, но middleware для PATCH и DELETE не вызывается. В Prisma уходит undefined вместо уникального id; оба запроса возвращают 500. GET по id уже использует middleware.

Заменить соответствующие объявления маршрутов:

```typescript
contactRouter.patch(
  "/:id",
  isValidId,
  validateBody(updateContactSchema),
  updateContactById,
);

contactRouter.delete("/:id", isValidId, deleteContactById);
```

`isValidId` уже импортирован. Контроллеры сохраняют условие владельца `user_id`. Frontend отправляет настоящий JSON PATCH и DELETE и показывает серверную ошибку; обходить эту проверку клиентскими подстановками нельзя.

## 2. Регистрация продолжает работу после 409

Файл: `project-backend/src/controllers/authController.ts`, функция `register`.

Оба конфликтных ответа должны завершать функцию:

```typescript
if (userWithUsername) {
  return res.status(409).json({
    message: `Username ${username} already taken`,
  });
}

if (userWithEmail) {
  return res.status(409).json({
    message: `Email ${email} already taken`,
  });
}
```

Сейчас контроллер продолжает хеширование и создание записи после отправки ответа. Для гонки двух одновременных регистраций дополнительно обработать Prisma `P2002` как 409. Тест создания нового пользователя прошёл; конфликтный сценарий здесь обнаружен при чтении кода.

## 3. Проверка типа JWT

Файл: `project-backend/src/middlewares/authenticate.ts`.

`verifyToken` проверяет подпись и sub, но middleware не требует `type === "access"`. При общем JWT_SECRET валидный refresh также может быть принят как Bearer. После вызова `verifyToken`:

```typescript
const { data, error } = verifyToken(token);
const userId = Number(data?.sub);

if (
  error ||
  data?.type !== "access" ||
  !Number.isSafeInteger(userId) ||
  userId <= 0
) {
  return res.status(401).json({ message: "Invalid access token" });
}

// Далее существующий поиск пользователя по userId.
```

Файл: `project-backend/src/controllers/authController.ts`, функция `refresh`.

Проверять тип refresh и соответствие sub владельцу сохранённой записи:

```typescript
const { data, error } = verifyToken(oldRefreshToken);
if (error || data?.type !== "refresh") {
  return res.status(401).json({ message: "Invalid refresh token" });
}

const storedToken = await prisma.refreshToken.findUnique({
  where: { token: oldRefreshToken },
});

if (!storedToken || data.sub !== String(storedToken.userId)) {
  return res.status(401).json({ message: "Invalid refresh token" });
}

// Далее существующая выдача и замена токенов.
```

Тот же контроль типа/subject нужен в будущем socket middleware. Дополнительно можно выдавать уникальный jti (`randomUUID()`) при refresh: при одинаковых payload и времени до секунды текущий JWT может совпасть с предыдущим. Тест не требует, чтобы строка токена обязательно изменилась в пределах одной секунды.

## 4. Категории публично раскрывают контакты

Файлы: `project-backend/src/routes/categoryRouter.ts`, `src/controllers/categoriesController.ts`.

Сейчас `/api/categories` не защищён `authenticate`, а GET включает `contacts:true` без фильтра владельца. Поэтому данные контактов всех пользователей доступны через публичный endpoint, даже если `/api/contacts` защищён. UI использует только id/name категории; это не устраняет утечку на сервере.

Для общей справочной таблицы категорий достаточно защищённого ответа без контактов:

```typescript
// categoryRouter.ts
import authenticate from "../middlewares/authenticate.ts";
import validateBody from "../middlewares/validateBody.ts";
import { z } from "zod";

const categorySchema = z.object({ name: z.string().trim().min(1) });
categoryRouter.use(authenticate);
categoryRouter.get("/", getCategories);
categoryRouter.post("/", validateBody(categorySchema), addCategory);

// categoriesController.ts, getCategories
const categories = await prisma.category.findMany({
  select: { id: true, name: true },
  orderBy: { name: "asc" },
});
res.json(categories);
```

Не добавлять эти маршруты повторно: заменить существующие объявления. Ответ Category[] остаётся совместимым с frontend. Индивидуальные категории потребовали бы изменения Prisma-схемы и не входят в задачу.

## 5. Отсутствующий контакт и ошибки Prisma

Файл: `project-backend/src/controllers/contactsController.ts`.

`getContactById` возвращает 200 + null, если записи нет. Frontend это учитывает, но лучше явный 404:

```typescript
if (!contact) {
  return res.status(404).json({ message: "Contact not found" });
}
return res.json(contact);
```

Файл: `project-backend/src/middlewares/errorHandler.ts`.

Сейчас все ошибки превращаются в 500 с внутренним текстом Prisma. Рекомендуется различать известные ошибки, сохраняя техническую диагностику в серверном логе:

```typescript
// После импорта multer и Prisma из сгенерированного клиента:
if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
  return res.status(413).json({ message: "File too large" });
}
if (error instanceof Prisma.PrismaClientKnownRequestError) {
  if (error.code === "P2002") {
    return res.status(409).json({ message: "Unique data already exists" });
  }
  if (error.code === "P2025") {
    return res.status(404).json({ message: "Contact not found" });
  }
}
console.error(error);
return res.status(500).json({ message: "Internal server error" });
```

Email и телефон контакта уникальны глобально по существующей схеме. Frontend не обещает возможность создавать одинаковые данные в разных аккаунтах.

## 6. CORS и инфраструктура

Файл: `project-backend/src/app.ts`; конфигурация `.env`.

В текущем локальном `.env` **`http://localhost:3001` уже включён в `ALLOWED_ORIGINS`**. Менять бэкенд для этого frontend не требуется. При настройке другой машины:

```dotenv
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3001
```

Пробелы после запятых текущий код не обрезает. При необходимости нормализовать:

```typescript
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map(origin => origin.trim())
  .filter(Boolean);
```

Для Socket.IO на уроке дополнительно задать `cors.origin` в конструкторе `Server`. Авторизация JWT идёт через auth payload, `withCredentials` не нужен.

Первоначальная проверка получила Prisma `ECONNREFUSED`; после запуска PostgreSQL пользователем этот блокер устранён. Реальная загрузка PNG в Cloudinary прошла. Multer принимает image/jpeg, image/jpg, image/png, image/webp до 5 МБ; frontend использует те же ограничения.

## 7. Заголовок Authorization попадает в лог

Файл: `project-backend/src/middlewares/logger.ts`. Во время реальной проверки pino выводил полный Bearer Access Token в `req.headers.authorization`. Тестовые пользователи удалены, но для обычных аккаунтов такой лог сохранял бы действующие токены. Добавить redaction в существующие настройки `pinoHttp`:

```typescript
const logger = pinoHttp({
  level: "debug",
  redact: ["req.headers.authorization"],
  transport: { target: "pino-pretty" },
});
```

## 8. Что оставить для самого урока

HTTP-сервер Socket.IO, серверные события, whitelist/членство комнат, проверка JWT, `socket.data` и формирование автора. Ни один из этих обработчиков не добавлен в рабочий backend. Подробный согласованный контракт и порядок тем — [LESSON.md](LESSON.md).
