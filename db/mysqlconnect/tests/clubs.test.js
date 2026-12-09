import test from "node:test"
import assert from "node:assert/strict"
import { Readable } from "node:stream"
import express from "express"

import { createClubsRouter } from "../routes/clubs.js"
import { resolveUserAuthContext } from "../middleware/permissions.js"

function makeDispatcher(app) {
    return (method, urlPath, body, user = null, files = null) => new Promise((resolve, reject) => {
        const payload = body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body))
        const req = Readable.from(payload.length ? [payload] : [])
        req.method = method
        req.url = `/clubs${urlPath}`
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

const mixedUser = resolveUserAuthContext({
    id: 2,
    first_name: "Harry",
    last_name: "Potter",
    site_role: "user",
    clubs: [
        { id: 1, name: "Volunteering Club", role: "member" },
        { id: 2, name: "Chess Club", role: "leader" }
    ]
})

const adminUser = resolveUserAuthContext({
    id: 4,
    first_name: "Tony",
    last_name: "Stark",
    site_role: "admin",
    clubs: []
})

test("DELETE /clubs/:id enforces club-scoped leader or administrator permissions", async () => {
    const deleted = []
    const app = express()
    app.use(express.json())
    app.use("/clubs", createClubsRouter({
        loadUser: async (req) => req._testUser,
        deleteClub: async (id) => { deleted.push(id); return 1 }
    }))

    const dispatch = makeDispatcher(app)

    assert.equal((await dispatch("DELETE", "/2", undefined, null)).status, 401)
    // mixedUser is a member (not leader) of club 1
    assert.equal((await dispatch("DELETE", "/1", undefined, mixedUser)).status, 403)
    // mixedUser is leader of club 2
    assert.equal((await dispatch("DELETE", "/2", undefined, mixedUser)).status, 200)
    // admin can delete any club
    assert.equal((await dispatch("DELETE", "/1", undefined, adminUser)).status, 200)

    assert.deepEqual(deleted, [2, 1])
})

test("POST /clubs/:id/leave handles members, admins, owners with members, and solo owners", async () => {
    const left = []
    const deletedClubs = []
    let membershipsForClub2 = [
        { club_id: 2, user_id: 2, role: "leader" },
        { club_id: 2, user_id: 3, role: "member" }
    ]

    const app = express()
    app.use(express.json())
    app.use("/clubs", createClubsRouter({
        loadUser: async (req) => req._testUser,
        getMembershipsByClubId: async (clubId) => {
            if (clubId === 1) return [{ club_id: 1, user_id: 2, role: "member" }]
            if (clubId === 2) return membershipsForClub2
            return []
        },
        deleteMembership: async (clubId, userId) => { left.push([clubId, userId]); return 1 },
        deleteClub: async (clubId) => { deletedClubs.push(clubId); return 1 }
    }))

    const dispatch = makeDispatcher(app)

    // Admin cannot leave clubs
    assert.equal((await dispatch("POST", "/1/leave", {}, adminUser)).status, 403)
    // Non-member cannot leave club 3
    assert.equal((await dispatch("POST", "/3/leave", {}, mixedUser)).status, 404)
    // Member can leave club 1
    const memberLeave = await dispatch("POST", "/1/leave", {}, mixedUser)
    assert.equal(memberLeave.status, 200)
    assert.equal(memberLeave.body.deletedClub, false)
    assert.deepEqual(left, [[1, 2]])

    // Owner cannot leave club 2 while member 3 is still in it
    const blockedOwnerLeave = await dispatch("POST", "/2/leave", {}, mixedUser)
    assert.equal(blockedOwnerLeave.status, 409)

    // Once owner is the sole remaining member, leaving deletes the club
    membershipsForClub2 = [{ club_id: 2, user_id: 2, role: "leader" }]
    const soloOwnerLeave = await dispatch("POST", "/2/leave", {}, mixedUser)
    assert.equal(soloOwnerLeave.status, 200)
    assert.equal(soloOwnerLeave.body.deletedClub, true)
    assert.deepEqual(deletedClubs, [2])
})

test("PATCH /clubs/:id validates permissions, duplicate names, images, and updates club + leader photo", async () => {
    const updatedClubs = []
    const updatedPhotos = []
    const baseClub = {
        id: 2,
        name: "Chess Club",
        category_id: 5,
        description: "Old description",
        banner: "/images/logo/placeholder-club.png",
        activities: ["Weekly games"],
        leader_id: 2,
        leaderName: "Harry Potter",
        leaderPhoto: null
    }

    const app = express()
    app.use(express.json())
    app.use("/clubs", createClubsRouter({
        loadUser: async (req) => req._testUser,
        getClubById: async () => baseClub,
        clubNameTakenByOther: async (name) => name === "Volunteering Club",
        saveImage: async (_file, folder, prefix) => `/images/${folder}/${prefix}_1.png`,
        updateClubInfo: async (...args) => { updatedClubs.push(args); return 1 },
        updateUserProfilePicture: async (...args) => { updatedPhotos.push(args); return 1 }
    }))

    const dispatch = makeDispatcher(app)

    // Member of club 1 cannot edit club 1
    assert.equal((await dispatch("PATCH", "/1", { name: "Hacked" }, mixedUser)).status, 403)

    // Duplicate name rejected
    const dupRes = await dispatch("PATCH", "/2", { name: "Volunteering Club" }, mixedUser)
    assert.equal(dupRes.status, 400)
    assert.match(dupRes.body.errors.name, /already exists/i)

    // Leader edits club 2 with banner and leader_photo
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const okRes = await dispatch("PATCH", "/2", {
        name: "Grandmaster Chess",
        category_id: "5",
        description: "Competitive and casual chess.",
        activities: "Tuesdays\nTournaments"
    }, mixedUser, {
        banner: { size: pngHeader.length, truncated: false, data: pngHeader },
        leader_photo: { size: pngHeader.length, truncated: false, data: pngHeader }
    })

    assert.equal(okRes.status, 200)
    assert.deepEqual(updatedClubs[0], [
        2,
        "Grandmaster Chess",
        5,
        "Competitive and casual chess.",
        "/images/clubs/club_1.png",
        ["Tuesdays", "Tournaments"]
    ])
    assert.deepEqual(updatedPhotos[0], [2, "/images/team/leader_1.png"])

    // Admin can also edit club 1
    const adminEdit = await dispatch("PATCH", "/1", { description: "Admin updated." }, adminUser)
    assert.equal(adminEdit.status, 200)
})

test("GET /clubs/:id/members and DELETE /clubs/:id/members/:userId enforce permissions and notify kicked member", async () => {
    const removed = []
    const notifications = []

    const app = express()
    app.use(express.json())
    app.use("/clubs", createClubsRouter({
        loadUser: async (req) => req._testUser,
        getClubMembersWithUsers: async (clubId) => [
            { user_id: 2, role: "leader", first_name: "Harry", last_name: "Potter" },
            { user_id: 3, role: "member", first_name: "Jayce", last_name: "Talis" }
        ],
        getMembershipsByClubId: async () => [
            { club_id: 2, user_id: 2, role: "leader" },
            { club_id: 2, user_id: 3, role: "member" }
        ],
        getClubById: async () => ({ id: 2, name: "Chess Club" }),
        deleteMembership: async (clubId, userId) => { removed.push([clubId, userId]); return 1 },
        createNotification: async (userId, title, message, type) => {
            notifications.push({ userId, title, message, type })
            return 1
        }
    }))

    const dispatch = makeDispatcher(app)

    // Regular member of club 1 cannot view members or kick from club 1
    assert.equal((await dispatch("GET", "/1/members", undefined, mixedUser)).status, 403)
    assert.equal((await dispatch("DELETE", "/1/members/3", undefined, mixedUser)).status, 403)

    // Leader of club 2 lists members
    const listRes = await dispatch("GET", "/2/members", undefined, mixedUser)
    assert.equal(listRes.status, 200)
    assert.equal(listRes.body.length, 2)

    // Leader cannot self-kick
    assert.equal((await dispatch("DELETE", "/2/members/2", undefined, mixedUser)).status, 400)

    // Leader kicks member 3 -> notification sent
    const kickRes = await dispatch("DELETE", "/2/members/3", undefined, mixedUser)
    assert.equal(kickRes.status, 200)
    assert.deepEqual(removed, [[2, 3]])
    assert.equal(notifications.length, 1)
    assert.equal(notifications[0].userId, 3)
    assert.equal(notifications[0].type, "request update")
    assert.match(notifications[0].message, /kicked from Chess Club/i)
})

test("student join-request flow notifies club leader and supports approve and decline", async () => {
    const notifications = []
    const addedMembers = []
    const reviewed = []
    let currentRequest = null

    const student = resolveUserAuthContext({
        id: 3,
        first_name: "Jayce",
        last_name: "Talis",
        site_role: "user",
        clubs: []
    })

    const app = express()
    app.use(express.json())
    app.use("/clubs", createClubsRouter({
        loadUser: async (req) => req._testUser,
        getClubById: async (clubId) => ({ id: clubId, name: "Chess Club" }),
        getUserById: async (userId) => ({ id: userId, first_name: "Jayce", last_name: "Talis" }),
        getMembershipsByClubId: async () => [{ club_id: 2, user_id: 2, role: "leader" }],
        getJoinRequestByClubAndUser: async () => currentRequest,
        upsertPendingJoinRequest: async (clubId, userId) => {
            currentRequest = { id: 15, club_id: clubId, user_id: userId, status: "pending" }
            return 15
        },
        getPendingJoinRequestsForLeader: async (leaderId) => (
            leaderId === 2 && currentRequest?.status === "pending"
                ? [{ id: 15, club_id: 2, user_id: 3, club_name: "Chess Club", requester_name: "Jayce Talis", status: "pending" }]
                : []
        ),
        getClubJoinRequestByID: async (reqId) => (reqId === 15 ? currentRequest : undefined),
        reviewJoinRequest: async (reqId, status) => {
            reviewed.push([reqId, status])
            currentRequest = { ...currentRequest, status }
            return 1
        },
        addClubMember: async (clubId, userId) => { addedMembers.push([clubId, userId]); return 1 },
        createNotification: async (userId, title, message, type) => {
            notifications.push({ userId, title, message, type })
            return 1
        }
    }))

    const dispatch = makeDispatcher(app)

    // Admin cannot submit a join request
    assert.equal((await dispatch("POST", "/2/join-request", {}, adminUser)).status, 403)

    // Student submits join request -> notifies club leader
    const reqRes = await dispatch("POST", "/2/join-request", {}, student)
    assert.equal(reqRes.status, 201)
    assert.equal(reqRes.body.status, "pending")
    assert.equal(notifications[0].userId, 2)
    assert.equal(notifications[0].type, "new request")
    assert.equal(notifications[0].message, "Jayce Talis wants to join Chess Club!")

    // Duplicate pending request blocked
    assert.equal((await dispatch("POST", "/2/join-request", {}, student)).status, 409)

    // Leader sees pending request; student sees none
    assert.equal((await dispatch("GET", "/join-requests/pending", undefined, mixedUser)).body.length, 1)
    assert.equal((await dispatch("GET", "/join-requests/pending", undefined, student)).body.length, 0)

    // Non-leader cannot approve
    assert.equal((await dispatch("POST", "/join-requests/15/approve", {}, student)).status, 403)

    // Leader approves -> member added + student notified
    const approveRes = await dispatch("POST", "/join-requests/15/approve", {}, mixedUser)
    assert.equal(approveRes.status, 200)
    assert.deepEqual(addedMembers, [[2, 3]])
    assert.equal(notifications[1].userId, 3)
    assert.match(notifications[1].message, /approved/i)

    // Re-applying after kick/leave and declining
    currentRequest = null
    assert.equal((await dispatch("POST", "/2/join-request", {}, student)).status, 201)
    const declineRes = await dispatch("POST", "/join-requests/15/decline", {}, mixedUser)
    assert.equal(declineRes.status, 200)
    assert.equal(addedMembers.length, 1)
    assert.equal(notifications[3].userId, 3)
    assert.match(notifications[3].message, /declined/i)
})

test("GET /:id/memberships, /:id/join_requests, and /:id/join_requests/:request_id require leader/admin permission", async () => {
    const requests = [
        { id: 10, club_id: 1, user_id: 3, status: "pending" },
        { id: 20, club_id: 2, user_id: 3, status: "pending" }
    ]
    const app = express()
    app.use(express.json())
    app.use("/clubs", createClubsRouter({
        loadUser: async (req) => req._testUser,
        getMembershipsByClubId: async (clubId) => [{ club_id: clubId, user_id: 2, role: "leader" }],
        getClubJoinRequestsByClub: async (clubId) => requests.filter((r) => r.club_id === clubId),
        getClubJoinRequestByID: async (reqId) => requests.find((r) => r.id === reqId)
    }))

    const dispatch = makeDispatcher(app)

    // Unauthenticated -> 401
    assert.equal((await dispatch("GET", "/2/memberships", undefined, null)).status, 401)
    assert.equal((await dispatch("GET", "/2/join_requests", undefined, null)).status, 401)
    assert.equal((await dispatch("GET", "/2/join_requests/20", undefined, null)).status, 401)

    // Member of club 1 (not leader) and leader of club 2 requesting club 1 -> 403
    assert.equal((await dispatch("GET", "/1/memberships", undefined, mixedUser)).status, 403)
    assert.equal((await dispatch("GET", "/1/join_requests", undefined, mixedUser)).status, 403)
    assert.equal((await dispatch("GET", "/1/join_requests/10", undefined, mixedUser)).status, 403)

    // Leader of club 2 requesting join request belonging to club 1 -> 404
    assert.equal((await dispatch("GET", "/2/join_requests/10", undefined, mixedUser)).status, 404)

    // Leader of club 2 accessing club 2 -> 200
    assert.equal((await dispatch("GET", "/2/memberships", undefined, mixedUser)).status, 200)
    assert.equal((await dispatch("GET", "/2/join_requests", undefined, mixedUser)).status, 200)
    const okReq = await dispatch("GET", "/2/join_requests/20", undefined, mixedUser)
    assert.equal(okReq.status, 200)
    assert.equal(okReq.body.club_id, 2)

    // Admin accessing club 1 -> 200
    assert.equal((await dispatch("GET", "/1/memberships", undefined, adminUser)).status, 200)
    assert.equal((await dispatch("GET", "/1/join_requests", undefined, adminUser)).status, 200)
    assert.equal((await dispatch("GET", "/1/join_requests/10", undefined, adminUser)).status, 200)
})
