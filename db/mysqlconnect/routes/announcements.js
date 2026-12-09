import { getAllAnnouncements, getAnnouncementById,
        createAnnouncement, updateAnnouncement,
        deleteAnnouncement } from "../db/announcements.js"
import { getClubById } from "../db/clubs.js"
import { getUserWithClubs } from "../db/users.js"
import { getCurrentUserId } from "../middleware/current_user.js"
import { ROLES } from "../middleware/permissions.js"
import { readBodyField } from "../utils/http.js"
import express from "express"

const MAX_TITLE = 255
const MAX_CONTENT = 4000

/** Check whether user can post/edit/delete announcements for clubId (null = campus-wide). */
export function canManageAnnouncement(user, clubId) {
    if (!user) return false
    if (user.role === ROLES.ADMINISTRATOR) return true
    if (clubId === null || clubId === undefined) return false

    const numericId = Number(clubId)
    if (!Number.isInteger(numericId) || numericId <= 0) return false

    const clubs = Array.isArray(user.clubs) ? user.clubs : []
    const membership = clubs.find((club) => Number(club.id) === numericId)
    if (membership && (membership.role === "leader" || membership.role === "assistant")) {
        return true
    }
    return Array.isArray(user.managedClubIds) && user.managedClubIds.map(Number).includes(numericId)
}

/** Build the announcements router (accepts DB/auth dependencies for testing). */
export function createAnnouncementsRouter(deps = {}) {
    const db = {
        getAllAnnouncements,
        getAnnouncementById,
        createAnnouncement,
        updateAnnouncement,
        deleteAnnouncement,
        getClubById,
        getUserWithClubs,
        getCurrentUserId,
        ...deps
    }

    const loadUser = deps.loadUser || (async (req) => {
        const userId = db.getCurrentUserId(req)
        return userId === null ? null : (await db.getUserWithClubs(userId)) ?? null
    })

    const router = express.Router()

    //=============================================================================================================================\\
    //                                                  Announcements
    //=============================================================================================================================\\

    router.get("/", async (req, res, next) => {
        try {
            const announcements = await db.getAllAnnouncements()
            res.status(200).send(announcements)
        } catch (err) { next(err) }
    })

    router.get("/:id", async (req, res, next) => {
        try {
            const id = Number(req.params.id)
            if (!Number.isInteger(id) || id <= 0) return res.status(400).send({ error: "Invalid announcement ID." })
            const announcement = await db.getAnnouncementById(id)
            if (!announcement) return res.status(404).send({ error: "Announcement not found." })

            res.status(200).send(announcement)
        } catch (err) { next(err) }
    })

    router.post("/", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const title = readBodyField(req, "title")
            const content = readBodyField(req, "content")
            const rawClubId = req.body?.club_id
            const hasClub = rawClubId !== undefined && rawClubId !== null && String(rawClubId).trim() !== ""
            const clubId = hasClub ? Number(rawClubId) : null

            const errors = {}

            if (!title) {
                errors.title = "Enter an announcement title."
            } else if (title.length > MAX_TITLE) {
                errors.title = `Use ${MAX_TITLE} characters or fewer.`
            }

            if (!content) {
                errors.content = "Enter the announcement message."
            } else if (content.length > MAX_CONTENT) {
                errors.content = `Use ${MAX_CONTENT} characters or fewer.`
            }

            if (hasClub && (!Number.isInteger(clubId) || clubId <= 0)) {
                errors.club_id = "Choose a valid club."
            } else if (!hasClub && user.role !== ROLES.ADMINISTRATOR) {
                errors.club_id = "Choose one of the clubs you lead."
            }

            if (Object.keys(errors).length > 0) {
                return res.status(400).send({ errors })
            }

            if (!canManageAnnouncement(user, clubId)) {
                return res.status(403).send({
                    error: "Only club leaders, assistants, or administrators can post announcements for this club."
                })
            }

            if (clubId !== null) {
                const club = await db.getClubById(clubId)
                if (!club) {
                    return res.status(404).send({ error: "Selected club was not found." })
                }
            }

            const insertedId = await db.createAnnouncement(clubId, user.id, title, content)
            if (!insertedId) {
                return res.status(500).send({ error: "Could not create announcement." })
            }

            const created = await db.getAnnouncementById(insertedId)
            res.status(201).send({
                id: insertedId,
                announcement: created || {
                    id: insertedId,
                    club_id: clubId,
                    author_id: user.id,
                    title,
                    content,
                    author_name: user.name || `${user.first_name || ""} ${user.last_name || ""}`.trim()
                },
                message: "Announcement published."
            })
        } catch (err) { next(err) }
    })

    router.patch("/:id", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const id = Number(req.params.id)
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).send({ error: "Invalid announcement ID." })
            }

            const existing = await db.getAnnouncementById(id)
            if (!existing) return res.status(404).send({ error: "Announcement not found." })

            if (!canManageAnnouncement(user, existing.club_id)) {
                return res.status(403).send({ error: "You do not have permission to edit this announcement." })
            }

            const nextTitle = readBodyField(req, "title", existing.title)
            const nextContent = readBodyField(req, "content", existing.content)

            const errors = {}
            if (!nextTitle) errors.title = "Enter an announcement title."
            else if (nextTitle.length > MAX_TITLE) errors.title = `Use ${MAX_TITLE} characters or fewer.`

            if (!nextContent) errors.content = "Enter the announcement message."
            else if (nextContent.length > MAX_CONTENT) errors.content = `Use ${MAX_CONTENT} characters or fewer.`

            if (Object.keys(errors).length > 0) {
                return res.status(400).send({ errors })
            }

            await db.updateAnnouncement(id, nextTitle, nextContent)
            const refreshed = await db.getAnnouncementById(id)
            res.status(200).send({
                announcement: refreshed || { ...existing, title: nextTitle, content: nextContent },
                message: "Announcement updated."
            })
        } catch (err) { next(err) }
    })

    router.delete("/:id", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const id = Number(req.params.id)
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).send({ error: "Invalid announcement ID." })
            }

            const existing = await db.getAnnouncementById(id)
            if (!existing) return res.status(404).send({ error: "Announcement not found." })

            if (!canManageAnnouncement(user, existing.club_id)) {
                return res.status(403).send({ error: "You do not have permission to delete this announcement." })
            }

            await db.deleteAnnouncement(id)
            res.status(200).send({ message: "Announcement deleted." })
        } catch (err) { next(err) }
    })

    //=============================================================================================================================\\
    //                                                  Error Handling
    //=============================================================================================================================\\

    router.use((err, req, res, next) => {
        console.error(err.stack)
        res.status(err.status || 500).send({
            error: err.status ? err.message : "Something went wrong on the server."
        })
    })

    return router
}

export default createAnnouncementsRouter()
