import crypto from "node:crypto"

export const ALLOWED_EMAIL_DOMAIN = "@coventry.ac.uk"
export const SESSION_COOKIE_NAME = "coventry_session"
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const MIN_SESSION_SECRET_LENGTH = 32

/** Resolve the session signing secret, requiring >= 32 chars in production. */
export function resolveSessionSecret(env = process.env) {
    if (env.NODE_ENV === "production") {
        if (typeof env.SESSION_SECRET !== "string" || env.SESSION_SECRET.length < MIN_SESSION_SECRET_LENGTH) {
            throw new Error("SESSION_SECRET must be set and at least 32 characters long in production.")
        }
        return env.SESSION_SECRET
    }

    if (typeof env.SESSION_SECRET === "string" && env.SESSION_SECRET.length > 0) {
        return env.SESSION_SECRET
    }

    console.warn("[auth] Warning: SESSION_SECRET is not set. Using a temporary development fallback secret.")
    return crypto.randomBytes(32).toString("hex")
}

const SESSION_SECRET = resolveSessionSecret()

/** Verify that an email belongs to the @coventry.ac.uk domain and normalize it. */
export function validateUniversityEmail(email) {
    if (typeof email !== "string") {
        return { valid: false, error: "Please use your @coventry.ac.uk university email." }
    }
    const normalized = email.trim().toLowerCase()
    if (!/^[^\s@]+@coventry\.ac\.uk$/.test(normalized)) {
        return { valid: false, error: "Please use your @coventry.ac.uk university email." }
    }
    return { valid: true, email: normalized }
}

/** Sign an expiring session token for userId using HMAC-SHA256. */
export function createSessionToken(userId, ttlMs = SESSION_TTL_MS) {
    const payload = `${userId}.${Date.now() + ttlMs}`
    const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("hex")
    return `${payload}.${sig}`
}

/** Verify a session token signature and expiration; return userId or null. */
export function verifySessionToken(token) {
    if (typeof token !== "string") return null
    const parts = token.split(".")
    if (parts.length !== 3) return null

    const [userIdStr, expStr, sig] = parts
    const userId = Number(userIdStr)
    const exp = Number(expStr)
    if (!Number.isInteger(userId) || userId <= 0 || !Number.isFinite(exp) || exp <= Date.now()) {
        return null
    }

    const expected = crypto
        .createHmac("sha256", SESSION_SECRET)
        .update(`${userIdStr}.${expStr}`)
        .digest("hex")

    const sigBuf = Buffer.from(sig, "utf8")
    const expectedBuf = Buffer.from(expected, "utf8")
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        return null
    }
    return userId
}

function parseCookies(header) {
    if (typeof header !== "string" || !header) return {}
    const cookies = {}
    for (const pair of header.split(";")) {
        const idx = pair.indexOf("=")
        if (idx === -1) continue
        cookies[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim())
    }
    return cookies
}

/** Return the authenticated user ID from the request session cookie, or null. */
export function getCurrentUserId(req) {
    const cookies = parseCookies(req?.headers?.cookie)
    return verifySessionToken(cookies[SESSION_COOKIE_NAME])
}

/** Attach an HttpOnly session cookie for userId on the HTTP response. */
export function setSessionCookie(res, userId) {
    const token = createSessionToken(userId)
    const maxAge = Math.floor(SESSION_TTL_MS / 1000)
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : ""
    res.setHeader(
        "Set-Cookie",
        `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax${secure}; Path=/; Max-Age=${maxAge}`
    )
}

/** Clear the session cookie on logout. */
export function clearSessionCookie(res) {
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : ""
    res.setHeader(
        "Set-Cookie",
        `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax${secure}; Path=/; Max-Age=0`
    )
}
