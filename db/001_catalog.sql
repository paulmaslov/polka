CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE,
 password_hash text, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((email IS NULL) = (password_hash IS NULL))
);
CREATE TABLE books (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), isbn13 varchar(13) UNIQUE,
 title text NOT NULL, publisher text, year integer, genres text[] NOT NULL, cover text
);
CREATE TABLE authors (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL);
CREATE TABLE book_authors (
 book_id uuid REFERENCES books ON DELETE CASCADE,
 author_id uuid REFERENCES authors, position integer NOT NULL,
 PRIMARY KEY (book_id, author_id), UNIQUE (book_id, position)
);
CREATE TABLE user_books (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 book_id uuid NOT NULL REFERENCES books, status text NOT NULL CHECK(status IN ('READ','READING','WANT')),
 date_read date, changes jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(status = 'READ' OR date_read IS NULL),
 UNIQUE(user_id,book_id), UNIQUE(user_id,id)
);
CREATE INDEX user_status ON user_books(user_id,status);
CREATE TABLE book_copies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, user_book_id uuid NOT NULL,
 condition text NOT NULL CHECK(condition IN ('NEW','GOOD','WORN','DAMAGED')),
 storage_location text NOT NULL, inventory_code text, note text,
 FOREIGN KEY(user_id,user_book_id) REFERENCES user_books(user_id,id),
 UNIQUE(user_id, inventory_code)
);
CREATE INDEX copies_of_book ON book_copies(user_book_id);
CREATE TABLE import_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(), accepted integer NOT NULL, skipped integer NOT NULL, errors jsonb NOT NULL
);
