-- Лестница интервалов повторения: ступень и серия оценок «Легко».
-- Три «Легко» подряд поднимают карточку на следующую ступень,
-- поэтому оба значения должны переживать перезапуск приложения.
ALTER TABLE flashcards ADD COLUMN level INTEGER NOT NULL DEFAULT 0;
ALTER TABLE flashcards ADD COLUMN easy_streak INTEGER NOT NULL DEFAULT 0;