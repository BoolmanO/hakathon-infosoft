INSERT INTO modules (id, course_id, order_index, title, description)
SELECT value ->> '$.id', $1, value ->> '$.order', value ->> '$.title', value ->> '$.description'
FROM json_each($2)
WHERE true
ON CONFLICT(id) DO NOTHING
