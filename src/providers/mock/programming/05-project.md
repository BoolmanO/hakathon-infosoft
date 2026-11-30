# Практикум. Пакетная проверка локальных задач

В итоговом упражнении напишем исполнитель пакета учебных задач. Он получает список записей, валидирует его, обрабатывает независимые задачи с ограничением параллельности и печатает короткий отчёт. Вместо внешних адресов используем локальные задержки. Это даёт возможность воспроизводить тайм-ауты и ошибки без подготовки сети или установки библиотек.

## Сначала определить контракт

Каждая запись содержит уникальный номер, длительность имитации и флаг корректности. При повторяющихся номерах или недопустимой длительности план отклоняется целиком до запуска задач. Корректность одной записи может выясниться во время обработки. Это ожидаемая ошибка конкретной задачи, поэтому она входит в отчёт рядом с успешными результатами.

| Ситуация | Решение |
| --- | --- |
| Повторяющийся номер в плане | Отклонить пакет до старта |
| Длительность выходит за допустимые границы | Отклонить пакет до старта |
| Обработка превысила тайм-аут | Отметить запись как `timeout` |
| У записи неверное содержимое | Отметить запись как `invalid` |
| Ошибка программирования | Передать исключение вызывающему коду |

Один итог на каждую запущенную запись упрощает интерфейс. По пустому списку возвращается пустой отчёт. Сохраняем порядок входа, чтобы результат можно было сравнить с источником строка за строкой. Метка `status` пригодится, если позже потребуется отдавать данные в JSON или рисовать таблицу.

## Реализация

```python
import asyncio
import math
from collections import Counter
from dataclasses import dataclass
from typing import Literal

@dataclass(frozen=True)
class Job:
    id: int
    delay: float
    valid: bool = True

@dataclass(frozen=True)
class Result:
    id: int
    status: Literal["ok", "invalid", "timeout"]

def validate(jobs: list[Job], limit: int, timeout: float) -> None:
    if limit < 1 or not math.isfinite(timeout) or timeout <= 0:
        raise ValueError("неверные настройки обработки")
    seen: set[int] = set()
    for job in jobs:
        if job.id in seen:
            raise ValueError(f"повторный номер: {job.id}")
        if not math.isfinite(job.delay) or job.delay < 0:
            raise ValueError(f"неверная длительность: {job.id}")
        seen.add(job.id)

async def process(job: Job, slots: asyncio.Semaphore, timeout: float) -> Result:
    try:
        async with slots:
            async with asyncio.timeout(timeout):
                await asyncio.sleep(job.delay)
                return Result(job.id, "ok" if job.valid else "invalid")
    except TimeoutError:
        return Result(job.id, "timeout")

async def plan(jobs: list[Job], limit: int, timeout: float) -> list[Result]:
    validate(jobs, limit, timeout)
    slots = asyncio.Semaphore(limit)
    return await asyncio.gather(*(process(job, slots, timeout) for job in jobs))

def summarize(results: list[Result]) -> dict[str, int]:
    counts = Counter(result.status for result in results)
    return {status: counts[status] for status in ("ok", "invalid", "timeout")}

async def main() -> None:
    results = await plan([Job(1, 0), Job(2, 1), Job(3, 0, False)], 2, 0.08)
    assert [result.id for result in results] == [1, 2, 3]
    assert summarize(results) == {"ok": 1, "invalid": 1, "timeout": 1}
    for result in results:
        print(f"{result.id}: {result.status}")
    print(summarize(results))

if __name__ == "__main__":
    asyncio.run(main())
```

`asyncio.timeout` появился в Python 3.11. Ошибку `TimeoutError` нужно ловить снаружи контекстного блока: преобразование внутренней отмены в эту ошибку происходит на выходе из блока. В коде исполнителя охвачено только время обработки, как было определено в контракте. `limit` управляет одновременностью, а `timeout` ограничивает длительность уже начатой операции.

## Чему учит разбиение на функции

`validate` работает с входом до обращения к циклу событий. `process` занимается одной записью, `plan` координирует пакет, `summarize` собирает числа для отчёта. Последнюю функцию можно проверять обычными тестами без асинхронности. Порядок печати из `main` не влияет на результат функций. Запись `Job` описывает вход, а `Result` явно фиксирует то, что можно вывести: идентификатор и статус.

Сверяй инвариант для любого отчёта, полученного из валидного плана:

$$
n_{\mathrm{ok}} + n_{\mathrm{invalid}} + n_{\mathrm{timeout}} = N.
$$

Здесь `N` — число записей. Этот инвариант одновременно замечает пропуски и двойной учёт. Он не доказывает, что все статусы назначены правильно, поэтому нужны отдельные сценарии по строкам.

### Практика

1. Проверь, что `summarize([])` возвращает три нуля, а `await plan([], 1, 0.1)` даёт пустой список.
2. Передай две задачи с одним номером. Убедись, что получаешь `ValueError` ещё до создания исполнителей.
3. Добавь к типу `Result` поле для диагностического сообщения. Заполняй его только в ожидаемых случаях и оставь сводный отчёт по статусам таким же.
4. Объясни, где в проекте можно изменить формат вывода на JSON и какие части программы при этом останутся прежними.
