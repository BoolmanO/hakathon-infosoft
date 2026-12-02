# Kerno

Десктопная основа Kerno на Tauri v2, Rust, React 18 и TypeScript. Приложение сохраняет прогресс курсов, попытки и расписание FSRS в `kerno.db` в каталоге конфигурации приложения. Tauri применяет миграции из `src-tauri/migrations/` при запуске на Linux и Windows.

## Запуск

Нужны Node.js 24+ и Rust stable. Для Windows нужны MSVC Build Tools с компонентом **Desktop development with C++** и WebView2. Для Linux нужны WebKitGTK 4.1 и системные библиотеки Tauri. [Зависимости по ОС](https://v2.tauri.app/start/prerequisites/)

```sh
npm ci
npm run tauri dev
```

## Сборка x64

Выполни эти команды из корня проекта на Linux или Windows.

```sh
npm ci
npm run tauri build -- -- --locked
```

| ОС | Файлы |
| --- | --- |
| Linux | `src-tauri/target/release/kerno` и `src-tauri/target/release/bundle/appimage/*.AppImage` |
| Windows | `src-tauri/target/release/bundle/nsis/*-setup.exe` |

Для сборки только Linux-бинарника используй `npm run tauri build -- --no-bundle -- --locked`. Для его запуска нужны системные библиотеки, включая WebKitGTK 4.1. AppImage запускается командой `./Kerno_0.1.0_amd64.AppImage`. Если в окружении недоступен FUSE, используй `./Kerno_0.1.0_amd64.AppImage --appimage-extract-and-run`. [Документация AppImage](https://v2.tauri.app/distribute/appimage/)

GitHub Actions собирает обе платформы на push и pull request. На странице запуска **Desktop builds** скачай `kerno-linux-x64` с бинарником и AppImage или `kerno-windows-x64` с установщиком. В Linux-архиве сохранены права на запуск.

## Проверка после запуска

В «Настройках» укажи URL OpenAI-совместимого API, модель и ключ. Для загрузки сканов выбери основную модель с поддержкой изображений.

В «Базе знаний» добавь PDF. Затем в разделе «Курсы» нажми «Добавить курс» и выбери загруженный учебник. Открой первый урок, отправь один неверный ответ в мини-тесте, оцени созданную карточку и перезапусти приложение. Разбор останется в уроке, а назначенная на будущее карточка появится в списке «Все карточки» с новой датой.

## Данные для первого прогона

Возьми [тестовый PDF](./fixtures/proizvodnye.pdf) и [примеры ответов](./fixtures/demo-course.json). Запрос `степенной` должен найти цитату на странице 2. Готовый профиль диагностики пропускает урок о наклоне прямой и оставляет доступным урок о правиле степени. В примере урока есть LaTeX, цитата и три вопроса. В примере контрольной выбери `$4x^4$` для производной `$x^4$`, чтобы проверить появление карточки с правильным ответом `$4x^3$`.

Эти данные можно подставлять в разрабатываемые экраны и сервисы до подключения провайдера. Структуру совместных интерфейсов утвердите между владельцами частей перед интеграцией.

[Техническое задание](./kerno_technical_specification.html) · [Гайд тимлида](./TEAM_LEAD_GUIDE.md)
