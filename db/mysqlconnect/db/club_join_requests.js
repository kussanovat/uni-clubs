import { pool } from './pool.js';

export async function createClubJoinRequest(club_id, user_id) {
    const [result] = await pool.query(`
        INSERT INTO club_join_requests (club_id, user_id)
        VALUES (?, ?)
        `, [club_id, user_id])
    return result.insertId
}

export async function getClubJoinRequestsByClub(club_id) {
    const [result] = await pool.query(`
        SELECT * FROM club_join_requests
        WHERE club_id = ?
        `, [club_id])
    return result
}

export async function getClubJoinRequestsByUser(user_id) {
    const [result] = await pool.query(`
        SELECT * FROM club_join_requests
        WHERE user_id = ?
        `, [user_id])
    return result
}

export async function getClubJoinRequestByID(id) {
    const [result] = await pool.query(`
        SELECT * FROM club_join_requests
        WHERE id = ?
        `, [id])
    return result[0]
}

export async function updateClubJoinRequest(id, status) {
    const [result] = await pool.query(`
        UPDATE club_join_requests
        SET status = ?
        WHERE id = ?
        `, [status, id])
    return result.affectedRows
}

export async function deleteRejectedClubJoinRequests(club_id) {
    const [result] = await pool.query(`
        DELETE FROM club_join_requests
        WHERE status = 'rejected' AND club_id = ?
        `, [club_id])
    return result.affectedRows
}

export async function upsertPendingJoinRequest(club_id, user_id) {
    const [result] = await pool.query(`
        INSERT INTO club_join_requests (club_id, user_id, status, reviewed_at)
        VALUES (?, ?, 'pending', NULL)
        ON DUPLICATE KEY UPDATE
            id = LAST_INSERT_ID(id),
            status = 'pending',
            requested_at = CURRENT_TIMESTAMP,
            reviewed_at = NULL
        `, [club_id, user_id])
    return result.insertId
}

export async function getJoinRequestByClubAndUser(club_id, user_id) {
    const [result] = await pool.query(`
        SELECT * FROM club_join_requests
        WHERE club_id = ? AND user_id = ?
        `, [club_id, user_id])
    return result[0]
}

export async function getPendingJoinRequestsForLeader(leaderUserId) {
    const [result] = await pool.query(`
        SELECT
            cjr.id,
            cjr.club_id,
            cjr.user_id,
            cjr.status,
            cjr.requested_at,
            c.name AS club_name,
            CONCAT(u.first_name, ' ', u.last_name) AS requester_name,
            u.email AS requester_email
        FROM club_join_requests cjr
        JOIN club_memberships cm ON cm.club_id = cjr.club_id AND cm.user_id = ? AND cm.role = 'leader'
        JOIN clubs c ON c.id = cjr.club_id
        JOIN users u ON u.id = cjr.user_id
        WHERE cjr.status = 'pending'
        ORDER BY cjr.requested_at DESC, cjr.id DESC
        `, [leaderUserId])
    return result
}

export async function reviewJoinRequest(id, status) {
    const [result] = await pool.query(`
        UPDATE club_join_requests
        SET status = ?, reviewed_at = CURRENT_TIMESTAMP
        WHERE id = ? AND status = 'pending'
        `, [status, id])
    return result.affectedRows
}

