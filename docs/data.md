# Data (SQLite)
- learner: name, stage, country
- course: title, credits
- topic: title, kind (school, personal, research), course_id?
- topic_link: parent_id, child_id (many to many, no cycles)
- resource: path or url, title, hash
- activity: type, topic_id, minutes, reason, status, date
- attempt: topic_id, score, seconds, date
- explanation: topic_id, text
- habit: statement, signal_count, status (pending, confirmed, rejected)
Change the schema only through migrations.
