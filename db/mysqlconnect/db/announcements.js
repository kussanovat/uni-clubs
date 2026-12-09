import { pool } from './pool.js';

const ANNOUNCEMENT_SELECT = `
    SELECT
        a.id,
        a.club_id,
        a.author_id,
        a.title,
        a.content,
        a.created_at,
        a.edited_at,
        c.name AS club_name,
        CONCAT(u.first_name, ' ', u.last_name) AS author_name
    FROM announcements a
    LEFT JOIN clubs c ON c.id = a.club_id
    LEFT JOIN users u ON u.id = a.author_id
`;

export async function createAnnouncement(club_id, author_id, title, content) {
    const [result] = await pool.query(`
        INSERT INTO announcements (club_id, author_id, title, content)
        VALUES (?, ?, ?, ?)
        `, [club_id, author_id, title, content])
    return result.insertId
}

export async function getAllAnnouncements() {
    const [result] = await pool.query(`
        ${ANNOUNCEMENT_SELECT}
        ORDER BY a.created_at DESC, a.id DESC
        `)
    return result
}

export async function getAnnouncementById(id) {
    const [result] = await pool.query(`
        ${ANNOUNCEMENT_SELECT}
        WHERE a.id = ?
        `, [id])
    return result[0]
}

export async function getAnnouncementByClubId(club_id) {
    const [result] = await pool.query(`
        ${ANNOUNCEMENT_SELECT}
        WHERE a.club_id = ?
        ORDER BY a.created_at DESC, a.id DESC
        `, [club_id])
    return result
}

export async function updateAnnouncement(id, title, content) {
    const [result] = await pool.query(`
        UPDATE announcements
        SET title = ?, content = ?
        WHERE id = ?
        `, [title, content, id])
    return result.affectedRows
}

export async function deleteAnnouncement(id) {
    const [result] = await pool.query(`
        DELETE FROM announcements
        WHERE id = ?
        `, [id])
    return result.affectedRows
}
