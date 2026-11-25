-- Enum values can't be used in the same transaction that adds them, so this lives alone.
alter type collaboration_status add value if not exists 'draft' before 'open';
