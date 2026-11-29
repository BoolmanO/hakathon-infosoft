import type { CourseModule } from "../../types";
import valuesMd from "./01-values.md?raw";
import branchesMd from "./01-branches.md?raw";
import loopsMd from "./01-loops.md?raw";

export const module01 = {
  "id": "py-basics",
  "title": "Основы Python",
  "description": "Значения, правила принятия решений и обработка последовательностей на примере расчёта покупки.",
  "lessons": [
    {
      "id": "py-basics-values",
      "title": "Значения и переменные",
      "summary": "Пишем расчёт покупки, используем типы и печатаем целые копейки в формате рублей.",
      "objectives": [
        "Различать числа, строки и логические значения.",
        "Преобразовывать текстовое число в целое.",
        "Форматировать денежный итог с двумя цифрами копеек."
      ],
      "contentMd": valuesMd,
      "quiz": [
        {
          "kind": "choice",
          "id": "py-basics-values-q1",
          "promptMd": "Что вернёт выражение `\"3\" + \"2\"`?",
          "options": [
            {
              "id": "a",
              "labelMd": "Число `5`"
            },
            {
              "id": "b",
              "labelMd": "Строку `\"32\"`"
            },
            {
              "id": "c",
              "labelMd": "Строку `\"5\"`"
            }
          ],
          "correctOptionId": "b",
          "explanationMd": "Оба операнда — строки, поэтому `+` соединяет их."
        },
        {
          "kind": "choice",
          "id": "py-basics-values-q2",
          "promptMd": "Как записать 99 рублей в переменную `delivery_cents`?",
          "options": [
            {
              "id": "a",
              "labelMd": "`99`"
            },
            {
              "id": "b",
              "labelMd": "`990`"
            },
            {
              "id": "c",
              "labelMd": "`9900`"
            }
          ],
          "correctOptionId": "c",
          "explanationMd": "В одном рубле 100 копеек. Умножаем 99 на 100."
        },
        {
          "kind": "choice",
          "id": "py-basics-values-q3",
          "promptMd": "Как вывести остаток `7` двумя цифрами внутри f-строки?",
          "options": [
            {
              "id": "a",
              "labelMd": "`{cents:02d}`"
            },
            {
              "id": "b",
              "labelMd": "`{cents:2d}`"
            },
            {
              "id": "c",
              "labelMd": "`{cents}`"
            }
          ],
          "correctOptionId": "a",
          "explanationMd": "В спецификаторе `02d` ноль задаёт заполнение, а 2 — минимальную ширину."
        }
      ],
      "theses": [
        {
          "id": "py-basics-values-t1",
          "frontMd": "Чем отличаются операции `3 + 2` и `\"3\" + \"2\"`?",
          "backMd": "Числа складываются, а строки соединяются. Получаются `5` и `\"32\"` соответственно."
        },
        {
          "id": "py-basics-values-t2",
          "frontMd": "Как получить рубли и копейки из суммы в целых копейках?",
          "backMd": "Для неотрицательной суммы `amount_cents // 100` даёт рубли, `amount_cents % 100` — копейки. Формат `:02d` выводит копейки двумя цифрами."
        }
      ]
    },
    {
      "id": "py-basics-branches",
      "title": "Условия и ветвления",
      "summary": "Расставляем тарифы доставки по приоритету и проверяем числовые границы.",
      "objectives": [
        "Писать взаимоисключающие ветки if, elif и else.",
        "Комбинировать логические условия.",
        "Проверять порядок и границы правил."
      ],
      "contentMd": branchesMd,
      "quiz": [
        {
          "kind": "choice",
          "id": "py-basics-branches-q1",
          "promptMd": "Какой оператор нужен для правила «от 2 000 включительно»?",
          "options": [
            {
              "id": "a",
              "labelMd": "`>`"
            },
            {
              "id": "b",
              "labelMd": "`>=`"
            },
            {
              "id": "c",
              "labelMd": "`==`"
            }
          ],
          "correctOptionId": "b",
          "explanationMd": "`>=` принимает значения, равные порогу и превышающие его."
        },
        {
          "kind": "choice",
          "id": "py-basics-branches-q2",
          "promptMd": "Сколько веток цепочки `if / elif / else` выполнится, если оба условия истинны?",
          "options": [
            {
              "id": "a",
              "labelMd": "Две"
            },
            {
              "id": "b",
              "labelMd": "Три"
            },
            {
              "id": "c",
              "labelMd": "Одна"
            }
          ],
          "correctOptionId": "c",
          "explanationMd": "Выполнится первая истинная ветка. Остальные условия цепочки не повлияют на результат."
        },
        {
          "kind": "choice",
          "id": "py-basics-branches-q3",
          "promptMd": "Какие суммы лучше проверяют порог в 2 000 рублей?",
          "options": [
            {
              "id": "a",
              "labelMd": "`1999`, `2000`, `2001`"
            },
            {
              "id": "b",
              "labelMd": "`100`, `500`, `1500`"
            },
            {
              "id": "c",
              "labelMd": "`3000`, `4000`, `5000`"
            }
          ],
          "correctOptionId": "a",
          "explanationMd": "Три значения проверяют обе стороны порога и включение самого порога."
        }
      ],
      "theses": [
        {
          "id": "py-basics-branches-t1",
          "frontMd": "Как Python выбирает ветку в группе `if / elif / else`?",
          "backMd": "Проверяет условия сверху вниз. Выполняется первая подходящая ветка, а при отсутствии подходящих условий срабатывает `else`."
        },
        {
          "id": "py-basics-branches-t2",
          "frontMd": "Какие три значения проверяют числовой порог $x$?",
          "backMd": "Проверь $x-1$, $x$ и $x+1$. Среднее значение выявляет ошибку между строгим и нестрогим сравнением."
        }
      ]
    },
    {
      "id": "py-basics-loops",
      "title": "Циклы и накопление результата",
      "summary": "Суммируем цены и одновременно подсчитываем позиции, которые достигают порога.",
      "objectives": [
        "Перебирать элементы списка в цикле for.",
        "Использовать счётчик и накопитель.",
        "Выбирать между continue и break."
      ],
      "contentMd": loopsMd,
      "quiz": [
        {
          "kind": "choice",
          "id": "py-basics-loops-q1",
          "promptMd": "Что напечатает сумма цен, если `prices = []` в примере урока?",
          "options": [
            {
              "id": "a",
              "labelMd": "`0`"
            },
            {
              "id": "b",
              "labelMd": "`1`"
            },
            {
              "id": "c",
              "labelMd": "Возникнет исключение"
            }
          ],
          "correctOptionId": "a",
          "explanationMd": "Тело цикла не выполняется, поэтому переменная `total` остаётся равной нулю."
        },
        {
          "kind": "choice",
          "id": "py-basics-loops-q2",
          "promptMd": "Что делает `continue`?",
          "options": [
            {
              "id": "a",
              "labelMd": "Завершает весь цикл"
            },
            {
              "id": "b",
              "labelMd": "Переходит к следующему элементу"
            },
            {
              "id": "c",
              "labelMd": "Повторяет обработку того же элемента"
            }
          ],
          "correctOptionId": "b",
          "explanationMd": "`continue` пропускает оставшееся тело текущей итерации."
        },
        {
          "kind": "choice",
          "id": "py-basics-loops-q3",
          "promptMd": "Какие числа даёт `range(1, 4)`?",
          "options": [
            {
              "id": "a",
              "labelMd": "1, 2, 3, 4"
            },
            {
              "id": "b",
              "labelMd": "2, 3, 4"
            },
            {
              "id": "c",
              "labelMd": "1, 2, 3"
            }
          ],
          "correctOptionId": "c",
          "explanationMd": "У `range` правая граница исключена."
        }
      ],
      "theses": [
        {
          "id": "py-basics-loops-t1",
          "frontMd": "Почему накопитель суммы нужно инициализировать до цикла?",
          "backMd": "Он хранит сумму уже обработанных элементов. Начальный ноль описывает состояние до первой итерации и является результатом на пустом списке."
        },
        {
          "id": "py-basics-loops-t2",
          "frontMd": "Когда использовать `continue`, а когда `break`?",
          "backMd": "`continue` пропускает остаток текущей итерации, а `break` завершает текущий цикл целиком."
        }
      ]
    }
  ],
  "exam": {
    "id": "py-basics-exam",
    "passingPercent": 70,
    "questions": [
      {
        "kind": "choice",
        "id": "py-basics-exam-q1",
        "promptMd": "Почему цена для расчёта чека представлена целыми копейками?",
        "options": [
          {
            "id": "a",
            "labelMd": "Так сумма округляется до рублей"
          },
          {
            "id": "b",
            "labelMd": "Так арифметика целых копеек остаётся точной"
          },
          {
            "id": "c",
            "labelMd": "Так Python принимает исключительно целые числа в формулах"
          }
        ],
        "correctOptionId": "b",
        "explanationMd": "Целые числа сохраняют точную сумму в пределах выбранной единицы измерения.",
        "lessonId": "py-basics-values"
      },
      {
        "kind": "short",
        "id": "py-basics-exam-q2",
        "promptMd": "Укажи целое число копеек в сумме 12 рублей 7 копеек.",
        "acceptedAnswers": [
          "1207",
          "1 207"
        ],
        "solutionMd": "`1207`",
        "explanationMd": "Складываем 1200 копеек и остаток 7.",
        "lessonId": "py-basics-values"
      },
      {
        "kind": "choice",
        "id": "py-basics-exam-q3",
        "promptMd": "Участник без самовывоза делает заказ ровно на 2 000 рублей. Какой тариф выберет программа урока?",
        "options": [
          {
            "id": "a",
            "labelMd": "149 рублей"
          },
          {
            "id": "b",
            "labelMd": "249 рублей"
          },
          {
            "id": "c",
            "labelMd": "0 рублей"
          }
        ],
        "correctOptionId": "c",
        "explanationMd": "Бесплатный порог проверяется до тарифа участника и включает 2 000.",
        "lessonId": "py-basics-branches"
      },
      {
        "kind": "choice",
        "id": "py-basics-exam-q4",
        "promptMd": "Какое выражение истинно для `pickup = False`, `order_rubles = 2450`?",
        "options": [
          {
            "id": "a",
            "labelMd": "`pickup or order_rubles >= 2000`"
          },
          {
            "id": "b",
            "labelMd": "`pickup and order_rubles >= 2000`"
          },
          {
            "id": "c",
            "labelMd": "`pickup or order_rubles < 2000`"
          }
        ],
        "correctOptionId": "a",
        "explanationMd": "Для `or` достаточно истинной проверки суммы. Самовывоз при этом может быть отключён.",
        "lessonId": "py-basics-branches"
      },
      {
        "kind": "short",
        "id": "py-basics-exam-q5",
        "promptMd": "Укажи итог накопителя после суммирования списка `[120, 510, 310, 80]`.",
        "acceptedAnswers": [
          "1020",
          "1 020"
        ],
        "solutionMd": "`1020`",
        "explanationMd": "Складываем четыре цены. Счётчик дорогих позиций на сумму не влияет.",
        "lessonId": "py-basics-loops"
      },
      {
        "kind": "choice",
        "id": "py-basics-exam-q6",
        "promptMd": "Где нужно пропускать отрицательную цену, чтобы она не попала в сумму?",
        "options": [
          {
            "id": "a",
            "labelMd": "До прибавления цены к `total`"
          },
          {
            "id": "b",
            "labelMd": "После прибавления цены к `total`"
          },
          {
            "id": "c",
            "labelMd": "После завершения цикла"
          }
        ],
        "correctOptionId": "a",
        "explanationMd": "`continue` действует только на оставшиеся действия итерации. Обновлённый накопитель не откатывается.",
        "lessonId": "py-basics-loops"
      }
    ]
  }
} satisfies CourseModule;
