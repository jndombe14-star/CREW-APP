-- ÉTAPE 1/2 — à exécuter SEULE (ajout d'une valeur d'enum : ne peut pas être groupée avec la suite).
-- Enum values can't be used in the same transaction that adds them, so this lives alone.
alter type collaboration_status add value if not exists 'draft' before 'open';
