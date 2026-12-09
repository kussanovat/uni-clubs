import { getAllClubs, getClubById, getClubByName,
        clubNameTakenByOther, createClub,
        updateClubInfo, deleteClub } from "../db/clubs.js"
import { createMembership, updateMembershipRole,
        deleteMembership, getMembershipsByClubId,
        getClubMembersWithUsers, addClubMember } from "../db/club_memberships.js"
import { createClubJoinRequest, updateClubJoinRequest,
        getClubJoinRequestsByClub, getClubJoinRequestByID,
        deleteRejectedClubJoinRequests, upsertPendingJoinRequest,
        getJoinRequestByClubAndUser, getPendingJoinRequestsForLeader,
        reviewJoinRequest } from "../db/club_join_requests.js"
import { getAnnouncementByClubId } from "../db/announcements.js"
import { getEventsByClubId } from "../db/events.js"
import { getUserById, getUserWithClubs, updateUserProfilePicture } from "../db/users.js"
import { createNotification } from "../db/notifications.js"
import { findImageType, saveImage, deleteImage } from "../db/save_image.js"
import { getCurrentUserId } from "../middleware/current_user.js"
import { ABILITIES, ROLES, can, requireAbility } from "../middleware/permissions.js"
import express from "express"

const MAX_NAME = 150
const MAX_DESCRIPTION = 2000

function parseActivitiesField(raw) {
    if (raw === undefined || raw === null) return []
    if (Array.isArray(raw)) {
        return raw.map((item) => String(item).trim()).filter(Boolean)
    }
    if (typeof raw !== "string") return []
    const trimmed = raw.replace(/\r\n/g, "\n").trim()
    if (!trimmed) return []
    if (trimmed.startsWith("[")) {
        try {
            const parsed = JSON.parse(trimmed)
            if (Array.isArray(parsed)) {
                return parsed.map((item) => String(item).trim()).filter(Boolean)
            }
        } catch {
            // Fall back to line/comma splitting below.
        }
    }
    const separator = trimmed.includes("\n") ? "\n" : ","
    return trimmed.split(separator).map((item) => item.trim()).filter(Boolean)
}

function validateImageUpload(upload, label, findTypeFn) {
    if (!upload) return { file: null, error: null }
    if (Array.isArray(upload)) return { file: null, error: `Upload a single ${label}.` }
    if (upload.size === 0) return { file: null, error: null }
    if (upload.truncated) return { file: null, error: `The ${label} must be smaller than 2 MB.` }
    if (!upload.data || !findTypeFn(upload.data)) {
        return { file: null, error: `The ${label} must be a PNG, JPG or WebP image.` }
    }
    return { file: upload, error: null }
}

/** Build the clubs router (accepts DB/auth dependencies for testing). */
export function createClubsRouter(deps = {}) {
    const db = {
        getAllClubs,
        getClubById,
        getClubByName,
        clubNameTakenByOther,
        createClub,
        updateClubInfo,
        deleteClub,
        createMembership,
        updateMembershipRole,
        deleteMembership,
        getMembershipsByClubId,
        getClubMembersWithUsers,
        addClubMember,
        createClubJoinRequest,
        updateClubJoinRequest,
        getClubJoinRequestsByClub,
        getClubJoinRequestByID,
        deleteRejectedClubJoinRequests,
        upsertPendingJoinRequest,
        getJoinRequestByClubAndUser,
        getPendingJoinRequestsForLeader,
        reviewJoinRequest,
        getAnnouncementByClubId,
        getEventsByClubId,
        getUserById,
        getUserWithClubs,
        updateUserProfilePicture,
        createNotification,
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
    //                                                  Club Information
    //=============================================================================================================================\\

    router.get("/", async (req, res, next) => {
        try {
            const clubs = await db.getAllClubs()
            res.status(200).send(clubs)
        } catch (err) { next(err) }
    })

    //=============================================================================================================================\\
    //                                                  Leader Join Request Review
    //=============================================================================================================================\\

    router.get("/join-requests/pending", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })
            const pending = await db.getPendingJoinRequestsForLeader(user.id)
            res.status(200).send(pending)
        } catch (err) { next(err) }
    })

    router.post("/join-requests/:requestId/approve", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const requestId = Number(req.params.requestId)
            if (!Number.isInteger(requestId) || requestId <= 0) {
                return res.status(400).send({ error: "Invalid request ID." })
            }

            const joinRequest = await db.getClubJoinRequestByID(requestId)
            if (!joinRequest) {
                return res.status(404).send({ error: "Join request not found." })
            }

            if (!can(user, ABILITIES.MEMBER_ACCEPT, { clubId: joinRequest.club_id })) {
                return res.status(403).send({ error: "Only the club leader can approve join requests." })
            }

            if (joinRequest.status !== "pending") {
                return res.status(409).send({ error: "This join request has already been reviewed." })
            }

            await db.reviewJoinRequest(requestId, "accepted")
            await db.addClubMember(joinRequest.club_id, joinRequest.user_id)

            const [club, requester] = await Promise.all([
                db.getClubById(joinRequest.club_id),
                db.getUserById(joinRequest.user_id)
            ])
            const clubName = club?.name || "the club"
            const requesterName = requester
                ? `${requester.first_name || ""} ${requester.last_name || ""}`.trim() || requester.username || "Student"
                : "Student"

            try {
                await db.createNotification(
                    joinRequest.user_id,
                    "Join request approved",
                    `Your request to join ${clubName} was approved!`,
                    "request update"
                )
            } catch (notifyErr) {
                console.error(notifyErr)
            }

            res.status(200).send({
                message: `${requesterName} was approved to join ${clubName}.`
            })
        } catch (err) { next(err) }
    })

    router.post("/join-requests/:requestId/decline", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const requestId = Number(req.params.requestId)
            if (!Number.isInteger(requestId) || requestId <= 0) {
                return res.status(400).send({ error: "Invalid request ID." })
            }

            const joinRequest = await db.getClubJoinRequestByID(requestId)
            if (!joinRequest) {
                return res.status(404).send({ error: "Join request not found." })
            }

            if (!can(user, ABILITIES.MEMBER_DECLINE, { clubId: joinRequest.club_id })) {
                return res.status(403).send({ error: "Only the club leader can decline join requests." })
            }

            if (joinRequest.status !== "pending") {
                return res.status(409).send({ error: "This join request has already been reviewed." })
            }

            await db.reviewJoinRequest(requestId, "rejected")

            const club = await db.getClubById(joinRequest.club_id)
            const clubName = club?.name || "the club"

            try {
                await db.createNotification(
                    joinRequest.user_id,
                    "Join request declined",
                    `Your request to join ${clubName} was declined.`,
                    "request update"
                )
            } catch (notifyErr) {
                console.error(notifyErr)
            }

            res.status(200).send({ message: "Join request declined." })
        } catch (err) { next(err) }
    })

    router.get("/:id/join-request/me", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const clubId = Number(req.params.id)
            if (!Number.isInteger(clubId) || clubId <= 0) {
                return res.status(400).send({ error: "Invalid club ID." })
            }

            const existing = await db.getJoinRequestByClubAndUser(clubId, user.id)
            res.status(200).send({ status: existing?.status || null })
        } catch (err) { next(err) }
    })

    router.post("/:id/join-request", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            if (user.role === ROLES.ADMINISTRATOR) {
                return res.status(403).send({ error: "Administrators do not need to join clubs." })
            }

            const clubId = Number(req.params.id)
            if (!Number.isInteger(clubId) || clubId <= 0) {
                return res.status(400).send({ error: "Invalid club ID." })
            }

            const [club, memberships, existing] = await Promise.all([
                db.getClubById(clubId),
                db.getMembershipsByClubId(clubId),
                db.getJoinRequestByClubAndUser(clubId, user.id)
            ])

            if (!club) return res.status(404).send({ error: "Club not found." })

            if ((memberships || []).some((m) => Number(m.user_id) === Number(user.id))) {
                return res.status(409).send({ error: "You are already a member of this club." })
            }

            if (existing?.status === "pending") {
                return res.status(409).send({ error: "Your join request is already waiting for approval." })
            }

            const requestId = await db.upsertPendingJoinRequest(clubId, user.id)
            const studentName = `${user.first_name || ""} ${user.last_name || ""}`.trim() || user.name || user.username || "A student"
            const leaderIds = [...new Set(
                (memberships || [])
                    .filter((m) => m.role === "leader")
                    .map((m) => Number(m.user_id))
                    .filter((id) => Number.isInteger(id) && id > 0)
            )]

            if (leaderIds.length > 0) {
                await Promise.allSettled(
                    leaderIds.map((leaderId) =>
                        db.createNotification(
                            leaderId,
                            "New join request",
                            `${studentName} wants to join ${club.name}!`,
                            "new request"
                        )
                    )
                )
            }

            res.status(201).send({
                id: requestId,
                status: "pending",
                message: "Join request sent — waiting for the club leader's approval."
            })
        } catch (err) { next(err) }
    })

    router.get("/by-name/:name", async (req, res, next) => {
        try {
            const club = await db.getClubByName(req.params.name)
            if (!club) return res.status(404).send({ error: "Club not found." })
            res.status(200).send(club)
        } catch (err) { next(err) }
    })

    router.get("/:id", async (req, res, next) => {
        try {
            const id = parseInt(req.params.id)
            if (Number.isNaN(id)) return res.status(400).send("ID should be a number")
            const club = await db.getClubById(id)
            if (!club) return res.status(404).send("Club not found")

            res.status(200).send(club)
        } catch (err) { next(err) }
    })

    router.post("/", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const { name, description, activities } = req.body
            const category_id = parseInt(req.body.category_id)
            if (Number.isNaN(category_id)) return res.status(400).send("ID should be a number")
            let activities_list = null

            if (activities) {
                activities_list = activities.split(",")
                for (let i = 0; i < activities_list.length; i++) {
                    activities_list[i] = activities_list[i].trim()
                }
            }

            if (!name || !category_id || !description) return res.status(400).send("Name, category, and description required")
            const file = req.files?.uploadedFile
            let picturePath = file
                ? await db.saveImage(file, "clubs", "club")
                : "/images/logo/placeholder-club.png"

            const club = await db.createClub(name, category_id, description, picturePath, activities_list)
            if (!club) return res.status(500).send("Could not create club")

            res.status(201).send("Club was created!")
        } catch (err) { next(err) }
    })

    router.patch("/:id", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const id = Number(req.params.id)
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).send({ error: "Invalid club ID." })
            }

            if (!can(user, ABILITIES.CLUB_MANAGE, { clubId: id })) {
                return res.status(403).send({ error: "Only the club president or an administrator can edit this club." })
            }

            const club = await db.getClubById(id)
            if (!club) return res.status(404).send({ error: "Club not found." })

            const read = (field) => {
                const value = req.body?.[field]
                return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : undefined
            }

            const nextName = read("name") !== undefined ? read("name") : club.name
            const nextDescription = read("description") !== undefined ? read("description") : club.description
            const rawCategory = req.body?.category_id
            const nextCategoryId = rawCategory !== undefined && rawCategory !== ""
                ? Number(rawCategory)
                : Number(club.category_id)
            const nextActivities = req.body?.activities !== undefined
                ? parseActivitiesField(req.body.activities)
                : (Array.isArray(club.activities) ? club.activities : parseActivitiesField(club.activities))

            const errors = {}

            if (!nextName) {
                errors.name = "Enter a club name."
            } else if (nextName.length > MAX_NAME) {
                errors.name = `Use ${MAX_NAME} characters or fewer.`
            } else if (nextName.toLowerCase() !== String(club.name).toLowerCase() && await db.clubNameTakenByOther(nextName, id)) {
                errors.name = "A club with this name already exists."
            }

            if (!Number.isInteger(nextCategoryId) || nextCategoryId <= 0) {
                errors.category_id = "Choose a valid category."
            }

            if (!nextDescription) {
                errors.description = "Enter a club description."
            } else if (nextDescription.length > MAX_DESCRIPTION) {
                errors.description = `Use ${MAX_DESCRIPTION} characters or fewer.`
            }

            const bannerCheck = validateImageUpload(req.files?.banner || req.files?.uploadedFile, "banner", db.findImageType)
            if (bannerCheck.error) errors.banner = bannerCheck.error

            const leaderPhotoCheck = validateImageUpload(req.files?.leader_photo, "profile picture", db.findImageType)
            if (leaderPhotoCheck.error) {
                errors.leader_photo = leaderPhotoCheck.error
            } else if (leaderPhotoCheck.file && !club.leader_id) {
                errors.leader_photo = "This club has no assigned president to update."
            }

            if (Object.keys(errors).length > 0) {
                return res.status(400).send({ errors })
            }

            let newBannerPath = null
            let newLeaderPhotoPath = null
            try {
                if (bannerCheck.file) {
                    newBannerPath = await db.saveImage(bannerCheck.file, "clubs", "club")
                }
                if (leaderPhotoCheck.file) {
                    newLeaderPhotoPath = await db.saveImage(leaderPhotoCheck.file, "team", "leader")
                }

                const finalBanner = newBannerPath || club.banner
                await db.updateClubInfo(id, nextName, nextCategoryId, nextDescription, finalBanner, nextActivities)

                if (newLeaderPhotoPath && club.leader_id) {
                    await db.updateUserProfilePicture(club.leader_id, newLeaderPhotoPath)
                }
            } catch (err) {
                if (newBannerPath) await db.deleteImage(newBannerPath).catch(() => {})
                if (newLeaderPhotoPath) await db.deleteImage(newLeaderPhotoPath).catch(() => {})
                throw err
            }

            const refreshed = await db.getClubById(id)
            res.status(200).send({
                message: "Club updated.",
                club: refreshed || {
                    ...club,
                    name: nextName,
                    category_id: nextCategoryId,
                    description: nextDescription,
                    banner: newBannerPath || club.banner,
                    activities: nextActivities,
                    leaderPhoto: newLeaderPhotoPath || club.leaderPhoto
                }
            })
        } catch (err) { next(err) }
    })

    router.delete("/:id", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const id = Number(req.params.id)
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).send({ error: "Invalid club ID." })
            }

            if (!can(user, ABILITIES.CLUB_MANAGE, { clubId: id })) {
                return res.status(403).send({ error: "Only the club president or an administrator can delete this club." })
            }

            const affected = await db.deleteClub(id)
            if (!affected) return res.status(404).send({ error: "Club not found." })

            res.status(200).send({ message: "Club deleted." })
        } catch (err) { next(err) }
    })

    router.post("/:id/leave", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            if (user.role === ROLES.ADMINISTRATOR) {
                return res.status(403).send({ error: "Administrators cannot leave clubs." })
            }

            const id = Number(req.params.id)
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).send({ error: "Invalid club ID." })
            }

            const memberships = await db.getMembershipsByClubId(id)
            const mine = (memberships || []).find((m) => Number(m.user_id) === Number(user.id))
            if (!mine) {
                return res.status(404).send({ error: "You are not a member of this club." })
            }

            if (mine.role === "leader") {
                const otherMembers = memberships.filter((m) => Number(m.user_id) !== Number(user.id))
                if (otherMembers.length > 0) {
                    return res.status(409).send({
                        error: "As the club president, you cannot leave while other members are still in the club."
                    })
                }
                await db.deleteClub(id)
                return res.status(200).send({
                    deletedClub: true,
                    message: "You left and the club was deleted."
                })
            }

            await db.deleteMembership(id, user.id)
            res.status(200).send({
                deletedClub: false,
                message: "You left the club."
            })
        } catch (err) { next(err) }
    })


    //=============================================================================================================================\\
    //                                                  Club Memberships
    //=============================================================================================================================\\

    router.get("/:id/members", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const id = Number(req.params.id)
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).send({ error: "Invalid club ID." })
            }

            if (!can(user, ABILITIES.CLUB_MANAGE, { clubId: id })) {
                return res.status(403).send({ error: "Only the club president or an administrator can manage members." })
            }

            const members = await db.getClubMembersWithUsers(id)
            res.status(200).send(members)
        } catch (err) { next(err) }
    })

    router.delete("/:id/members/:userId", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const id = Number(req.params.id)
            const targetUserId = Number(req.params.userId)
            if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(targetUserId) || targetUserId <= 0) {
                return res.status(400).send({ error: "Invalid club or user ID." })
            }

            if (!can(user, ABILITIES.MEMBER_KICK, { clubId: id })) {
                return res.status(403).send({ error: "Only the club president or an administrator can kick members." })
            }

            if (targetUserId === Number(user.id)) {
                return res.status(400).send({ error: "You cannot kick yourself. Use Leave club instead." })
            }

            const [memberships, club] = await Promise.all([
                db.getMembershipsByClubId(id),
                db.getClubById(id)
            ])

            const target = (memberships || []).find((m) => Number(m.user_id) === targetUserId)
            if (!target) {
                return res.status(404).send({ error: "Member not found in this club." })
            }

            if (target.role === "leader" && user.role !== ROLES.ADMINISTRATOR) {
                return res.status(403).send({ error: "You cannot kick the club president." })
            }

            await db.deleteMembership(id, targetUserId)

            try {
                const clubName = club?.name || "the club"
                await db.createNotification(
                    targetUserId,
                    `Removed from ${clubName}`.slice(0, 255),
                    `You were kicked from ${clubName}.`,
                    "request update"
                )
            } catch (notifyErr) {
                console.error(notifyErr)
            }

            res.status(200).send({
                message: "Member removed from the club.",
                userId: targetUserId
            })
        } catch (err) { next(err) }
    })

    router.get("/:id/memberships", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const club_id = Number(req.params.id)
            if (!Number.isInteger(club_id) || club_id <= 0) {
                return res.status(400).send({ error: "Invalid club ID." })
            }

            if (!can(user, ABILITIES.CLUB_MANAGE, { clubId: club_id })) {
                return res.status(403).send({ error: "Only the club president or an administrator can manage members." })
            }

            const club_memberships = await db.getMembershipsByClubId(club_id)
            res.status(200).send(club_memberships)
        } catch (err) { next(err) }
    })

    router.post("/:id/memberships", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const club_id = parseInt(req.params.id)
            const user_id = parseInt(req.body.user_id)
            if (Number.isNaN(club_id) || Number.isNaN(user_id)) {
                return res.status(400).send("ID should be a number")
            }
            let role = req.body.role

            if (!role) role = "member"
            if (role !== "member" && role !== "leader" && role !== "assistant") {
                return res.status(400).send("Invalid role")
            }
            if (!user_id) return res.status(400).send("User required")

            await db.createMembership(club_id, user_id, role)
            res.status(201).send("Club membership created")
        } catch (err) { next(err) }
    })

    router.post("/:id/memberships/member", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const club_id = parseInt(req.params.id)
            const user_id = db.getCurrentUserId(req)
            if (Number.isNaN(club_id) || Number.isNaN(user_id)) {
                return res.status(400).send("ID should be a number")
            }

            const role = "member"
            if (!user_id) return res.status(400).send("User required")

            await db.createMembership(club_id, user_id, role)
            res.status(201).send("You joined the club")
        } catch (err) { next(err) }
    })

    router.patch("/:id/memberships", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const club_id = parseInt(req.params.id)
            const user_id = parseInt(req.body.user_id)
            if (Number.isNaN(club_id) || Number.isNaN(user_id)) {
                return res.status(400).send("ID should be a number")
            }
            let role = req.body.role

            if (!club_id || !user_id) return res.status(404).send("Club and User required")
            if (!role) role = "member"
            if (role !== "member" && role !== "leader" && role !== "assistant") {
                return res.status(400).send("Invalid role")
            }

            await db.updateMembershipRole(club_id, user_id, role)
            res.status(200).send("Membership role is updated")
        } catch (err) { next(err) }
    })

    router.delete("/:id/memberships", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const club_id = parseInt(req.params.id)
            const user_id = parseInt(req.body.user_id)
            if (Number.isNaN(club_id) || Number.isNaN(user_id)) {
                return res.status(400).send("ID should be a number")
            }
            if (!user_id) return res.status(400).send("User required")

            const club_membership = await db.deleteMembership(club_id, user_id)
            if (!club_membership || club_membership.length === 0) return res.status(404).send("Membership not found")

            res.status(200).send("Membership was deleted")
        } catch (err) { next(err) }
    })


    //=============================================================================================================================\\
    //                                                  Club Join Requests
    //=============================================================================================================================\\

    router.get("/:id/join_requests", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const club_id = Number(req.params.id)
            if (!Number.isInteger(club_id) || club_id <= 0) {
                return res.status(400).send({ error: "Invalid club ID." })
            }

            if (!can(user, ABILITIES.CLUB_MANAGE, { clubId: club_id })) {
                return res.status(403).send({ error: "Only the club president or an administrator can view join requests." })
            }

            const join_requests = await db.getClubJoinRequestsByClub(club_id)

            res.status(200).send(join_requests)
        } catch (err) { next(err) }
    })

    router.get("/:id/join_requests/:request_id", async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })

            const club_id = Number(req.params.id)
            const request_id = Number(req.params.request_id)
            if (!Number.isInteger(club_id) || club_id <= 0 || !Number.isInteger(request_id) || request_id <= 0) {
                return res.status(400).send({ error: "Invalid club or request ID." })
            }

            if (!can(user, ABILITIES.CLUB_MANAGE, { clubId: club_id })) {
                return res.status(403).send({ error: "Only the club president or an administrator can view join requests." })
            }

            const join_request = await db.getClubJoinRequestByID(request_id)
            if (!join_request || Number(join_request.club_id) !== club_id) {
                return res.status(404).send({ error: "Join request not found." })
            }

            res.status(200).send(join_request)
        } catch (err) { next(err) }
    })

    router.post("/:id/join_requests", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const club_id = parseInt(req.params.id)
            const user_id = parseInt(req.body.user_id)
            if (Number.isNaN(club_id) || Number.isNaN(user_id)) {
                return res.status(400).send("ID should be a number")
            }
            if (!user_id) return res.status(400).send("User ID required")

            const join_request = await db.createClubJoinRequest(club_id, user_id)
            if (!join_request || join_request === 0) return res.status(500).send("Could not create join request")

            res.status(201).send("Join request is created")
        } catch (err) { next(err) }
    })

    router.patch("/:id/join_requests/:request_id", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const request_id = parseInt(req.params.request_id)
            if (Number.isNaN(request_id)) return res.status(400).send("ID should be a number")
            const status = req.body.status

            if (!status) return res.status(400).send("Status required")
            if (status !== 'pending' && status !== 'accepted' && status !== 'rejected') {
                return res.status(400).send("Invalid status")
            }

            await db.updateClubJoinRequest(request_id, status)
            res.status(200).send("Join request status changed")
        } catch (err) { next(err) }
    })

    router.delete("/:id/join_requests", requireAbility(ABILITIES.CLUB_MANAGE_ALL), async (req, res, next) => {
        try {
            const club_id = parseInt(req.params.id)
            if (Number.isNaN(club_id)) return res.status(400).send("ID should be a number")
            const join_request = await db.deleteRejectedClubJoinRequests(club_id)
            if (!join_request || join_request.length === 0) return res.status(404).send("Join request not found")

            res.status(200).send("Join request is deleted")
        } catch (err) { next(err) }
    })


    //=============================================================================================================================\\
    //                                                  Announcements
    //=============================================================================================================================\\

    router.get("/:id/announcements", async (req, res, next) => {
        try {
            const club_id = parseInt(req.params.id)
            if (Number.isNaN(club_id)) return res.status(400).send("ID should be a number")
            const announcements = await db.getAnnouncementByClubId(club_id)

            res.status(200).send(announcements)
        } catch (err) { next(err) }
    })


    //=============================================================================================================================\\
    //                                                  Event Information
    //=============================================================================================================================\\

    router.get("/:id/events", async (req, res, next) => {
        try {
            const club_id = parseInt(req.params.id)
            if (Number.isNaN(club_id)) return res.status(400).send("ID should be a number")
            const events = await db.getEventsByClubId(club_id)

            res.status(200).send(events)
        } catch (err) { next(err) }
    })


    //=============================================================================================================================\\
    //                                                  Error Handling
    //=============================================================================================================================\\

    router.use((err, req, res, next) => {
        console.error(err.stack)
        res.status(err.status || 500).send({
            error: err.status ? err.message : "Something went wrong on the server."
        })
    })

    return router
}

export default createClubsRouter()
