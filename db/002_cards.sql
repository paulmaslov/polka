CREATE VIEW catalog_entries AS SELECT
 u.user_id, u.id, b.id AS "bookId", u.created_at, u.status, u.date_read::text AS "dateRead",
 b.isbn13 AS isbn, COALESCE(u.changes->>'title', b.title) AS title,
 CASE WHEN u.changes ? 'publisher' THEN u.changes->>'publisher' ELSE b.publisher END AS publisher,
 CASE WHEN u.changes ? 'cover' THEN u.changes->>'cover' ELSE b.cover END AS cover,
 CASE WHEN u.changes ? 'year' THEN (u.changes->>'year')::int ELSE b.year END AS year,
 CASE WHEN u.changes ? 'genres' THEN ARRAY(SELECT jsonb_array_elements_text(u.changes->'genres')) ELSE b.genres END AS genres,
 CASE WHEN u.changes ? 'authors' THEN ARRAY(SELECT jsonb_array_elements_text(u.changes->'authors'))
 ELSE ARRAY(SELECT a.full_name FROM book_authors ba JOIN authors a ON a.id=ba.author_id WHERE ba.book_id=b.id ORDER BY ba.position) END AS authors,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('copyId',c.id,'location',c.storage_location,'inventory',c.inventory_code,'condition',c.condition,'note',c.note) ORDER BY c.inventory_code,c.id)
 FROM book_copies c WHERE c.user_book_id=u.id AND c.user_id=u.user_id),'[]'::jsonb) AS copies
 FROM user_books u JOIN books b ON u.book_id=b.id;
