import express from "express"
import bcrypt from "bcrypt"
import rateLimit from "express-rate-limit"
import {
    getUserById,
    getUserAuthById,
    getUserWithClubs,
    updateUserProfilePicture,
    updateUserPassword
} from "../db/users.js"
import { getUserCalendarEvents } from "../db/events.js"
import {
    getNotificationsByUser,
    getUnreadNotificationCount,
    readAllNotifications
} from "../db/notifications.js"
import { findImageType, saveImage, deleteImage } from "../db/save_image.js"
import { getCurrentUserId } from "../middleware/current_user.js"
import { validatePassword } from "../utils/password.js"
import { getUserPreferenceByUserId, saveAppearance } from "../db/user_preferences.js"

/** Build the /api/me router (accepts DB/auth dependencies for testing). */
export function createMeRouter(deps = {}) {
    const db = {
        getUserById,
        getUserAuthById,
        getUserWithClubs,
        updateUserProfilePicture,
        updateUserPassword,
        getUserCalendarEvents,
        getNotificationsByUser,
        getUnreadNotificationCount,
        readAllNotifications,
        getUserPreferenceByUserId,
        saveAppearance,
        findImageType,
        saveImage,
        deleteImage,
        getCurrentUserId,
        ...deps
    }

    const router = express.Router()

    const passwordRateLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 10,
        standardHeaders: true,
        legacyHeaders: false,
        keyGenerator: (req) => (req.socket ? req.ip : undefined) || req.socket?.remoteAddress || "unknown",
        validate: false,
        handler: (req, res) => {
            res.status(429).send({ error: "Too many password change attempts. Please try again in 15 minutes." })
        }
    })

    router.get("/", async (req, res, next) => {
        try {
            const user_id = db.getCurrentUserId(req)
            if (user_id === null) return res.status(401).send({ error: "Please log in first." })
            const user = await db.getUserWithClubs(user_id)
            if (!user) return res.status(404).send({ error: "User not found" })
            res.send(user)
        } catch (err) {
            next(err)
        }
    })

    router.patch("/profile-picture", async (req, res, next) => {
        try {
            const user_id = db.getCurrentUserId(req)
            if (user_id === null) return res.status(401).send({ error: "Please log in first." })

            const upload = req.files?.profile_picture || req.files?.uploadedFile
            if (!upload || Array.isArray(upload) || upload.size === 0) {
                return res.status(400).send({ error: "Choose a PNG, JPG or WebP image to upload." })
            }
            if (upload.truncated) {
                return res.status(400).send({ error: "The profile picture must be smaller than 2 MB." })
            }
            if (!upload.data || !db.findImageType(upload.data)) {
                return res.status(400).send({ error: "The profile picture must be a PNG, JPG or WebP image." })
            }

            const existing = await db.getUserById(user_id)
            if (!existing) return res.status(404).send({ error: "User not found" })

            const newPath = await db.saveImage(upload, "team", "profile")
            try {
                await db.updateUserProfilePicture(user_id, newPath)
            } catch (err) {
                await db.deleteImage(newPath).catch(() => {})
                throw err
            }

            if (existing.profile_picture && existing.profile_picture.startsWith("/images/team/profile_")) {
                await db.deleteImage(existing.profile_picture).catch(() => {})
            }

            res.status(200).send({
                profile_picture: newPath,
                message: "Profile picture updated."
            })
        } catch (err) {
            next(err)
        }
    })

    router.delete("/profile-picture", async (req, res, next) => {
        try {
            const user_id = db.getCurrentUserId(req)
            if (user_id === null) return res.status(401).send({ error: "Please log in first." })

            const existing = await db.getUserById(user_id)
            if (!existing) return res.status(404).send({ error: "User not found" })

            await db.updateUserProfilePicture(user_id, null)

            if (existing.profile_picture && existing.profile_picture.startsWith("/images/team/profile_")) {
                await db.deleteImage(existing.profile_picture).catch(() => {})
            }

            res.status(200).send({
                profile_picture: null,
                message: "Profile picture removed."
            })
        } catch (err) {
            next(err)
        }
    })

    router.patch("/password", passwordRateLimiter, async (req, res, next) => {
        try {
            const user_id = db.getCurrentUserId(req)
            if (user_id === null) return res.status(401).send({ error: "Please log in first." })

            const currentPassword = req.body?.currentPassword
            const newPassword = req.body?.newPassword

            if (typeof currentPassword !== "string" || currentPassword.length === 0) {
                return res.status(400).send({ error: "Please enter your current password." })
            }

            const pwCheck = validatePassword(newPassword)
            if (!pwCheck.valid) {
                return res.status(400).send({ error: pwCheck.error })
            }

            if (currentPassword === newPassword) {
                return res.status(400).send({ error: "New password must be different from your current password." })
            }

            const user = await db.getUserAuthById(user_id)
            if (!user) return res.status(404).send({ error: "User not found" })

            const matches = await bcrypt.compare(currentPassword, user.password_hash)
            if (!matches) {
                return res.status(401).send({ error: "Current password is incorrect." })
            }

            await db.updateUserPassword(user_id, newPassword)
            res.status(200).send({ message: "Password updated successfully." })
        } catch (err) {
            next(err)
        }
    })

    router.get("/events", async (req, res, next) => {
        try {
            const user_id = db.getCurrentUserId(req)
            if (user_id === null) return res.status(401).send({ error: "Please log in first." })
            const events = await db.getUserCalendarEvents(user_id)
            res.status(200).send(events)
        } catch (err) {
            next(err)
        }
    })

    router.get("/notifications", async (req, res, next) => {
        try {
            const user_id = db.getCurrentUserId(req)
            if (user_id === null) return res.status(401).send({ error: "Please log in first." })
            const notifications = await db.getNotificationsByUser(user_id)
            res.send(notifications)
        } catch (err) {
            next(err)
        }
    })

    router.get("/notifications/unread-count", async (req, res, next) => {
        try {
            const user_id = db.getCurrentUserId(req)
            if (user_id === null) return res.status(401).send({ error: "Please log in first." })
            const count = await db.getUnreadNotificationCount(user_id)
            res.send({ count })
        } catch (err) {
            next(err)
        }
    })

    router.post("/notifications/read", async (req, res, next) => {
        try {
            const user_id = db.getCurrentUserId(req)
            if (user_id === null) return res.status(401).send({ error: "Please log in first." })
            await db.readAllNotifications(user_id)
            res.send({ success: true })
        } catch (err) {
            next(err)
        }
    })

    router.get("/preferences", async (req, res, next) => {
        try {
            const user_id = db.getCurrentUserId(req)
            if (user_id === null) return res.status(401).send({ error: "Please log in first." })
            const pref = await db.getUserPreferenceByUserId(user_id)
            if (!pref) return res.send({})
            res.send({ mode: pref.theme, vision: pref.vision })
        } catch (err) { next(err) }
    })

    router.put("/preferences", async (req, res, next) => {
        try {
            const user_id = db.getCurrentUserId(req)
            if (user_id === null) return res.status(401).send({ error: "Please log in first." })
            const { mode, vision } = req.body || {}
            const okMode = ["light", "dark", "colorblind"].includes(mode)
            const okVision = ["normal", "deuteranopia", "protanopia", "tritanopia"].includes(vision)
            if (!okMode || !okVision) {
                return res.status(400).send({ error: "Invalid appearance settings." })
            }
            await db.saveAppearance(user_id, mode, vision)
            res.send({ mode, vision })
        } catch (err) { next(err) }
    })

    router.use((err, req, res, next) => {
        console.error(err.stack)
        res.status(err.status || 500).send({
            error: err.status ? err.message : "Something went wrong on the server."
        })
    })

    return router
}

export default createMeRouter()
