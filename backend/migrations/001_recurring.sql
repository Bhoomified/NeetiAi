-- Apply once with a schema owner. Run the API as a trusted server role.
BEGIN;
CREATE TABLE recurringexpense (
    id serial PRIMARY KEY,
    user_id integer NOT NULL REFERENCES "user"(id),
    label varchar(80) NOT NULL,
    amount_paise integer NOT NULL CHECK (amount_paise BETWEEN 1 AND 1000000000),
    frequency varchar(8) NOT NULL CHECK (frequency IN ('weekly', 'monthly')),
    next_due date NOT NULL,
    anchor_day integer NOT NULL CHECK (anchor_day BETWEEN 1 AND 31)
);
CREATE INDEX ix_recurringexpense_user_id ON recurringexpense(user_id);
ALTER TABLE recurringexpense ENABLE ROW LEVEL SECURITY;
COMMIT;
