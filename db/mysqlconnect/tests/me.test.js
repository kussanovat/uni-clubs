import test from "node:test"
import assert from "node:assert/strict"
import { Readable } from "node:stream"
import express from "express"
import bcrypt from "bcrypt"

import { createMeRouter } from "../routes/me.js"

function makeDispatcher(app) {
    return (method, urlPath, body, userId = null, files = null) => new Promise((resolve, reject) => {
        const payload = body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body))
        const req = Readable.from(payload.length ? [payload] : [])
        req.method = method
        req.url = `/api/me${urlPath}`
        req.socket = { remoteAddress: "127.0.0.1" }
        req.headers = body === undefined ? {} : {
            "content-type": "application/json",
            "content-length": String(payload.length)
        }
        req._testUserId = userId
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

test("GET /api/me/events requires auth and returns calendar events", async () => {
    const app = express()
    app.use(express.json())
    app.use("/api/me", createMeRouter({
        getCurrentUserId: (req) => req._testUserId,
        getUserCalendarEvents: async (userId) => [
            { id: 10, title: "Art Performance", event_date: "2026-05-12T15:00:00", club_name: "Arts Club", is_registered: 1 }
        ]
    }))

    const dispatch = makeDispatcher(app)
    assert.equal((await dispatch("GET", "/events", undefined, null)).status, 401)

    const res = await dispatch("GET", "/events", undefined, 2)
    assert.equal(res.status, 200)
    assert.equal(res.body.length, 1)
    assert.equal(res.body[0].title, "Art Performance")
})

test("PATCH and DELETE /api/me/profile-picture upload, replace, and remove profile pictures", async () => {
    let storedPicture = "/images/team/profile_old.png"
    const deletedFiles = []

    const app = express()
    app.use(express.json())
    app.use("/api/me", createMeRouter({
        getCurrentUserId: (req) => req._testUserId,
        getUserById: async (id) => ({ id, profile_picture: storedPicture }),
        saveImage: async (_file, folder, prefix) => `/images/${folder}/${prefix}_new.png`,
        deleteImage: async (imgPath) => { deletedFiles.push(imgPath) },
        updateUserProfilePicture: async (_id, nextPic) => { storedPicture = nextPic; return 1 }
    }))

    const dispatch = makeDispatcher(app)

    // Auth required
    assert.equal((await dispatch("PATCH", "/profile-picture", {}, null)).status, 401)
    assert.equal((await dispatch("DELETE", "/profile-picture", undefined, null)).status, 401)

    // Missing or invalid file rejected
    assert.equal((await dispatch("PATCH", "/profile-picture", {}, 2)).status, 400)
    const badFile = await dispatch("PATCH", "/profile-picture", {}, 2, {
        profile_picture: { size: 50, truncated: false, data: Buffer.from("invalid") }
    })
    assert.equal(badFile.status, 400)

    // Valid PNG upload replaces old file
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const uploadRes = await dispatch("PATCH", "/profile-picture", {}, 2, {
        profile_picture: { size: pngHeader.length, truncated: false, data: pngHeader }
    })
    assert.equal(uploadRes.status, 200)
    assert.equal(uploadRes.body.profile_picture, "/images/team/profile_new.png")
    assert.equal(storedPicture, "/images/team/profile_new.png")
    assert.deepEqual(deletedFiles, ["/images/team/profile_old.png"])

    // Delete removes picture fully and deletes uploaded file
    const delRes = await dispatch("DELETE", "/profile-picture", undefined, 2)
    assert.equal(delRes.status, 200)
    assert.equal(delRes.body.profile_picture, null)
    assert.equal(storedPicture, null)
    assert.deepEqual(deletedFiles, ["/images/team/profile_old.png", "/images/team/profile_new.png"])
})

test("PATCH /api/me/password enforces auth, current password check, and password strength", async () => {
    let storedHash = await bcrypt.hash("OldPass123", 4)

    const app = express()
    app.use(express.json())
    app.use("/api/me", createMeRouter({
        getCurrentUserId: (req) => req._testUserId,
        getUserAuthById: async (id) => ({ id, username: "potter", email: "potter@coventry.ac.uk", password_hash: storedHash }),
        updateUserPassword: async (_id, nextPassword) => {
            storedHash = await bcrypt.hash(nextPassword, 4)
            return 1
        }
    }))

    const dispatch = makeDispatcher(app)

    // Auth required
    assert.equal((await dispatch("PATCH", "/password", { currentPassword: "OldPass123", newPassword: "NewPass123!" }, null)).status, 401)

    // Wrong current password rejected
    const wrongCurrent = await dispatch("PATCH", "/password", { currentPassword: "WrongPass1", newPassword: "NewPass123!" }, 2)
    assert.equal(wrongCurrent.status, 401)

    // Easy new password rejected
    const easyNew = await dispatch("PATCH", "/password", { currentPassword: "OldPass123", newPassword: "weak" }, 2)
    assert.equal(easyNew.status, 400)

    // Identical new password rejected
    const sameNew = await dispatch("PATCH", "/password", { currentPassword: "OldPass123", newPassword: "OldPass123" }, 2)
    assert.equal(sameNew.status, 400)

    // Valid change updates password hash
    const ok = await dispatch("PATCH", "/password", { currentPassword: "OldPass123", newPassword: "NewPass123!" }, 2)
    assert.equal(ok.status, 200)
    assert.equal(await bcrypt.compare("NewPass123!", storedHash), true)
})

test("PATCH /api/me/password rate limits after 10 requests per 15 minutes per IP", async () => {
    const storedHash = await bcrypt.hash("OldPass123", 4)
    const app = express()
    app.use(express.json())
    app.use("/api/me", createMeRouter({
        getCurrentUserId: (req) => req._testUserId,
        getUserAuthById: async (id) => ({ id, username: "potter", email: "potter@coventry.ac.uk", password_hash: storedHash }),
        updateUserPassword: async () => 1
    }))

    const dispatch = makeDispatcher(app)

    for (let i = 0; i < 10; i += 1) {
        const res = await dispatch("PATCH", "/password", { currentPassword: "WrongPass1", newPassword: "NewPass123!" }, 2)
        assert.equal(res.status, 401)
    }

    const blocked = await dispatch("PATCH", "/password", { currentPassword: "OldPass123", newPassword: "NewPass123!" }, 2)
    assert.equal(blocked.status, 429)
    assert.match(blocked.body.error, /too many password change attempts/i)
})
