CREATE INDEX requests_pending_owner_created ON requests (owner_id, created_at, id)
WHERE status = 'PENDING_APPROVAL';
