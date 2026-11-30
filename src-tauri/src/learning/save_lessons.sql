UPDATE lessons
SET status = CASE
    WHEN id IN (SELECT value FROM json_each($2, '$.completed')) THEN 'COMPLETED'
    WHEN status <> 'COMPLETED' AND id IN (SELECT value FROM json_each($2, '$.skipped')) THEN 'SKIPPED_BY_DIAGNOSTIC'
    ELSE status
END
WHERE module_id IN (SELECT id FROM modules WHERE course_id = $1)
  AND id IN (
      SELECT value FROM json_each($2, '$.completed') UNION ALL
      SELECT value FROM json_each($2, '$.skipped')
  )
