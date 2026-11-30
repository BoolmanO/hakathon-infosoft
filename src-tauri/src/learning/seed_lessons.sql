INSERT INTO lessons (id, module_id, order_index, title)
SELECT lesson.value ->> '$.id', module.id, lesson.key + 1, lesson.value ->> '$.title'
FROM json_each($2) item
JOIN modules module ON module.id = item.value ->> '$.id' AND module.course_id = $1
JOIN json_each(item.value, '$.lessons') lesson
WHERE true
ON CONFLICT(id) DO NOTHING
