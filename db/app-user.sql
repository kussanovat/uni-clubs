-- Run as root. App account: read/write rows only, no schema changes.
-- Replace CHANGE_ME only on your own computer. Never commit a real password.
CREATE USER IF NOT EXISTS 'clubs_app'@'localhost' IDENTIFIED BY 'CHANGE_ME';
GRANT SELECT, INSERT, UPDATE, DELETE ON university_clubs_db.* TO 'clubs_app'@'localhost';
