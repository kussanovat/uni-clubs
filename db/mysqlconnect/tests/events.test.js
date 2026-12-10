import test from "node:test"
import assert from "node:assert/strict"
import { Readable } from "node:stream"
import express from "express"

import { createEventsRouter } from "../routes/events.js"
import { resolveUserAuthContext } from "../middleware/permissions.js"

function makeDispatcher(app) {
    return (method, urlPath, body, user = null, files = null) => new Promise((resolve, reject) => {
        const payload = body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body))
        const req = Readable.from(payload.length ? [payload] : [])
        req.method = method
        req.url = `/events${urlPath}`
        req.headers = body === undefined ? {} : {
            "content-type": "application/json",
            "content-length": String(payload.length)
        }
        req._testUser = user
        if (files) req.files = files

        const headers = {}
        const res = {
            statusCode: 200,
            setHeader(name, value) { headers[name.toLowerCase()] = value },
            getHeader(name) { return headers[name.toLowerCase()] },
            status(code) { this.statusCode = code; return this },
            send(data) {
                resolve({ status: this.statusCode, headers, body: data })
                return this
            }
        }

        app.handle(req, res, reject)
    })
}

const FIXED_NOW = new Date(2026, 11, 1, 10, 0, 0).getTime()

const leaderUser = resolveUserAuthContext({
    id: 2,
    first_name: "Harry",
    last_name: "Potter",
    site_role: "user",
    clubs: [
        { id: 1, name: "Volunteering Club", role: "leader" },
        { id: 2, name: "Volleyball Club", role: "member" }
    ]
})

test("POST /events rejects unauthenticated users and clubs the user does not lead", async () => {
    const app = express()
    app.use(express.json())
    app.use("/events", createEventsRouter({
        loadUser: async (req) => req._testUser,
        now: () => FIXED_NOW
    }))

    const dispatch = makeDispatcher(app)

    const unauth = await dispatch("POST", "/", {
        title: "Workshop",
        club_id: "1",
        event_date: "2026-12-10 14:00:00",
        location: "Room 101",
        description: "Hands-on session."
    }, null)
    assert.equal(unauth.status, 401)

    const nonOwned = await dispatch("POST", "/", {
        title: "Workshop",
        club_id: "2",
        event_date: "2026-12-10 14:00:00",
        location: "Room 101",
        description: "Hands-on session."
    }, leaderUser)
    assert.equal(nonOwned.status, 403)
})

test("POST /events validates required fields, date, 09:00-18:00 window, past dates, and banner", async () => {
    const app = express()
    app.use(express.json())
    app.use("/events", createEventsRouter({
        loadUser: async (req) => req._testUser,
        now: () => FIXED_NOW
    }))

    const dispatch = makeDispatcher(app)

    const missing = await dispatch("POST", "/", { club_id: "1" }, leaderUser)
    assert.equal(missing.status, 400)
    assert.ok(missing.body.errors.title)
    assert.ok(missing.body.errors.event_date)
    assert.ok(missing.body.errors.location)
    assert.ok(missing.body.errors.description)

    const pastDate = await dispatch("POST", "/", {
        title: "Past Event",
        club_id: "1",
        event_date: "2026-11-30 12:00:00",
        location: "Hall",
        description: "Already passed."
    }, leaderUser)
    assert.equal(pastDate.status, 400)
    assert.match(pastDate.body.errors.event_date, /future/i)

    const tooLate = await dispatch("POST", "/", {
        title: "Late Event",
        club_id: "1",
        event_date: "2026-12-10 18:01:00",
        location: "Hall",
        description: "Too late."
    }, leaderUser)
    assert.equal(tooLate.status, 400)
    assert.match(tooLate.body.errors.event_date, /09:00 and 18:00/)

    const tooEarly = await dispatch("POST", "/", {
        title: "Early Event",
        club_id: "1",
        event_date: "2026-12-10 08:59:00",
        location: "Hall",
        description: "Too early."
    }, leaderUser)
    assert.equal(tooEarly.status, 400)
    assert.match(tooEarly.body.errors.event_date, /09:00 and 18:00/)

    const truncatedBanner = await dispatch("POST", "/", {
        title: "Valid Title",
        club_id: "1",
        event_date: "2026-12-10 10:00:00",
        location: "Hall",
        description: "Details."
    }, leaderUser, {
        banner: { size: 3000000, truncated: true, data: Buffer.from([0x89, 0x50, 0x4e, 0x47]) }
    })
    assert.equal(truncatedBanner.status, 400)
    assert.match(truncatedBanner.body.errors.banner, /2 MB/)

    const badBanner = await dispatch("POST", "/", {
        title: "Valid Title",
        club_id: "1",
        event_date: "2026-12-10 10:00:00",
        location: "Hall",
        description: "Details."
    }, leaderUser, {
        banner: { size: 100, truncated: false, data: Buffer.from("not-an-image") }
    })
    assert.equal(badBanner.status, 400)
    assert.match(badBanner.body.errors.banner, /PNG, JPG or WebP/)
})

test("POST /events creates event with and without banner and cleans up image on DB failure", async () => {
    const createdCalls = []
    const deletedImages = []
    let shouldFailDb = false

    const app = express()
    app.use(express.json())
    app.use("/events", createEventsRouter({
        loadUser: async (req) => req._testUser,
        now: () => FIXED_NOW,
        getMembershipsByClubId: async () => [],
        getClubById: async () => ({ id: 1, name: "Volunteering Club" }),
        createNotification: async () => 1,
        saveImage: async (_file, folder, prefix) => `/images/${folder}/${prefix}_test.png`,
        deleteImage: async (imgPath) => { deletedImages.push(imgPath) },
        createEvent: async (...args) => {
            if (shouldFailDb) throw new Error("DB failure")
            createdCalls.push(args)
            return 42
        }
    }))

    const dispatch = makeDispatcher(app)

    const noBanner = await dispatch("POST", "/", {
        title: "Charity Bake Sale",
        club_id: "1",
        event_date: "2026-12-12 09:00:00",
        location: "Main Atrium",
        description: "Raise funds for local shelters."
    }, leaderUser)
    assert.equal(noBanner.status, 201)
    assert.equal(noBanner.body.id, 42)
    assert.deepEqual(createdCalls[0], [
        "Charity Bake Sale",
        1,
        "Raise funds for local shelters.",
        "2026-12-12 09:00:00",
        "Main Atrium",
        false,
        null
    ])

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const withBanner = await dispatch("POST", "/", {
        title: "Evening Showcase",
        club_id: "1",
        event_date: "2026-12-15 18:00:00",
        location: "Auditorium",
        description: "Club showcase at 6 PM."
    }, leaderUser, {
        banner: { size: pngHeader.length, truncated: false, data: pngHeader }
    })
    assert.equal(withBanner.status, 201)
    assert.equal(createdCalls[1][6], "/images/banners/event_test.png")

    shouldFailDb = true
    const dbFailure = await dispatch("POST", "/", {
        title: "Failing Event",
        club_id: "1",
        event_date: "2026-12-16 12:00:00",
        location: "Room 2",
        description: "Will fail."
    }, leaderUser, {
        banner: { size: pngHeader.length, truncated: false, data: pngHeader }
    })
    assert.equal(dbFailure.status, 500)
    assert.deepEqual(deletedImages, ["/images/banners/event_test.png"])
})

test("POST /events notifies only members of the event's club with eventId", async () => {
    const notificationsSent = []

    const app = express()
    app.use(express.json())
    app.use("/events", createEventsRouter({
        loadUser: async (req) => req._testUser,
        now: () => FIXED_NOW,
        createEvent: async () => 77,
        getClubById: async (clubId) => ({ id: clubId, name: "Volunteering Club" }),
        getMembershipsByClubId: async (clubId) => {
            assert.equal(clubId, 1)
            return [
                { club_id: 1, user_id: 2, role: "leader" },
                { club_id: 1, user_id: 3, role: "assistant" },
                { club_id: 1, user_id: 5, role: "member" },
                { club_id: 1, user_id: 5, role: "member" }
            ]
        },
        createNotification: async (userId, title, message, type, eventId) => {
            notificationsSent.push({ userId, title, message, type, eventId })
            return notificationsSent.length
        }
    }))

    const dispatch = makeDispatcher(app)
    const res = await dispatch("POST", "/", {
        title: "Winter Food Drive",
        club_id: "1",
        event_date: "2026-12-20 14:30:00",
        location: "Student Union Hall",
        description: "Collect non-perishable donations."
    }, leaderUser)

    assert.equal(res.status, 201)
    assert.deepEqual(notificationsSent.map((n) => n.userId), [2, 3, 5])
    assert.equal(notificationsSent.some((n) => n.userId === 9), false)

    for (const n of notificationsSent) {
        assert.equal(n.type, "reminder")
        assert.equal(n.title, "New event: Winter Food Drive")
        assert.match(n.message, /Volunteering Club/)
        assert.match(n.message, /Student Union Hall/)
        assert.equal(n.eventId, 77)
    }
})

test("non-members can view event details and register for events", async () => {
    const registrations = new Map()
    const nonMember = resolveUserAuthContext({
        id: 9,
        first_name: "Luna",
        last_name: "Lovegood",
        site_role: "user",
        clubs: []
    })

    const app = express()
    app.use(express.json())
    app.use("/events", createEventsRouter({
        loadUser: async (req) => req._testUser,
        getEventById: async (id) => (id === 77 ? { id: 77, club_id: 1, title: "Winter Food Drive" } : undefined),
        getEventRegistration: async (eventId, userId) => registrations.get(`${eventId}:${userId}`),
        upsertEventRegistration: async (eventId, userId) => {
            registrations.set(`${eventId}:${userId}`, { event_id: eventId, user_id: userId, status: "registered" })
            return 1
        }
    }))

    const dispatch = makeDispatcher(app)

    // Guest or non-member can view the event
    const viewRes = await dispatch("GET", "/77", undefined, null)
    assert.equal(viewRes.status, 200)
    assert.equal(viewRes.body.title, "Winter Food Drive")

    // Unauthenticated user cannot persist registration
    assert.equal((await dispatch("POST", "/77/register", {}, null)).status, 401)
    assert.deepEqual((await dispatch("GET", "/77/registration/me", undefined, null)).body, { registered: false })

    // Signed-in non-member can register and sees registered=true afterwards
    const regRes = await dispatch("POST", "/77/register", {}, nonMember)
    assert.equal(regRes.status, 201)
    assert.equal(regRes.body.registered, true)
    assert.equal(regRes.body.message, "you signed up for this event")

    const meRegRes = await dispatch("GET", "/77/registration/me", undefined, nonMember)
    assert.equal(meRegRes.status, 200)
    assert.deepEqual(meRegRes.body, { registered: true })
})

test("PATCH /events/:id and DELETE /events/:id allow club leaders to edit or delete their club's events", async () => {
    const existingEvent = {
        id: 55,
        club_id: 1,
        title: "Old Title",
        description: "Old description.",
        event_date: "2026-12-15 10:00:00",
        location: "Room 1",
        is_registration_open: false,
        banner: "/images/banners/old.png"
    }
    const updateCalls = []
    const deletedIds = []
    const deletedImages = []

    const app = express()
    app.use(express.json())
    app.use("/events", createEventsRouter({
        loadUser: async (req) => req._testUser,
        now: () => FIXED_NOW,
        getEventById: async (id) => (id === 55 ? { ...existingEvent } : undefined),
        saveImage: async (_file, folder, prefix) => `/images/${folder}/${prefix}_updated.png`,
        deleteImage: async (imgPath) => { deletedImages.push(imgPath) },
        updateEvent: async (...args) => {
            updateCalls.push(args)
            return 1
        },
        deleteEvent: async (id) => {
            deletedIds.push(id)
            return 1
        }
    }))

    const dispatch = makeDispatcher(app)

    // Unauthenticated and non-leader users are rejected
    assert.equal((await dispatch("PATCH", "/55", { title: "New" }, null)).status, 401)
    assert.equal((await dispatch("DELETE", "/55", undefined, null)).status, 401)

    const otherClubLeader = resolveUserAuthContext({
        id: 4,
        first_name: "Ron",
        last_name: "Weasley",
        site_role: "user",
        clubs: [{ id: 2, name: "Volleyball Club", role: "leader" }]
    })
    assert.equal((await dispatch("PATCH", "/55", { title: "New" }, otherClubLeader)).status, 403)
    assert.equal((await dispatch("DELETE", "/55", undefined, otherClubLeader)).status, 403)

    // Invalid time window is rejected
    const badTime = await dispatch("PATCH", "/55", { event_date: "2026-12-20 18:30:00" }, leaderUser)
    assert.equal(badTime.status, 400)
    assert.match(badTime.body.errors.event_date, /09:00 and 18:00/)

    // Valid edit updates fields, replaces banner, and cleans up old banner
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const editRes = await dispatch("PATCH", "/55", {
        title: "Updated Title",
        description: "Updated description.",
        event_date: "2026-12-20 14:00:00",
        location: "Main Hall"
    }, leaderUser, {
        banner: { size: pngHeader.length, truncated: false, data: pngHeader }
    })
    assert.equal(editRes.status, 200)
    assert.deepEqual(updateCalls[0], [
        55,
        "Updated Title",
        "Updated description.",
        "2026-12-20 14:00:00",
        "Main Hall",
        false,
        "/images/banners/event_updated.png"
    ])
    assert.deepEqual(deletedImages, ["/images/banners/old.png"])

    // Delete removes event and its banner
    const delRes = await dispatch("DELETE", "/55", undefined, leaderUser)
    assert.equal(delRes.status, 200)
    assert.deepEqual(deletedIds, [55])
    assert.deepEqual(deletedImages, ["/images/banners/old.png", "/images/banners/old.png"])
})
