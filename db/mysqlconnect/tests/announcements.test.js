import test from "node:test"
import assert from "node:assert/strict"
import { Readable } from "node:stream"
import express from "express"

import { createAnnouncementsRouter } from "../routes/announcements.js"
import { resolveUserAuthContext } from "../middleware/permissions.js"

function makeDispatcher(app) {
    return (method, urlPath, body, user = null) => new Promise((resolve, reject) => {
        const payload = body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body))
        const req = Readable.from(payload.length ? [payload] : [])
        req.method = method
        req.url = `/announcements${urlPath}`
        req.headers = body === undefined ? {} : {
            "content-type": "application/json",
            "content-length": String(payload.length)
        }
        req._testUser = user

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

const studentUser = resolveUserAuthContext({
    id: 5,
    first_name: "Luna",
    last_name: "Lovegood",
    site_role: "user",
    clubs: [{ id: 1, name: "Volunteering Club", role: "member" }]
})

const leaderAndAssistant = resolveUserAuthContext({
    id: 2,
    first_name: "Harry",
    last_name: "Potter",
    site_role: "user",
    clubs: [
        { id: 1, name: "Volunteering Club", role: "member" },
        { id: 2, name: "Chess Club", role: "leader" },
        { id: 3, name: "Music Club", role: "assistant" }
    ]
})

const adminUser = resolveUserAuthContext({
    id: 4,
    first_name: "Tony",
    last_name: "Stark",
    site_role: "admin",
    clubs: []
})

test("POST /announcements enforces club leader/assistant/admin permissions", async () => {
    const created = []
    const app = express()
    app.use(express.json())
    app.use("/announcements", createAnnouncementsRouter({
        loadUser: async (req) => req._testUser,
        getClubById: async (id) => ({ id, name: id === 2 ? "Chess Club" : "Music Club" }),
        createAnnouncement: async (clubId, authorId, title, content) => {
            created.push({ clubId, authorId, title, content })
            return created.length
        },
        getAnnouncementById: async (id) => ({
            id,
            ...created[id - 1],
            club_name: created[id - 1].clubId ? "Chess Club" : null
        })
    }))

    const dispatch = makeDispatcher(app)

    // Unauthenticated
    assert.equal((await dispatch("POST", "/", { title: "Hi", content: "Body", club_id: 2 }, null)).status, 401)
    // Regular student member cannot post
    assert.equal((await dispatch("POST", "/", { title: "Hi", content: "Body", club_id: 1 }, studentUser)).status, 403)
    // Non-admin must pick a club
    assert.equal((await dispatch("POST", "/", { title: "Hi", content: "Body" }, leaderAndAssistant)).status, 400)
    // Leader cannot post to a club where they are only a regular member
    assert.equal((await dispatch("POST", "/", { title: "Hi", content: "Body", club_id: 1 }, leaderAndAssistant)).status, 403)

    // Leader posts to club 2, assistant posts to club 3
    const leaderPost = await dispatch("POST", "/", { title: "Chess Meetup", content: "Room 204", club_id: 2 }, leaderAndAssistant)
    assert.equal(leaderPost.status, 201)
    assert.equal(leaderPost.body.id, 1)

    const assistantPost = await dispatch("POST", "/", { title: "Rehearsal", content: "Studio B", club_id: 3 }, leaderAndAssistant)
    assert.equal(assistantPost.status, 201)

    // Admin can post campus-wide (club_id: null)
    const adminCampus = await dispatch("POST", "/", { title: "Campus Notice", content: "Welcome week", club_id: null }, adminUser)
    assert.equal(adminCampus.status, 201)
    assert.equal(created[2].clubId, null)
})

test("PATCH and DELETE /announcements/:id enforce club-scoped permissions", async () => {
    const store = new Map([
        [10, { id: 10, club_id: 2, author_id: 2, title: "Old Title", content: "Old Body" }],
        [11, { id: 11, club_id: 1, author_id: 9, title: "Club 1", content: "Notice" }]
    ])

    const app = express()
    app.use(express.json())
    app.use("/announcements", createAnnouncementsRouter({
        loadUser: async (req) => req._testUser,
        getAnnouncementById: async (id) => store.get(id),
        updateAnnouncement: async (id, title, content) => {
            store.set(id, { ...store.get(id), title, content })
            return 1
        },
        deleteAnnouncement: async (id) => {
            store.delete(id)
            return 1
        }
    }))

    const dispatch = makeDispatcher(app)

    // Student cannot edit/delete
    assert.equal((await dispatch("PATCH", "/10", { title: "X", content: "Y" }, studentUser)).status, 403)
    assert.equal((await dispatch("DELETE", "/10", undefined, studentUser)).status, 403)

    // Leader of club 2 cannot edit/delete club 1 announcement
    assert.equal((await dispatch("PATCH", "/11", { title: "X", content: "Y" }, leaderAndAssistant)).status, 403)
    assert.equal((await dispatch("DELETE", "/11", undefined, leaderAndAssistant)).status, 403)

    // Leader of club 2 can edit club 2 announcement
    const patchRes = await dispatch("PATCH", "/10", { title: "New Title", content: "Updated Body" }, leaderAndAssistant)
    assert.equal(patchRes.status, 200)
    assert.equal(store.get(10).title, "New Title")

    // Admin can delete any announcement
    const delRes = await dispatch("DELETE", "/11", undefined, adminUser)
    assert.equal(delRes.status, 200)
    assert.equal(store.has(11), false)
})
