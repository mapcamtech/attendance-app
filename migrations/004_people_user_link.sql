ALTER TABLE people
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id);

CREATE INDEX IF NOT EXISTS idx_people_user_id ON people(user_id);
