import crypto from "node:crypto"
import express from "express"
import bcrypt from "bcrypt"
import rateLimit from "express-rate-limit"
import {
    getUserByEmail as defaultGetUserByEmail,
    getUserByUsername as defaultGetUserByUsername,
    getUserWithClubs as defaultGetUserWithClubs,
    createUser as defaultCreateUser,
    updateUserPassword as defaultUpdateUserPassword
} from "../db/users.js"
import { validateUniversityEmail, setSessionCookie, clearSessionCookie } from "../middleware/current_user.js"
import { validatePassword, validateUsername } from "../utils/password.js"

const CODE_TTL_MS = 10 * 60 * 1000
const MAX_CODE_ATTEMPTS = 5

function codesEqual(expected, received) {
    if (typeof expected !== "string" || typeof received !== "string") return false
    const expectedBuf = Buffer.from(expected, "utf8")
    const receivedBuf = Buffer.from(received, "utf8")
    if (expectedBuf.length !== receivedBuf.length) return false
    return crypto.timingSafeEqual(expectedBuf, receivedBuf)
}

function validatePersonName(value, label) {
    if (typeof value !== "string") {
        return { valid: false, value: "", error: `Please enter your ${label}.` }
    }
    const trimmed = value.trim()
    if (trimmed.length === 0) {
        return { valid: false, value: "", error: `Please enter your ${label}.` }
    }
    if (trimmed.length > 100) {
        return { valid: false, value: "", error: `${label} must be 100 characters or fewer.` }
    }
    return { valid: true, value: trimmed }
}

/** Build the authentication router (accepts DB dependencies for testing). */
export function createAuthRouter({
    getUserByEmail = defaultGetUserByEmail,
    getUserByUsername = defaultGetUserByUsername,
    getUserWithClubs = defaultGetUserWithClubs,
    createUser = defaultCreateUser,
    updateUserPassword = defaultUpdateUserPassword,
    generateCode = () => String(crypto.randomInt(100000, 1000000)),
    now = () => Date.now()
} = {}) {
    const router = express.Router()
    const pendingRegistrations = new Map()
    const pendingResets = new Map()

    const loginRateLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 10,
        standardHeaders: true,
        legacyHeaders: false,
        keyGenerator: (req) => (req.socket ? req.ip : undefined) || req.socket?.remoteAddress || "unknown",
        validate: false,
        handler: (req, res) => {
            res.status(429).send({ error: "Too many login attempts. Please try again in 15 minutes." })
        }
    })

    function pruneExpired(store) {
        const currentTime = now()
        for (const [key, entry] of store.entries()) {
            if (entry.expiresAt <= currentTime) {
                store.delete(key)
            }
        }
    }

    router.post("/login", loginRateLimiter, async (req, res, next) => {
        try {
            const emailCheck = validateUniversityEmail(req.body?.email)
            if (!emailCheck.valid) {
                return res.status(400).send({ error: emailCheck.error })
            }

            const password = req.body?.password
            if (typeof password !== "string" || password.length === 0) {
                return res.status(400).send({ error: "Please enter your email and password." })
            }

            const user = await getUserByEmail(emailCheck.email)
            if (!user || !(await bcrypt.compare(password, user.password_hash))) {
                return res.status(401).send({ error: "Invalid email or password." })
            }

            const fullUser = await getUserWithClubs(user.id)
            if (!fullUser) return res.status(401).send({ error: "Invalid email or password." })
            setSessionCookie(res, user.id)
            res.status(200).send(fullUser)
        } catch (err) {
            next(err)
        }
    })

    router.post("/register/request-code", async (req, res, next) => {
        try {
            const firstNameCheck = validatePersonName(req.body?.first_name, "first name")
            if (!firstNameCheck.valid) {
                return res.status(400).send({ error: firstNameCheck.error })
            }

            const lastNameCheck = validatePersonName(req.body?.last_name, "last name")
            if (!lastNameCheck.valid) {
                return res.status(400).send({ error: lastNameCheck.error })
            }

            const usernameCheck = validateUsername(req.body?.username)
            if (!usernameCheck.valid) {
                return res.status(400).send({ error: usernameCheck.error })
            }

            const emailCheck = validateUniversityEmail(req.body?.email)
            if (!emailCheck.valid) {
                return res.status(400).send({ error: emailCheck.error })
            }

            const passwordCheck = validatePassword(req.body?.password)
            if (!passwordCheck.valid) {
                return res.status(400).send({ error: passwordCheck.error })
            }

            if (await getUserByEmail(emailCheck.email)) {
                return res.status(409).send({ error: "An account with this university email already exists." })
            }

            if (await getUserByUsername(usernameCheck.username)) {
                return res.status(409).send({ error: "This nickname is already taken." })
            }

            const code = generateCode()
            pruneExpired(pendingRegistrations)
            pendingRegistrations.set(emailCheck.email, {
                code,
                expiresAt: now() + CODE_TTL_MS,
                attempts: 0,
                first_name: firstNameCheck.value,
                last_name: lastNameCheck.value,
                username: usernameCheck.username,
                email: emailCheck.email,
                password: req.body.password
            })

            if (process.env.NODE_ENV !== "production") {
                console.log(`[auth] Registration verification code for ${emailCheck.email}: ${code}`)
            }

            res.status(200).send({
                email: emailCheck.email,
                demoCode: code,
                expiresInSeconds: Math.floor(CODE_TTL_MS / 1000),
                message: "Verification code sent to your email."
            })
        } catch (err) {
            next(err)
        }
    })

    router.post("/register/verify", async (req, res, next) => {
        try {
            const emailCheck = validateUniversityEmail(req.body?.email)
            if (!emailCheck.valid) {
                return res.status(400).send({ error: emailCheck.error })
            }

            const code = String(req.body?.code ?? "").trim()
            if (!code) {
                return res.status(400).send({ error: "Please enter the verification code." })
            }

            const pending = pendingRegistrations.get(emailCheck.email)
            if (!pending || pending.expiresAt <= now()) {
                if (pending) pendingRegistrations.delete(emailCheck.email)
                return res.status(400).send({ error: "Verification code expired or not found. Please request a new code." })
            }

            if (!codesEqual(pending.code, code)) {
                pending.attempts += 1
                if (pending.attempts >= MAX_CODE_ATTEMPTS) {
                    pendingRegistrations.delete(emailCheck.email)
                    return res.status(429).send({ error: "Too many incorrect attempts. Please request a new code." })
                }
                return res.status(400).send({ error: "Incorrect verification code. Please try again." })
            }

            if (await getUserByEmail(emailCheck.email)) {
                pendingRegistrations.delete(emailCheck.email)
                return res.status(409).send({ error: "An account with this university email already exists." })
            }

            if (await getUserByUsername(pending.username)) {
                pendingRegistrations.delete(emailCheck.email)
                return res.status(409).send({ error: "This nickname is already taken." })
            }

            let newUserId
            try {
                newUserId = await createUser(
                    pending.username,
                    pending.first_name,
                    pending.last_name,
                    pending.email,
                    pending.password,
                    "user"
                )
            } catch (err) {
                if (err?.code === "ER_DUP_ENTRY") {
                    return res.status(409).send({ error: "This email or nickname is already registered." })
                }
                throw err
            }

            pendingRegistrations.delete(emailCheck.email)
            setSessionCookie(res, newUserId)

            const fullUser = await getUserWithClubs(newUserId)
            if (!fullUser) return res.status(404).send({ error: "User not found." })
            res.status(201).send(fullUser)
        } catch (err) {
            next(err)
        }
    })

    router.post("/forgot-password/request-code", async (req, res, next) => {
        try {
            const emailCheck = validateUniversityEmail(req.body?.email)
            if (!emailCheck.valid) {
                return res.status(400).send({ error: emailCheck.error })
            }

            const user = await getUserByEmail(emailCheck.email)
            if (!user) {
                return res.status(404).send({ error: "No account found with this university email." })
            }

            const code = generateCode()
            pruneExpired(pendingResets)
            pendingResets.set(emailCheck.email, {
                code,
                expiresAt: now() + CODE_TTL_MS,
                attempts: 0,
                userId: user.id,
                email: emailCheck.email
            })

            if (process.env.NODE_ENV !== "production") {
                console.log(`[auth] Password reset code for ${emailCheck.email}: ${code}`)
            }

            res.status(200).send({
                email: emailCheck.email,
                expiresInSeconds: Math.floor(CODE_TTL_MS / 1000),
                message: "Code sent to your email."
            })
        } catch (err) {
            next(err)
        }
    })

    router.post("/forgot-password/reset", async (req, res, next) => {
        try {
            const emailCheck = validateUniversityEmail(req.body?.email)
            if (!emailCheck.valid) {
                return res.status(400).send({ error: emailCheck.error })
            }

            const code = String(req.body?.code ?? "").trim()
            if (!code) {
                return res.status(400).send({ error: "Please enter the verification code." })
            }

            const passwordCheck = validatePassword(req.body?.newPassword)
            if (!passwordCheck.valid) {
                return res.status(400).send({ error: passwordCheck.error })
            }

            const pending = pendingResets.get(emailCheck.email)
            if (!pending || pending.expiresAt <= now()) {
                if (pending) pendingResets.delete(emailCheck.email)
                return res.status(400).send({ error: "Reset code expired or not found. Please request a new code." })
            }

            if (!codesEqual(pending.code, code)) {
                pending.attempts += 1
                if (pending.attempts >= MAX_CODE_ATTEMPTS) {
                    pendingResets.delete(emailCheck.email)
                    return res.status(429).send({ error: "Too many incorrect attempts. Please request a new code." })
                }
                return res.status(400).send({ error: "Incorrect reset code. Please try again." })
            }

            const user = await getUserByEmail(emailCheck.email)
            if (!user) {
                pendingResets.delete(emailCheck.email)
                return res.status(404).send({ error: "User not found." })
            }

            await updateUserPassword(user.id, req.body.newPassword)
            pendingResets.delete(emailCheck.email)

            res.status(200).send({ message: "Password reset successfully. You can now log in." })
        } catch (err) {
            next(err)
        }
    })

    router.post("/logout", (req, res) => {
        clearSessionCookie(res)
        res.status(200).send({ message: "Signed out." })
    })

    router.use((err, req, res, next) => {
        console.error(err.stack)
        res.status(500).send({ error: "Something went wrong on the server." })
    })

    return router
}

export default createAuthRouter()
