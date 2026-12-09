import { pool } from './pool.js';

export async function createMembership(club_id, user_id, role = 'member') {
    const [result] = await pool.query(`
        INSERT INTO club_memberships (club_id, user_id, role)
        VALUES (?, ?, ?)
        `, [club_id, user_id, role])
    return result.insertId
}

/** Add a student as a club member safely (no-op if already a member). */
export async function addClubMember(club_id, user_id) {
    const [result] = await pool.query(`
        INSERT IGNORE INTO club_memberships (club_id, user_id, role)
        VALUES (?, ?, 'member')
        `, [club_id, user_id])
    return result.affectedRows
}

export async function getMembershipsByClubId(club_id) {
    const [result] = await pool.query(`
        SELECT * FROM club_memberships
        WHERE club_id = ?
        `, [club_id])
    return result
}

export async function getClubMembersWithUsers(club_id) {
    const [result] = await pool.query(`
        SELECT
            cm.user_id,
            cm.role,
            cm.joined_at,
            u.username,
            u.first_name,
            u.last_name,
            u.email,
            u.profile_picture
        FROM club_memberships cm
        JOIN users u ON u.id = cm.user_id
        WHERE cm.club_id = ?
        ORDER BY FIELD(cm.role, 'leader', 'assistant', 'member'), cm.joined_at ASC
        `, [club_id])
    return result
}

export async function getMembershipsByUserId(user_id) {
    const [result] = await pool.query(`
        SELECT * FROM club_memberships
        WHERE user_id = ?
        `, [user_id])
    return result
}

export async function updateMembershipRole(club_id, user_id, role) {
    const [result] = await pool.query(`
        UPDATE club_memberships
        SET role = ?
        WHERE club_id = ? AND user_id = ?
        `, [role, club_id, user_id])
    return result.affectedRows
}

export async function deleteMembership(club_id, user_id) {
    const [result] = await pool.query(`
        DELETE FROM club_memberships
        WHERE club_id = ? AND user_id = ?
        `, [club_id, user_id])
    return result.affectedRows
}

