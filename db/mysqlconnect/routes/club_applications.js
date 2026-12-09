import express from "express"
import {
    clubNameTaken, pendingApplicationExists, categoryExists,
    findUserIdByEmail, createApplication, getPendingApplications,
    approveApplication, declineApplication, DEFAULT_CLUB_BANNER
} from "../db/club_applications.js"
import { getUserWithClubs } from "../db/users.js"
import { findImageType, saveImage, deleteImage } from "../db/save_image.js"
import { getCurrentUserId } from "../middleware/current_user.js"
import { ABILITIES, can, requireAbility } from "../middleware/permissions.js"

// The text lengths match the database columns (name 150, email 255).
// TEXT columns can hold more, but 2000 is plenty for a short answer.
const MAX_NAME = 150
const MAX_EMAIL = 255
const MAX_TEXT = 2000

/** Build the club applications router (accepts DB/auth dependencies for testing). */
export function createClubApplicationsRouter(deps = {}) {
    const db = {
        clubNameTaken,
        pendingApplicationExists,
        categoryExists,
        findUserIdByEmail,
        createApplication,
        getPendingApplications,
        approveApplication,
        declineApplication,
        DEFAULT_CLUB_BANNER,
        getUserWithClubs,
        findImageType,
        saveImage,
        deleteImage,
        getCurrentUserId,
        ...deps
    }

    const loadUser = deps.loadUser || (async (req) => {
        const userId = db.getCurrentUserId(req)
        return userId === null ? null : (await db.getUserWithClubs(userId)) ?? null
    })

    const router = express.Router()

    //=============================================================================================================================\\
    //                                                  New Club Application
    //=============================================================================================================================\\

    router.post("/", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })
            if (!can(user, ABILITIES.CLUB_CREATE)) {
                return res.status(403).send({ error: "You do not have permission to create a club." })
            }

            // The browser sends each new line as two characters, but counts it as one for maxlength.
            const read = (field) => {
                const value = req.body?.[field]
                return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : ""
            }

            const clubName = read("clubName")
            const categoryText = read("category")
            const vpEmail = read("vpEmail")
            const purpose = read("purpose")
            const activities = read("activities")
            const consent = read("consent") === "on"

            // The browser checks these too, but anyone can skip the browser.
            const errors = {}

            // Club name
            if (!clubName) {
                errors.clubName = "Enter a club name."
            } else if (clubName.length > MAX_NAME) {
                errors.clubName = `Use ${MAX_NAME} characters or fewer.`
            } else if (await db.clubNameTaken(clubName)) {
                errors.clubName = "A club with this name already exists."
            } else if (await db.pendingApplicationExists(clubName)) {
                errors.clubName = "Another application with this name is waiting for review."
            }

            // Category
            const categoryId = Number(categoryText)
            if (!categoryText) {
                errors.category = "Choose a category."
            } else if (!Number.isInteger(categoryId) || !(await db.categoryExists(categoryId))) {
                errors.category = "Choose a category from the list."
            }

            // Vice-president (optional)
            let vicePresidentId = null
            if (vpEmail) {
                if (vpEmail.length > MAX_EMAIL || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(vpEmail)) {
                    errors.vpEmail = "Enter a valid email address."
                } else {
                    vicePresidentId = await db.findUserIdByEmail(vpEmail)
                    if (vicePresidentId === null) {
                        errors.vpEmail = "No registered user has this email."
                    } else if (vicePresidentId === user.id) {
                        errors.vpEmail = "You are the president. Choose someone else."
                    }
                }
            }

            // Purpose and outcomes
            if (!purpose) {
                errors.purpose = "Describe the purpose of the club."
            } else if (purpose.length > MAX_TEXT) {
                errors.purpose = `Use ${MAX_TEXT} characters or fewer.`
            }

            if (!activities) {
                errors.activities = "Add at least one activity (one per line)."
            } else if (activities.length > MAX_TEXT) {
                errors.activities = `Use ${MAX_TEXT} characters or fewer.`
            }

            // Consent
            if (!consent) {
                errors.consent = "You must tick this box to apply."
            }

            // Logo: optional, but if there is one it must be a real PNG, JPG or WebP under 2 MB.
            // Two files sent under the same name arrive as a list, which has no size of its own.
            const upload = req.files?.logo
            const logo = upload && upload.size !== 0 ? upload : null
            if (logo) {
                if (logo.truncated) {
                    errors.logo = "The logo must be smaller than 2 MB."
                } else if (!logo.data || !db.findImageType(logo.data)) {
                    errors.logo = "The logo must be a PNG, JPG or WebP image."
                }
            }

            if (Object.keys(errors).length > 0) {
                return res.status(400).send({ errors })
            }

            const banner = logo ? await db.saveImage(logo, "clubs", "club") : db.DEFAULT_CLUB_BANNER

            try {
                await db.createApplication({
                    applicantId: user.id,
                    applicantName: `${user.first_name} ${user.last_name}`,
                    clubName,
                    categoryId,
                    banner,
                    vicePresidentId,
                    purpose,
                    activities
                })
            } catch (err) {
                // Nothing was saved in the database, so do not keep an uploaded image either.
                if (logo && banner) await db.deleteImage(banner)
                throw err
            }

            res.status(201).send({ message: "Application sent — you'll get a notification when it's reviewed." })
        } catch (err) {
            next(err)
        }
    })

    //=============================================================================================================================\\
    //                                                  Administrator Review
    //=============================================================================================================================\\

    router.get("/pending", requireAbility(ABILITIES.CLUB_APPROVE, undefined, loadUser), async (req, res, next) => {
        try {
            const pending = await db.getPendingApplications()
            res.status(200).send(pending)
        } catch (err) {
            next(err)
        }
    })

    router.post("/:id/approve", requireAbility(ABILITIES.CLUB_APPROVE, undefined, loadUser), async (req, res, next) => {
        try {
            const id = Number(req.params.id)
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).send({ error: "Invalid application ID." })
            }
            const result = await db.approveApplication(id, req.user.id)
            res.status(result.status).send(result)
        } catch (err) {
            next(err)
        }
    })

    router.post("/:id/decline", requireAbility(ABILITIES.CLUB_DISAPPROVE, undefined, loadUser), async (req, res, next) => {
        try {
            const id = Number(req.params.id)
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).send({ error: "Invalid application ID." })
            }
            const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : ""
            const result = await db.declineApplication(id, req.user.id, reason || null)
            res.status(result.status).send(result)
        } catch (err) {
            next(err)
        }
    })

    //=============================================================================================================================\\
    //                                                  Error Handling
    //=============================================================================================================================\\

    // JSON, because create-club.js and notifications.js read the answer as JSON.
    router.use((err, req, res, next) => {
        console.error(err.stack)
        res.status(500).send({ error: "Something went wrong on the server." })
    })

    return router
}

export default createClubApplicationsRouter()
