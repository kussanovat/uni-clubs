import express from "express"
import fileUpload from "express-fileupload"
import 'dotenv/config'

import path from "path"
import { fileURLToPath } from "url"

import announcementsRouter from "./routes/announcements.js"
import authRouter from "./routes/auth.js"
import categoriesRouter from "./routes/categories.js"
import clubApplicationsRouter from "./routes/club_applications.js"
import clubsRouter from "./routes/clubs.js"
import eventsRouter from "./routes/events.js"
import meRouter from "./routes/me.js"
import usersRouter from "./routes/users.js"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
// Render sits behind a reverse proxy, so express-rate-limit needs the real client IP from X-Forwarded-For.
app.set("trust proxy", 1)
// Body parsers must come before the routes, or req.body and req.files stay empty.
app.use(express.json())
// A file over 2 MB arrives marked "truncated", so each route can answer with its own JSON error.
app.use(fileUpload({ limits: { fileSize: 2 * 1024 * 1024 } }))

app.use("/api/auth", authRouter)
app.use("/api/me", meRouter)
app.use("/api/club-applications", clubApplicationsRouter)

app.use("/announcements", announcementsRouter)
app.use("/categories", categoriesRouter)
app.use("/clubs", clubsRouter)
app.use("/events", eventsRouter)
app.use("/users", usersRouter)

app.use(express.static(path.join(__dirname, "../../public")))
app.get("/", (req, res) => res.redirect("/pages/clubs.html"))

const port = process.env.PORT || process.env.APP_PORT || 8000;
app.listen(port, () => console.log(`everything is ok! http://localhost:${port}`));

