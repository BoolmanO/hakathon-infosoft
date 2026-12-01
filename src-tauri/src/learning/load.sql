SELECT json_object(
    'revision', r.revision,
    'snapshot', json_object(
        'knowledgeProfile', json((SELECT knowledge_profile_json FROM courses
                                  WHERE id = r.course_id AND json_valid(knowledge_profile_json))),
        'completed', (SELECT json_group_array(l.id) FROM lessons l JOIN modules m ON m.id = l.module_id
                      WHERE m.course_id = r.course_id AND l.status = 'COMPLETED'),
        'skipped', (SELECT json_group_array(l.id) FROM lessons l JOIN modules m ON m.id = l.module_id
                    WHERE m.course_id = r.course_id AND l.status = 'SKIPPED_BY_DIAGNOSTIC'),
        'attempts', (SELECT json_group_array(json(result_json)) FROM (
                     SELECT result_json FROM assessment_attempts WHERE course_id = r.course_id ORDER BY rowid)),
        'cards', (SELECT json_group_array(json_object(
            'id', id, 'courseId', course_id, 'lessonId', lesson_id, 'moduleId', module_id,
            'sourceType', source_type, 'frontMd', front_md, 'backMd', back_md,
            'createdAt', COALESCE(created_at, due_at),
            'schedule', json_object(
                'dueAt', due_at, 'lastReviewAt', last_review, 'stability', stability, 'difficulty', difficulty,
                'elapsedDays', elapsed_days, 'scheduledDays', scheduled_days, 'learningSteps', learning_steps,
                'reps', reps, 'lapses', lapses, 'state', state,
                'level', level, 'easyStreak', easy_streak)))
            FROM (SELECT id, course_id, lesson_id, module_id, source_type, front_md, back_md, created_at,
                         due_at, last_review, stability, difficulty, elapsed_days, scheduled_days, learning_steps,
                         reps, lapses, state, level, easy_streak
                  FROM flashcards WHERE course_id = r.course_id ORDER BY rowid)),
        'reviews', (SELECT json_group_array(json_object(
            'id', id, 'cardId', card_id, 'rating', rating, 'reviewedAt', reviewed_at, 'nextDueAt', next_due_at))
            FROM (SELECT log.id, log.card_id, log.rating, log.reviewed_at, log.next_due_at FROM review_logs log
                  JOIN flashcards card ON card.id = log.card_id
                  WHERE card.course_id = r.course_id ORDER BY log.rowid))
    )
)
FROM learning_revisions r WHERE r.course_id = $1
