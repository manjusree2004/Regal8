-- Run once after 0004_operations.sql.
-- Adds stock returns. The enum value is added in its own migration
-- so later statements can use it after the previous transaction commits.

alter type public.material_txn_kind add value if not exists 'return';
