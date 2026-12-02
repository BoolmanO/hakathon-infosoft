INSERT INTO flashcards (
    id, course_id, lesson_id, module_id, source_type, front_md, back_md, created_at,
    due_at, last_review, stability, difficulty, elapsed_days, scheduled_days, learning_steps,
    reps, lapses, state, level, easy_streak
)
SELECT value ->> '$.id', $1, value ->> '$.lessonId', value ->> '$.moduleId', value ->> '$.sourceType',
       value ->> '$.frontMd', value ->> '$.backMd', value ->> '$.createdAt',
       value ->> '$.schedule.dueAt', value ->> '$.schedule.lastReviewAt',
       value ->> '$.schedule.stability', value ->> '$.schedule.difficulty', value ->> '$.schedule.elapsedDays',
       value ->> '$.schedule.scheduledDays', value ->> '$.schedule.learningSteps',
       value ->> '$.schedule.reps', value ->> '$.schedule.lapses', value ->> '$.schedule.state',
       COALESCE(value ->> '$.schedule.level', 0), COALESCE(value ->> '$.schedule.easyStreak', 0)
FROM json_each($2, '$.cards')
WHERE true
ON CONFLICT(id) DO UPDATE SET
    front_md = excluded.front_md, back_md = excluded.back_md,
    due_at = excluded.due_at, last_review = excluded.last_review, stability = excluded.stability,
    difficulty = excluded.difficulty, elapsed_days = excluded.elapsed_days, scheduled_days = excluded.scheduled_days,
    learning_steps = excluded.learning_steps, reps = excluded.reps, lapses = excluded.lapses, state = excluded.state,
    level = excluded.level, easy_streak = excluded.easy_streak
WHERE flashcards.course_id = excluded.course_id
