# Coventry Clubs: How to Run Locally

The website is served by an Express server in `db/mysqlconnect` (which also serves the static pages in `public/`) connected to a MySQL 8 database.

## Prerequisites

- **Node.js 18 or newer** (`node -v`)
- **MySQL 8 or newer** (`mysql --version`) — the MySQL server must be running

---

## 1. Install Dependencies

Open a terminal in `db/mysqlconnect` and install the Node packages:

```bash
cd db/mysqlconnect
npm install
```

---

## 2. Create and Seed the Database

Run these commands from the **repository root** (the folder containing `db/`). You will be prompted for your MySQL `root` password.

**Command Prompt, Git Bash, macOS, or Linux:**

```bash
mysql -u root -p -e "DROP DATABASE IF EXISTS university_clubs_db"
mysql -u root -p < db/schema.sql
mysql -u root -p university_clubs_db < db/seed.sql
```

**Windows PowerShell** (`<` is not supported in PowerShell):

```powershell
mysql -u root -p -e "DROP DATABASE IF EXISTS university_clubs_db"
Get-Content db/schema.sql | mysql -u root -p
Get-Content db/seed.sql | mysql -u root -p university_clubs_db
```

> **Note:** Do not run `db/changes.sql` (or `npm run setup`, which executes `changes.sql`). `db/schema.sql` already contains the current tables and columns expected by the server.

### Optional: Use a Restricted MySQL App User

If you prefer not to connect as `root`, run `db/app-user.sql` and set a password for `clubs_app`:

```bash
mysql -u root -p < db/app-user.sql
```

```sql
ALTER USER 'clubs_app'@'localhost' IDENTIFIED BY 'your-own-password';
```

---

## 3. Configure `.env`

Create a file named `db/mysqlconnect/.env` (this file is ignored by Git — never commit it) with the following values:

```env
DB_HOSTNAME=127.0.0.1
DB_USERNAME=root
DB_PASSWORD=your-mysql-password
DB_NAME=university_clubs_db
APP_PORT=8000
SESSION_SECRET=replace-with-a-random-secret-at-least-32-chars
```

- Set `DB_USERNAME=clubs_app` if you created the restricted user above.
- If `SESSION_SECRET` is omitted locally, the server falls back to a temporary random secret in development (in production, `SESSION_SECRET` must be at least 32 characters).

---

## 4. Start the Server

```bash
cd db/mysqlconnect
npm start
```

Open **http://localhost:8000** in your browser (it redirects to `/pages/clubs.html`).

> Restart the server (`Ctrl+C`, then `npm start`) if you edit `.env`, because environment variables are loaded on startup.

---

## 5. Logging In & Running Tests

### Seeded Accounts

| Role | Email | Password |
| --- | --- | --- |
| Student / Club Leader (`Chess Club`) | `potter@coventry.ac.uk` | `potter123` |
| Student / Club Leader | `talis@coventry.ac.uk` | `talis123` |
| Administrator | `stark@coventry.ac.uk` | `stark123` |

You can also create a new `@coventry.ac.uk` account using the **Sign up** button (in local development, the 6-digit verification code is displayed in the Sign up modal and logged in the server terminal).

### Unit Tests

From the repository root:

```bash
node --test db/mysqlconnect/tests/*.test.js public/js/*.test.js
```

---

## Troubleshooting

- **"Access denied for user..."**: `DB_USERNAME` or `DB_PASSWORD` in `db/mysqlconnect/.env` does not match your MySQL credentials.
- **Missing table or column errors (`ER_NO_SUCH_TABLE` / `ER_BAD_FIELD_ERROR`)**: Your local database is using an older schema — re-run Step 2 (`db/schema.sql` and `db/seed.sql`) to refresh it.
