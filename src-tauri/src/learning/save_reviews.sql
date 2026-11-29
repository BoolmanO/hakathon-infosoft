INSERT INTO review_logs (id, card_id, rating, reviewed_at, next_due_at)
SELECT value ->> '$.id', value ->> '$.cardId', value ->> '$.rating',
       value ->> '$.reviewedAt', value ->> '$.nextDueAt'
FROM json_each($2, '$.reviews')
JOIN flashcards ON flashcards.id = value ->> '$.cardId' AND flashcards.course_id = $1
WHERE true
ON CONFLICT(id) DO NOTHING
