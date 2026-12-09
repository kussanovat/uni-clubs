import test from "node:test"
import assert from "node:assert/strict"
import { Readable } from "node:stream"
import express from "express"

import { createClubApplicationsRouter } from "../routes/club_applications.js"
import { DEFAULT_CLUB_BANNER } from "../db/club_applications.js"
import { resolveUserAuthContext } from "../middleware/permissions.js"

function makeDispatcher(app) {
    return (method, urlPath, body, user = null) => new Promise((resolve, reject) => {
        const payload = body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body))
        const req = Readable.from(payload.length ? [payload] : [])
        req.method = method
        req.url = `/api/club-applications${urlPath}`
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

test("POST / allows optional vpEmail and defaults banner to placeholder", async () => {
    let savedApplication = null
    const app = express()
    app.use(express.json())
    app.use("/api/club-applications", createClubApplicationsRouter({
        loadUser: async (req) => req._testUser,
        clubNameTaken: async () => false,
        pendingApplicationExists: async () => false,
        categoryExists: async () => true,
        createApplication: async (fields) => { savedApplication = fields; return 1 }
    }))

    const dispatch = makeDispatcher(app)
    const student = resolveUserAuthContext({
        id: 2, first_name: "Harry", last_name: "Potter", site_role: "user", clubs: []
    })

    const res = await dispatch("POST", "/", {
        clubName: "Robotics Club",
        category: "7",
        vpEmail: "",
        purpose: "Build robots together.",
        activities: "Two campus demos.",
        consent: "on"
    }, student)

    assert.equal(res.status, 201)
    assert.equal(savedApplication.vicePresidentId, null)
    assert.equal(savedApplication.banner, DEFAULT_CLUB_BANNER)
})

test("pending, approve, and decline endpoints enforce administrator role", async () => {
    const calls = []
    const app = express()
    app.use(express.json())
    app.use("/api/club-applications", createClubApplicationsRouter({
        loadUser: async (req) => req._testUser,
        getPendingApplications: async () => [{ id: 5, proposed_name: "Robotics Club" }],
        approveApplication: async (id, reviewerId) => {
            calls.push(["approve", id, reviewerId])
            return { status: 200, clubId: 9, message: "Approved" }
        },
        declineApplication: async (id, reviewerId, reason) => {
            calls.push(["decline", id, reviewerId, reason])
            return { status: 200, message: "Declined" }
        }
    }))

    const dispatch = makeDispatcher(app)
    const student = resolveUserAuthContext({
        id: 2, first_name: "Harry", last_name: "Potter", site_role: "user", clubs: []
    })
    const admin = resolveUserAuthContext({
        id: 4, first_name: "Tony", last_name: "Stark", site_role: "admin", clubs: []
    })

    assert.equal((await dispatch("GET", "/pending", undefined, null)).status, 401)
    assert.equal((await dispatch("GET", "/pending", undefined, student)).status, 403)
    assert.equal((await dispatch("POST", "/5/approve", {}, student)).status, 403)
    assert.equal((await dispatch("POST", "/5/decline", {}, student)).status, 403)

    const pendingRes = await dispatch("GET", "/pending", undefined, admin)
    assert.equal(pendingRes.status, 200)
    assert.equal(pendingRes.body[0].proposed_name, "Robotics Club")

    const approveRes = await dispatch("POST", "/5/approve", {}, admin)
    assert.equal(approveRes.status, 200)
    assert.equal(approveRes.body.clubId, 9)

    const declineRes = await dispatch("POST", "/5/decline", { reason: "Duplicate" }, admin)
    assert.equal(declineRes.status, 200)

    assert.deepEqual(calls, [
        ["approve", 5, 4],
        ["decline", 5, 4, "Duplicate"]
    ])
})
