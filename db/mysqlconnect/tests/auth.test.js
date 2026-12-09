import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { Readable } from "node:stream"
import { fileURLToPath } from "node:url"
import express from "express"
import bcrypt from "bcrypt"

import {
    validateUniversityEmail,
    createSessionToken,
    verifySessionToken,
    getCurrentUserId,
    setSessionCookie,
    clearSessionCookie,
    resolveSessionSecret,
    SESSION_COOKIE_NAME
} from "../middleware/current_user.js"
import {
    ROLES,
    ABILITIES,
    resolveUserAuthContext,
    attachClubToStudent,
    can,
    requireAbility
} from "../middleware/permissions.js"
import { createAuthRouter } from "../routes/auth.js"
import { evaluatePasswordStrength, validatePassword } from "../utils/password.js"

const __dirname = path.dirname(fileURLToPath(import.meta.url))

test("validateUniversityEmail enforces @coventry.ac.uk contract", () => {
    assert.deepEqual(validateUniversityEmail("  Potter@Coventry.AC.UK "), {
        valid: true,
        email: "potter@coventry.ac.uk"
    })
    assert.equal(validateUniversityEmail("harry@gmail.com").valid, false)
    assert.equal(validateUniversityEmail("@coventry.ac.uk").valid, false)
    assert.equal(validateUniversityEmail("a@b@coventry.ac.uk").valid, false)
    assert.equal(validateUniversityEmail("").valid, false)
    assert.equal(validateUniversityEmail(null).valid, false)
})

test("session tokens verify, reject tampering/expiry, and parse from Cookie header", () => {
    const token = createSessionToken(2)
    assert.equal(verifySessionToken(token), 2)
    assert.equal(verifySessionToken(token + "x"), null)
    assert.equal(verifySessionToken(createSessionToken(2, -1000)), null)

    const fakeReq = { headers: { cookie: `other=1; ${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}` } }
    assert.equal(getCurrentUserId(fakeReq), 2)
    assert.equal(getCurrentUserId({ headers: {} }), null)
})

test("roles, club attachment, and abilities match specification", () => {
    const harry = resolveUserAuthContext({
        id: 2,
        first_name: "Harry",
        last_name: "Potter",
        site_role: "user",
        clubs: []
    })
    assert.equal(harry.role, ROLES.STUDENT)
    assert.equal(harry.displayName, "Harry")
    assert.equal(can(harry, ABILITIES.CLUB_CREATE), true)
    assert.equal(can(harry, ABILITIES.CLUB_JOIN), true)
    assert.equal(can(harry, ABILITIES.CLUB_LEAVE), true)
    assert.equal(can(harry, ABILITIES.CLUB_MANAGE, { clubId: 10 }), false)
    assert.equal(can(harry, ABILITIES.EVENT_CREATE, { clubId: 10 }), false)
    assert.equal(can(harry, ABILITIES.MEMBER_ACCEPT, { clubId: 10 }), false)
    assert.equal(can(harry, ABILITIES.MEMBER_DECLINE, { clubId: 10 }), false)
    assert.equal(can(harry, ABILITIES.MEMBER_KICK, { clubId: 10 }), false)
    assert.equal(can(harry, ABILITIES.CLUB_APPROVE), false)
    assert.equal(can(harry, ABILITIES.CLUB_DISAPPROVE), false)

    // Student creates club 10 -> club_id attached, becomes leader for club 10 only
    const harryLeader = attachClubToStudent(harry, 10)
    assert.equal(harryLeader.role, ROLES.CLUB_LEADER)
    assert.deepEqual(harryLeader.managedClubIds, [10])
    assert.equal(can(harryLeader, ABILITIES.CLUB_MANAGE, { clubId: 10 }), true)
    assert.equal(can(harryLeader, ABILITIES.EVENT_CREATE, { clubId: 10 }), true)
    assert.equal(can(harryLeader, ABILITIES.MEMBER_ACCEPT, { clubId: 10 }), true)
    assert.equal(can(harryLeader, ABILITIES.MEMBER_DECLINE, { clubId: 10 }), true)
    assert.equal(can(harryLeader, ABILITIES.MEMBER_KICK, { clubId: 10 }), true)
    assert.equal(can(harryLeader, ABILITIES.CLUB_MANAGE, { clubId: 99 }), false)
    assert.equal(can(harryLeader, ABILITIES.MEMBER_KICK, { clubId: 99 }), false)
    assert.equal(can(harryLeader, ABILITIES.CLUB_APPROVE), false)

    const tony = resolveUserAuthContext({
        id: 4,
        first_name: "Tony",
        last_name: "Stark",
        site_role: "admin",
        clubs: []
    })
    assert.equal(tony.role, ROLES.ADMINISTRATOR)
    assert.equal(tony.displayName, "Tony")
    assert.equal(can(tony, ABILITIES.CLUB_MANAGE_ALL), true)
    assert.equal(can(tony, ABILITIES.CLUB_MANAGE, { clubId: 99 }), true)
    assert.equal(can(tony, ABILITIES.CLUB_APPROVE), true)
    assert.equal(can(tony, ABILITIES.CLUB_DISAPPROVE), true)
})

test("requireAbility middleware enforces 401 and 403", async () => {
    const makeRes = () => {
        const res = { statusCode: 200, body: null }
        res.status = (code) => { res.statusCode = code; return res }
        res.send = (body) => { res.body = body; return res }
        return res
    }

    const mw = requireAbility(ABILITIES.CLUB_MANAGE, (req) => req.params.id, async (req) => req.mockUser)

    let nextCalled = false
    const res401 = makeRes()
    await mw({ params: { id: "10" }, mockUser: null }, res401, () => { nextCalled = true })
    assert.equal(res401.statusCode, 401)
    assert.equal(nextCalled, false)

    const res403 = makeRes()
    await mw({
        params: { id: "99" },
        mockUser: attachClubToStudent(resolveUserAuthContext({ id: 2, first_name: "Harry", site_role: "user", clubs: [] }), 10)
    }, res403, () => { nextCalled = true })
    assert.equal(res403.statusCode, 403)
    assert.equal(nextCalled, false)

    const resOk = makeRes()
    await mw({
        params: { id: "10" },
        mockUser: attachClubToStudent(resolveUserAuthContext({ id: 2, first_name: "Harry", site_role: "user", clubs: [] }), 10)
    }, resOk, () => { nextCalled = true })
    assert.equal(nextCalled, true)
})

test("auth router logs in Harry, Jayce, Tony, enforces @coventry.ac.uk, and logs out", async () => {
    const accounts = [
        {
            id: 2, username: "potter", first_name: "Harry", last_name: "Potter",
            site_role: "user", email: "potter@coventry.ac.uk",
            password_hash: await bcrypt.hash("potter123", 4), clubs: []
        },
        {
            id: 3, username: "talis", first_name: "Jayce", last_name: "Talis",
            site_role: "user", email: "talis@coventry.ac.uk",
            password_hash: await bcrypt.hash("talis123", 4), clubs: []
        },
        {
            id: 4, username: "stark", first_name: "Tony", last_name: "Stark",
            site_role: "admin", email: "stark@coventry.ac.uk",
            password_hash: await bcrypt.hash("stark123", 4), clubs: []
        }
    ]

    const app = express()
    app.use(express.json())
    app.use("/api/auth", createAuthRouter({
        getUserByEmail: async (email) => accounts.find((u) => u.email === email),
        getUserWithClubs: async (id) => {
            const u = accounts.find((a) => a.id === id)
            if (!u) return undefined
            const { password_hash, ...safe } = u
            return resolveUserAuthContext({ ...safe, name: `${u.first_name} ${u.last_name}` })
        }
    }))

    const dispatch = (method, urlPath, body) => new Promise((resolve, reject) => {
        const payload = body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body))
        const req = Readable.from(payload.length ? [payload] : [])
        req.method = method
        req.url = `/api/auth${urlPath}`
        req.socket = { remoteAddress: "127.0.0.1" }
        req.headers = body === undefined ? {} : {
            "content-type": "application/json",
            "content-length": String(payload.length)
        }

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

    const badDomain = await dispatch("POST", "/login", { email: "potter@gmail.com", password: "potter123" })
    assert.equal(badDomain.status, 400)

    const badPass = await dispatch("POST", "/login", { email: "potter@coventry.ac.uk", password: "wrong" })
    assert.equal(badPass.status, 401)

    for (const [email, password, expectedName, expectedRole] of [
        ["potter@coventry.ac.uk", "potter123", "Harry", "student"],
        ["talis@coventry.ac.uk", "talis123", "Jayce", "student"],
        ["stark@coventry.ac.uk", "stark123", "Tony", "administrator"]
    ]) {
        const res = await dispatch("POST", "/login", { email, password })
        assert.equal(res.status, 200)
        const cookie = res.headers["set-cookie"]
        assert.ok(cookie?.includes(`${SESSION_COOKIE_NAME}=`) && cookie.includes("HttpOnly"))
        assert.equal(res.body.displayName, expectedName)
        assert.equal(res.body.role, expectedRole)
        assert.equal("password_hash" in res.body, false)
    }

    const logoutRes = await dispatch("POST", "/logout")
    assert.equal(logoutRes.status, 200)
    assert.ok(logoutRes.headers["set-cookie"]?.includes("Max-Age=0"))
})

test("seed.sql contains Harry, Jayce, Tony with valid bcrypt hashes and no Aruzhan", async () => {
    const seedSql = fs.readFileSync(path.join(__dirname, "../../seed.sql"), "utf8")
    assert.equal(seedSql.includes("Aruzhan"), false)

    const expected = [
        ["potter@coventry.ac.uk", "potter123"],
        ["talis@coventry.ac.uk", "talis123"],
        ["stark@coventry.ac.uk", "stark123"]
    ]
    for (const [email, password] of expected) {
        const match = seedSql.match(new RegExp(`'${email.replace(".", "\\.")}',\\s*'([^']+)'`))
        assert.ok(match, `Missing seed entry for ${email}`)
        assert.equal(await bcrypt.compare(password, match[1]), true)
    }
})

test("evaluatePasswordStrength and validatePassword enforce Easy, Medium, and Reliable standards", () => {
    assert.equal(evaluatePasswordStrength("").level, "none")
    assert.equal(evaluatePasswordStrength("short").level, "easy")
    assert.equal(evaluatePasswordStrength("onlylowercase").level, "easy")
    assert.equal(validatePassword("onlylowercase").valid, false)

    const medium = evaluatePasswordStrength("abcd1234")
    assert.equal(medium.level, "medium")
    assert.equal(medium.label, "Medium")
    assert.equal(medium.valid, true)
    assert.equal(validatePassword("abcd1234").valid, true)

    const reliableAllClasses = evaluatePasswordStrength("Abcd123!")
    assert.equal(reliableAllClasses.level, "reliable")
    assert.equal(reliableAllClasses.label, "Reliable")
    assert.equal(reliableAllClasses.valid, true)

    const reliableLong = evaluatePasswordStrength("Abcdefgh1234")
    assert.equal(reliableLong.level, "reliable")
    assert.equal(reliableLong.valid, true)
})

function makeAuthTestApp({ accounts, codes = ["123456"] } = {}) {
    let codeIndex = 0
    const app = express()
    app.use(express.json())
    app.use("/api/auth", createAuthRouter({
        getUserByEmail: async (email) => accounts.find((u) => u.email.toLowerCase() === email.toLowerCase()),
        getUserByUsername: async (username) => accounts.find((u) => u.username.toLowerCase() === username.toLowerCase()),
        getUserWithClubs: async (id) => {
            const u = accounts.find((a) => a.id === id)
            if (!u) return undefined
            const { password_hash, ...safe } = u
            return resolveUserAuthContext({ ...safe, name: `${u.first_name} ${u.last_name}`, clubs: u.clubs || [] })
        },
        createUser: async (username, first_name, last_name, email, password, site_role) => {
            const id = accounts.reduce((max, u) => Math.max(max, u.id), 0) + 1
            const password_hash = await bcrypt.hash(password, 4)
            accounts.push({ id, username, first_name, last_name, email, password_hash, site_role, clubs: [] })
            return id
        },
        updateUserPassword: async (id, newPassword) => {
            const u = accounts.find((a) => a.id === id)
            if (!u) return 0
            u.password_hash = await bcrypt.hash(newPassword, 4)
            return 1
        },
        generateCode: () => codes[Math.min(codeIndex++, codes.length - 1)]
    }))

    const dispatch = (method, urlPath, body) => new Promise((resolve, reject) => {
        const payload = body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body))
        const req = Readable.from(payload.length ? [payload] : [])
        req.method = method
        req.url = `/api/auth${urlPath}`
        req.socket = { remoteAddress: "127.0.0.1" }
        req.headers = body === undefined ? {} : {
            "content-type": "application/json",
            "content-length": String(payload.length)
        }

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

    return { dispatch }
}

test("registration validates @coventry.ac.uk, password strength, duplicates, simulated code, and creates student session", async () => {
    const accounts = [
        {
            id: 2, username: "potter", first_name: "Harry", last_name: "Potter",
            site_role: "user", email: "potter@coventry.ac.uk",
            password_hash: await bcrypt.hash("potter123", 4), clubs: []
        }
    ]
    const { dispatch } = makeAuthTestApp({ accounts, codes: ["654321", "111222"] })

    // Reject non-coventry email
    const badEmail = await dispatch("POST", "/register/request-code", {
        first_name: "Hermione", last_name: "Granger", username: "granger",
        email: "granger@gmail.com", password: "Strong123!"
    })
    assert.equal(badEmail.status, 400)

    // Reject Easy password
    const easyPw = await dispatch("POST", "/register/request-code", {
        first_name: "Hermione", last_name: "Granger", username: "granger",
        email: "granger@coventry.ac.uk", password: "weak"
    })
    assert.equal(easyPw.status, 400)

    // Reject duplicate email or username
    const dupEmail = await dispatch("POST", "/register/request-code", {
        first_name: "Hermione", last_name: "Granger", username: "granger",
        email: "potter@coventry.ac.uk", password: "Strong123!"
    })
    assert.equal(dupEmail.status, 409)

    const dupUsername = await dispatch("POST", "/register/request-code", {
        first_name: "Hermione", last_name: "Granger", username: "potter",
        email: "granger@coventry.ac.uk", password: "Strong123!"
    })
    assert.equal(dupUsername.status, 409)

    // Valid request returns demoCode for simulated email verification
    const reqRes = await dispatch("POST", "/register/request-code", {
        first_name: "Hermione", last_name: "Granger", username: "granger",
        email: "Granger@Coventry.ac.uk", password: "Strong123!"
    })
    assert.equal(reqRes.status, 200)
    assert.equal(reqRes.body.email, "granger@coventry.ac.uk")
    assert.equal(reqRes.body.demoCode, "654321")

    // Wrong code fails 400, 5 wrong attempts lock with 429
    for (let i = 0; i < 4; i += 1) {
        const wrong = await dispatch("POST", "/register/verify", { email: "granger@coventry.ac.uk", code: "000000" })
        assert.equal(wrong.status, 400)
    }
    const locked = await dispatch("POST", "/register/verify", { email: "granger@coventry.ac.uk", code: "000000" })
    assert.equal(locked.status, 429)

    // Request fresh code and verify successfully
    const reqRes2 = await dispatch("POST", "/register/request-code", {
        first_name: "Hermione", last_name: "Granger", username: "granger",
        email: "granger@coventry.ac.uk", password: "Strong123!"
    })
    assert.equal(reqRes2.status, 200)
    assert.equal(reqRes2.body.demoCode, "111222")

    const verifyRes = await dispatch("POST", "/register/verify", {
        email: "granger@coventry.ac.uk",
        code: "111222"
    })
    assert.equal(verifyRes.status, 201)
    assert.ok(verifyRes.headers["set-cookie"]?.includes(`${SESSION_COOKIE_NAME}=`))
    assert.equal(verifyRes.body.displayName, "Hermione")
    assert.equal(verifyRes.body.role, "student")
    assert.equal(verifyRes.body.username, "granger")
    assert.equal("password_hash" in verifyRes.body, false)

    // New user can log in
    const loginRes = await dispatch("POST", "/login", {
        email: "granger@coventry.ac.uk",
        password: "Strong123!"
    })
    assert.equal(loginRes.status, 200)
})

test("forgot password sends simulated code, rejects bad codes/easy passwords, and resets password", async () => {
    const accounts = [
        {
            id: 2, username: "potter", first_name: "Harry", last_name: "Potter",
            site_role: "user", email: "potter@coventry.ac.uk",
            password_hash: await bcrypt.hash("potter123", 4), clubs: []
        }
    ]
    const { dispatch } = makeAuthTestApp({ accounts, codes: ["778899"] })

    // Unknown user returns 404, non-coventry returns 400
    assert.equal((await dispatch("POST", "/forgot-password/request-code", { email: "potter@gmail.com" })).status, 400)
    assert.equal((await dispatch("POST", "/forgot-password/request-code", { email: "missing@coventry.ac.uk" })).status, 404)

    const reqRes = await dispatch("POST", "/forgot-password/request-code", { email: "potter@coventry.ac.uk" })
    assert.equal(reqRes.status, 200)
    assert.equal("demoCode" in reqRes.body, false)
    assert.match(reqRes.body.message, /code sent to your email/i)

    // Reject Easy password
    const easyReset = await dispatch("POST", "/forgot-password/reset", {
        email: "potter@coventry.ac.uk",
        code: "778899",
        newPassword: "weak"
    })
    assert.equal(easyReset.status, 400)

    // Reject wrong code
    const badCode = await dispatch("POST", "/forgot-password/reset", {
        email: "potter@coventry.ac.uk",
        code: "000000",
        newPassword: "NewStrong1!"
    })
    assert.equal(badCode.status, 400)

    // Valid reset updates password hash
    const okReset = await dispatch("POST", "/forgot-password/reset", {
        email: "potter@coventry.ac.uk",
        code: "778899",
        newPassword: "NewStrong1!"
    })
    assert.equal(okReset.status, 200)

    // Old password fails, new password succeeds
    assert.equal((await dispatch("POST", "/login", { email: "potter@coventry.ac.uk", password: "potter123" })).status, 401)
    assert.equal((await dispatch("POST", "/login", { email: "potter@coventry.ac.uk", password: "NewStrong1!" })).status, 200)
})

test("resolveSessionSecret requires >= 32-char secret in production and warns on dev fallback", () => {
    assert.throws(() => resolveSessionSecret({ NODE_ENV: "production" }), /SESSION_SECRET/)
    assert.throws(() => resolveSessionSecret({ NODE_ENV: "production", SESSION_SECRET: "a".repeat(31) }), /SESSION_SECRET/)

    const prodSecret = "s".repeat(32)
    assert.equal(resolveSessionSecret({ NODE_ENV: "production", SESSION_SECRET: prodSecret }), prodSecret)

    const warnings = []
    const originalWarn = console.warn
    console.warn = (msg) => warnings.push(msg)
    try {
        const devFallback = resolveSessionSecret({ NODE_ENV: "development" })
        assert.equal(typeof devFallback, "string")
        assert.ok(devFallback.length >= 32)
        assert.equal(warnings.length, 1)
        assert.match(warnings[0], /SESSION_SECRET/)
    } finally {
        console.warn = originalWarn
    }
})

test("POST /api/auth/login rate limits after 10 requests per 15 minutes per IP", async () => {
    const accounts = [
        {
            id: 2, username: "potter", first_name: "Harry", last_name: "Potter",
            site_role: "user", email: "potter@coventry.ac.uk",
            password_hash: await bcrypt.hash("potter123", 4), clubs: []
        }
    ]
    const { dispatch } = makeAuthTestApp({ accounts })

    for (let i = 0; i < 10; i += 1) {
        const res = await dispatch("POST", "/login", { email: "potter@coventry.ac.uk", password: "wrong" })
        assert.equal(res.status, 401)
    }

    const blocked = await dispatch("POST", "/login", { email: "potter@coventry.ac.uk", password: "potter123" })
    assert.equal(blocked.status, 429)
    assert.match(blocked.body.error, /too many login attempts/i)
})

test("setSessionCookie and clearSessionCookie add Secure attribute only in production", () => {
    const originalEnv = process.env.NODE_ENV
    const captureCookie = (fn) => {
        let cookieHeader = ""
        const res = { setHeader(name, value) { if (name.toLowerCase() === "set-cookie") cookieHeader = value } }
        fn(res)
        return cookieHeader
    }

    try {
        process.env.NODE_ENV = "development"
        const devSet = captureCookie((res) => setSessionCookie(res, 2))
        const devClear = captureCookie((res) => clearSessionCookie(res))
        assert.ok(devSet.includes("HttpOnly") && devSet.includes("SameSite=Lax"))
        assert.equal(devSet.includes("; Secure"), false)
        assert.equal(devClear.includes("; Secure"), false)

        process.env.NODE_ENV = "production"
        const prodSet = captureCookie((res) => setSessionCookie(res, 2))
        const prodClear = captureCookie((res) => clearSessionCookie(res))
        assert.ok(prodSet.includes("HttpOnly") && prodSet.includes("SameSite=Lax") && prodSet.includes("; Secure"))
        assert.ok(prodClear.includes("HttpOnly") && prodClear.includes("SameSite=Lax") && prodClear.includes("; Secure"))
    } finally {
        if (originalEnv === undefined) delete process.env.NODE_ENV
        else process.env.NODE_ENV = originalEnv
    }
})
