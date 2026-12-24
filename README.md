# makler

Торговый ассистент для Path of Exile (PoE1): автономное одностраничное приложение, которое полностью работает в браузере. Данные хранятся локально в IndexedDB, сервер и внешняя БД не нужны; после первой загрузки приложение работает без сети как PWA.

## Стек

- React 19 + TypeScript (strict) + Vite 8
- React Router
- Dexie.js 4 + `dexie-react-hooks` (`useLiveQuery`) поверх IndexedDB
- Tailwind CSS 4
- `vite-plugin-pwa` (Workbox)
- Vitest + React Testing Library, ESLint + Prettier

## Требования

- Node.js 22+ (проверено на Node.js 24.19)
- npm

## Установка

```bash
npm install
```

## Локальный сервер и отладка

### Dev-сервер

```bash
npm run dev                    # http://localhost:5173, горячая перезагрузка (HMR)
npm run dev -- --open          # сразу открыть приложение в браузере
npm run dev -- --port 5174     # запустить на другом порту
npm run dev -- --strictPort    # завершиться с ошибкой, если порт занят
npm run dev:host               # слушать 0.0.0.0 — доступ с другого устройства в сети
```

В dev-режиме Vite отдаёт исходные `.ts`/`.tsx` через source maps, поэтому в DevTools → Sources можно ставить точки останова прямо в исходниках компонентов, хуков и репозиториев.

> `npm run dev:host` открывает приложение по адресу вида `http://192.168.x.x:5173`. На таком адресе браузер не считает контекст защищённым, поэтому Service Worker (PWA) и Web Locks API там недоступны — для проверки офлайна и блокировок используйте `localhost` или HTTPS.

Отладочные логи самого Vite:

```bash
DEBUG=vite:* npm run dev       # bash / Git Bash
```

```powershell
$env:DEBUG = "vite:*"; npm run dev   # PowerShell
```

### Сборка и локальный предпросмотр

```bash
npm run build                  # проверка типов + продакшен-сборка в dist/
npm run preview                # локальный сервер для dist/: http://localhost:4173
npm run preview -- --port 4174 # предпросмотр на другом порту
npm run build:debug            # сборка с source maps (.map) для отладки продакшен-кода
```

После сборки статика лежит в `dist/`: `index.html`, `assets/`, `manifest.webmanifest`, `sw.js`, `workbox-*.js` и иконки PWA.

### Отладка в браузере

- **React DevTools** (расширение Chrome/Edge/Firefox) — вкладки Components и Profiler: дерево компонентов, пропсы, состояние хуков.
- **DevTools → Sources** — брейкпоинты в `.ts`/`.tsx` (в dev-режиме и в `build:debug`).
- **DevTools → Application**:
  - IndexedDB → `makler` → `currencies`, `sessions`, `deals` — просмотр и редактирование записей;
  - Service Workers — статус, обновление, Unregister;
  - Manifest — установка PWA и иконки;
  - Cache Storage — предкэшированные ассеты Workbox.
- **DevTools → Network → Offline** — проверка офлайн-режима (см. ниже).
- В dev-режиме `<StrictMode>` намеренно монтирует компоненты дважды, поэтому запросы к IndexedDB могут появляться парами — это ожидаемо и не является ошибкой.

### Проверка офлайн-режима вручную

1. Выполнить `npm run build` и `npm run preview`.
2. Открыть http://localhost:4173 и дать приложению загрузиться (при необходимости обновить страницу один раз, чтобы Service Worker взял её под контроль).
3. В DevTools открыть вкладку Network и включить режим **Offline**.
4. Перезагрузить страницу: приложение открывается, созданные ранее сессии и сделки отображаются, новые сделки сохраняются и остаются после перезагрузки без сети.

Service Worker работает только в secure context — по HTTPS или на `localhost`.

### Отладка тестов

```bash
npm test                                  # watch-режим Vitest: перезапуск при изменениях
npm test -- --run                         # однократный прогон всех тестов
npm test -- --run src/domain/dealMath.test.ts   # один файл
npm test -- --run -t "резерв"             # тесты, чьё имя содержит подстроку
npx vitest --run --reporter=verbose       # подробный вывод по каждому тесту
```

## Проверки

```bash
npm run lint          # ESLint
npm test -- --run     # Vitest: unit-, компонентные и интеграционные тесты
npm run build         # проверка типов (tsc -b) и продакшен-сборка
npm run format:check  # проверка форматирования Prettier
npm run format        # отформатировать файлы Prettier
```

## Структура проекта

```text
makler/
├── index.html                       # HTML-оболочка: <div id="root">, favicon, theme-color
├── package.json                     # скрипты и зависимости
├── package-lock.json                # зафиксированные версии зависимостей
├── vite.config.ts                   # Vite (React, Tailwind) + VitePWA + конфигурация Vitest
├── tsconfig.json                    # корневой TS-конфиг со ссылками на app/node
├── tsconfig.app.json                # TS для src/: strict, react-jsx, resolveJsonModule, типы Vite и PWA
├── tsconfig.node.json               # TS для vite.config.ts
├── eslint.config.js                 # ESLint (flat config): TS, react-hooks, react-refresh
├── .prettierrc                      # настройки Prettier
├── .prettierignore                  # что Prettier не форматирует
├── .gitignore                       # node_modules, dist, логи и т.п.
├── README.md                        # этот файл
├── public/                          # статика, копируется в dist/ без обработки
│   ├── favicon.svg                  # иконка вкладки браузера
│   ├── pwa-192x192.png              # иконка PWA 192×192
│   ├── pwa-512x512.png              # иконка PWA 512×512
│   └── pwa-maskable-512x512.png     # maskable-иконка PWA 512×512
├── src/
│   ├── main.tsx                     # точка входа: registerSW(), persist storage, рендер <App/>
│   ├── index.css                    # подключение Tailwind CSS
│   ├── app/                         # каркас приложения
│   │   ├── App.tsx                  # BrowserRouter, маршруты "/", "/sessions/:sessionId", "/currencies"
│   │   ├── App.test.tsx             # smoke-тесты роутинга
│   │   ├── Layout.tsx               # общий layout: шапка, навигация, <Outlet/>
│   │   ├── persistentStorage.ts     # запрос navigator.storage.persist()
│   │   └── persistentStorage.test.ts
│   ├── pages/                       # экраны-маршруты
│   │   ├── SessionsPage.tsx         # "/" — список сессий, создание черновика, удаление черновика
│   │   ├── SessionsPage.test.tsx
│   │   ├── SessionPage.tsx          # "/sessions/:sessionId" — пара, остатки, жизненный цикл, сделки
│   │   ├── SessionPage.test.tsx
│   │   ├── SessionPage.deals.test.tsx
│   │   ├── CurrenciesPage.tsx       # "/currencies" — справочник валют: добавление, редактирование, удаление
│   │   └── CurrenciesPage.test.tsx
│   ├── components/                  # переиспользуемые UI-компоненты
│   │   ├── SessionForm.tsx          # форма валютной пары и остатков черновика
│   │   ├── DealForm.tsx             # форма добавления сделки: направление, A, MAX, коэффициент X:Y, предпросмотр
│   │   └── Modal.tsx                # доступное модальное окно (role="dialog")
│   ├── hooks/                       # кастомные хуки
│   │   ├── useSessionLock.ts        # блокировка вкладки через Web Locks API
│   │   └── useSessionLock.test.ts
│   ├── db/                          # слой хранения (IndexedDB через Dexie)
│   │   ├── db.ts                    # схема БД v2: currencies, sessions, deals; seed и сброс v1
│   │   ├── currencies.json          # стартовый справочник валют: 174 пары { code, name }
│   │   ├── db.test.ts
│   │   ├── currenciesRepository.ts  # справочник валют и проверка использования
│   │   ├── currenciesRepository.test.ts
│   │   ├── sessionsRepository.ts    # createDraft, updateDraft, deleteDraft, startSession, finishSession
│   │   ├── sessionsRepository.test.ts
│   │   ├── dealsRepository.ts       # createDeal, cancelDeal, closeDeal, partialDeal, listDealsBySession
│   │   └── dealsRepository.test.ts
│   ├── domain/                      # чистая логика без React и БД
│   │   ├── types.ts                 # типы CurrencyType, SessionRecord, DealRecord и статусов
│   │   ├── dealMath.ts              # calculateDealReserves: B = floor(A*Y/X), C = ceil(B*X/Y)
│   │   ├── dealMath.test.ts
│   │   ├── balances.ts              # чистые изменения остатков по действиям со сделками
│   │   ├── balances.test.ts
│   │   ├── validation.ts            # валидаторы валют, черновика, сделки, PARTIAL
│   │   ├── validation.test.ts
│   │   ├── format.ts                # форматирование дат HH:MM:SS DD.MM
│   │   ├── format.test.ts
│   │   └── messages.ts              # тексты предупреждений о блокировке сессии
│   └── test/                        # инфраструктура тестов
│       ├── setup.ts                 # jest-dom, fake-indexeddb, cleanup
│       ├── resetDatabase.ts         # сброс и переоткрытие тестовой БД
│       ├── sessionLock.ts           # мок navigator.locks для компонентных тестов
│       └── persistence.integration.test.ts # интеграционные тесты сохранения данных
└── openspec/                        # спецификации и изменения OpenSpec
    ├── config.yaml                  # схема spec-driven и контекст проекта
    ├── specs/                       # основные спеки
    └── changes/
        ├── archive/                 # архив завершённых изменений
        └── 23-12-2026-session-currency-model/
            ├── proposal.md          # зачем и что меняется
            ├── design.md            # схема v2, жизненный цикл, формулы резервов, риски
            ├── tasks.md             # чек-лист реализации
            └── specs/               # дельта-спеки
                ├── currency-types/spec.md
                ├── trading-sessions/spec.md
                ├── trading-deals/spec.md
                └── session-balances/spec.md
```

Каталоги `node_modules/` и `dist/` создаются автоматически (`npm install` и `npm run build`) и в репозиторий не входят.

### Как слои работают вместе

- **`domain/`** — чистые функции без зависимостей от React и Dexie: типы, расчёт резервов сделки, изменения остатков, валидация, форматирование. Легко покрываются unit-тестами.
- **`db/`** — единственное место, где код работает с Dexie. `db.ts` объявляет схему v2 и заселяет справочник валют; репозитории инкапсулируют запросы, проверки и транзакции (изменение сделки и остатков всегда атомарно). Отдельных ORM-моделей нет: записи — обычные JS-объекты.
- **`pages/`** — «умные» компоненты: читают данные реактивно через `useLiveQuery` (в том числе изменения из других вкладок), вызывают репозитории и собирают UI из `components/`.
- **`components/`** — переиспользуемые компоненты, получающие данные и колбэки через пропсы.
- **`hooks/`** — работа с браузерными API и побочными эффектами; `useSessionLock` удерживает блокировку `session:<id>`, пока открыта страница сессии.
- **`app/`** — сборка приложения: роутер, общий layout, инициализация постоянного хранилища.
- **`test/`** — общие хелперы; сами тесты лежат рядом с кодом (`*.test.ts(x)`).

## Публикация статики

Содержимое `dist/` публикуется на любой статический хостинг (GitHub Pages, Cloudflare Pages, Netlify, Vercel и т.п.):

- команда сборки: `npm run build`;
- каталог публикации: `dist`;
- для клиентского роутера нужен SPA-fallback всех маршрутов на `index.html` (например, на GitHub Pages — копия `index.html` под именем `404.html` в `dist/`).

### Размещение в подкаталоге

Если приложение публикуется не в корне домена (например, `https://user.github.io/makler/`):

1. В `vite.config.ts` указать `base: '/makler/'` в конфигурации Vite:

   ```ts
   export default defineConfig({
     base: '/makler/',
     // ...plugins и test
   })
   ```

2. В манифесте `VitePWA` указать `start_url: '/makler/'` и `scope: '/makler/'`.
3. Пересобрать приложение командой `npm run build` и опубликовать содержимое `dist/`.

## Справочник валют и сценарии работы

- **Справочник валют (`/currencies`)** — 174 стартовые валюты из `src/db/currencies.json` (код из 4 заглавных латинских букв и название). Пользователь может добавлять валюты, редактировать и удалять только неиспользуемые; валюту, задействованную в любой сессии (включая черновики), изменить или удалить нельзя.
- **Сессия** строится на валютной паре из справочника: ровно две разные валюты и два текущих остатка (целые неотрицательные, не оба нулевые). Жизненный цикл: черновик → активная → завершённая. До старта пару и остатки можно менять; после старта они меняются только сделками. Черновик можно удалить, завершённая сессия доступна только для чтения.
- **Сделка** создаётся только в активной сессии. Пользователь выбирает направление, вводит количество отдаваемой валюты `A` (не больше остатка) и коэффициент `X:Y` (X отдаваемой за Y получаемой). Система считает `B = floor(A × Y / X)` и резерв `C = ceil(B × X / Y)`; при `B = 0` — ошибка. Резерв `C` сразу списывается с остатка отдаваемой валюты, `B` фиксируется и зачисляется только при `CLOSED`.
- **Статусы сделки:** `ACTIVE` → `CLOSED` (зачислить `B`), `CANCELLED` (вернуть `C`), `PARTIAL` (в модальном окне вводятся фактические «потрачено» и «получено»; неиспользованный резерв возвращается). Параметры сделки после создания не редактируются; даты хранятся в ISO, отображаются как `HH:MM:SS DD.MM`. Сделки сортируются по дате начала по убыванию.
- **Завершение сессии с активными сделками:** показывается предупреждение; при подтверждении активные сделки автоматически отменяются с возвратом резервов.

## Хранение данных

- IndexedDB, база `makler`, схема **v2**: `currencies` (`code, name`), `sessions` (`id, status, startedAt`), `deals` (`id, sessionId, startedAt, [sessionId+startedAt]`).
- Старая схема v1 не поддерживается: при обновлении до v2 старые `sessions` и `deals` очищаются без миграции, справочник валют заселяется из `src/db/currencies.json` (174 записи).
- Валютные остатки сессии хранятся как текущие значения и изменяются атомарно вместе со статусами сделок в транзакциях Dexie; отдельные стартовые остатки и история фактических сумм `PARTIAL` не хранятся.
- При старте приложение запрашивает постоянное хранилище через `navigator.storage.persist()`, если браузер это поддерживает.
- Данные привязаны к профилю браузера и origin: очистка данных сайта удалит справочник, сессии и сделки.
