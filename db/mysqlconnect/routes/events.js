import { getAllEvents, getEventById,
        createEvent, updateEvent,
        deleteEvent, getUpcomingEvents } from "../db/events.js"
import { getEventRegistrationsByEventId, createEventRegistration,
        updateEventRegistrationStatus, declinePendingEventRegistrationsByEventId,
        acceptPendingEventRegistrationsByEventId, deleteEventRegistration,
        getEventRegistration, upsertEventRegistration } from "../db/event_registrations.js"
import { getUserWithClubs } from "../db/users.js"
import { getMembershipsByClubId } from "../db/club_memberships.js"
import { getClubById } from "../db/clubs.js"
import { createNotification } from "../db/notifications.js"
import { findImageType, saveImage, deleteImage } from "../db/save_image.js"
import { getCurrentUserId } from "../middleware/current_user.js"
import { ABILITIES, can, requireAbility } from "../middleware/permissions.js"
import { readBodyField } from "../utils/http.js"
import express from "express"

const MAX_TITLE = 150
const MAX_LOCATION = 255
const MAX_TEXT = 2000
const DATE_TIME_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/

const pad2 = (n) => String(n).padStart(2, "0")

function parseEventDateTime(raw) {
    if (typeof raw !== "string") return { error: "Choose a valid date and time." }
    const match = DATE_TIME_RE.exec(raw.trim())
    if (!match) return { error: "Use a valid date and time." }

    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    const hour = Number(match[4])
    const minute = Number(match[5])

    const localDate = new Date(year, month - 1, day, hour, minute, 0, 0)
    if (
        localDate.getFullYear() !== year ||
        localDate.getMonth() !== month - 1 ||
        localDate.getDate() !== day
    ) {
        return { error: "Enter a real calendar date." }
    }

    if (hour < 9 || hour > 18 || minute < 0 || minute > 59 || (hour === 18 && minute > 0)) {
        return { error: "Choose a time between 09:00 and 18:00." }
    }

    return {
        localDate,
        sql: `${year}-${pad2(month)}-${pad2(day)} ${pad2(hour)}:${pad2(minute)}:00`
    }
}

function parseRegistrationFlag(value) {
    if (value === undefined || value === null || value === "") return false
    if (typeof value === "boolean") return value
    if (typeof value === "string") {
        const normalized = value.trim().toLowerCase()
        return normalized === "true" || normalized === "1"
    }
    return Boolean(value)
}

function formatNotificationDateTime(sql) {
    const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(sql || "")
    if (!match) return sql
    return `${match[3]}/${match[2]}/${match[1].slice(-2)} at ${match[4]}:${match[5]}`
}

/** Build the events router (accepts DB/auth dependencies for testing). */
export function createEventsRouter(deps = {}) {
    const db = {
        getAllEvents,
        getUpcomingEvents,
        getEventById,
        createEvent,
        updateEvent,
        deleteEvent,
        getEventRegistrationsByEventId,
        createEventRegistration,
        updateEventRegistrationStatus,
        declinePendingEventRegistrationsByEventId,
        acceptPendingEventRegistrationsByEventId,
        deleteEventRegistration,
        getEventRegistration,
        upsertEventRegistration,
        getUserWithClubs,
        getMembershipsByClubId,
        getClubById,
        createNotification,
        findImageType,
        saveImage,
        deleteImage,
        getCurrentUserId,
        now: () => Date.now(),
        ...deps
    }

    const loadUser = deps.loadUser || (async (req) => {
        const userId = db.getCurrentUserId(req)
        return userId === null ? null : (await db.getUserWithClubs(userId)) ?? null
    })

    const router = express.Router()

    //=============================================================================================================================\\
    //                                                  Event Information
    //=============================================================================================================================\\

    router.get("/", async (req, res, next) => {
        try {
            const events = req.query.upcoming === "1" ? await db.getUpcomingEvents() : await db.getAllEvents()
            res.status(200).send(events)
        } catch (err) { next(err) }
    })

    router.get("/:id", async (req, res, next) => {
        try {
            const id = parseInt(req.params.id)
            if (Number.isNaN(id)) return res.status(400).send("ID should be a number")
            const event = await db.getEventById(id)
            if (!event || event.length === 0) return res.status(404).send("Event not found")
            res.status(200).send(event)
        } catch (err) { next(err) }
    })

    router.post("/", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const title = readBodyField(req, "title")
            const clubId = Number(req.body?.club_id)
            const eventDateRaw = readBodyField(req, "event_date")
            const location = readBodyField(req, "location")
            const description = readBodyField(req, "description")
            const isRegistrationOpen = parseRegistrationFlag(req.body?.is_registration_open)

            if (Number.isInteger(clubId) && clubId > 0) {
                const ownsClub = Array.isArray(user.managedClubIds) && user.managedClubIds.includes(clubId)
                if (!ownsClub || !can(user, ABILITIES.EVENT_CREATE, { clubId })) {
                    return res.status(403).send({ error: "You can only create events for clubs you lead." })
                }
            }

            const errors = {}

            if (!title) {
                errors.title = "Enter an event title."
            } else if (title.length > MAX_TITLE) {
                errors.title = `Use ${MAX_TITLE} characters or fewer.`
            }

            if (!Number.isInteger(clubId) || clubId <= 0) {
                errors.club_id = "Choose one of the clubs you lead."
            }

            let eventDateSql = null
            if (!eventDateRaw) {
                errors.event_date = "Choose an event date and time."
            } else {
                const parsed = parseEventDateTime(eventDateRaw)
                if (parsed.error) {
                    errors.event_date = parsed.error
                } else if (parsed.localDate.getTime() < db.now()) {
                    errors.event_date = "Choose a date and time in the future."
                } else {
                    eventDateSql = parsed.sql
                }
            }

            if (!location) {
                errors.location = "Enter an event location."
            } else if (location.length > MAX_LOCATION) {
                errors.location = `Use ${MAX_LOCATION} characters or fewer.`
            }

            if (!description) {
                errors.description = "Describe your event."
            } else if (description.length > MAX_TEXT) {
                errors.description = `Use ${MAX_TEXT} characters or fewer.`
            }

            const upload = req.files?.banner || req.files?.uploadedFile
            let bannerFile = null
            if (Array.isArray(upload)) {
                errors.banner = "Upload a single banner image."
            } else if (upload && upload.size !== 0) {
                if (upload.truncated) {
                    errors.banner = "The banner must be smaller than 2 MB."
                } else if (!upload.data || !db.findImageType(upload.data)) {
                    errors.banner = "The banner must be a PNG, JPG or WebP image."
                } else {
                    bannerFile = upload
                }
            }

            if (Object.keys(errors).length > 0) {
                return res.status(400).send({ errors })
            }

            const picturePath = bannerFile
                ? await db.saveImage(bannerFile, "banners", "event")
                : null

            let eventId
            try {
                eventId = await db.createEvent(
                    title,
                    clubId,
                    description,
                    eventDateSql,
                    location,
                    isRegistrationOpen,
                    picturePath
                )
                if (!eventId) {
                    throw new Error("Could not create event")
                }
            } catch (err) {
                if (picturePath) await db.deleteImage(picturePath)
                throw err
            }

            try {
                const [memberships, club] = await Promise.all([
                    db.getMembershipsByClubId(clubId),
                    db.getClubById(clubId)
                ])
                const memberIds = [...new Set(
                    (memberships || [])
                        .map((m) => Number(m.user_id))
                        .filter((id) => Number.isInteger(id) && id > 0)
                )]
                if (memberIds.length > 0) {
                    const clubName = club?.name || "Your club"
                    const notifTitle = `New event: ${title}`.slice(0, 255)
                    const notifMessage = `${clubName} scheduled "${title}" on ${formatNotificationDateTime(eventDateSql)} at ${location}.`
                    await Promise.allSettled(
                        memberIds.map((uid) => db.createNotification(uid, notifTitle, notifMessage, "reminder", eventId))
                    )
                }
            } catch (notifyErr) {
                console.error(notifyErr)
            }

            res.status(201).send({
                id: eventId,
                message: "Event created! It now appears in Upcoming events."
            })
        } catch (err) { next(err) }
    })

    router.patch("/:id", async (req, res, next) => {
        try {
            const id = parseInt(req.params.id)
            if (Number.isNaN(id)) return res.status(400).send({ error: "ID should be a number." })

            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const event = await db.getEventById(id)
            if (!event) return res.status(404).send({ error: "Event not found." })
            if (!can(user, ABILITIES.EVENT_CREATE, { clubId: event.club_id })) {
                return res.status(403).send({ error: "You can only manage events for clubs you lead." })
            }

            const title = req.body?.title !== undefined ? readBodyField(req, "title") : (event.title || "").trim()
            const location = req.body?.location !== undefined ? readBodyField(req, "location") : (event.location || "").trim()
            const description = req.body?.description !== undefined ? readBodyField(req, "description") : (event.description || "").trim()
            const isRegistrationOpen = req.body?.is_registration_open !== undefined
                ? parseRegistrationFlag(req.body.is_registration_open)
                : Boolean(event.is_registration_open)

            const errors = {}

            if (!title) {
                errors.title = "Enter an event title."
            } else if (title.length > MAX_TITLE) {
                errors.title = `Use ${MAX_TITLE} characters or fewer.`
            }

            if (!location) {
                errors.location = "Enter an event location."
            } else if (location.length > MAX_LOCATION) {
                errors.location = `Use ${MAX_LOCATION} characters or fewer.`
            }

            if (!description) {
                errors.description = "Describe your event."
            } else if (description.length > MAX_TEXT) {
                errors.description = `Use ${MAX_TEXT} characters or fewer.`
            }

            let eventDateValue = event.event_date ? new Date(event.event_date) : null
            if (req.body?.event_date !== undefined) {
                const eventDateRaw = readBodyField(req, "event_date")
                if (!eventDateRaw) {
                    errors.event_date = "Choose an event date and time."
                } else {
                    const parsed = parseEventDateTime(eventDateRaw)
                    if (parsed.error) {
                        errors.event_date = parsed.error
                    } else {
                        const prevTime = eventDateValue && !Number.isNaN(eventDateValue.getTime()) ? eventDateValue.getTime() : null
                        if (parsed.localDate.getTime() !== prevTime && parsed.localDate.getTime() < db.now()) {
                            errors.event_date = "Choose a date and time in the future."
                        } else {
                            eventDateValue = parsed.sql
                        }
                    }
                }
            } else if (!eventDateValue || Number.isNaN(eventDateValue.getTime())) {
                errors.event_date = "Choose a valid date and time."
            }

            const upload = req.files?.banner || req.files?.uploadedFile
            let bannerFile = null
            if (Array.isArray(upload)) {
                errors.banner = "Upload a single banner image."
            } else if (upload && upload.size !== 0) {
                if (upload.truncated) {
                    errors.banner = "The banner must be smaller than 2 MB."
                } else if (!upload.data || !db.findImageType(upload.data)) {
                    errors.banner = "The banner must be a PNG, JPG or WebP image."
                } else {
                    bannerFile = upload
                }
            }

            if (Object.keys(errors).length > 0) {
                return res.status(400).send({
                    error: Object.values(errors)[0],
                    errors
                })
            }

            const removeBanner = parseRegistrationFlag(req.body?.remove_banner)
            const oldBanner = event.banner || null
            let nextBanner = removeBanner ? null : oldBanner

            if (bannerFile) {
                nextBanner = await db.saveImage(bannerFile, "banners", "event")
            }

            try {
                await db.updateEvent(id, title, description, eventDateValue, location, isRegistrationOpen, nextBanner)
            } catch (err) {
                if (bannerFile && nextBanner) {
                    try { await db.deleteImage(nextBanner) } catch {}
                }
                throw err
            }

            if (oldBanner && oldBanner !== nextBanner) {
                try { await db.deleteImage(oldBanner) } catch {}
            }

            const updated = await db.getEventById(id)
            res.status(200).send({
                message: "Event is updated.",
                event: updated || {
                    ...event,
                    title,
                    description,
                    event_date: eventDateValue,
                    location,
                    is_registration_open: isRegistrationOpen,
                    banner: nextBanner
                }
            })
        } catch (err) { next(err) }
    })

    router.delete("/:id", async (req, res, next) => {
        try {
            const id = parseInt(req.params.id)
            if (Number.isNaN(id)) return res.status(400).send({ error: "ID should be a number." })

            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const event = await db.getEventById(id)
            if (!event) return res.status(404).send({ error: "Event not found." })
            if (!can(user, ABILITIES.EVENT_CREATE, { clubId: event.club_id })) {
                return res.status(403).send({ error: "You can only manage events for clubs you lead." })
            }

            await db.deleteEvent(id)
            if (event.banner) {
                try { await db.deleteImage(event.banner) } catch {}
            }
            res.status(200).send({ message: "Event is deleted." })
        } catch (err) { next(err) }
    })


    //=============================================================================================================================\\
    //                                                  Event Registrations
    //=============================================================================================================================\\

    router.get("/:id/registration/me", async (req, res, next) => {
        try {
            const eventId = Number(req.params.id)
            if (!Number.isInteger(eventId) || eventId <= 0) {
                return res.status(400).send({ error: "Invalid event ID." })
            }
            const user = await loadUser(req)
            if (!user) return res.status(200).send({ registered: false })

            const registration = await db.getEventRegistration(eventId, user.id)
            res.status(200).send({ registered: registration?.status === "registered" })
        } catch (err) { next(err) }
    })

    router.post("/:id/register", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const eventId = Number(req.params.id)
            if (!Number.isInteger(eventId) || eventId <= 0) {
                return res.status(400).send({ error: "Invalid event ID." })
            }

            const event = await db.getEventById(eventId)
            if (!event) return res.status(404).send({ error: "Event not found." })

            // Open to both club members and non-members across the campus community.
            await db.upsertEventRegistration(eventId, user.id)
            res.status(201).send({
                registered: true,
                message: "you signed up for this event"
            })
        } catch (err) { next(err) }
    })

    router.get("/:id/registrations", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const event_id = parseInt(req.params.id)
            if (Number.isNaN(event_id)) return res.status(400).send("ID should be a number")
            const event_registrations = await db.getEventRegistrationsByEventId(event_id)

            res.status(200).send(event_registrations)
        } catch (err) { next(err) }
    })

    router.post("/:id/registrations", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const event_id = parseInt(req.params.id)
            const user_id = parseInt(req.body.user_id)
            if (Number.isNaN(event_id) || Number.isNaN(user_id)) {
                return res.status(400).send("ID should be a number")
            }

            if (!user_id) return res.status(400).send("User ID required")
            const event_registration = await db.createEventRegistration(event_id, user_id)
            if (!event_registration || event_registration.length === 0) return res.status(500).send("Could not create event registration")

            res.status(201).send("Event registration was created")
        } catch (err) { next(err) }
    })

    router.patch("/:id/registrations", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const event_id = parseInt(req.params.id)
            const user_id = parseInt(req.body.user_id)
            if (Number.isNaN(event_id) || Number.isNaN(user_id)) {
                return res.status(400).send("ID should be a number")
            }
            const status = req.body.status

            if (!user_id || !status) return res.status(400).send("User ID and status required")
            if (status !== 'pending' && status !== 'registered' && status !== 'declined') {
                return res.status(400).send("Invalid status")
            }
            await db.updateEventRegistrationStatus(event_id, user_id, status)

            res.status(200).send("Event registration is updated")
        } catch (err) { next(err) }
    })

    router.patch("/:id/registrations/decline", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const event_id = parseInt(req.params.id)
            if (Number.isNaN(event_id)) return res.status(400).send("ID should be a number")

            await db.declinePendingEventRegistrationsByEventId(event_id)
            res.status(200).send("Pending Event Registrations declined")
        } catch (err) { next(err) }
    })

    router.patch("/:id/registrations/accept", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const event_id = parseInt(req.params.id)
            if (Number.isNaN(event_id)) return res.status(400).send("ID should be a number")

            await db.acceptPendingEventRegistrationsByEventId(event_id)
            res.status(200).send("Pending Event Registrations accepted")
        } catch (err) { next(err) }
    })

    router.delete("/:id/registrations", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const event_id = parseInt(req.params.id)
            const user_id = parseInt(req.body.user_id)
            if (Number.isNaN(event_id) || Number.isNaN(user_id)) {
                return res.status(400).send("ID should be a number")
            }

            if (!user_id) return res.status(400).send("User ID required")
            const event_registration = await db.deleteEventRegistration(event_id, user_id)
            if (!event_registration || event_registration.length === 0) return res.status(404).send("Event not found")

            res.status(200).send("Event Registration is deleted")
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

export default createEventsRouter()
