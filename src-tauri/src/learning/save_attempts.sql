INSERT INTO assessment_attempts (id, course_id, assessment_id, result_json)
SELECT value ->> '$.attemptId', $1, value ->> '$.assessmentId', value
FROM json_each($2, '$.attempts')
WHERE true
ON CONFLICT(id) DO NOTHING
