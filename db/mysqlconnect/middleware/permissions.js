export const ROLES = Object.freeze({
    STUDENT: "student",
    CLUB_LEADER: "club_leader",
    ADMINISTRATOR: "administrator"
})

export const ABILITIES = Object.freeze({
    CLUB_CREATE: "club:create",
    CLUB_JOIN: "club:join",
    CLUB_LEAVE: "club:leave",
    CLUB_MANAGE: "club:manage",
    CLUB_MANAGE_ALL: "club:manage_all",
    EVENT_CREATE: "event:create",
    MEMBER_ACCEPT: "member:accept",
    MEMBER_DECLINE: "member:decline",
    MEMBER_KICK: "member:kick",
    CLUB_APPROVE: "club:approve",
    CLUB_DISAPPROVE: "club:disapprove"
})

const CLUB_SCOPED_ABILITIES = new Set([
    ABILITIES.CLUB_MANAGE,
    ABILITIES.EVENT_CREATE,
    ABILITIES.MEMBER_ACCEPT,
    ABILITIES.MEMBER_DECLINE,
    ABILITIES.MEMBER_KICK
])

export const ROLE_ABILITIES = Object.freeze({
    [ROLES.STUDENT]: Object.freeze([
        ABILITIES.CLUB_CREATE,
        ABILITIES.CLUB_JOIN,
        ABILITIES.CLUB_LEAVE
    ]),
    [ROLES.CLUB_LEADER]: Object.freeze([
        ABILITIES.CLUB_CREATE,
        ABILITIES.CLUB_JOIN,
        ABILITIES.CLUB_LEAVE,
        ABILITIES.CLUB_MANAGE,
        ABILITIES.EVENT_CREATE,
        ABILITIES.MEMBER_ACCEPT,
        ABILITIES.MEMBER_DECLINE,
        ABILITIES.MEMBER_KICK
    ]),
    [ROLES.ADMINISTRATOR]: Object.freeze([
        ABILITIES.CLUB_JOIN,
        ABILITIES.CLUB_LEAVE,
        ABILITIES.CLUB_MANAGE,
        ABILITIES.CLUB_MANAGE_ALL,
        ABILITIES.EVENT_CREATE,
        ABILITIES.MEMBER_ACCEPT,
        ABILITIES.MEMBER_DECLINE,
        ABILITIES.MEMBER_KICK,
        ABILITIES.CLUB_APPROVE,
        ABILITIES.CLUB_DISAPPROVE
    ])
})

/** Derive effective role, managed club IDs, abilities, and displayName from a user record. */
export function resolveUserAuthContext(user) {
    const clubs = Array.isArray(user.clubs) ? user.clubs : []
    const managedClubIds = clubs
        .filter((club) => club.role === "leader")
        .map((club) => Number(club.id))

    const role = user.site_role === "admin"
        ? ROLES.ADMINISTRATOR
        : managedClubIds.length > 0
            ? ROLES.CLUB_LEADER
            : ROLES.STUDENT

    return {
        ...user,
        displayName: user.first_name,
        role,
        managedClubIds,
        abilities: ROLE_ABILITIES[role]
    }
}

/** Attach a newly created club ID to a student and promote them to club leader. */
export function attachClubToStudent(user, clubId) {
    const id = Number(clubId)
    const existing = Array.isArray(user.managedClubIds) ? user.managedClubIds : []
    const managedClubIds = existing.includes(id) ? existing : [...existing, id]
    const role = user.role === ROLES.ADMINISTRATOR ? ROLES.ADMINISTRATOR : ROLES.CLUB_LEADER

    return {
        ...user,
        role,
        managedClubIds,
        abilities: ROLE_ABILITIES[role]
    }
}

/** Check whether a user holds an ability, scoped to clubId for leader-only actions. */
export function can(user, ability, { clubId } = {}) {
    if (!user || !user.role) return false

    if (user.role === ROLES.ADMINISTRATOR) {
        return ROLE_ABILITIES[ROLES.ADMINISTRATOR].includes(ability)
    }

    if (CLUB_SCOPED_ABILITIES.has(ability)) {
        if (clubId === undefined || clubId === null) return false
        return Array.isArray(user.managedClubIds) && user.managedClubIds.includes(Number(clubId))
    }

    return ROLE_ABILITIES[user.role]?.includes(ability) ?? false
}

async function defaultLoadUser(req) {
    const { getCurrentUserId } = await import("./current_user.js")
    const userId = getCurrentUserId(req)
    if (userId === null) return null
    const { getUserWithClubs } = await import("../db/users.js")
    return (await getUserWithClubs(userId)) ?? null
}

/** Require an authenticated session and attach req.user. */
export function requireAuth(loadUser = defaultLoadUser) {
    return async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })
            req.user = user
            next()
        } catch (err) {
            next(err)
        }
    }
}

/** Require an authenticated user with the given ability (and optional clubId extractor). */
export function requireAbility(ability, getClubId, loadUser = defaultLoadUser) {
    return async (req, res, next) => {
        try {
            const user = await loadUser(req)
            if (!user) return res.status(401).send({ error: "Please log in first." })
            const clubId = typeof getClubId === "function" ? getClubId(req) : undefined
            if (!can(user, ability, { clubId })) {
                return res.status(403).send({ error: "You do not have permission to perform this action." })
            }
            req.user = user
            next()
        } catch (err) {
            next(err)
        }
    }
}
