import { getAllUsers, getUserById, 
        createUser, updateUserInfo, 
        updateUserPassword, updateUserProfilePicture,
        deleteUser } from "../db/users.js"
import { getUserPreferenceByUserId, 
        createUserPreference, 
        updateUserPreference } from "../db/user_preferences.js"
import { getMembershipsByUserId } from "../db/club_memberships.js"
import { getClubJoinRequestsByUser } from "../db/club_join_requests.js"
import { getEventRegistrationsByUserId } from "../db/event_registrations.js"
import { createNotification, getNotificationsByUser, 
        readAllNotifications, readNotification, 
        deleteReadNotifications } from "../db/notifications.js"
import { saveImage } from "../db/save_image.js"
import { requireAbility, ABILITIES } from "../middleware/permissions.js"
import express from "express"

const router = express.Router()
router.use(requireAbility(ABILITIES.CLUB_MANAGE_ALL))
export default router;

//=============================================================================================================================\\
//                                                  User Information
//=============================================================================================================================\\

router.get("/", async (req, res, next) => {
    try {    
        const users = await getAllUsers()
        res.status(200).send(users)
    } catch (err) { next(err) }
})

router.get("/:id", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")
        const user = await getUserById(user_id)
        if (!user) return res.status(404).send("User not found")

        res.status(200).send(user)
    } catch (err) { next(err) }
})

router.post("/", async (req, res, next) => {
    try {
        const { username, first_name, last_name, email, password, site_role = "user" } = req.body
        if (!username || !first_name || !last_name || !email || !password) {
            return res.status(400).send("Username, first and last names, email, and password are required")
        }
        if (site_role !== "user" && site_role !== "admin") return res.status(400).send("Invalid site role")

        const user = await createUser(username, first_name, last_name, email, password, site_role)
        if (!user) return res.status(500).send("Could not create user")

        res.status(201).send("New user is created")
    } catch (err) { next(err) }
})

router.patch("/:id", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")
        
        const user = await getUserById(user_id)
        if (!user) return res.status(404).send("User not found")

        const updateFields = ["username", "first_name", "last_name", "email"]
        for (let key of updateFields) {
            if (req.body[key] !== undefined) {
                user[key] = req.body[key]
            }
        }

        if (!user.username || !user.first_name || !user.last_name || !user.email) {
            return res.status(400).send("Username, first and last names, and email are required")
        }
        
        await updateUserInfo(user_id, user.username, user.first_name, user.last_name, user.email)
        res.status(200).send("User information is changed")
    } catch (err) { next(err) }
})

router.patch("/:id/profile_picture", async (req, res, next) => {
    try{
        if(!req.files || Object.keys(req.files).length === 0){
            return res.status(400).send("No file was uploaded.");
        }

        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")
        
        const picturePath = await saveImage(req.files.uploadedFile, "users", "profile_picture")
        const result = await updateUserProfilePicture(user_id, picturePath)
        if (!result) return res.status(404).send("User not found")
        res.status(200).send(`Profile picture changed to ${picturePath}`)
    } catch(err) { next(err) }
})

router.patch("/:id/password", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")
        const password = req.body.password

        if (!password) return res.status(400).send("Password is required")
        const user = await updateUserPassword(user_id, password)
        if (!user) return res.status(404).send("User not found")

        res.status(200).send("Password changed")
    } catch (err) { next(err) }
})

router.delete("/:id", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")
        const user = await deleteUser(user_id)
        if (!user || user.length === 0) return res.status(404).send("User not found")

        res.status(200).send("User is deleted")
    } catch (err) { next(err) }
})


//=============================================================================================================================\\
//                                                  User Preferences
//=============================================================================================================================\\

router.get("/:id/preferences", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")
        const user_preference = await getUserPreferenceByUserId(user_id)
        if (!user_preference) return res.status(404).send("User preference not found.")

        res.status(200).send(user_preference)
    } catch (err) { next(err) }
})

router.post("/:id/preferences", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")
        const user_preference = await createUserPreference(user_id)
        if (!user_preference) return res.status(404).send("User preference not found")

        res.status(201).send("User Preference created!")
    } catch (err) { next(err) }
}) 

router.patch("/:id/preferences", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")

        const user_preference = await getUserPreferenceByUserId(user_id)
        if (!user_preference) return res.status(404).send("User preference not found")
        
        const updateFields = ["theme", "is_email_notifications", "is_event_reminders"]
        for (let key of updateFields) {
            if (req.body[key] !== undefined) {
                user_preference[key] = req.body[key]
            }
        }

        if (user_preference.is_email_notifications !== undefined && typeof(user_preference.is_email_notifications) == "string") {
            if (user_preference.is_email_notifications.toLowerCase() == "true") {
                user_preference.is_email_notifications = true
            } else {
                user_preference.is_email_notifications = false
            }
        }

        if (user_preference.is_event_reminders !== undefined && typeof(user_preference.is_event_reminders) == "string") {
            if (user_preference.is_event_reminders.toLowerCase() == "true") {
                user_preference.is_event_reminders = true
            } else {
                user_preference.is_event_reminders = false
            }
        }

        if (!user_preference.theme || user_preference.is_email_notifications === undefined || user_preference.is_event_reminders === undefined) {
            return res.status(400).send("Theme, email notifications, and event reminder preferences required")
        }

        if (!["light", "dark", "colorblind"].includes(user_preference.theme)) {
            return res.status(400).send("Invalid theme")
        }

        await updateUserPreference(user_id, user_preference.theme, user_preference.is_email_notifications, user_preference.is_event_reminders)
        res.status(200).send("User Preference changed!")
    } catch (err) { next(err) }
})


//=============================================================================================================================\\
//                                                  Club Join Requests
//=============================================================================================================================\\

router.get("/:id/join_requests", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")
        const join_request = await getClubJoinRequestsByUser(user_id)

        res.status(200).send(join_request)
    } catch (err) { next(err) }
})


//=============================================================================================================================\\
//                                                  Club Memberships
//=============================================================================================================================\\

router.get("/:id/club_memberships", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")
        const club_memberships = await getMembershipsByUserId(user_id)

        res.status(200).send(club_memberships)
    } catch (err) { next(err) }
})


//=============================================================================================================================\\
//                                                  Event Registrations
//=============================================================================================================================\\

router.get("/:id/event_registrations", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")
        const event_registrations = await getEventRegistrationsByUserId(user_id)

        res.status(200).send(event_registrations)
    } catch (err) { next(err) }
})


//=============================================================================================================================\\
//                                                  Notifications
//=============================================================================================================================\\

router.get("/:id/notifications", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")
        const notifications = await getNotificationsByUser(user_id)

        res.status(200).send(notifications)
    } catch (err) { next(err) }

})

router.post("/:id/notifications", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")

        const { title, message, type } = req.body
        if (!title || !message || !type) return res.status(400).send("Title, message, and type required")
        
        if (type !== "request update" && type !== "new request" && type !== "reminder") {
            return res.status(400).send("Invalid notification type")
        }

        const notification = await createNotification(user_id, title, message, type)
        if (!notification) return res.status(500).send("Could not create a notification")
        res.status(201).send("Notification created")
    } catch (err) { next(err) }
})

router.patch("/:id/notifications/:notification_id", async (req, res, next) => {
    try {
        const id = parseInt(req.params.notification_id)
        if (Number.isNaN(id)) return res.status(400).send("ID should be a number")
        const notification = await readNotification(id)
        if (!notification) return res.status(404).send("Notification not found")

        res.status(200).send("Notification read")
    } catch (err) { next(err) }
})

router.patch("/:id/notifications", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")
        await readAllNotifications(user_id)

        res.status(200).send("All notifications read")
    } catch (err) { next(err) }
})

router.delete("/:id/notifications", async (req, res, next) => {
    try {
        const user_id = parseInt(req.params.id)
        if (Number.isNaN(user_id)) return res.status(400).send("ID should be a number")
        await deleteReadNotifications(user_id)

        res.status(200).send("Read notifications deleted")
    } catch (err) { next(err) }
})


//=============================================================================================================================\\
//                                                  Error Handling
//=============================================================================================================================\\

router.use((err, req, res, next) => {
    console.error(err.stack)
    res.status(500).send("Something broke.")
})

