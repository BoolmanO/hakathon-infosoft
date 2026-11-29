export const currentModule = {
  number: "01",
  title: "Асинхронный Python",
  completed: 11,
  progress: 62,
  lessons: [
    "Зачем нужна асинхронность",
    "Процессы и потоки",
    "Блокирующий ввод-вывод",
    "Итераторы",
    "Генераторы",
    "Основы asyncio",
    "Корутины",
    "Синтаксис async и await",
    "Цикл событий",
    "Асинхронные функции",
    "Запуск корутин",
    "Задачи и asyncio.create_task",
    "Параллельный запуск с gather",
    "Тайм-ауты",
    "Отмена задач",
    "Очереди и обмен данными",
    "Асинхронные запросы",
    "Практика асинхронного кода",
  ],
};

export const currentLesson = currentModule.lessons[currentModule.completed];
